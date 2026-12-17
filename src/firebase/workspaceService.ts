import {
  arrayUnion,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  buildAutomaticDigestLogId,
  evaluateFirestoreClaimState,
  type FirestoreClaimReason,
} from '../domain/dailyDigest';
import {
  sendSignInLinkToEmail,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './config';
import {
  BLUEPRINT_LIMITS,
  compactWorkItemForCreate,
  makeInviteDocId,
  resolveDocumentAccessUids,
  resolveListTypeForPayload,
  sanitizeBreakdownItemsForFirestore,
  sanitizeCommentsForFirestore,
  sanitizeDependenciesForFirestore,
  sanitizeEffortConfigForFirestore,
  sanitizeEffortSizeForFirestore,
  sanitizeEstimatedHoursForFirestore,
  sanitizeId,
  sanitizeImpedimentsForFirestore,
  sanitizeMemberUids,
  sanitizeOptionalIsoDate,
  sanitizeRecurrenceForFirestore,
  serializeActivityEntry,
  serializeDailyDigestConfig,
  serializeDailyDigestLog,
  serializeListTemplate,
  serializePersonalDemand,
  serializeProject,
  serializeProjectPlanning,
  serializeScheduleGovernance,
  serializeTaskList,
  serializeTeam,
  serializeTenant,
  serializeTenantProfile,
  serializeUserNotification,
  serializeWorkItem,
} from './payloads';
import {
  buildWorkItemPathVariables,
  evaluateCreateWorkItemRulePreconditions,
  evaluateUpdateWorkItemRulePreconditions,
  formatRuleEvaluationDiagnosticHint,
  type InspectedDocResult,
} from './itemWriteDiagnostics';
import type {
  ActivityEntry,
  BreakdownItem,
  DailyDigestConfig,
  DailyDigestDispatchLog,
  ListTemplate,
  ListType,
  PersonalDemand,
  Project,
  ProjectPlanning,
  ProjectScheduleGovernance,
  Role,
  TaskList,
  Team,
  Tenant,
  User,
  UserNotification,
  WorkDependency,
  WorkItem,
  WorkItemComment,
  WorkItemImpediment,
  WorkItemRecurrence,
} from '../types/pm';
import { buildInviteAccessUrl } from '../domain/inviteLink';

const TEST_SEED_TENANT_IDS = ['tenant-alpha', 'tenant-beta'];

const TENANT_SUBCOLLECTIONS = [
  'items',
  'activities',
  'digestConfigs',
  'digestLogs',
  'lists',
  'plannings',
  'governances',
  'projects',
  'teams',
  'templates',
  'invites',
  'profiles',
  'members',
  'personalDemands',
  'notifications',
] as const;

export type InviteEmailDeliveryStatus = 'pendente' | 'enviado' | 'falha';

export interface TenantInviteRecord {
  id: string;
  tenantId: string;
  profileId: string;
  email: string;
  name: string;
  role: Exclude<Role, 'superadmin'>;
  title: string;
  status: 'pendente' | 'aceito' | 'inativo';
  acceptedUid?: string | null;
  emailDeliveryStatus?: InviteEmailDeliveryStatus;
  emailSentAt?: string | null;
  emailDeliveryError?: string | null;
  gestorUids?: string[];
  ownerUid: string;
}

export interface EmailInviteDispatchResult {
  sent: boolean;
  sentAt: string | null;
  error: string | null;
}

export interface BootstrapResult {
  isBootstrappedAdmin: boolean;
  isSuperAdmin: boolean;
  activeTenantId: string | null;
  tenantsCount: number;
}

const tenantAccessCache = new Map<string, { ownerUid: string; memberUids: string[] }>();

function cacheTenantAccess(tenantId: string, ownerUid: string, memberUids: string[]) {
  const cleanTenantId = sanitizeId(tenantId);
  const resolved = resolveDocumentAccessUids({
    ownerUid,
    memberUids,
  });
  tenantAccessCache.set(cleanTenantId, resolved);
}

function resolveAccessForTenantWrite(
  tenantId: string,
  ownerUid: string,
  memberUids: string[],
  explicitCreatorUid?: string | null
): { ownerUid: string; memberUids: string[] } {
  const cleanTenantId = sanitizeId(tenantId);
  const cached = tenantAccessCache.get(cleanTenantId);
  return resolveDocumentAccessUids({
    ownerUid,
    creatorUid: explicitCreatorUid ?? auth.currentUser?.uid ?? null,
    memberUids,
    cachedOwnerUid: cached?.ownerUid,
    cachedMemberUids: cached?.memberUids,
  });
}

function mapDateDoc<T>(raw: Record<string, unknown>, key: keyof T, sourceKey: string): T {
  const copy = { ...raw };
  if (sourceKey in copy) {
    copy[key as string] = copy[sourceKey];
  }
  return copy as T;
}

function isValidTenantRole(raw: unknown): raw is Exclude<Role, 'superadmin'> {
  return raw === 'gestor' || raw === 'operador' || raw === 'visualizador' || raw === 'assistente';
}

function isPermissionDeniedError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

export async function ensureOwnTenantMembership(
  tenantId: string,
  uid: string,
  inv: Pick<TenantInviteRecord, 'id' | 'role' | 'status' | 'acceptedUid' | 'ownerUid'> & {
    profileId?: string | null;
  }
): Promise<boolean> {
  if (inv.status === 'inativo') {
    return false;
  }
  const cleanTenantId = sanitizeId(tenantId);
  const cleanInviteId = sanitizeId(inv.id);
  const cleanProfileId = inv.profileId ? sanitizeId(inv.profileId) : null;
  const memberRef = doc(db, 'tenants', cleanTenantId, 'members', uid);
  const memberSnap = await getDoc(memberRef);
  if (memberSnap.exists()) {
    const existingMemberData = memberSnap.data() as Record<string, unknown>;
    if (existingMemberData.status === 'suspenso') {
      return false;
    }
  }

  if (inv.status !== 'aceito' || inv.acceptedUid !== uid) {
    try {
      await updateDoc(doc(db, 'tenants', cleanTenantId, 'invites', cleanInviteId), {
        status: 'aceito',
        acceptedUid: uid,
        updatedAt: serverTimestamp(),
      });
    } catch (invErr) {
      if (inv.status !== 'aceito') {
        console.warn('[MainProject] Aviso ao aceitar convite antes de sincronizar membro:', invErr);
      }
    }
  }

  let profileSnapData: Record<string, unknown> | null = null;
  if (cleanProfileId) {
    const profRes = await safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'profiles', cleanProfileId));
    if (profRes.readable && profRes.exists && profRes.data) {
      profileSnapData = profRes.data;
    }
  }
  if (profileSnapData?.status === 'inativo') {
    return false;
  }

  // Authoritative role comes from the Gestor-controlled profile when present, preventing silent self-demotion from stale invites
  const authoritativeRole: Exclude<Role, 'superadmin'> = isValidTenantRole(profileSnapData?.role)
    ? profileSnapData.role
    : inv.role;

  let repaired = false;
  if (!memberSnap.exists()) {
    await setDoc(memberRef, {
      uid,
      tenantId: cleanTenantId,
      role: authoritativeRole,
      status: 'ativo',
      ownerUid: sanitizeId(inv.ownerUid),
      inviteId: cleanInviteId,
      ...(cleanProfileId ? { profileId: cleanProfileId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    repaired = true;
  } else {
    const mData = memberSnap.data() as Record<string, unknown>;
    const needsProfileId = Boolean(cleanProfileId && mData.profileId !== cleanProfileId);
    if (
      mData.role !== authoritativeRole ||
      mData.status !== 'ativo' ||
      mData.inviteId !== cleanInviteId ||
      needsProfileId
    ) {
      await updateDoc(memberRef, {
        role: authoritativeRole,
        status: 'ativo',
        inviteId: cleanInviteId,
        ...(cleanProfileId ? { profileId: cleanProfileId } : {}),
        updatedAt: serverTimestamp(),
      });
      repaired = true;
    }
  }

  // If this user is a promoted Gestor whose invite was stale, repair the invite now that members/{uid}.role == 'gestor'
  if (authoritativeRole === 'gestor' && inv.role !== 'gestor') {
    try {
      await updateDoc(doc(db, 'tenants', cleanTenantId, 'invites', cleanInviteId), {
        role: 'gestor',
        gestorUids: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking: invite will also be reconciled during gestor sync
    }
  }

  // Self-bind profiles/{profileId}.uid so Gestores can resolve this collaborator's UID immediately
  if (cleanProfileId) {
    try {
      const profRef = doc(db, 'tenants', cleanTenantId, 'profiles', cleanProfileId);
      const latestProf = profileSnapData
        ? { readable: true, exists: true, data: profileSnapData }
        : await safeInspectDoc(profRef);
      if (
        latestProf.readable &&
        latestProf.exists &&
        latestProf.data &&
        latestProf.data.status !== 'inativo' &&
        (latestProf.data.uid !== uid || latestProf.data.status !== 'ativo')
      ) {
        await updateDoc(profRef, {
          uid,
          status: 'ativo',
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking: Gestor sync also binds profile UID
    }
  }

  const tenantRef = doc(db, 'tenants', cleanTenantId);
  const tenantSnap = await getDoc(tenantRef);
  const currentMemberUids = tenantSnap.exists() && Array.isArray(tenantSnap.data().memberUids)
    ? (tenantSnap.data().memberUids as string[])
    : [];
  const tenantOwnerUid =
    tenantSnap.exists() && typeof tenantSnap.data().ownerUid === 'string'
      ? String(tenantSnap.data().ownerUid)
      : sanitizeId(inv.ownerUid);
  if (!currentMemberUids.includes(uid)) {
    await updateDoc(tenantRef, {
      memberUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
    cacheTenantAccess(cleanTenantId, tenantOwnerUid, [...currentMemberUids, uid]);
    repaired = true;
  } else {
    cacheTenantAccess(cleanTenantId, tenantOwnerUid, currentMemberUids);
  }
  return repaired;
}

export async function tryRepairOwnMembershipForTenant(tenantId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = user.uid;
  const email = (user.email ?? '').trim().toLowerCase();
  const cleanTenantId = sanitizeId(tenantId);

  try {
    let matchedInv: TenantInviteRecord | null = null;
    if (email) {
      const invQ = query(
        collection(db, 'tenants', cleanTenantId, 'invites'),
        where('email', '==', email)
      );
      const invSnap = await getDocs(invQ);
      const docSnap = invSnap.docs.find((d) => {
        const data = d.data() as Record<string, unknown>;
        return data.status !== 'inativo';
      });
      if (docSnap) {
        const raw = docSnap.data() as TenantInviteRecord;
        matchedInv = { ...raw, id: raw.id || docSnap.id };
      }
    }
    if (!matchedInv) {
      const memberSnap = await safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'members', uid));
      const invId =
        memberSnap.readable && memberSnap.exists && typeof memberSnap.data?.inviteId === 'string'
          ? memberSnap.data.inviteId
          : null;
      if (invId) {
        const invDoc = await safeInspectDoc(
          doc(db, 'tenants', cleanTenantId, 'invites', sanitizeId(invId))
        );
        if (invDoc.readable && invDoc.exists && invDoc.data && invDoc.data.status !== 'inativo') {
          const raw = invDoc.data as unknown as TenantInviteRecord;
          matchedInv = { ...raw, id: raw.id || sanitizeId(invId) };
        }
      }
    }
    if (!matchedInv) {
      return false;
    }
    return await ensureOwnTenantMembership(cleanTenantId, uid, matchedInv);
  } catch (err) {
    console.warn('[MainProject] Aviso ao reparar vínculo de membro no tenant:', cleanTenantId, err);
    return false;
  }
}

export interface TenantAuthorizationSnapshot {
  tenantDocReadable: boolean;
  tenantDocExists: boolean;
  remoteOwnerUid: string | null;
  remoteMemberUids: string[];
  memberDocExists: boolean;
  memberDocActive: boolean;
  readError?: string;
}

export async function fetchTenantAuthorizationSnapshot(
  tenantId: string,
  uid: string
): Promise<TenantAuthorizationSnapshot> {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanUid = sanitizeId(uid);
  const tenantRef = doc(db, 'tenants', cleanTenantId);
  const memberRef = doc(db, 'tenants', cleanTenantId, 'members', cleanUid);

  const readDocPreferServer = async (ref: ReturnType<typeof doc>) => {
    try {
      return await getDocFromServer(ref);
    } catch {
      return await getDoc(ref);
    }
  };

  try {
    const [tenantSnap, memberSnap] = await Promise.all([
      readDocPreferServer(tenantRef),
      readDocPreferServer(memberRef),
    ]);
    const tData = tenantSnap.exists()
      ? (tenantSnap.data() as Record<string, unknown>)
      : undefined;
    const mData = memberSnap.exists()
      ? (memberSnap.data() as Record<string, unknown>)
      : undefined;
    const remoteOwnerUid =
      tData && typeof tData.ownerUid === 'string' ? tData.ownerUid : null;
    const remoteMemberUids =
      tData && Array.isArray(tData.memberUids)
        ? (tData.memberUids as string[])
        : [];
    if (tenantSnap.exists() && remoteOwnerUid) {
      cacheTenantAccess(cleanTenantId, remoteOwnerUid, remoteMemberUids);
    }
    return {
      tenantDocReadable: true,
      tenantDocExists: tenantSnap.exists(),
      remoteOwnerUid,
      remoteMemberUids,
      memberDocExists: memberSnap.exists(),
      memberDocActive: Boolean(mData && mData.status === 'ativo'),
    };
  } catch (err) {
    return {
      tenantDocReadable: false,
      tenantDocExists: false,
      remoteOwnerUid: null,
      remoteMemberUids: [],
      memberDocExists: false,
      memberDocActive: false,
      readError: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function bootstrapWorkspaceForUser(
  firebaseUser: FirebaseUser
): Promise<BootstrapResult> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const displayName =
    firebaseUser.displayName?.trim() || email.split('@')[0] || 'Usuário';
  const isBootstrappedAdmin =
    email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified === true;

  // 1. Ensure /admins/{uid} marker for bootstrapped admin
  if (isBootstrappedAdmin) {
    const adminPath = `admins/${uid}`;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (!adminSnap.exists()) {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, adminPath);
    }
  }

  // 2. Ensure private PII account doc /users/{uid}/private/account
  const accountPath = `users/${uid}/private/account`;
  let activeTenantId: string | null = null;
  try {
    const accSnap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    if (!accSnap.exists()) {
      await setDoc(doc(db, 'users', uid, 'private', 'account'), {
        uid,
        email,
        displayName: displayName.slice(0, 120),
        activeTenantId: null,
        role: isBootstrappedAdmin ? 'superadmin' : 'operador',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = accSnap.data();
      activeTenantId = typeof data.activeTenantId === 'string' ? data.activeTenantId : null;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, accountPath);
  }

  // 3. Claim pending email invitations (and ensure incomplete claims are repaired idempotently)
  const ensuredTenantIds = new Set<string>();
  try {
    const invQ = query(
      collectionGroup(db, 'invites'),
      where('email', '==', email)
    );
    const invSnap = await getDocs(invQ);
    for (const d of invSnap.docs) {
      const inv = d.data() as TenantInviteRecord;
      if (inv.status === 'inativo') {
        continue;
      }
      await ensureOwnTenantMembership(inv.tenantId, uid, {
        ...inv,
        id: inv.id || d.id,
      });
      ensuredTenantIds.add(sanitizeId(inv.tenantId));
      if (!activeTenantId) {
        activeTenantId = inv.tenantId;
      }
    }
  } catch (error) {
    console.warn('[MainProject] Aviso ao consultar convites via collectionGroup:', error);
  }

  // 4. Purge legacy seeded test tenants when SuperAdmin logs in
  if (isBootstrappedAdmin) {
    for (const seedTenantId of TEST_SEED_TENANT_IDS) {
      const seedSnap = await getDoc(doc(db, 'tenants', seedTenantId));
      if (seedSnap.exists()) {
        await deleteTenantCascadeInFirestore(seedTenantId);
      }
    }
    if (activeTenantId && TEST_SEED_TENANT_IDS.includes(activeTenantId)) {
      activeTenantId = null;
      await saveActiveTenantPreference(uid, null);
    }
  }

  // 5. Query visible tenants (never seed test tenants/users/projects)
  let tenantsSnap;
  try {
    const tQ = isBootstrappedAdmin
      ? query(collection(db, 'tenants'))
      : query(
          collection(db, 'tenants'),
          where('memberUids', 'array-contains', uid)
        );
    tenantsSnap = await getDocs(tQ);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tenants');
  }

  // 5b. Fallback per-tenant membership repair for any visible tenant missed by collectionGroup
  if (!isBootstrappedAdmin) {
    for (const d of tenantsSnap.docs) {
      const tid = sanitizeId(d.id);
      if (!ensuredTenantIds.has(tid)) {
        await tryRepairOwnMembershipForTenant(tid);
      }
    }
  }

  const firstTenantId = tenantsSnap.docs[0]?.id ?? null;
  const resolvedTenantId =
    activeTenantId && tenantsSnap.docs.some((d) => d.id === activeTenantId)
      ? activeTenantId
      : firstTenantId;

  return {
    isBootstrappedAdmin,
    isSuperAdmin: isBootstrappedAdmin,
    activeTenantId: resolvedTenantId,
    tenantsCount: tenantsSnap.size,
  };
}

function nowInviteStamp(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function buildInviteAccessLink(
  email: string,
  tenantId: string,
  tenantName?: string
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mainproject.app';
  const configuredPublicOrigin = (
    import.meta as { env?: Record<string, string | undefined> }
  ).env?.VITE_PUBLIC_APP_URL;
  return buildInviteAccessUrl({
    origin,
    email,
    tenantId: sanitizeId(tenantId),
    tenantName,
    configuredPublicOrigin,
  });
}

export function buildMailtoInviteHref(
  email: string,
  tenantId: string,
  tenantName?: string
): string {
  const cleanEmail = email.trim().toLowerCase();
  const link = buildInviteAccessLink(cleanEmail, tenantId, tenantName);
  const org = tenantName ? ` (${tenantName})` : '';
  const subject = encodeURIComponent(`Convite de acesso ao MainProject${org}`);
  const body = encodeURIComponent(
    `Olá!\n\nVocê foi convidado(a) para acessar o ambiente MainProject${org}.\n\nAbra o link abaixo para aceitar o convite com o e-mail ${cleanEmail} (defina sua senha de acesso ou entre diretamente pela tela de aceite):\n${link}\n`
  );
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${subject}&body=${body}`;
}

export async function dispatchInviteEmail(
  email: string,
  tenantId: string,
  tenantName?: string
): Promise<EmailInviteDispatchResult> {
  const cleanEmail = email.trim().toLowerCase();
  const actionUrl = buildInviteAccessLink(cleanEmail, tenantId, tenantName);
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : '';
  try {
    await sendSignInLinkToEmail(auth, cleanEmail, {
      url: actionUrl,
      handleCodeInApp: true,
    });
    return {
      sent: true,
      sentAt: nowInviteStamp(),
      error: null,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    const rawMsg = err instanceof Error ? err.message : String(err);
    console.error('[MainProject] Erro ao enviar convite por e-mail:', code || '(sem código)', rawMsg);
    let friendly = rawMsg || 'Falha ao enviar o e-mail de convite.';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      rawMsg.includes('operation-not-allowed')
    ) {
      friendly =
        'Ative "Link de e-mail (login sem senha)" em Authentication > Sign-in method > E-mail/senha no Console do Firebase.';
    } else if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/unauthorized-domain' ||
      rawMsg.includes('unauthorized-continue-uri') ||
      rawMsg.includes('unauthorized-domain')
    ) {
      friendly = hostname
        ? `Adicione o domínio "${hostname}" em Authentication > Settings > Authorized domains no Console do Firebase.`
        : 'Domínio atual não autorizado no Firebase Auth (Authentication > Settings > Authorized domains).';
    } else if (
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri' ||
      rawMsg.includes('continue-uri')
    ) {
      friendly = `URL de retorno inválida para envio (${actionUrl.slice(0, 120)}).`;
    } else if (
      code === 'auth/quota-exceeded' ||
      code === 'auth/too-many-requests' ||
      rawMsg.includes('quota-exceeded')
    ) {
      friendly =
        'Cota diária de envio de e-mails do Firebase atingida. Use "Copiar link" ou "Enviar por e-mail".';
    } else if (code && !friendly.includes(code)) {
      friendly = `[${code}] ${friendly}`;
    }
    return {
      sent: false,
      sentAt: null,
      error: friendly.slice(0, 290),
    };
  }
}

export async function deleteTenantCascadeInFirestore(tenantId: string): Promise<void> {
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}`;
  try {
    for (const subcol of TENANT_SUBCOLLECTIONS) {
      const snap = await getDocs(collection(db, 'tenants', cleanTenantId, subcol));
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'tenants', cleanTenantId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function purgeAllTenantsInFirestore(uid: string): Promise<void> {
  try {
    const tQ = query(collection(db, 'tenants'));
    const snap = await getDocs(tQ);
    for (const d of snap.docs) {
      await deleteTenantCascadeInFirestore(d.id);
    }
    await saveActiveTenantPreference(uid, null);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'tenants');
  }
}

export interface TenantSnapshotCallbacks {
  onTenants: (tenants: Tenant[], ownerMap: Record<string, { ownerUid: string; memberUids: string[] }>) => void;
  onProfiles: (profiles: User[]) => void;
  onInvites: (invites: TenantInviteRecord[]) => void;
  onTeams: (teams: Team[]) => void;
  onProjects: (projects: Project[]) => void;
  onLists: (lists: TaskList[]) => void;
  onItems: (items: WorkItem[]) => void;
  onTemplates: (templates: ListTemplate[]) => void;
  onPlannings: (plannings: Record<string, ProjectPlanning>) => void;
  onGovernances: (governances: Record<string, ProjectScheduleGovernance>) => void;
  onActivities: (activities: ActivityEntry[]) => void;
  onDigestConfigs?: (configs: Record<string, DailyDigestConfig>) => void;
  onDigestLogs?: (logs: DailyDigestDispatchLog[]) => void;
  onPersonalDemands?: (demands: PersonalDemand[]) => void;
  onNotifications?: (notifications: UserNotification[]) => void;
}

export function subscribeTenantsForUser(
  uid: string,
  onTenants: TenantSnapshotCallbacks['onTenants'],
  isSuperAdmin = false
): Unsubscribe {
  const q = isSuperAdmin
    ? query(collection(db, 'tenants'))
    : query(collection(db, 'tenants'), where('memberUids', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: Tenant[] = [];
      const ownerMap: Record<string, { ownerUid: string; memberUids: string[] }> = {};
      for (const d of snap.docs) {
        const raw = d.data();
        list.push({
          id: raw.id ?? d.id,
          name: String(raw.name ?? ''),
          slug: String(raw.slug ?? ''),
          expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
          maxOperationUsers: Number(raw.maxOperationUsers ?? 1),
          maxViewerUsers: Number(raw.maxViewerUsers ?? 0),
          manuallyDisabled: Boolean(raw.manuallyDisabled),
          effortConfig:
            raw.effortConfig && typeof raw.effortConfig === 'object'
              ? sanitizeEffortConfigForFirestore(
                  raw.effortConfig as Partial<NonNullable<Tenant['effortConfig']>>
                )
              : undefined,
          createdAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : '2026-11-26',
        });
        const resolvedMeta = {
          ownerUid: String(raw.ownerUid ?? uid),
          memberUids: Array.isArray(raw.memberUids) ? (raw.memberUids as string[]) : [uid],
        };
        ownerMap[d.id] = resolvedMeta;
        cacheTenantAccess(d.id, resolvedMeta.ownerUid, resolvedMeta.memberUids);
      }
      onTenants(list, ownerMap);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'tenants')
  );
}

export interface TenantMemberRoleInfo {
  role: Role;
  status: string;
  inviteId?: string | null;
  profileId?: string | null;
}

export function subscribeAllTenantRosters(
  tenantIds: string[],
  uid: string,
  userEmail: string,
  onRosters: (
    profiles: User[],
    invites: TenantInviteRecord[],
    memberRolesByTenant: Record<string, TenantMemberRoleInfo>,
    ready: boolean
  ) => void,
  isSuperAdmin = false
): Unsubscribe {
  if (tenantIds.length === 0) {
    onRosters([], [], {}, true);
    return () => {};
  }

  const cleanEmail = userEmail.trim().toLowerCase();
  const profilesByTenant: Record<string, User[]> = {};
  const adminInvitesByTenant: Record<string, TenantInviteRecord[]> = {};
  const ownInvitesByTenant: Record<string, TenantInviteRecord[]> = {};
  const managedInvitesByTenant: Record<string, TenantInviteRecord[]> = {};
  const memberRolesByTenant: Record<string, TenantMemberRoleInfo> = {};
  const readyMap: Record<string, boolean> = {};
  const unsubs: Unsubscribe[] = [];

  const requiredKeys = tenantIds.flatMap((tid) =>
    isSuperAdmin
      ? [`${tid}:profiles`, `${tid}:adminInvites`]
      : [`${tid}:profiles`, `${tid}:ownInvites`, `${tid}:member`]
  );

  const emit = () => {
    const mergedInvites: TenantInviteRecord[] = [];
    for (const tid of tenantIds) {
      if (isSuperAdmin) {
        mergedInvites.push(...(adminInvitesByTenant[tid] ?? []));
      } else {
        const byId = new Map<string, TenantInviteRecord>();
        for (const inv of managedInvitesByTenant[tid] ?? []) {
          byId.set(inv.id, inv);
        }
        for (const inv of ownInvitesByTenant[tid] ?? []) {
          byId.set(inv.id, inv);
        }
        mergedInvites.push(...byId.values());
      }
    }
    const ready = requiredKeys.every((k) => readyMap[k] === true);
    onRosters(
      Object.values(profilesByTenant).flat(),
      mergedInvites,
      { ...memberRolesByTenant },
      ready
    );
  };

  for (const tenantId of tenantIds) {
    const pPath = `tenants/${tenantId}/profiles`;
    const pQ = isSuperAdmin
      ? query(collection(db, 'tenants', tenantId, 'profiles'))
      : query(
          collection(db, 'tenants', tenantId, 'profiles'),
          where('memberUids', 'array-contains', uid)
        );
    unsubs.push(
      onSnapshot(
        pQ,
        (snap) => {
          profilesByTenant[tenantId] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: String(data.id),
              uid: typeof data.uid === 'string' ? data.uid : null,
              tenantId: String(data.tenantId),
              name: String(data.name),
              initials: String(data.initials),
              role: data.role as Role,
              title: String(data.title ?? ''),
              email: '',
              status:
                data.status === 'inativo'
                  ? 'inativo'
                  : data.status === 'convidado'
                    ? 'convidado'
                    : 'ativo',
              invitedAt: typeof data.invitedAt === 'string' ? data.invitedAt : undefined,
            };
          });
          readyMap[`${tenantId}:profiles`] = true;
          emit();
        },
        (error) => {
          readyMap[`${tenantId}:profiles`] = true;
          emit();
          handleFirestoreError(error, OperationType.LIST, pPath);
        }
      )
    );

    const iPath = `tenants/${tenantId}/invites`;
    if (isSuperAdmin) {
      const iQ = query(collection(db, 'tenants', tenantId, 'invites'));
      unsubs.push(
        onSnapshot(
          iQ,
          (snap) => {
            adminInvitesByTenant[tenantId] = snap.docs.map((d) => ({
              ...(d.data() as TenantInviteRecord),
              id: String((d.data() as Record<string, unknown>).id || d.id),
            }));
            readyMap[`${tenantId}:adminInvites`] = true;
            emit();
          },
          (error) => {
            readyMap[`${tenantId}:adminInvites`] = true;
            emit();
            const msg = error instanceof Error ? error.message : '';
            if (
              !msg.includes('Missing or insufficient permissions') &&
              !msg.includes('permission-denied')
            ) {
              handleFirestoreError(error, OperationType.LIST, iPath);
            }
          }
        )
      );
    } else {
      if (cleanEmail) {
        const ownInvQ = query(
          collection(db, 'tenants', tenantId, 'invites'),
          where('email', '==', cleanEmail)
        );
        unsubs.push(
          onSnapshot(
            ownInvQ,
            (snap) => {
              ownInvitesByTenant[tenantId] = snap.docs.map((d) => ({
                ...(d.data() as TenantInviteRecord),
                id: String((d.data() as Record<string, unknown>).id || d.id),
              }));
              readyMap[`${tenantId}:ownInvites`] = true;
              emit();
            },
            (error) => {
              readyMap[`${tenantId}:ownInvites`] = true;
              emit();
              const msg = error instanceof Error ? error.message : '';
              if (
                !msg.includes('Missing or insufficient permissions') &&
                !msg.includes('permission-denied')
              ) {
                handleFirestoreError(error, OperationType.LIST, iPath);
              }
            }
          )
        );
      } else {
        readyMap[`${tenantId}:ownInvites`] = true;
      }

      const managedInvQ = query(
        collection(db, 'tenants', tenantId, 'invites'),
        where('gestorUids', 'array-contains', uid)
      );
      unsubs.push(
        onSnapshot(
          managedInvQ,
          (snap) => {
            managedInvitesByTenant[tenantId] = snap.docs.map((d) => ({
              ...(d.data() as TenantInviteRecord),
              id: String((d.data() as Record<string, unknown>).id || d.id),
            }));
            emit();
          },
          (error) => {
            const msg = error instanceof Error ? error.message : '';
            if (
              !msg.includes('Missing or insufficient permissions') &&
              !msg.includes('permission-denied')
            ) {
              handleFirestoreError(error, OperationType.LIST, iPath);
            }
          }
        )
      );

      const memberDocRef = doc(db, 'tenants', tenantId, 'members', uid);
      unsubs.push(
        onSnapshot(
          memberDocRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as Record<string, unknown>;
              memberRolesByTenant[tenantId] = {
                role: data.role as Role,
                status: String(data.status ?? 'ativo'),
                inviteId: typeof data.inviteId === 'string' ? data.inviteId : null,
                profileId: typeof data.profileId === 'string' ? data.profileId : null,
              };
            } else {
              delete memberRolesByTenant[tenantId];
            }
            readyMap[`${tenantId}:member`] = true;
            emit();
          },
          (error) => {
            readyMap[`${tenantId}:member`] = true;
            emit();
            const msg = error instanceof Error ? error.message : '';
            if (
              !msg.includes('Missing or insufficient permissions') &&
              !msg.includes('permission-denied')
            ) {
              handleFirestoreError(error, OperationType.GET, `tenants/${tenantId}/members/${uid}`);
            }
          }
        )
      );
    }
  }

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeTenantWorkspace(
  tenantId: string,
  uid: string,
  callbacks: Omit<TenantSnapshotCallbacks, 'onTenants'>,
  isSuperAdmin = false
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  let disposed = false;

  const sub = (
    subCol: string,
    handler: (docs: { id: string; data: Record<string, unknown> }[]) => void
  ) => {
    const path = `tenants/${tenantId}/${subCol}`;
    const q = isSuperAdmin
      ? query(collection(db, 'tenants', tenantId, subCol))
      : query(
          collection(db, 'tenants', tenantId, subCol),
          where('memberUids', 'array-contains', uid)
        );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          if (disposed) return;
          handler(snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })));
        },
        (error) => {
          if (disposed) return;
          handleFirestoreError(error, OperationType.LIST, path);
        }
      )
    );
  };

  sub('profiles', (docs) => {
    callbacks.onProfiles(
      docs.map(({ data }) => ({
        id: String(data.id),
        uid: typeof data.uid === 'string' ? data.uid : null,
        tenantId: String(data.tenantId),
        name: String(data.name),
        initials: String(data.initials),
        role: data.role as Role,
        title: String(data.title ?? ''),
        email: '',
        status:
          data.status === 'inativo'
            ? 'inativo'
            : data.status === 'convidado'
              ? 'convidado'
              : 'ativo',
        invitedAt: typeof data.invitedAt === 'string' ? data.invitedAt : undefined,
      }))
    );
  });

  // Invites subscription (for Gestor/Owner or matching email)
  {
    const path = `tenants/${tenantId}/invites`;
    const invQ = query(collection(db, 'tenants', tenantId, 'invites'));
    unsubs.push(
      onSnapshot(
        invQ,
        (snap) => {
          if (disposed) return;
          callbacks.onInvites(
            snap.docs.map((d) => ({
              ...(d.data() as TenantInviteRecord),
              id: String((d.data() as Record<string, unknown>).id || d.id),
            }))
          );
        },
        // Non-gestor roles may not have list permission on all invites; ignore permission-denied cleanly
        (error) => {
          if (disposed) return;
          const msg = error instanceof Error ? error.message : '';
          if (!msg.includes('Missing or insufficient permissions') && !msg.includes('permission-denied')) {
            handleFirestoreError(error, OperationType.LIST, path);
          }
        }
      )
    );
  }

  sub('teams', (docs) => {
    callbacks.onTeams(
      docs.map(({ data }) => ({
        id: String(data.id),
        tenantId: String(data.tenantId),
        name: String(data.name),
        code: String(data.code),
        color: String(data.color),
        memberIds: Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [],
      }))
    );
  });

  sub('projects', (docs) => {
    callbacks.onProjects(
      docs.map(({ data }) => {
        const mapped = mapDateDoc<Project & { createdDate?: string }>(
          data,
          'createdAt',
          'createdDate'
        );
        return {
          id: String(mapped.id),
          tenantId: String(mapped.tenantId),
          teamId: String(mapped.teamId),
          name: String(mapped.name),
          description: String(mapped.description ?? ''),
          memberIds: Array.isArray(mapped.memberIds) ? mapped.memberIds : [],
          associatedUids: Array.isArray(mapped.associatedUids)
            ? (mapped.associatedUids as string[])
            : undefined,
          responsibleOperatorIds: Array.isArray(mapped.responsibleOperatorIds)
            ? (mapped.responsibleOperatorIds as string[])
            : [],
          responsibleUids: Array.isArray(mapped.responsibleUids)
            ? (mapped.responsibleUids as string[])
            : undefined,
          createdAt: String(mapped.createdAt ?? '2026-11-26'),
        };
      })
    );
  });

  sub('lists', (docs) => {
    callbacks.onLists(
      docs.map(({ data }) => {
        const listType = resolveListTypeForPayload({
          listType: data.listType as ListType | undefined,
          versioned: typeof data.versioned === 'boolean' ? data.versioned : true,
        });
        return {
          id: String(data.id),
          tenantId: String(data.tenantId),
          projectId: String(data.projectId),
          name: String(data.name),
          description: String(data.description ?? ''),
          order: Number(data.order ?? 0),
          listType,
          versioned: listType === 'cronograma',
          archived: Boolean(data.archived),
          archivedAt: typeof data.archivedAt === 'string' && data.archivedAt ? data.archivedAt : null,
          archivedBy: typeof data.archivedBy === 'string' && data.archivedBy ? data.archivedBy : null,
        };
      })
    );
  });

  sub('items', (docs) => {
    callbacks.onItems(
      docs.map(({ data }) => {
        const rawWeight = Number(data.weight);
        const syncedDeps = sanitizeDependenciesForFirestore(
          Array.isArray(data.dependencies) ? (data.dependencies as WorkDependency[]) : undefined,
          Array.isArray(data.blockedByIds) ? (data.blockedByIds as string[]) : undefined
        );
        return {
          id: String(data.id),
          tenantId: String(data.tenantId),
          listId: String(data.listId),
          projectId: String(data.projectId),
          parentId: typeof data.parentId === 'string' ? data.parentId : null,
          itemType: data.itemType as WorkItem['itemType'],
          name: String(data.name),
          weight:
            data.itemType === 'etapa' && Number.isFinite(rawWeight) && rawWeight > 0
              ? rawWeight
              : undefined,
          startDate: sanitizeOptionalIsoDate(typeof data.startDate === 'string' ? data.startDate : null),
          dueDate: sanitizeOptionalIsoDate(typeof data.dueDate === 'string' ? data.dueDate : null),
          completedDate: sanitizeOptionalIsoDate(
            typeof data.completedDate === 'string' ? data.completedDate : null
          ),
          assigneeId: typeof data.assigneeId === 'string' ? data.assigneeId : null,
          description: String(data.description ?? ''),
          checklist: Array.isArray(data.checklist) ? (data.checklist as WorkItem['checklist']) : [],
          breakdownEnabled: Boolean(data.breakdownEnabled),
          breakdownItems: Array.isArray(data.breakdownItems)
            ? sanitizeBreakdownItemsForFirestore(data.breakdownItems as BreakdownItem[])
            : [],
          priority: data.priority as WorkItem['priority'],
          status: data.status as WorkItem['status'],
          completed: Boolean(data.completed),
          attachments: Array.isArray(data.attachments)
            ? (data.attachments as WorkItem['attachments'])
            : [],
          timeLogs: Array.isArray(data.timeLogs)
            ? (data.timeLogs as WorkItem['timeLogs'])
            : [],
          history: Array.isArray(data.history) ? (data.history as WorkItem['history']) : [],
          comments: Array.isArray(data.comments)
            ? sanitizeCommentsForFirestore(data.comments as WorkItemComment[])
            : [],
          impediments: Array.isArray(data.impediments)
            ? sanitizeImpedimentsForFirestore(data.impediments as WorkItemImpediment[])
            : [],
          order: Number(data.order ?? 0),
          effortSize: sanitizeEffortSizeForFirestore(data.effortSize as WorkItem['effortSize']),
          estimatedHours: sanitizeEstimatedHoursForFirestore(
            typeof data.estimatedHours === 'number' ? data.estimatedHours : null
          ),
          blockedByIds: syncedDeps.blockedByIds,
          dependencies: syncedDeps.dependencies,
          recurrence:
            data.recurrence && typeof data.recurrence === 'object'
              ? sanitizeRecurrenceForFirestore(data.recurrence as WorkItemRecurrence)
              : null,
          mentionedProfileIds: Array.isArray(data.mentionedProfileIds)
            ? (data.mentionedProfileIds as string[])
            : [],
          mentionedUids: Array.isArray(data.mentionedUids)
            ? (data.mentionedUids as string[])
            : [],
        };
      })
    );
  });

  sub('templates', (docs) => {
    callbacks.onTemplates(
      docs.map(({ data }) => {
        const mapped = mapDateDoc<ListTemplate & { updatedDate?: string }>(
          data,
          'updatedAt',
          'updatedDate'
        );
        return {
          id: String(mapped.id),
          tenantId: String(mapped.tenantId),
          name: String(mapped.name),
          category: String(mapped.category ?? ''),
          description: String(mapped.description ?? ''),
          updatedAt: String(mapped.updatedAt ?? '2026-11-26'),
          createdBy: String(mapped.createdBy ?? ''),
          items: Array.isArray(mapped.items) ? mapped.items : [],
        };
      })
    );
  });

  sub('plannings', (docs) => {
    const map: Record<string, ProjectPlanning> = {};
    for (const { data } of docs) {
      const pid = String(data.projectId);
      map[pid] = {
        projectId: pid,
        escopoDeclaracao: String(data.escopoDeclaracao ?? ''),
        escopoEntregaveis: Array.isArray(data.escopoEntregaveis)
          ? (data.escopoEntregaveis as ProjectPlanning['escopoEntregaveis'])
          : [],
        escopoExclusoes: Array.isArray(data.escopoExclusoes)
          ? (data.escopoExclusoes as ProjectPlanning['escopoExclusoes'])
          : [],
        pessoas: Array.isArray(data.pessoas)
          ? (data.pessoas as ProjectPlanning['pessoas'])
          : [],
        premissas: Array.isArray(data.premissas)
          ? (data.premissas as ProjectPlanning['premissas'])
          : [],
        restricoes: Array.isArray(data.restricoes)
          ? (data.restricoes as ProjectPlanning['restricoes'])
          : [],
        riscos: Array.isArray(data.riscos)
          ? (data.riscos as ProjectPlanning['riscos'])
          : [],
        comunicacao: Array.isArray(data.comunicacao)
          ? (data.comunicacao as ProjectPlanning['comunicacao'])
          : [],
        qualidade: Array.isArray(data.qualidade)
          ? (data.qualidade as ProjectPlanning['qualidade'])
          : [],
        relatorios: Array.isArray(data.relatorios)
          ? (data.relatorios as ProjectPlanning['relatorios'])
          : [],
        reportReminderEnabled: Boolean(data.reportReminderEnabled),
        reportReminderDay:
          typeof data.reportReminderDay === 'number' ? data.reportReminderDay : 30,
        reportLastSentMonth:
          typeof data.reportLastSentMonth === 'string' ? data.reportLastSentMonth : null,
        reportLastSentAt:
          typeof data.reportLastSentAt === 'string' ? data.reportLastSentAt : null,
        reportLastSentBy:
          typeof data.reportLastSentBy === 'string' ? data.reportLastSentBy : null,
      };
    }
    callbacks.onPlannings(map);
  });

  sub('governances', (docs) => {
    const map: Record<string, ProjectScheduleGovernance> = {};
    for (const { data } of docs) {
      const pid = String(data.projectId);
      map[pid] = {
        projectId: pid,
        status: data.status as ProjectScheduleGovernance['status'],
        version: Number(data.version ?? 0),
        publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : null,
        publishedBy: typeof data.publishedBy === 'string' ? data.publishedBy : null,
        revisions: Array.isArray(data.revisions)
          ? (data.revisions as ProjectScheduleGovernance['revisions'])
          : [],
      };
    }
    callbacks.onGovernances(map);
  });

  sub('activities', (docs) => {
    const list: ActivityEntry[] = docs.map(({ data }) => ({
      id: String(data.id),
      tenantId: String(data.tenantId),
      timestamp: String(data.timestamp),
      actorId: String(data.actorId),
      actorName: String(data.actorName),
      action: String(data.action),
      detail: String(data.detail),
      projectId: typeof data.projectId === 'string' ? data.projectId : undefined,
      itemId: typeof data.itemId === 'string' ? data.itemId : undefined,
    }));
    list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    callbacks.onActivities(list);
  });

  sub('digestConfigs', (docs) => {
    if (!callbacks.onDigestConfigs) return;
    const map: Record<string, DailyDigestConfig> = {};
    for (const { data } of docs) {
      const profileId = String(data.profileId ?? data.id);
      map[profileId] = {
        id: String(data.id ?? profileId),
        tenantId: String(data.tenantId ?? tenantId),
        profileId,
        recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : null,
        recipientName: String(data.recipientName ?? 'Usuário'),
        enabled: Boolean(data.enabled),
        sendTime: typeof data.sendTime === 'string' ? data.sendTime : '08:00',
        timezone: typeof data.timezone === 'string' ? data.timezone : 'America/Sao_Paulo',
        includeCompleted: Boolean(data.includeCompleted),
        includeNoDueDate: data.includeNoDueDate !== false,
        lastSentDate: typeof data.lastSentDate === 'string' ? data.lastSentDate : null,
        lastSentAt: typeof data.lastSentAt === 'string' ? data.lastSentAt : null,
        lastStatus: (data.lastStatus as DailyDigestConfig['lastStatus']) ?? 'pendente',
        lastError: typeof data.lastError === 'string' ? data.lastError : null,
        lastTaskCount: Number(data.lastTaskCount ?? 0),
      };
    }
    callbacks.onDigestConfigs(map);
  });

  sub('digestLogs', (docs) => {
    if (!callbacks.onDigestLogs) return;
    const list: DailyDigestDispatchLog[] = docs.map(({ data }) => ({
      id: String(data.id),
      tenantId: String(data.tenantId ?? tenantId),
      profileId: String(data.profileId),
      recipientName: String(data.recipientName ?? 'Usuário'),
      triggerMode: data.triggerMode === 'automatico' ? 'automatico' : 'manual',
      reportDate: String(data.reportDate ?? ''),
      taskCount: Number(data.taskCount ?? 0),
      status: (data.status as DailyDigestDispatchLog['status']) ?? 'falha',
      error: typeof data.error === 'string' ? data.error : null,
      sentAt: String(data.sentAt ?? ''),
    }));
    list.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    callbacks.onDigestLogs(list);
  });

  if (callbacks.onPersonalDemands) {
    const parsePersonalDemandDoc = (data: Record<string, unknown>): PersonalDemand => ({
      id: String(data.id),
      tenantId: String(data.tenantId ?? tenantId),
      ownerProfileId: String(data.ownerProfileId),
      ownerUid: String(data.ownerUid),
      ownerName: String(data.ownerName ?? 'Colaborador'),
      title: String(data.title ?? ''),
      completed: Boolean(data.completed),
      completedDate: sanitizeOptionalIsoDate(
        typeof data.completedDate === 'string' ? data.completedDate : null
      ),
      order: Number(data.order ?? 0),
      createdAt: String(data.createdDate ?? '2026-12-01'),
    });

    if (isSuperAdmin) {
      const pdQ = query(collection(db, 'tenants', tenantId, 'personalDemands'));
      unsubs.push(
        onSnapshot(
          pdQ,
          (snap) => {
            if (disposed) return;
            const list = snap.docs
              .map((d) => parsePersonalDemandDoc(d.data() as Record<string, unknown>))
              .sort((a, b) => a.order - b.order);
            callbacks.onPersonalDemands?.(list);
          },
          (error) => {
            if (disposed) return;
            handleFirestoreError(error, OperationType.LIST, `tenants/${tenantId}/personalDemands`);
          }
        )
      );
    } else {
      let ownDemands: PersonalDemand[] = [];
      let managedDemands: PersonalDemand[] = [];
      const emitMerged = () => {
        if (disposed) return;
        const map = new Map<string, PersonalDemand>();
        for (const d of managedDemands) map.set(d.id, d);
        for (const d of ownDemands) map.set(d.id, d);
        const merged = Array.from(map.values()).sort((a, b) => a.order - b.order);
        callbacks.onPersonalDemands?.(merged);
      };
      const ownPdQ = query(
        collection(db, 'tenants', tenantId, 'personalDemands'),
        where('ownerUid', '==', uid)
      );
      const managedPdQ = query(
        collection(db, 'tenants', tenantId, 'personalDemands'),
        where('gestorUids', 'array-contains', uid)
      );
      unsubs.push(
        onSnapshot(
          ownPdQ,
          (snap) => {
            ownDemands = snap.docs.map((d) => parsePersonalDemandDoc(d.data() as Record<string, unknown>));
            emitMerged();
          },
          (error) => {
            if (disposed) return;
            const msg = error instanceof Error ? error.message : '';
            if (
              !msg.includes('Missing or insufficient permissions') &&
              !msg.includes('permission-denied')
            ) {
              handleFirestoreError(error, OperationType.LIST, `tenants/${tenantId}/personalDemands`);
            }
          }
        ),
        onSnapshot(
          managedPdQ,
          (snap) => {
            managedDemands = snap.docs.map((d) =>
              parsePersonalDemandDoc(d.data() as Record<string, unknown>)
            );
            emitMerged();
          },
          () => {
            // Collaborators without gestor role receive zero managed docs or permission fallback cleanly
          }
        )
      );
    }
  }

  if (callbacks.onNotifications) {
    const parseNotificationDoc = (data: Record<string, unknown>): UserNotification => ({
      id: String(data.id),
      tenantId: String(data.tenantId ?? tenantId),
      recipientProfileId: String(data.recipientProfileId ?? ''),
      recipientUid: typeof data.recipientUid === 'string' ? data.recipientUid : null,
      type: data.type === 'mention' ? 'mention' : 'assignment',
      title: String(data.title ?? ''),
      message: String(data.message ?? ''),
      projectId: String(data.projectId ?? ''),
      projectName: String(data.projectName ?? 'Projeto'),
      listId: typeof data.listId === 'string' ? data.listId : null,
      itemId: String(data.itemId ?? ''),
      itemName: String(data.itemName ?? 'Atividade'),
      actorProfileId: String(data.actorProfileId ?? ''),
      actorUid: typeof data.actorUid === 'string' ? data.actorUid : null,
      actorName: String(data.actorName ?? 'Colaborador'),
      contextSnippet: typeof data.contextSnippet === 'string' ? data.contextSnippet : null,
      read: Boolean(data.read),
      createdAt: String(data.createdDate ?? ''),
      createdAtMs: Number(data.createdAtMs ?? 0),
    });

    const notifQ = isSuperAdmin
      ? query(collection(db, 'tenants', tenantId, 'notifications'), limit(300))
      : query(
          collection(db, 'tenants', tenantId, 'notifications'),
          where('recipientUid', '==', uid),
          limit(150)
        );
    unsubs.push(
      onSnapshot(
        notifQ,
        (snap) => {
          if (disposed) return;
          const list = snap.docs
            .map((d) => parseNotificationDoc(d.data() as Record<string, unknown>))
            .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
          callbacks.onNotifications?.(list);
        },
        (error) => {
          if (disposed) return;
          const msg = error instanceof Error ? error.message : '';
          if (
            !msg.includes('Missing or insufficient permissions') &&
            !msg.includes('permission-denied')
          ) {
            handleFirestoreError(error, OperationType.LIST, `tenants/${tenantId}/notifications`);
          }
        }
      )
    );
  }

  return () => {
    disposed = true;
    for (const u of unsubs) u();
  };
}

// =========================================================================
// Firestore Persistence Writers
// =========================================================================

export async function createTenantInFirestore(
  tenant: Tenant,
  gestorUser: User,
  ownerUid: string
): Promise<EmailInviteDispatchResult> {
  const { ownerUid: resolvedOwnerUid, memberUids } = resolveDocumentAccessUids({
    ownerUid,
    creatorUid: auth.currentUser?.uid ?? ownerUid,
    memberUids: [ownerUid],
  });
  const tenantId = sanitizeId(tenant.id);
  const invId = makeInviteDocId(gestorUser.email);
  cacheTenantAccess(tenantId, resolvedOwnerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', tenantId), {
      ...serializeTenant(tenant, resolvedOwnerUid, memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenantId, 'members', resolvedOwnerUid), {
      uid: resolvedOwnerUid,
      tenantId,
      role: 'gestor',
      status: 'ativo',
      ownerUid: resolvedOwnerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'profiles', sanitizeId(gestorUser.id)), {
      ...serializeTenantProfile(gestorUser, tenantId, resolvedOwnerUid, memberUids, null),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'invites', invId), {
      id: invId,
      tenantId,
      profileId: sanitizeId(gestorUser.id),
      email: gestorUser.email.trim().toLowerCase(),
      name: gestorUser.name.trim().slice(0, 120),
      role: 'gestor',
      title: gestorUser.title.slice(0, 120),
      status: 'pendente',
      acceptedUid: null,
      emailDeliveryStatus: 'pendente',
      emailSentAt: null,
      emailDeliveryError: null,
      gestorUids: memberUids,
      ownerUid: resolvedOwnerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const dispatch = await dispatchInviteEmail(gestorUser.email, tenantId, tenant.name);
    await updateDoc(doc(db, 'tenants', tenantId, 'invites', invId), {
      emailDeliveryStatus: dispatch.sent ? 'enviado' : 'falha',
      emailSentAt: dispatch.sentAt,
      emailDeliveryError: dispatch.error,
      updatedAt: serverTimestamp(),
    });
    return dispatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
  }
}

export async function updateTenantRulesInFirestore(
  tenantId: string,
  patch: Partial<
    Pick<
      Tenant,
      'name' | 'slug' | 'expiresAt' | 'maxOperationUsers' | 'maxViewerUsers' | 'manuallyDisabled'
    >
  >
) {
  const path = `tenants/${tenantId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 120);
    if (patch.slug !== undefined) clean.slug = patch.slug.trim().toLowerCase().slice(0, 120);
    if (patch.expiresAt !== undefined) clean.expiresAt = patch.expiresAt;
    if (patch.maxOperationUsers !== undefined)
      clean.maxOperationUsers = Math.min(1000, Math.max(1, Math.floor(patch.maxOperationUsers)));
    if (patch.maxViewerUsers !== undefined)
      clean.maxViewerUsers = Math.min(1000, Math.max(0, Math.floor(patch.maxViewerUsers)));
    if (patch.manuallyDisabled !== undefined) clean.manuallyDisabled = patch.manuallyDisabled;
    await updateDoc(doc(db, 'tenants', tenantId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTenantEffortConfigInFirestore(
  tenantId: string,
  effortConfig: NonNullable<Tenant['effortConfig']>
) {
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}`;
  try {
    await updateDoc(doc(db, 'tenants', cleanTenantId), {
      effortConfig: sanitizeEffortConfigForFirestore(effortConfig),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createProfileAndInviteInFirestore(
  tenantId: string,
  user: User,
  ownerUid: string,
  memberUids: string[],
  actorUid?: string,
  tenantName?: string,
  extraGestorUids?: string[]
): Promise<EmailInviteDispatchResult> {
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/profiles/${user.id}`;
  const invId = makeInviteDocId(user.email);
  const invRef = doc(db, 'tenants', cleanTenantId, 'invites', invId);
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids, actorUid);
  const gestorUids = sanitizeMemberUids([
    access.ownerUid,
    ...(actorUid ? [actorUid] : []),
    ...(auth.currentUser?.uid ? [auth.currentUser.uid] : []),
    ...(extraGestorUids ?? []),
  ]);
  try {
    const existingInv = await getDoc(invRef);
    if (existingInv.exists()) {
      await deleteDoc(invRef);
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', cleanTenantId, 'profiles', sanitizeId(user.id)), {
      ...serializeTenantProfile(
        user,
        cleanTenantId,
        access.ownerUid,
        access.memberUids,
        null
      ),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(invRef, {
      id: invId,
      tenantId: cleanTenantId,
      profileId: sanitizeId(user.id),
      email: user.email.trim().toLowerCase(),
      name: user.name.trim().slice(0, 120),
      role: user.role === 'superadmin' ? 'gestor' : user.role,
      title: user.title.slice(0, 120),
      status: 'pendente',
      acceptedUid: null,
      emailDeliveryStatus: 'pendente',
      emailSentAt: null,
      emailDeliveryError: null,
      gestorUids,
      ownerUid: access.ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    let resolvedTenantName = tenantName?.trim();
    if (!resolvedTenantName) {
      const tenantSnap = await safeInspectDoc(doc(db, 'tenants', cleanTenantId));
      if (tenantSnap.exists && typeof tenantSnap.data?.name === 'string') {
        resolvedTenantName = tenantSnap.data.name.trim();
      }
    }

    const dispatch = await dispatchInviteEmail(user.email, cleanTenantId, resolvedTenantName);
    await updateDoc(invRef, {
      emailDeliveryStatus: dispatch.sent ? 'enviado' : 'falha',
      emailSentAt: dispatch.sentAt,
      emailDeliveryError: dispatch.error,
      updatedAt: serverTimestamp(),
    });
    return dispatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resendInviteEmailInFirestore(
  tenantId: string,
  inviteId: string,
  email: string,
  actorUid?: string,
  tenantName?: string
): Promise<EmailInviteDispatchResult> {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanInviteId = sanitizeId(inviteId);
  const path = `tenants/${cleanTenantId}/invites/${cleanInviteId}`;
  try {
    let resolvedTenantName = tenantName?.trim();
    if (!resolvedTenantName) {
      const tenantSnap = await safeInspectDoc(doc(db, 'tenants', cleanTenantId));
      if (tenantSnap.exists && typeof tenantSnap.data?.name === 'string') {
        resolvedTenantName = tenantSnap.data.name.trim();
      }
    }

    const dispatch = await dispatchInviteEmail(email, cleanTenantId, resolvedTenantName);
    const patch: Record<string, unknown> = {
      emailDeliveryStatus: dispatch.sent ? 'enviado' : 'falha',
      emailSentAt: dispatch.sentAt,
      emailDeliveryError: dispatch.error,
      updatedAt: serverTimestamp(),
    };
    if (actorUid) {
      patch.gestorUids = arrayUnion(sanitizeId(actorUid));
    }
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'invites', cleanInviteId), patch);
    return dispatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function resolveTargetUserDocs(params: {
  cleanTenantId: string;
  cleanProfileId: string;
  boundUid?: string | null;
  inviteId?: string | null;
  actorUid?: string;
  isSuperAdmin?: boolean;
}) {
  const { cleanTenantId, cleanProfileId, boundUid, inviteId, actorUid, isSuperAdmin } = params;
  const profRef = doc(db, 'tenants', cleanTenantId, 'profiles', cleanProfileId);
  const profSnap = await getDoc(profRef);
  const profData = profSnap.exists() ? (profSnap.data() as Record<string, unknown>) : null;

  let invRef: ReturnType<typeof doc> | null = null;
  let invData: TenantInviteRecord | null = null;

  if (inviteId) {
    const candidateRef = doc(db, 'tenants', cleanTenantId, 'invites', sanitizeId(inviteId));
    const candidateSnap = await getDoc(candidateRef);
    if (candidateSnap.exists()) {
      invRef = candidateRef;
      invData = candidateSnap.data() as TenantInviteRecord;
    }
  }

  if (!invRef) {
    const invQ =
      isSuperAdmin || !actorUid
        ? query(collection(db, 'tenants', cleanTenantId, 'invites'))
        : query(
            collection(db, 'tenants', cleanTenantId, 'invites'),
            where('gestorUids', 'array-contains', actorUid)
          );
    try {
      const invSnap = await getDocs(invQ);
      const matched = invSnap.docs.find((d) => {
        const dData = d.data() as Record<string, unknown>;
        return String(dData.profileId ?? '') === cleanProfileId;
      });
      if (matched) {
        invRef = matched.ref;
        invData = matched.data() as TenantInviteRecord;
      }
    } catch {
      // Fallback safely if gestorUids didn't match; inviteId passed by caller covers direct lookup
    }
  }

  const rawUid =
    (typeof boundUid === 'string' && boundUid.trim()) ||
    (profData && typeof profData.uid === 'string' && profData.uid.trim()) ||
    (invData && typeof invData.acceptedUid === 'string' && invData.acceptedUid.trim()) ||
    '';

  const resolvedUid = rawUid ? sanitizeId(rawUid) : null;
  let memberRef: ReturnType<typeof doc> | null = null;
  let memberData: Record<string, unknown> | null = null;
  if (resolvedUid) {
    const candidateMemberRef = doc(db, 'tenants', cleanTenantId, 'members', resolvedUid);
    const memberSnap = await getDoc(candidateMemberRef);
    if (memberSnap.exists()) {
      memberRef = candidateMemberRef;
      memberData = memberSnap.data() as Record<string, unknown>;
    }
  }

  // Direct getDoc on invite via memberData.inviteId (succeeds for any Gestor even if invite predates gestorUids)
  if (!invRef && memberData && typeof memberData.inviteId === 'string' && memberData.inviteId.trim()) {
    const directInvRef = doc(db, 'tenants', cleanTenantId, 'invites', sanitizeId(memberData.inviteId));
    const directInvSnap = await safeInspectDoc(directInvRef);
    if (directInvSnap.readable && directInvSnap.exists && directInvSnap.data) {
      invRef = directInvRef;
      invData = directInvSnap.data as unknown as TenantInviteRecord;
    }
  }

  return { profRef, profSnap, profData, invRef, invData, resolvedUid, memberRef, memberData };
}

export async function updateTenantUserStatusInFirestore(params: {
  tenantId: string;
  profileId: string;
  nextActive: boolean;
  boundUid?: string | null;
  inviteId?: string | null;
  actorUid?: string;
  isSuperAdmin?: boolean;
}): Promise<void> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanProfileId = sanitizeId(params.profileId);
  const path = `tenants/${cleanTenantId}/profiles/${cleanProfileId}`;
  try {
    const { profRef, profSnap, invRef, resolvedUid, memberRef } = await resolveTargetUserDocs({
      cleanTenantId,
      cleanProfileId,
      boundUid: params.boundUid,
      inviteId: params.inviteId,
      actorUid: params.actorUid,
      isSuperAdmin: params.isSuperAdmin,
    });

    const batch = writeBatch(db);
    let ops = 0;

    if (!params.nextActive) {
      if (profSnap.exists()) {
        batch.update(profRef, {
          status: 'inativo',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
      if (invRef) {
        batch.update(invRef, {
          status: 'inativo',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
      if (memberRef) {
        batch.update(memberRef, {
          status: 'suspenso',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
    } else {
      const hasBoundIdentity = Boolean(resolvedUid);
      if (profSnap.exists()) {
        batch.update(profRef, {
          status: hasBoundIdentity ? 'ativo' : 'convidado',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
      if (invRef) {
        batch.update(invRef, {
          status: hasBoundIdentity ? 'aceito' : 'pendente',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
      if (memberRef) {
        batch.update(memberRef, {
          status: 'ativo',
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTenantUserRoleInFirestore(params: {
  tenantId: string;
  profileId: string;
  nextRole: Exclude<Role, 'superadmin'>;
  boundUid?: string | null;
  inviteId?: string | null;
  actorUid?: string;
  isSuperAdmin?: boolean;
  extraGestorUids?: string[];
}): Promise<void> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanProfileId = sanitizeId(params.profileId);
  const path = `tenants/${cleanTenantId}/profiles/${cleanProfileId}`;
  try {
    const { profRef, profSnap, profData, invRef, invData, resolvedUid, memberRef } =
      await resolveTargetUserDocs({
        cleanTenantId,
        cleanProfileId,
        boundUid: params.boundUid,
        inviteId: params.inviteId,
        actorUid: params.actorUid,
        isSuperAdmin: params.isSuperAdmin,
      });

    const batch = writeBatch(db);
    let ops = 0;

    if (profSnap.exists()) {
      const profPatch: Record<string, unknown> = {
        role: params.nextRole,
        updatedAt: serverTimestamp(),
      };
      if (
        resolvedUid &&
        profData?.status !== 'inativo' &&
        (profData?.uid !== resolvedUid || profData?.status !== 'ativo')
      ) {
        profPatch.uid = resolvedUid;
        profPatch.status = 'ativo';
      }
      batch.update(profRef, profPatch);
      ops++;
    }
    if (invRef) {
      const invPatch: Record<string, unknown> = {
        role: params.nextRole,
        updatedAt: serverTimestamp(),
      };
      if (params.actorUid) {
        invPatch.gestorUids = arrayUnion(sanitizeId(params.actorUid));
      }
      batch.update(invRef, invPatch);
      ops++;
    }
    if (memberRef) {
      const derivedInviteId = params.inviteId ?? invData?.id ?? null;
      batch.update(memberRef, {
        role: params.nextRole,
        profileId: cleanProfileId,
        ...(derivedInviteId ? { inviteId: sanitizeId(derivedInviteId) } : {}),
        updatedAt: serverTimestamp(),
      });
      ops++;
    } else if (resolvedUid) {
      const derivedInviteId = params.inviteId ?? invData?.id ?? null;
      const memberOwnerUid = sanitizeId(
        invData?.ownerUid ||
          (typeof profData?.ownerUid === 'string' ? profData.ownerUid : '') ||
          params.actorUid ||
          resolvedUid,
        resolvedUid
      );
      batch.set(doc(db, 'tenants', cleanTenantId, 'members', resolvedUid), {
        uid: resolvedUid,
        tenantId: cleanTenantId,
        role: params.nextRole,
        status: profData?.status === 'inativo' ? 'suspenso' : 'ativo',
        ownerUid: memberOwnerUid,
        profileId: cleanProfileId,
        ...(derivedInviteId ? { inviteId: sanitizeId(derivedInviteId) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      ops++;
    }

    if (ops > 0) {
      await batch.commit();
    }

    const gestorUidsToEnsure = sanitizeMemberUids([
      ...(params.nextRole === 'gestor' && resolvedUid ? [resolvedUid] : []),
      ...(params.extraGestorUids ?? []),
    ]);

    if (gestorUidsToEnsure.length > 0) {
      try {
        const allInvQ =
          params.isSuperAdmin || !params.actorUid
            ? query(collection(db, 'tenants', cleanTenantId, 'invites'))
            : query(
                collection(db, 'tenants', cleanTenantId, 'invites'),
                where('gestorUids', 'array-contains', params.actorUid)
              );
        const allInvSnap = await getDocs(allInvQ);
        if (!allInvSnap.empty) {
          let invBatch = writeBatch(db);
          let invOps = 0;
          for (const d of allInvSnap.docs) {
            const currentGestors = Array.isArray(d.data().gestorUids)
              ? (d.data().gestorUids as string[])
              : [];
            if (gestorUidsToEnsure.some((g) => !currentGestors.includes(g))) {
              invBatch.update(d.ref, {
                gestorUids: sanitizeMemberUids([...currentGestors, ...gestorUidsToEnsure]),
                updatedAt: serverTimestamp(),
              });
              invOps++;
              if (invOps >= 400) {
                await invBatch.commit();
                invBatch = writeBatch(db);
                invOps = 0;
              }
            }
          }
          if (invOps > 0) {
            await invBatch.commit();
          }
        }
      } catch {
        // Ignore if actor doesn't have list rights on invites
      }

      try {
        const pdQ =
          params.isSuperAdmin || !params.actorUid
            ? query(collection(db, 'tenants', cleanTenantId, 'personalDemands'))
            : query(
                collection(db, 'tenants', cleanTenantId, 'personalDemands'),
                where('gestorUids', 'array-contains', params.actorUid)
              );
        const pdSnap = await getDocs(pdQ);
        if (!pdSnap.empty) {
          let pdBatch = writeBatch(db);
          let pdOps = 0;
          for (const d of pdSnap.docs) {
            const currentGestors = Array.isArray(d.data().gestorUids)
              ? (d.data().gestorUids as string[])
              : [];
            if (gestorUidsToEnsure.some((g) => !currentGestors.includes(g))) {
              pdBatch.update(d.ref, {
                gestorUids: sanitizeMemberUids([...currentGestors, ...gestorUidsToEnsure]),
                updatedAt: serverTimestamp(),
              });
              pdOps++;
              if (pdOps >= 400) {
                await pdBatch.commit();
                pdBatch = writeBatch(db);
                pdOps = 0;
              }
            }
          }
          if (pdOps > 0) {
            await pdBatch.commit();
          }
        }
      } catch {
        // Ignore if actor doesn't have list rights on personalDemands
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTenantUserTitleInFirestore(params: {
  tenantId: string;
  profileId: string;
  nextTitle: string;
  boundUid?: string | null;
  inviteId?: string | null;
  actorUid?: string;
  isSuperAdmin?: boolean;
}): Promise<string> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanProfileId = sanitizeId(params.profileId);
  const cleanTitle = params.nextTitle.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  if (!cleanTitle) {
    throw new Error('Informe o cargo ou função do colaborador.');
  }
  const path = `tenants/${cleanTenantId}/profiles/${cleanProfileId}`;
  try {
    const { profRef, profSnap, invRef } = await resolveTargetUserDocs({
      cleanTenantId,
      cleanProfileId,
      boundUid: params.boundUid,
      inviteId: params.inviteId,
      actorUid: params.actorUid,
      isSuperAdmin: params.isSuperAdmin,
    });

    const batch = writeBatch(db);
    let ops = 0;

    if (profSnap.exists()) {
      batch.update(profRef, {
        title: cleanTitle,
        updatedAt: serverTimestamp(),
      });
      ops++;
    }
    if (invRef) {
      batch.update(invRef, {
        title: cleanTitle,
        updatedAt: serverTimestamp(),
      });
      ops++;
    }

    if (ops > 0) {
      await batch.commit();
    }
    return cleanTitle;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return cleanTitle;
  }
}

export async function createTeamInFirestore(
  team: Team,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(team.tenantId);
  const cleanTeamId = sanitizeId(team.id);
  const path = `tenants/${cleanTenantId}/teams/${cleanTeamId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', cleanTenantId, 'teams', cleanTeamId), {
      ...serializeTeam({ ...team, tenantId: cleanTenantId }, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTeamInFirestore(
  team: Team,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(team.tenantId);
  const cleanTeamId = sanitizeId(team.id);
  const path = `tenants/${cleanTenantId}/teams/${cleanTeamId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    const serialized = serializeTeam(
      { ...team, tenantId: cleanTenantId },
      access.ownerUid,
      access.memberUids
    );
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'teams', cleanTeamId), {
      name: serialized.name,
      code: serialized.code,
      color: serialized.color,
      memberIds: serialized.memberIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createProjectWithDefaultsInFirestore(
  project: Project,
  planning: ProjectPlanning,
  governance: ProjectScheduleGovernance,
  ownerUid: string,
  memberUids: string[]
) {
  const tenantId = sanitizeId(project.tenantId);
  const projectId = sanitizeId(project.id);
  const path = `tenants/${tenantId}/projects/${projectId}`;
  const access = resolveAccessForTenantWrite(tenantId, ownerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', tenantId, 'projects', projectId), {
      ...serializeProject({ ...project, tenantId }, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenantId, 'plannings', projectId), {
      ...serializeProjectPlanning(planning, tenantId, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'tenants', tenantId, 'governances', projectId), {
      ...serializeScheduleGovernance(governance, tenantId, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectInFirestore(
  project: Project,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(project.tenantId);
  const cleanProjectId = sanitizeId(project.id);
  const path = `tenants/${cleanTenantId}/projects/${cleanProjectId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    const serialized = serializeProject(
      { ...project, tenantId: cleanTenantId },
      access.ownerUid,
      access.memberUids
    );
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'projects', cleanProjectId), {
      teamId: serialized.teamId,
      name: serialized.name,
      description: serialized.description,
      memberIds: serialized.memberIds,
      associatedUids: serialized.associatedUids,
      responsibleOperatorIds: serialized.responsibleOperatorIds,
      responsibleUids: serialized.responsibleUids,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectCascadeInFirestore(params: {
  tenantId: string;
  projectId: string;
  actorUid?: string | null;
  isSuperAdmin?: boolean;
  knownListIds?: string[];
  knownItemIds?: string[];
  knownActivityIds?: string[];
}): Promise<void> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanProjectId = sanitizeId(params.projectId);
  const path = `tenants/${cleanTenantId}/projects/${cleanProjectId}`;
  const actorUid = params.actorUid ?? auth.currentUser?.uid ?? null;
  const isSuperAdmin = Boolean(params.isSuperAdmin);

  try {
    const deleteRefsForSubcol = async (
      subcol: 'items' | 'lists' | 'activities',
      knownIds: string[]
    ) => {
      const idSet = new Set(knownIds.map((id) => sanitizeId(id)).filter(Boolean));
      if (isSuperAdmin || actorUid) {
        const q = isSuperAdmin
          ? query(collection(db, 'tenants', cleanTenantId, subcol))
          : query(
              collection(db, 'tenants', cleanTenantId, subcol),
              where('memberUids', 'array-contains', actorUid!)
            );
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          const data = d.data() as Record<string, unknown>;
          if (data.projectId === cleanProjectId) {
            idSet.add(d.id);
          }
        }
      }
      const allIds = Array.from(idSet);
      for (let i = 0; i < allIds.length; i += 400) {
        const batch = writeBatch(db);
        for (const docId of allIds.slice(i, i + 400)) {
          batch.delete(doc(db, 'tenants', cleanTenantId, subcol, docId));
        }
        await batch.commit();
      }
    };

    await deleteRefsForSubcol('items', params.knownItemIds ?? []);
    await deleteRefsForSubcol('lists', params.knownListIds ?? []);
    await deleteRefsForSubcol('activities', params.knownActivityIds ?? []);

    const rootBatch = writeBatch(db);
    rootBatch.delete(doc(db, 'tenants', cleanTenantId, 'plannings', cleanProjectId));
    rootBatch.delete(doc(db, 'tenants', cleanTenantId, 'governances', cleanProjectId));
    rootBatch.delete(doc(db, 'tenants', cleanTenantId, 'projects', cleanProjectId));
    await rootBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTaskListInFirestore(
  list: TaskList,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(list.tenantId);
  const cleanListId = sanitizeId(list.id);
  const path = `tenants/${cleanTenantId}/lists/${cleanListId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', cleanTenantId, 'lists', cleanListId), {
      ...serializeTaskList({ ...list, tenantId: cleanTenantId }, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskListInFirestore(
  list: TaskList,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(list.tenantId);
  const cleanListId = sanitizeId(list.id);
  const path = `tenants/${cleanTenantId}/lists/${cleanListId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    const serialized = serializeTaskList(
      { ...list, tenantId: cleanTenantId },
      access.ownerUid,
      access.memberUids
    );
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'lists', cleanListId), {
      name: serialized.name,
      description: serialized.description,
      order: serialized.order,
      listType: serialized.listType,
      versioned: serialized.versioned,
      archived: serialized.archived,
      archivedAt: serialized.archivedAt,
      archivedBy: serialized.archivedBy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTaskListArchivedInFirestore(params: {
  tenantId: string;
  listId: string;
  archived: boolean;
  archivedAt?: string | null;
  archivedBy?: string | null;
}) {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanListId = sanitizeId(params.listId);
  const path = `tenants/${cleanTenantId}/lists/${cleanListId}`;
  try {
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'lists', cleanListId), {
      archived: Boolean(params.archived),
      archivedAt: params.archived && params.archivedAt ? params.archivedAt.slice(0, 40) : null,
      archivedBy: params.archived && params.archivedBy ? params.archivedBy.slice(0, 120) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTaskListCascadeInFirestore(params: {
  tenantId: string;
  listId: string;
  actorUid?: string | null;
  isSuperAdmin?: boolean;
  knownItemIds?: string[];
}): Promise<void> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const cleanListId = sanitizeId(params.listId);
  const path = `tenants/${cleanTenantId}/lists/${cleanListId}`;
  const actorUid = params.actorUid ?? auth.currentUser?.uid ?? null;
  const isSuperAdmin = Boolean(params.isSuperAdmin);

  try {
    const itemIdSet = new Set(
      (params.knownItemIds ?? []).map((id) => sanitizeId(id)).filter(Boolean)
    );

    if (isSuperAdmin || actorUid) {
      const itemsQuery = isSuperAdmin
        ? query(collection(db, 'tenants', cleanTenantId, 'items'))
        : query(
            collection(db, 'tenants', cleanTenantId, 'items'),
            where('memberUids', 'array-contains', actorUid!)
          );
      const snap = await getDocs(itemsQuery);
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        if (data.listId === cleanListId) {
          itemIdSet.add(d.id);
        }
      }
    }

    const allItemIds = Array.from(itemIdSet);
    const listRef = doc(db, 'tenants', cleanTenantId, 'lists', cleanListId);

    // Batch 0 deletes the list doc atomically alongside up to 399 items so
    // Firestore rules can verify !existsAfter(.../lists/{listId}) for linked operators.
    const firstChunk = allItemIds.slice(0, 399);
    const firstBatch = writeBatch(db);
    firstBatch.delete(listRef);
    for (const itemId of firstChunk) {
      firstBatch.delete(doc(db, 'tenants', cleanTenantId, 'items', itemId));
    }
    await firstBatch.commit();

    // Delete any remaining items in subsequent batches (list doc is already removed).
    for (let i = 399; i < allItemIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const itemId of allItemIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'tenants', cleanTenantId, 'items', itemId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const inFlightItemCreates = new Map<string, Promise<void>>();

async function safeInspectDoc(
  docRef: ReturnType<typeof doc>
): Promise<InspectedDocResult> {
  try {
    let snap;
    try {
      snap = await getDocFromServer(docRef);
    } catch {
      snap = await getDoc(docRef);
    }
    return {
      readable: true,
      exists: snap.exists(),
      data: snap.exists() ? (snap.data() as Record<string, unknown>) : undefined,
    };
  } catch (err) {
    return {
      readable: false,
      exists: false,
      readError: err instanceof Error ? err.message : String(err),
    };
  }
}

async function isCurrentUserAdminMarker(authUid: string | null): Promise<boolean> {
  const email = (auth.currentUser?.email ?? '').trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL && auth.currentUser?.emailVerified === true) {
    return true;
  }
  if (!authUid) return false;
  const adminSnap = await safeInspectDoc(doc(db, 'admins', sanitizeId(authUid)));
  return adminSnap.readable && adminSnap.exists;
}

export async function createWorkItemInFirestore(
  item: WorkItem,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanItemId = sanitizeId(item.id);
  const key = `${cleanTenantId}/${cleanItemId}`;
  const path = `tenants/${cleanTenantId}/items/${cleanItemId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const serialized = serializeWorkItem(item, cleanTenantId, access.ownerUid, access.memberUids);
  const authUid = auth.currentUser?.uid ?? null;
  const pathVars = buildWorkItemPathVariables({
    rawTenantId: tenantId,
    cleanTenantId,
    rawItemId: item.id,
    cleanItemId,
    projectId: serialized.projectId,
    listId: serialized.listId,
    authUid,
  });

  console.info('[MainProject][Firestore][createWorkItem] Preparando criação:', {
    pathVars,
    authContext: {
      uid: authUid,
      emailVerified: auth.currentUser?.emailVerified ?? false,
    },
    payloadSummary: {
      id: serialized.id,
      tenantId: serialized.tenantId,
      projectId: serialized.projectId,
      listId: serialized.listId,
      parentId: serialized.parentId,
      itemType: serialized.itemType,
      nameLength: serialized.name.length,
      order: serialized.order,
      ownerUid: serialized.ownerUid,
      memberUids: serialized.memberUids,
      memberUidsCount: serialized.memberUids.length,
      memberUidsIncludesActor: authUid ? serialized.memberUids.includes(authUid) : false,
      payloadKeys: [...Object.keys(serialized), 'createdAt', 'updatedAt'],
    },
  });

  const writeItemDoc = () =>
    setDoc(doc(db, 'tenants', cleanTenantId, 'items', cleanItemId), {
      ...compactWorkItemForCreate(serialized),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

  const op = (async () => {
    try {
      await writeItemDoc();
    } catch (firstError) {
      let finalError: unknown = firstError;
      if (isPermissionDeniedError(firstError) && authUid) {
        const isAdminPre = await isCurrentUserAdminMarker(authUid);
        if (!isAdminPre) {
          const repaired = await tryRepairOwnMembershipForTenant(cleanTenantId);
          if (repaired) {
            try {
              await writeItemDoc();
              return;
            } catch (retryError) {
              finalError = retryError;
            }
          }
        }
      }

      const [isAdmin, memberDoc, projectDoc, listDoc, existingItemDoc] = await Promise.all([
        isCurrentUserAdminMarker(authUid),
        authUid
          ? safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'members', sanitizeId(authUid)))
          : Promise.resolve<InspectedDocResult>({ readable: false, exists: false, readError: 'no-auth-uid' }),
        safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'projects', serialized.projectId)),
        safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'lists', serialized.listId)),
        safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'items', cleanItemId)),
      ]);

      const ruleEvaluation = evaluateCreateWorkItemRulePreconditions({
        authUid,
        emailVerified: auth.currentUser?.emailVerified === true,
        isAdmin,
        memberDoc,
        projectDoc,
        listDoc,
        existingItemDoc,
        payload: serialized as unknown as Record<string, unknown>,
        cleanTenantId,
        cleanItemId,
      });

      console.error(
        '[MainProject][Firestore][createWorkItem] Falha na avaliação das regras:',
        JSON.stringify({
          error: finalError instanceof Error ? finalError.message : String(finalError),
          pathVars,
          ruleEvaluation,
          inspectedDocs: {
            memberDoc: memberDoc.readable
              ? {
                  exists: memberDoc.exists,
                  role: memberDoc.data?.role,
                  status: memberDoc.data?.status,
                  profileId: memberDoc.data?.profileId ?? null,
                  inviteId: memberDoc.data?.inviteId ?? null,
                  ownerUid: memberDoc.data?.ownerUid,
                }
              : memberDoc,
            projectDoc: projectDoc.readable
              ? {
                  exists: projectDoc.exists,
                  responsibleUids: Array.isArray(projectDoc.data?.responsibleUids)
                    ? projectDoc.data.responsibleUids
                    : null,
                  responsibleOperatorIds: Array.isArray(projectDoc.data?.responsibleOperatorIds)
                    ? projectDoc.data.responsibleOperatorIds
                    : null,
                  memberIds: Array.isArray(projectDoc.data?.memberIds)
                    ? projectDoc.data.memberIds
                    : null,
                }
              : projectDoc,
            listDoc: { readable: listDoc.readable, exists: listDoc.exists, readError: listDoc.readError },
            existingItemDoc: existingItemDoc.readable
              ? {
                  exists: existingItemDoc.exists,
                  ownerUid: existingItemDoc.data?.ownerUid,
                  tenantId: existingItemDoc.data?.tenantId,
                  hasCreatedAt: existingItemDoc.data ? 'createdAt' in existingItemDoc.data : false,
                }
              : existingItemDoc,
          },
        })
      );
      const hint = formatRuleEvaluationDiagnosticHint(ruleEvaluation);
      const enrichedError =
        hint && finalError instanceof Error
          ? new Error(`${finalError.message} — ${hint}`)
          : finalError;
      handleFirestoreError(enrichedError, OperationType.CREATE, path);
    }
  })();
  inFlightItemCreates.set(key, op);
  try {
    await op;
  } finally {
    if (inFlightItemCreates.get(key) === op) {
      inFlightItemCreates.delete(key);
    }
  }
}

export async function createWorkItemsBatchInFirestore(
  items: WorkItem[],
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  if (items.length === 0) return;
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/items`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const op = (async () => {
    try {
      const batch = writeBatch(db);
      for (const item of items) {
        const cleanItemId = sanitizeId(item.id);
        batch.set(doc(db, 'tenants', cleanTenantId, 'items', cleanItemId), {
          ...compactWorkItemForCreate(
            serializeWorkItem(item, cleanTenantId, access.ownerUid, access.memberUids)
          ),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  })();
  for (const item of items) {
    inFlightItemCreates.set(`${cleanTenantId}/${sanitizeId(item.id)}`, op);
  }
  try {
    await op;
  } finally {
    for (const item of items) {
      const key = `${cleanTenantId}/${sanitizeId(item.id)}`;
      if (inFlightItemCreates.get(key) === op) {
        inFlightItemCreates.delete(key);
      }
    }
  }
}

export async function updateWorkItemInFirestore(
  tenantId: string,
  updatedItem: WorkItem,
  changedKeys: (keyof WorkItem)[],
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const itemId = sanitizeId(updatedItem.id);
  const path = `tenants/${cleanTenantId}/items/${itemId}`;
  const pendingCreate = inFlightItemCreates.get(`${cleanTenantId}/${itemId}`);
  if (pendingCreate) {
    await pendingCreate.catch(() => {});
  }
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const serialized = serializeWorkItem(
    updatedItem,
    cleanTenantId,
    access.ownerUid,
    access.memberUids
  );
  const patchPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  for (const k of changedKeys) {
    if (k in serialized) {
      patchPayload[k] = (serialized as Record<string, unknown>)[k];
    }
  }
  try {
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'items', itemId), patchPayload);
  } catch (firstError) {
    let finalError: unknown = firstError;
    const authUid = auth.currentUser?.uid ?? null;
    if (isPermissionDeniedError(firstError) && authUid) {
      const isAdminPre = await isCurrentUserAdminMarker(authUid);
      if (!isAdminPre) {
        const repaired = await tryRepairOwnMembershipForTenant(cleanTenantId);
        if (repaired) {
          try {
            await updateDoc(doc(db, 'tenants', cleanTenantId, 'items', itemId), patchPayload);
            return;
          } catch (retryError) {
            finalError = retryError;
          }
        }
      }
    }
    handleFirestoreError(finalError, OperationType.UPDATE, path);
  }
}

export async function updateWorkItemsBatchInFirestore(
  tenantId: string,
  updates: { item: WorkItem; changedKeys: (keyof WorkItem)[] }[],
  ownerUid: string,
  memberUids: string[]
) {
  if (updates.length === 0) return;
  const cleanTenantId = sanitizeId(tenantId);
  const path =
    updates.length === 1
      ? `tenants/${cleanTenantId}/items/${sanitizeId(updates[0].item.id)}`
      : `tenants/${cleanTenantId}/items`;
  const authUid = auth.currentUser?.uid ?? null;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  await Promise.all(
    updates.map(({ item }) => {
      const pending = inFlightItemCreates.get(`${cleanTenantId}/${sanitizeId(item.id)}`);
      return pending ? pending.catch(() => {}) : Promise.resolve();
    })
  );

  const preparedUpdates = updates.map(({ item, changedKeys }) => {
    const itemId = sanitizeId(item.id);
    const serialized = serializeWorkItem(item, cleanTenantId, access.ownerUid, access.memberUids);
    const patchPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    for (const k of changedKeys) {
      if (k in serialized) {
        patchPayload[k] = (serialized as Record<string, unknown>)[k];
      }
    }
    const pathVars = buildWorkItemPathVariables({
      rawTenantId: tenantId,
      cleanTenantId,
      rawItemId: item.id,
      cleanItemId: itemId,
      projectId: serialized.projectId,
      listId: serialized.listId,
      authUid,
    });
    return {
      itemId,
      changedKeys,
      patchPayload,
      patchKeys: Object.keys(patchPayload),
      serialized,
      pathVars,
    };
  });

  console.info('[MainProject][Firestore][updateWorkItemsBatch] Preparando atualização em lote:', {
    rawTenantId: tenantId,
    cleanTenantId,
    targetPath: path,
    updatesCount: preparedUpdates.length,
    authContext: {
      uid: authUid,
      emailVerified: auth.currentUser?.emailVerified ?? false,
    },
    items: preparedUpdates.map((u) => ({
      pathVars: u.pathVars,
      changedKeys: u.changedKeys,
      patchKeys: u.patchKeys,
      ownerUid: u.serialized.ownerUid,
      memberUidsCount: u.serialized.memberUids.length,
      memberUidsIncludesActor: authUid ? u.serialized.memberUids.includes(authUid) : false,
    })),
  });

  const commitUpdatesBatch = async () => {
    if (preparedUpdates.length === 1) {
      const single = preparedUpdates[0];
      await updateDoc(doc(db, 'tenants', cleanTenantId, 'items', single.itemId), single.patchPayload);
      return;
    }
    const batch = writeBatch(db);
    for (const u of preparedUpdates) {
      batch.update(doc(db, 'tenants', cleanTenantId, 'items', u.itemId), u.patchPayload);
    }
    await batch.commit();
  };

  try {
    await commitUpdatesBatch();
  } catch (firstError) {
    let finalError: unknown = firstError;
    if (isPermissionDeniedError(firstError) && authUid) {
      const isAdminPre = await isCurrentUserAdminMarker(authUid);
      if (!isAdminPre) {
        const repaired = await tryRepairOwnMembershipForTenant(cleanTenantId);
        if (repaired) {
          try {
            await commitUpdatesBatch();
            return;
          } catch (retryError) {
            finalError = retryError;
          }
        }
      }
    }

    const uniqueProjectIds = Array.from(
      new Set(preparedUpdates.slice(0, 10).map((u) => u.serialized.projectId))
    );
    const [isAdmin, memberDoc, inspectedResults] = await Promise.all([
      isCurrentUserAdminMarker(authUid),
      authUid
        ? safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'members', sanitizeId(authUid)))
        : Promise.resolve<InspectedDocResult>({ readable: false, exists: false, readError: 'no-auth-uid' }),
      Promise.all([
        ...preparedUpdates
          .slice(0, 10)
          .map((u) => safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'items', u.itemId))),
        ...uniqueProjectIds.map((pid) =>
          safeInspectDoc(doc(db, 'tenants', cleanTenantId, 'projects', pid))
        ),
      ]),
    ]);

    const itemCount = Math.min(10, preparedUpdates.length);
    const existingDocs = inspectedResults.slice(0, itemCount);
    const projectDocs = inspectedResults.slice(itemCount);
    const projectDocsById = new Map<string, InspectedDocResult>();
    uniqueProjectIds.forEach((pid, idx) => {
      if (projectDocs[idx]) {
        projectDocsById.set(pid, projectDocs[idx]);
      }
    });

    const itemEvaluations = preparedUpdates.slice(0, 10).map((u, idx) => {
      const existingItemDoc = existingDocs[idx] ?? { readable: false, exists: false };
      const projectDoc = projectDocsById.get(u.serialized.projectId);
      return {
        pathVars: u.pathVars,
        changedKeys: u.changedKeys,
        patchKeys: u.patchKeys,
        ruleEvaluation: evaluateUpdateWorkItemRulePreconditions({
          authUid,
          emailVerified: auth.currentUser?.emailVerified === true,
          isAdmin,
          memberDoc,
          projectDoc,
          existingItemDoc,
          patchKeys: u.patchKeys,
          patchPayload: u.patchPayload,
          cleanTenantId,
          cleanItemId: u.itemId,
        }),
        projectDocSummary: projectDoc?.readable
          ? {
              exists: projectDoc.exists,
              responsibleUids: Array.isArray(projectDoc.data?.responsibleUids)
                ? projectDoc.data.responsibleUids
                : null,
              responsibleOperatorIds: Array.isArray(projectDoc.data?.responsibleOperatorIds)
                ? projectDoc.data.responsibleOperatorIds
                : null,
              memberIds: Array.isArray(projectDoc.data?.memberIds)
                ? projectDoc.data.memberIds
                : null,
            }
          : projectDoc,
        existingDocSummary: existingItemDoc.readable
          ? {
              exists: existingItemDoc.exists,
              id: existingItemDoc.data?.id,
              tenantId: existingItemDoc.data?.tenantId,
              projectId: existingItemDoc.data?.projectId,
              listId: existingItemDoc.data?.listId,
              ownerUid: existingItemDoc.data?.ownerUid,
              memberUidsCount: Array.isArray(existingItemDoc.data?.memberUids)
                ? existingItemDoc.data.memberUids.length
                : null,
              hasCreatedAt: existingItemDoc.data ? 'createdAt' in existingItemDoc.data : false,
              existingKeys: existingItemDoc.data ? Object.keys(existingItemDoc.data) : [],
            }
          : existingItemDoc,
      };
    });

    const diagnosticPayload = {
      error: finalError instanceof Error ? finalError.message : String(finalError),
      rawTenantId: tenantId,
      cleanTenantId,
      targetPath: path,
      isAdmin,
      memberDoc: memberDoc.readable
        ? {
            exists: memberDoc.exists,
            role: memberDoc.data?.role,
            status: memberDoc.data?.status,
            profileId: memberDoc.data?.profileId ?? null,
            ownerUid: memberDoc.data?.ownerUid,
            inviteId: memberDoc.data?.inviteId,
          }
        : memberDoc,
      itemEvaluations,
    };
    const firstEval = itemEvaluations[0];
    console.error(
      `[MainProject][Firestore][updateWorkItemsBatch] Diagnóstico: path=${path} verdict=${firstEval?.ruleEvaluation.ruleVerdict ?? 'unknown'} role=${String(memberDoc.data?.role ?? 'none')} status=${String(memberDoc.data?.status ?? 'none')} patchKeys=[${(firstEval?.patchKeys ?? []).join(',')}] failedChecks=[${(firstEval?.ruleEvaluation.failedChecks ?? []).join(' | ')}]`,
      diagnosticPayload
    );
    const firstHint = itemEvaluations
      .map((ev) => formatRuleEvaluationDiagnosticHint(ev.ruleEvaluation))
      .find((h): h is string => Boolean(h));
    const enrichedError =
      firstHint && finalError instanceof Error
        ? new Error(`${finalError.message} — ${firstHint}`)
        : finalError;
    handleFirestoreError(enrichedError, OperationType.UPDATE, path);
  }
}

export async function deleteWorkItemsBatchInFirestore(
  tenantId: string,
  itemIds: string[]
) {
  if (itemIds.length === 0) return;
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/items`;
  try {
    const batch = writeBatch(db);
    for (const id of itemIds) {
      batch.delete(doc(db, 'tenants', cleanTenantId, 'items', sanitizeId(id)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTemplateInFirestore(
  tpl: ListTemplate,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanTplId = sanitizeId(tpl.id);
  const path = `tenants/${cleanTenantId}/templates/${cleanTplId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', cleanTenantId, 'templates', cleanTplId), {
      ...serializeListTemplate(tpl, cleanTenantId, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTemplateInFirestore(
  tpl: ListTemplate,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanTplId = sanitizeId(tpl.id);
  const path = `tenants/${cleanTenantId}/templates/${cleanTplId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const serialized = serializeListTemplate(tpl, cleanTenantId, access.ownerUid, access.memberUids);
  const patchPayload = {
    name: serialized.name,
    category: serialized.category,
    description: serialized.description,
    updatedDate: serialized.updatedDate,
    items: serialized.items,
    updatedAt: serverTimestamp(),
  };
  const docRef = doc(db, 'tenants', cleanTenantId, 'templates', cleanTplId);

  try {
    await updateDoc(docRef, patchPayload);
  } catch (firstError) {
    let finalError: unknown = firstError;
    const authUid = auth.currentUser?.uid ?? null;
    if (isPermissionDeniedError(firstError) && authUid) {
      const isAdminPre = await isCurrentUserAdminMarker(authUid);
      if (!isAdminPre) {
        const repaired = await tryRepairOwnMembershipForTenant(cleanTenantId);
        if (repaired) {
          try {
            await updateDoc(docRef, patchPayload);
            return;
          } catch (retryError) {
            finalError = retryError;
          }
        }
      }
    }
    handleFirestoreError(finalError, OperationType.UPDATE, path);
  }
}

export async function deleteTemplateInFirestore(tenantId: string, templateId: string) {
  const path = `tenants/${tenantId}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'tenants', tenantId, 'templates', sanitizeId(templateId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTenantSubcollectionMemberUids(
  tenantId: string,
  memberUids: string[],
  actorUid?: string,
  isSuperAdmin = false
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanUids = sanitizeMemberUids(memberUids);
  if (cleanUids.length === 0) return;
  const subcols = [
    'teams',
    'projects',
    'lists',
    'items',
    'templates',
    'plannings',
    'governances',
    'digestConfigs',
  ];
  try {
    const invQ = isSuperAdmin || !actorUid
      ? query(collection(db, 'tenants', cleanTenantId, 'invites'))
      : query(
          collection(db, 'tenants', cleanTenantId, 'invites'),
          where('gestorUids', 'array-contains', actorUid)
        );
    const profilesQ = isSuperAdmin || !actorUid
      ? query(collection(db, 'tenants', cleanTenantId, 'profiles'))
      : query(
          collection(db, 'tenants', cleanTenantId, 'profiles'),
          where('memberUids', 'array-contains', actorUid)
        );

    const [tenantSnap, profilesSnap, invites] = await Promise.all([
      safeInspectDoc(doc(db, 'tenants', cleanTenantId)),
      getDocs(profilesQ),
      getDocs(invQ)
        .then((snap) =>
          snap.docs.map((d) => ({
            ref: d.ref,
            data: {
              ...(d.data() as TenantInviteRecord),
              id: String((d.data() as Record<string, unknown>).id || d.id),
            },
          }))
        )
        .catch((): { ref: ReturnType<typeof doc>; data: TenantInviteRecord }[] => []),
    ]);

    const tenantOwnerUid =
      tenantSnap.exists && typeof tenantSnap.data?.ownerUid === 'string'
        ? sanitizeId(tenantSnap.data.ownerUid)
        : null;

    const acceptedUidByProfileId = new Map<string, string>();
    const acceptedInviteByUid = new Map<string, TenantInviteRecord>();
    const inviteByProfileId = new Map<string, TenantInviteRecord>();
    const profileUidById = new Map<string, string>();
    const profileRoleById = new Map<string, string>();
    const profileStatusById = new Map<string, string>();
    const gestorUidsSet = new Set<string>();
    if (tenantOwnerUid) {
      gestorUidsSet.add(tenantOwnerUid);
    }

    for (const { data: inv } of invites) {
      if (inv.profileId) {
        inviteByProfileId.set(inv.profileId, inv);
      }
      if (typeof inv.ownerUid === 'string' && inv.ownerUid) {
        gestorUidsSet.add(sanitizeId(inv.ownerUid));
      }
      if (inv.status === 'aceito' && typeof inv.acceptedUid === 'string' && inv.acceptedUid) {
        const cleanAcceptedUid = sanitizeId(inv.acceptedUid);
        if (inv.profileId) {
          acceptedUidByProfileId.set(inv.profileId, cleanAcceptedUid);
          profileUidById.set(inv.profileId, cleanAcceptedUid);
        }
        acceptedInviteByUid.set(cleanAcceptedUid, inv);
        if (inv.role === 'gestor') {
          gestorUidsSet.add(cleanAcceptedUid);
        }
      }
    }

    for (const d of profilesSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const profId = String(data.id ?? d.id);
      const role = typeof data.role === 'string' ? data.role : 'operador';
      const status = typeof data.status === 'string' ? data.status : 'ativo';
      profileRoleById.set(profId, role);
      profileStatusById.set(profId, status);
      const rawUid =
        typeof data.uid === 'string' && data.uid
          ? data.uid
          : acceptedUidByProfileId.get(profId) ?? null;
      if (rawUid) {
        const cleanUid = sanitizeId(rawUid);
        profileUidById.set(profId, cleanUid);
        if (role === 'gestor' && status !== 'inativo') {
          gestorUidsSet.add(cleanUid);
        }
      }
    }

    if (!isSuperAdmin && actorUid) {
      gestorUidsSet.add(sanitizeId(actorUid));
    }

    const allGestorUids = sanitizeMemberUids(Array.from(gestorUidsSet));

    // Step 1: Repair missing/stale members/{uid} docs from both profiles and accepted invites
    const targetMembersByUid = new Map<
      string,
      {
        role: Exclude<Role, 'superadmin'>;
        ownerUid: string;
        inviteId?: string;
        profileId?: string;
        inactive: boolean;
      }
    >();

    for (const d of profilesSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const profId = String(data.id ?? d.id);
      const boundUid =
        typeof data.uid === 'string' && data.uid
          ? sanitizeId(data.uid)
          : acceptedUidByProfileId.get(profId) ?? null;
      if (!boundUid) continue;
      const matchedInv = inviteByProfileId.get(profId);
      const rawRole = typeof data.role === 'string' ? data.role : matchedInv?.role ?? 'operador';
      const role: Exclude<Role, 'superadmin'> = isValidTenantRole(rawRole) ? rawRole : 'operador';
      const ownerUid = sanitizeId(
        (typeof data.ownerUid === 'string' ? data.ownerUid : '') ||
          matchedInv?.ownerUid ||
          tenantOwnerUid ||
          boundUid,
        boundUid
      );
      targetMembersByUid.set(boundUid, {
        role,
        ownerUid,
        inviteId: matchedInv?.id,
        profileId: sanitizeId(profId),
        inactive: data.status === 'inativo',
      });
    }

    for (const [cleanAcceptedUid, inv] of acceptedInviteByUid.entries()) {
      if (targetMembersByUid.has(cleanAcceptedUid)) {
        const existingMeta = targetMembersByUid.get(cleanAcceptedUid)!;
        if (!existingMeta.inviteId && inv.id) {
          existingMeta.inviteId = inv.id;
        }
        if (!existingMeta.profileId && inv.profileId) {
          existingMeta.profileId = sanitizeId(inv.profileId);
        }
        continue;
      }
      const ownerUid = sanitizeId(inv.ownerUid || tenantOwnerUid || cleanAcceptedUid, cleanAcceptedUid);
      targetMembersByUid.set(cleanAcceptedUid, {
        role: inv.role,
        ownerUid,
        inviteId: inv.id,
        profileId: inv.profileId ? sanitizeId(inv.profileId) : undefined,
        inactive: inv.status === 'inativo',
      });
    }

    const knownInviteIds = new Set(invites.map((entry) => entry.data.id));
    let memberBatch = writeBatch(db);
    let memberOps = 0;
    const flushMemberBatchIfNeeded = async () => {
      if (memberOps >= 400) {
        await memberBatch.commit();
        memberBatch = writeBatch(db);
        memberOps = 0;
      }
    };

    for (const [targetUid, meta] of targetMembersByUid.entries()) {
      const memberRef = doc(db, 'tenants', cleanTenantId, 'members', targetUid);
      const memberSnap = await getDoc(memberRef);
      if (!memberSnap.exists()) {
        if (meta.inactive) continue;
        memberBatch.set(memberRef, {
          uid: targetUid,
          tenantId: cleanTenantId,
          role: meta.role,
          status: 'ativo',
          ownerUid: meta.ownerUid,
          ...(meta.inviteId ? { inviteId: sanitizeId(meta.inviteId) } : {}),
          ...(meta.profileId ? { profileId: sanitizeId(meta.profileId) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        memberOps++;
        await flushMemberBatchIfNeeded();
      } else {
        const mData = memberSnap.data() as Record<string, unknown>;
        if (typeof mData.inviteId === 'string' && mData.inviteId.trim()) {
          const discoveredInvId = sanitizeId(mData.inviteId);
          if (!knownInviteIds.has(discoveredInvId)) {
            const directInvRef = doc(db, 'tenants', cleanTenantId, 'invites', discoveredInvId);
            const directInvSnap = await safeInspectDoc(directInvRef);
            if (directInvSnap.readable && directInvSnap.exists && directInvSnap.data) {
              knownInviteIds.add(discoveredInvId);
              invites.push({
                ref: directInvRef,
                data: {
                  ...(directInvSnap.data as unknown as TenantInviteRecord),
                  id: String(directInvSnap.data.id || discoveredInvId),
                },
              });
            }
          }
        }
        const isSuspended = mData.status === 'suspenso';
        const needsProfileId = Boolean(meta.profileId && mData.profileId !== sanitizeId(meta.profileId));
        if (
          !meta.inactive &&
          !isSuspended &&
          (mData.role !== meta.role ||
            mData.status !== 'ativo' ||
            (meta.inviteId && mData.inviteId !== sanitizeId(meta.inviteId)) ||
            needsProfileId)
        ) {
          memberBatch.update(memberRef, {
            role: meta.role,
            status: 'ativo',
            ...(meta.inviteId ? { inviteId: sanitizeId(meta.inviteId) } : {}),
            ...(meta.profileId ? { profileId: sanitizeId(meta.profileId) } : {}),
            updatedAt: serverTimestamp(),
          });
          memberOps++;
          await flushMemberBatchIfNeeded();
        }
      }
    }
    if (memberOps > 0) {
      await memberBatch.commit();
    }

    // Step 2: Backfill memberUids, profile uid binding, project UIDs, and schema array defaults
    let batch = writeBatch(db);
    let pendingOps = 0;

    const flushIfNeeded = async () => {
      if (pendingOps >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        pendingOps = 0;
      }
    };

    for (const d of profilesSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      const current = Array.isArray(data.memberUids) ? (data.memberUids as string[]) : [];
      const patch: Record<string, unknown> = {};
      const docOwner = typeof data.ownerUid === 'string' ? [data.ownerUid] : [];
      if (cleanUids.some((u) => !current.includes(u)) && current.length < 25) {
        patch.memberUids = sanitizeMemberUids([...docOwner, ...current, ...cleanUids]);
      }
      const profId = String(data.id ?? d.id);
      const boundUid = acceptedUidByProfileId.get(profId);
      if (boundUid && data.status !== 'inativo' && (data.uid !== boundUid || data.status !== 'ativo')) {
        patch.uid = boundUid;
        patch.status = 'ativo';
        profileUidById.set(profId, boundUid);
      }
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = serverTimestamp();
        batch.update(d.ref, patch);
        pendingOps++;
        await flushIfNeeded();
      }
    }

    for (const subcol of subcols) {
      const subQ = isSuperAdmin || !actorUid
        ? query(collection(db, 'tenants', cleanTenantId, subcol))
        : query(
            collection(db, 'tenants', cleanTenantId, subcol),
            where('memberUids', 'array-contains', actorUid)
          );
      const snap = await getDocs(subQ);
      for (const d of snap.docs) {
        const data = d.data();
        const current = Array.isArray(data.memberUids)
          ? (data.memberUids as string[])
          : [];
        const patch: Record<string, unknown> = {};
        const docOwner = typeof data.ownerUid === 'string' ? [data.ownerUid] : [];
        if (cleanUids.some((u) => !current.includes(u)) && current.length < 25) {
          patch.memberUids = sanitizeMemberUids([...docOwner, ...current, ...cleanUids]);
        }
        if (subcol === 'projects') {
          const memberIds = Array.isArray(data.memberIds) ? (data.memberIds as string[]) : [];
          const resolvedAssociated = sanitizeMemberUids(
            memberIds
              .map((pid) => profileUidById.get(pid))
              .filter((u): u is string => typeof u === 'string' && u.length > 0)
          );
          const existingAssociated = Array.isArray(data.associatedUids)
            ? (data.associatedUids as string[])
            : null;
          if (
            existingAssociated === null ||
            existingAssociated.length !== resolvedAssociated.length ||
            resolvedAssociated.some((u, idx) => existingAssociated[idx] !== u)
          ) {
            patch.associatedUids = resolvedAssociated;
          }

          const responsibleOperatorIds = Array.isArray(data.responsibleOperatorIds)
            ? (data.responsibleOperatorIds as string[])
            : [];
          const resolvedResponsible = sanitizeMemberUids(
            responsibleOperatorIds
              .filter(
                (pid) =>
                  memberIds.includes(pid) &&
                  profileRoleById.get(pid) === 'operador' &&
                  profileStatusById.get(pid) !== 'inativo'
              )
              .map((pid) => profileUidById.get(pid))
              .filter((u): u is string => typeof u === 'string' && u.length > 0)
          );
          const existingResponsible = Array.isArray(data.responsibleUids)
            ? (data.responsibleUids as string[])
            : null;
          if (
            existingResponsible === null ||
            existingResponsible.length !== resolvedResponsible.length ||
            resolvedResponsible.some((u, idx) => existingResponsible[idx] !== u)
          ) {
            patch.responsibleUids = resolvedResponsible;
          }
        }
        if (subcol === 'items') {
          if (typeof data.description !== 'string') patch.description = '';
          if (!Array.isArray(data.checklist)) patch.checklist = [];
          if (!Array.isArray(data.attachments)) patch.attachments = [];
          if (!Array.isArray(data.timeLogs)) patch.timeLogs = [];
          if (!Array.isArray(data.history)) patch.history = [];
          if (!Array.isArray(data.blockedByIds)) patch.blockedByIds = [];
          if (!Array.isArray(data.dependencies)) patch.dependencies = [];
          if (!Array.isArray(data.breakdownItems)) patch.breakdownItems = [];
        }
        if (Object.keys(patch).length > 0) {
          patch.updatedAt = serverTimestamp();
          batch.update(d.ref, patch);
          pendingOps++;
          await flushIfNeeded();
        }
      }
    }

    if (allGestorUids.length > 0 || invites.length > 0) {
      for (const { ref, data } of invites) {
        const currentGestors = Array.isArray(data.gestorUids)
          ? (data.gestorUids as string[])
          : [];
        const invPatch: Record<string, unknown> = {};
        if (allGestorUids.some((g) => !currentGestors.includes(g))) {
          invPatch.gestorUids = sanitizeMemberUids([...currentGestors, ...allGestorUids]);
        }
        const profRole = data.profileId ? profileRoleById.get(data.profileId) : undefined;
        if (isValidTenantRole(profRole) && data.role !== profRole) {
          invPatch.role = profRole;
        }
        if (Object.keys(invPatch).length > 0) {
          invPatch.updatedAt = serverTimestamp();
          batch.update(ref, invPatch);
          pendingOps++;
          await flushIfNeeded();
        }
      }

      try {
        const pdQ = isSuperAdmin || !actorUid
          ? query(collection(db, 'tenants', cleanTenantId, 'personalDemands'))
          : query(
              collection(db, 'tenants', cleanTenantId, 'personalDemands'),
              where('gestorUids', 'array-contains', actorUid)
            );
        const pdSnap = await getDocs(pdQ);
        for (const d of pdSnap.docs) {
          const data = d.data();
          const currentGestors = Array.isArray(data.gestorUids)
            ? (data.gestorUids as string[])
            : [];
          if (allGestorUids.some((g) => !currentGestors.includes(g))) {
            batch.update(d.ref, {
              gestorUids: sanitizeMemberUids([...currentGestors, ...allGestorUids]),
              updatedAt: serverTimestamp(),
            });
            pendingOps++;
            await flushIfNeeded();
          }
        }
      } catch {
        // Ignore if actor lacks list rights on personalDemands
      }
    }

    if (pendingOps > 0) {
      await batch.commit();
    }
  } catch (error) {
    console.warn('[MainProject] Aviso ao sincronizar subcoleções do tenant:', cleanTenantId, error);
  }
}

export async function resetTenantUserBindingsInFirestore(
  tenantId: string,
  ownerUid: string,
  currentActorUid: string,
  isSuperAdmin: boolean
): Promise<number> {
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/invites`;
  try {
    const invQ = isSuperAdmin
      ? query(collection(db, 'tenants', cleanTenantId, 'invites'))
      : query(
          collection(db, 'tenants', cleanTenantId, 'invites'),
          where('gestorUids', 'array-contains', currentActorUid)
        );
    const invSnap = await getDocs(invQ);
    let resetCount = 0;
    const uidsToDelete = new Set<string>();
    let batch = writeBatch(db);
    let pendingOps = 0;

    for (const d of invSnap.docs) {
      const inv = d.data() as TenantInviteRecord;
      const acceptedUid = typeof inv.acceptedUid === 'string' ? inv.acceptedUid : null;
      // Preserve tenant owner's and current acting gestor's own membership
      if (acceptedUid && (acceptedUid === ownerUid || acceptedUid === currentActorUid)) {
        continue;
      }
      if (acceptedUid) {
        uidsToDelete.add(sanitizeId(acceptedUid));
      }
      if (inv.status !== 'pendente' || inv.acceptedUid !== null) {
        batch.update(d.ref, {
          status: 'pendente',
          acceptedUid: null,
          updatedAt: serverTimestamp(),
        });
        pendingOps++;
        resetCount++;
      }
      if (inv.profileId) {
        const profRef = doc(db, 'tenants', cleanTenantId, 'profiles', sanitizeId(inv.profileId));
        const profSnap = await getDoc(profRef);
        if (profSnap.exists()) {
          batch.update(profRef, {
            uid: null,
            status: 'convidado',
            updatedAt: serverTimestamp(),
          });
          pendingOps++;
        }
      }
      if (pendingOps >= 380) {
        await batch.commit();
        batch = writeBatch(db);
        pendingOps = 0;
      }
    }

    for (const uid of uidsToDelete) {
      batch.delete(doc(db, 'tenants', cleanTenantId, 'members', uid));
      pendingOps++;
      if (pendingOps >= 380) {
        await batch.commit();
        batch = writeBatch(db);
        pendingOps = 0;
      }
    }

    if (isSuperAdmin) {
      batch.update(doc(db, 'tenants', cleanTenantId), {
        memberUids: sanitizeMemberUids([ownerUid, currentActorUid]),
        updatedAt: serverTimestamp(),
      });
      pendingOps++;
    }

    if (pendingOps > 0) {
      await batch.commit();
    }
    return resetCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePlanningInFirestore(
  tenantId: string,
  planning: ProjectPlanning,
  ownerUid: string,
  memberUids: string[]
) {
  const projectId = sanitizeId(planning.projectId);
  const path = `tenants/${tenantId}/plannings/${projectId}`;
  try {
    const serialized = serializeProjectPlanning(planning, tenantId, ownerUid, memberUids);
    await updateDoc(doc(db, 'tenants', tenantId, 'plannings', projectId), {
      escopoDeclaracao: serialized.escopoDeclaracao,
      escopoEntregaveis: serialized.escopoEntregaveis,
      escopoExclusoes: serialized.escopoExclusoes,
      pessoas: serialized.pessoas,
      premissas: serialized.premissas,
      restricoes: serialized.restricoes,
      riscos: serialized.riscos,
      comunicacao: serialized.comunicacao,
      qualidade: serialized.qualidade,
      relatorios: serialized.relatorios,
      reportReminderEnabled: serialized.reportReminderEnabled,
      reportReminderDay: serialized.reportReminderDay,
      reportLastSentMonth: serialized.reportLastSentMonth,
      reportLastSentAt: serialized.reportLastSentAt,
      reportLastSentBy: serialized.reportLastSentBy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGovernanceInFirestore(
  tenantId: string,
  gov: ProjectScheduleGovernance,
  ownerUid: string,
  memberUids: string[]
) {
  const projectId = sanitizeId(gov.projectId);
  const path = `tenants/${tenantId}/governances/${projectId}`;
  try {
    const serialized = serializeScheduleGovernance(gov, tenantId, ownerUid, memberUids);
    await updateDoc(doc(db, 'tenants', tenantId, 'governances', projectId), {
      status: serialized.status,
      version: serialized.version,
      publishedAt: serialized.publishedAt,
      publishedBy: serialized.publishedBy,
      revisions: serialized.revisions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createActivityInFirestore(
  entry: ActivityEntry,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const actId = sanitizeId(entry.id);
  const path = `tenants/${cleanTenantId}/activities/${actId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  try {
    await setDoc(doc(db, 'tenants', cleanTenantId, 'activities', actId), {
      ...serializeActivityEntry(entry, cleanTenantId, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveDailyDigestConfigInFirestore(
  cfg: DailyDigestConfig,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const configId = sanitizeId(cfg.id || cfg.profileId);
  const path = `tenants/${cleanTenantId}/digestConfigs/${configId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const serialized = serializeDailyDigestConfig(
    cfg,
    cleanTenantId,
    access.ownerUid,
    access.memberUids
  );
  const ref = doc(db, 'tenants', cleanTenantId, 'digestConfigs', configId);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...serialized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        recipientUid: serialized.recipientUid,
        recipientName: serialized.recipientName,
        enabled: serialized.enabled,
        sendTime: serialized.sendTime,
        timezone: serialized.timezone,
        includeCompleted: serialized.includeCompleted,
        includeNoDueDate: serialized.includeNoDueDate,
        lastSentDate: serialized.lastSentDate,
        lastSentAt: serialized.lastSentAt,
        lastStatus: serialized.lastStatus,
        lastError: serialized.lastError,
        lastTaskCount: serialized.lastTaskCount,
        memberUids: serialized.memberUids,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface AutomaticDigestClaimResult {
  claimed: boolean;
  reason: FirestoreClaimReason | 'missing_config' | 'error';
  existingLastSentDate?: string | null;
  existingLastSentAt?: string | null;
  existingLastStatus?: DailyDigestConfig['lastStatus'] | null;
  existingLastTaskCount?: number;
}

export async function claimAutomaticDigestDispatchInFirestore(params: {
  tenantId: string;
  profileId: string;
  reportDateISO: string;
}): Promise<AutomaticDigestClaimResult> {
  const cleanTenantId = sanitizeId(params.tenantId);
  const configId = sanitizeId(params.profileId);
  const autoLogId = sanitizeId(buildAutomaticDigestLogId(params.profileId, params.reportDateISO));
  const cfgRef = doc(db, 'tenants', cleanTenantId, 'digestConfigs', configId);
  const logRef = doc(db, 'tenants', cleanTenantId, 'digestLogs', autoLogId);

  try {
    return await runTransaction(db, async (tx) => {
      const [cfgSnap, logSnap] = await Promise.all([tx.get(cfgRef), tx.get(logRef)]);
      const cfgData = cfgSnap.exists() ? (cfgSnap.data() as Record<string, unknown>) : null;
      const existingLastSentDate =
        typeof cfgData?.lastSentDate === 'string' ? cfgData.lastSentDate : null;
      const existingLastSentAt =
        typeof cfgData?.lastSentAt === 'string' ? cfgData.lastSentAt : null;
      const existingLastStatus =
        typeof cfgData?.lastStatus === 'string'
          ? (cfgData.lastStatus as DailyDigestConfig['lastStatus'])
          : null;
      const existingLastTaskCount =
        typeof cfgData?.lastTaskCount === 'number' ? cfgData.lastTaskCount : 0;

      const claimEval = evaluateFirestoreClaimState({
        reportDateISO: params.reportDateISO,
        nowMs: Date.now(),
        existingLastSentDate,
        existingLastStatus,
        existingLastSentAt,
        autoLogExists: logSnap.exists(),
      });

      if (!claimEval.canClaim) {
        return {
          claimed: false,
          reason: claimEval.reason,
          existingLastSentDate,
          existingLastSentAt,
          existingLastStatus,
          existingLastTaskCount,
        };
      }

      if (!cfgSnap.exists()) {
        return {
          claimed: false,
          reason: 'missing_config',
          existingLastSentDate: null,
          existingLastSentAt: null,
          existingLastStatus: null,
          existingLastTaskCount: 0,
        };
      }

      tx.update(cfgRef, {
        lastSentDate: params.reportDateISO,
        lastSentAt: new Date().toISOString(),
        lastStatus: 'pendente',
        lastError: null,
        updatedAt: serverTimestamp(),
      });

      return {
        claimed: true,
        reason: 'claimable',
        existingLastSentDate,
        existingLastSentAt,
        existingLastStatus,
        existingLastTaskCount,
      };
    });
  } catch (error) {
    console.warn('[MainProject][Digest] Falha na reserva atômica do envio automático:', error);
    return { claimed: false, reason: 'error' };
  }
}

export async function createDailyDigestLogInFirestore(
  entry: DailyDigestDispatchLog,
  tenantId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const logId = sanitizeId(entry.id);
  const path = `tenants/${cleanTenantId}/digestLogs/${logId}`;
  const access = resolveAccessForTenantWrite(cleanTenantId, ownerUid, memberUids);
  const ref = doc(db, 'tenants', cleanTenantId, 'digestLogs', logId);
  try {
    // Deterministic automatic logs are append-only (update: false in Firestore rules);
    // skip cleanly if another tab/client already persisted today's automatic log.
    if (entry.triggerMode === 'automatico') {
      const existing = await getDoc(ref);
      if (existing.exists()) return;
    }
    await setDoc(ref, {
      ...serializeDailyDigestLog(entry, cleanTenantId, access.ownerUid, access.memberUids),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (entry.triggerMode === 'automatico') {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'permission-denied' || code === 'already-exists') {
        return;
      }
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveActiveTenantPreference(uid: string, tenantId: string | null) {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      activeTenantId: tenantId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPersonalDemandInFirestore(
  demand: PersonalDemand,
  tenantId: string,
  gestorUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const demandId = sanitizeId(demand.id);
  const path = `tenants/${cleanTenantId}/personalDemands/${demandId}`;
  try {
    const serialized = serializePersonalDemand(demand, cleanTenantId, gestorUids);
    await setDoc(doc(db, 'tenants', cleanTenantId, 'personalDemands', demandId), {
      ...serialized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePersonalDemandInFirestore(
  demand: PersonalDemand,
  tenantId: string,
  gestorUids: string[]
) {
  const cleanTenantId = sanitizeId(tenantId);
  const demandId = sanitizeId(demand.id);
  const path = `tenants/${cleanTenantId}/personalDemands/${demandId}`;
  try {
    const serialized = serializePersonalDemand(demand, cleanTenantId, gestorUids);
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'personalDemands', demandId), {
      ownerName: serialized.ownerName,
      title: serialized.title,
      completed: serialized.completed,
      completedDate: serialized.completedDate,
      order: serialized.order,
      gestorUids: serialized.gestorUids,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonalDemandInFirestore(tenantId: string, demandId: string) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanDemandId = sanitizeId(demandId);
  const path = `tenants/${cleanTenantId}/personalDemands/${cleanDemandId}`;
  try {
    await deleteDoc(doc(db, 'tenants', cleanTenantId, 'personalDemands', cleanDemandId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createNotificationInFirestore(
  notification: UserNotification,
  tenantId: string,
  ownerUid: string
) {
  const cleanTenantId = sanitizeId(tenantId);
  const notifId = sanitizeId(notification.id);
  const path = `tenants/${cleanTenantId}/notifications/${notifId}`;
  try {
    const serialized = serializeUserNotification(notification, cleanTenantId, ownerUid);
    await setDoc(doc(db, 'tenants', cleanTenantId, 'notifications', notifId), {
      ...serialized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createNotificationsBatchInFirestore(
  notifications: UserNotification[],
  tenantId: string,
  ownerUid: string
) {
  if (notifications.length === 0) return;
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/notifications`;
  try {
    for (let i = 0; i < notifications.length; i += 400) {
      const batch = writeBatch(db);
      for (const n of notifications.slice(i, i + 400)) {
        const notifId = sanitizeId(n.id);
        const serialized = serializeUserNotification(n, cleanTenantId, ownerUid);
        batch.set(doc(db, 'tenants', cleanTenantId, 'notifications', notifId), {
          ...serialized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadInFirestore(
  tenantId: string,
  notificationId: string,
  read = true
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanId = sanitizeId(notificationId);
  const path = `tenants/${cleanTenantId}/notifications/${cleanId}`;
  try {
    await updateDoc(doc(db, 'tenants', cleanTenantId, 'notifications', cleanId), {
      read: Boolean(read),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markNotificationsReadBatchInFirestore(
  tenantId: string,
  notificationIds: string[]
) {
  if (notificationIds.length === 0) return;
  const cleanTenantId = sanitizeId(tenantId);
  const path = `tenants/${cleanTenantId}/notifications`;
  try {
    for (let i = 0; i < notificationIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of notificationIds.slice(i, i + 400)) {
        const cleanId = sanitizeId(id);
        batch.update(doc(db, 'tenants', cleanTenantId, 'notifications', cleanId), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotificationInFirestore(
  tenantId: string,
  notificationId: string
) {
  const cleanTenantId = sanitizeId(tenantId);
  const cleanId = sanitizeId(notificationId);
  const path = `tenants/${cleanTenantId}/notifications/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'tenants', cleanTenantId, 'notifications', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

