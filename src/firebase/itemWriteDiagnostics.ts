import { BLUEPRINT_LIMITS } from './payloads';

export const WORK_ITEM_REQUIRED_FIELDS = [
  'id',
  'tenantId',
  'listId',
  'projectId',
  'itemType',
  'name',
  'description',
  'checklist',
  'priority',
  'status',
  'completed',
  'attachments',
  'history',
  'order',
  'ownerUid',
  'memberUids',
  'createdAt',
  'updatedAt',
] as const;

export const WORK_ITEM_ALLOWED_FIELDS = new Set<string>([
  'id',
  'tenantId',
  'listId',
  'projectId',
  'parentId',
  'itemType',
  'name',
  'weight',
  'startDate',
  'dueDate',
  'completedDate',
  'assigneeId',
  'description',
  'checklist',
  'breakdownEnabled',
  'breakdownItems',
  'priority',
  'status',
  'completed',
  'attachments',
  'timeLogs',
  'history',
  'comments',
  'impediments',
  'order',
  'effortSize',
  'estimatedHours',
  'blockedByIds',
  'dependencies',
  'recurrence',
  'mentionedProfileIds',
  'mentionedUids',
  'ownerUid',
  'memberUids',
  'createdAt',
  'updatedAt',
]);

export const GESTOR_ALLOWED_UPDATE_KEYS = new Set([
  'listId',
  'parentId',
  'itemType',
  'name',
  'weight',
  'startDate',
  'dueDate',
  'completedDate',
  'assigneeId',
  'description',
  'checklist',
  'breakdownEnabled',
  'breakdownItems',
  'priority',
  'status',
  'completed',
  'attachments',
  'timeLogs',
  'history',
  'comments',
  'impediments',
  'order',
  'effortSize',
  'estimatedHours',
  'blockedByIds',
  'dependencies',
  'recurrence',
  'mentionedProfileIds',
  'mentionedUids',
  'memberUids',
  'updatedAt',
]);

export const OPERADOR_ALLOWED_UPDATE_KEYS = new Set([
  'listId',
  'parentId',
  'itemType',
  'name',
  'weight',
  'startDate',
  'dueDate',
  'completedDate',
  'assigneeId',
  'description',
  'checklist',
  'breakdownEnabled',
  'breakdownItems',
  'priority',
  'status',
  'completed',
  'attachments',
  'timeLogs',
  'history',
  'comments',
  'impediments',
  'order',
  'effortSize',
  'estimatedHours',
  'blockedByIds',
  'dependencies',
  'recurrence',
  'mentionedProfileIds',
  'mentionedUids',
  'memberUids',
  'updatedAt',
]);

export const ASSISTENTE_ALLOWED_UPDATE_KEYS = new Set([
  'description',
  'checklist',
  'breakdownEnabled',
  'breakdownItems',
  'priority',
  'status',
  'completed',
  'completedDate',
  'attachments',
  'timeLogs',
  'history',
  'comments',
  'impediments',
  'effortSize',
  'estimatedHours',
  'mentionedProfileIds',
  'mentionedUids',
  'updatedAt',
]);

export interface WorkItemPathVariables {
  rawTenantId: string;
  cleanTenantId: string;
  tenantIdChangedBySanitizer: boolean;
  rawItemId: string;
  cleanItemId: string;
  itemIdChangedBySanitizer: boolean;
  projectId: string;
  listId: string;
  authUid: string | null;
  documentPath: string;
  collectionPath: string;
  projectPath: string;
  listPath: string;
  memberPath: string | null;
}

export interface InspectedDocResult {
  readable: boolean;
  exists: boolean;
  data?: Record<string, unknown>;
  readError?: string;
}

export interface RuleEvaluationReport {
  ruleVerdict: 'likely_allowed' | 'likely_denied' | 'indeterminate';
  passedChecks: string[];
  failedChecks: string[];
  disallowedKeys?: string[];
  missingExistingKeys?: string[];
}

export function buildWorkItemPathVariables(params: {
  rawTenantId: string;
  cleanTenantId: string;
  rawItemId: string;
  cleanItemId: string;
  projectId: string;
  listId: string;
  authUid: string | null;
}): WorkItemPathVariables {
  const {
    rawTenantId,
    cleanTenantId,
    rawItemId,
    cleanItemId,
    projectId,
    listId,
    authUid,
  } = params;
  return {
    rawTenantId,
    cleanTenantId,
    tenantIdChangedBySanitizer: rawTenantId !== cleanTenantId,
    rawItemId,
    cleanItemId,
    itemIdChangedBySanitizer: rawItemId !== cleanItemId,
    projectId,
    listId,
    authUid,
    documentPath: `tenants/${cleanTenantId}/items/${cleanItemId}`,
    collectionPath: `tenants/${cleanTenantId}/items`,
    projectPath: `tenants/${cleanTenantId}/projects/${projectId}`,
    listPath: `tenants/${cleanTenantId}/lists/${listId}`,
    memberPath: authUid ? `tenants/${cleanTenantId}/members/${authUid}` : null,
  };
}

export function isMemberResponsibleForProjectDoc(params: {
  authUid: string | null;
  memberData?: Record<string, unknown>;
  projectData?: Record<string, unknown>;
}): boolean {
  const { authUid, memberData, projectData } = params;
  if (!projectData) return false;
  const respUids = projectData.responsibleUids;
  if (authUid && Array.isArray(respUids) && respUids.includes(authUid)) {
    return true;
  }
  const memberProfileId =
    typeof memberData?.profileId === 'string' && memberData.profileId.trim().length > 0
      ? memberData.profileId.trim()
      : null;
  const memberIds = projectData.memberIds;
  const respOpIds = projectData.responsibleOperatorIds;
  if (
    memberProfileId &&
    Array.isArray(memberIds) &&
    Array.isArray(respOpIds) &&
    memberIds.includes(memberProfileId) &&
    respOpIds.includes(memberProfileId)
  ) {
    return true;
  }
  return false;
}

export function formatRuleEvaluationDiagnosticHint(report: RuleEvaluationReport): string | null {
  if (report.failedChecks.length === 0) return null;
  for (const check of report.failedChecks) {
    if (check.includes('email_verified is false')) {
      return 'E-mail ainda não verificado na autenticação.';
    }
    if (check.includes('members/') && check.includes('does not exist')) {
      return 'Vínculo de membro ausente no tenant (clique em Ressincronizar acesso ou recarregue a página).';
    }
    if (check.includes('member status is')) {
      return 'Seu perfil está inativo ou suspenso neste tenant.';
    }
    if (check.includes('isProjectResponsibleOperator()')) {
      return 'Apenas o Operador responsável pelo projeto ou o Gestor pode criar ou alterar estrutura/datas/responsável.';
    }
    if (check.includes('isTenantOperatorOrGestor()') || check.includes('isTenantOperationalWriter()')) {
      return 'Seu perfil atual no servidor não possui permissão para esta operação.';
    }
    if (check.includes('existing_doc_missing')) {
      return 'A tarefa não foi encontrada no servidor (pode ter sido removida ou ainda não sincronizada).';
    }
    if (check.includes('document_already_exists')) {
      return 'Já existe uma tarefa com este identificador no servidor.';
    }
    if (check.includes('exists(project)')) {
      return 'Projeto de destino não encontrado no servidor.';
    }
    if (check.includes('exists(list)')) {
      return 'Lista de destino não encontrada no servidor.';
    }
    if (check.includes('rejects keys:')) {
      return 'Seu perfil não tem permissão para alterar um dos campos editados.';
    }
    if (check.includes('unable to read members/')) {
      return 'Não foi possível verificar seu vínculo de membro no servidor (tente ressincronizar o acesso ou recarregar a página).';
    }
    if (check.includes('existing_doc_read:')) {
      return 'Não foi possível ler a atividade atual no servidor para validar a edição.';
    }
    if (check.includes('immutable_field:')) {
      return 'Os identificadores internos desta atividade divergem do registro no servidor.';
    }
    if (check.includes('isValidWorkItem')) {
      const detail = check.replace(/^isValidWorkItem(?:\([^)]*\))?:\s*/, '').trim();
      return detail
        ? `Validação da atividade no servidor recusada (${detail}).`
        : 'Os dados desta atividade não passaram na validação do servidor.';
    }
  }
  return null;
}

export function evaluateCreateWorkItemRulePreconditions(params: {
  authUid: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  memberDoc: InspectedDocResult;
  projectDoc: InspectedDocResult;
  listDoc: InspectedDocResult;
  existingItemDoc: InspectedDocResult;
  payload: Record<string, unknown>;
  cleanTenantId: string;
  cleanItemId: string;
}): RuleEvaluationReport {
  const {
    authUid,
    emailVerified,
    isAdmin,
    memberDoc,
    projectDoc,
    listDoc,
    existingItemDoc,
    payload,
    cleanTenantId,
    cleanItemId,
  } = params;

  const passedChecks: string[] = [];
  const failedChecks: string[] = [];

  if (!authUid) {
    failedChecks.push('isSignedIn(): auth.currentUser is null');
  } else if (!emailVerified) {
    failedChecks.push('isAuthed(): request.auth.token.email_verified is false');
  } else {
    passedChecks.push('isAuthed(): signed in with verified email');
  }

  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(cleanTenantId)) {
    failedChecks.push(`isValidId(tenantId): "${cleanTenantId}" failed ID regex`);
  } else {
    passedChecks.push(`isValidId(tenantId): "${cleanTenantId}"`);
  }

  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(cleanItemId)) {
    failedChecks.push(`isValidId(itemId): "${cleanItemId}" failed ID regex`);
  } else {
    passedChecks.push(`isValidId(itemId): "${cleanItemId}"`);
  }

  if (existingItemDoc.readable && existingItemDoc.exists) {
    failedChecks.push(
      `document_already_exists: tenants/${cleanTenantId}/items/${cleanItemId} already exists, so setDoc() triggers allow update instead of allow create (and createdAt == existing().createdAt fails)`
    );
  } else if (existingItemDoc.readable && !existingItemDoc.exists) {
    passedChecks.push('target item document does not exist yet (allow create applies)');
  }

  if (isAdmin) {
    passedChecks.push('isTenantOperatorOrGestor(): bypassed via isAdmin()');
  } else if (!memberDoc.readable) {
    failedChecks.push(
      `isTenantActiveMember(): unable to read members/${authUid ?? 'none'} (${memberDoc.readError ?? 'unknown error'})`
    );
  } else if (!memberDoc.exists) {
    failedChecks.push(`isTenantActiveMember(): members/${authUid} does not exist`);
  } else {
    const mStatus = memberDoc.data?.status;
    const mRole = memberDoc.data?.role;
    if (mStatus !== 'ativo') {
      failedChecks.push(`isTenantActiveMember(): member status is "${String(mStatus)}", expected "ativo"`);
    } else if (mRole !== 'gestor' && mRole !== 'operador') {
      failedChecks.push(
        `isTenantOperatorOrGestor(): member role is "${String(mRole)}", expected "gestor" or "operador"`
      );
    } else if (mRole === 'operador') {
      if (projectDoc.readable && projectDoc.exists) {
        if (
          !isMemberResponsibleForProjectDoc({
            authUid,
            memberData: memberDoc.data,
            projectData: projectDoc.data,
          })
        ) {
          failedChecks.push(
            `isProjectResponsibleOperator(): uid "${authUid ?? 'none'}" (profileId "${String(memberDoc.data?.profileId ?? 'none')}") missing in project responsibleUids and responsibleOperatorIds`
          );
        } else {
          passedChecks.push('isProjectResponsibleOperator(): active operador responsible for project');
        }
      } else {
        passedChecks.push(`isTenantOperatorOrGestor(): active ${String(mRole)}`);
      }
    } else {
      passedChecks.push(`isTenantOperatorOrGestor(): active ${String(mRole)}`);
    }
  }

  if (projectDoc.readable && !projectDoc.exists) {
    failedChecks.push(
      `exists(project): tenants/${cleanTenantId}/projects/${String(payload.projectId ?? '')} does not exist`
    );
  } else if (projectDoc.readable && projectDoc.exists) {
    passedChecks.push(`exists(project): ${String(payload.projectId ?? '')}`);
  }

  if (listDoc.readable && !listDoc.exists) {
    failedChecks.push(
      `exists(list): tenants/${cleanTenantId}/lists/${String(payload.listId ?? '')} does not exist`
    );
  } else if (listDoc.readable && listDoc.exists) {
    passedChecks.push(`exists(list): ${String(payload.listId ?? '')}`);
  }

  if (payload.id !== cleanItemId) {
    failedChecks.push(`isValidWorkItem(): payload.id (${String(payload.id)}) !== path itemId (${cleanItemId})`);
  }
  if (payload.tenantId !== cleanTenantId) {
    failedChecks.push(
      `isValidWorkItem(): payload.tenantId (${String(payload.tenantId)}) !== path tenantId (${cleanTenantId})`
    );
  }
  if (typeof payload.ownerUid !== 'string' || !BLUEPRINT_LIMITS.ID_PATTERN.test(payload.ownerUid)) {
    failedChecks.push(`isValidWorkItem(): invalid ownerUid "${String(payload.ownerUid)}"`);
  }
  if (!Array.isArray(payload.memberUids) || payload.memberUids.length > BLUEPRINT_LIMITS.MEMBER_UIDS_MAX) {
    failedChecks.push(
      `isValidWorkItem(): memberUids invalid or exceeds ${BLUEPRINT_LIMITS.MEMBER_UIDS_MAX}`
    );
  }

  const indeterminate = !memberDoc.readable || !projectDoc.readable || !listDoc.readable;
  const ruleVerdict =
    failedChecks.length > 0
      ? 'likely_denied'
      : indeterminate
        ? 'indeterminate'
        : 'likely_allowed';

  return { ruleVerdict, passedChecks, failedChecks };
}

function isFirestoreTimestampLike(val: unknown): boolean {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return typeof obj.seconds === 'number' || typeof obj.toDate === 'function';
}

const VALID_ITEM_TYPES = new Set(['etapa', 'tarefa', 'marco']);
const VALID_PRIORITIES = new Set(['baixa', 'normal', 'alta', 'urgente']);
const VALID_STATUSES = new Set(['pendente', 'em_andamento', 'revisao', 'concluido', 'encerrado']);

export function evaluateUpdateWorkItemRulePreconditions(params: {
  authUid: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  memberDoc: InspectedDocResult;
  projectDoc?: InspectedDocResult;
  existingItemDoc: InspectedDocResult;
  patchKeys: string[];
  patchPayload?: Record<string, unknown>;
  cleanTenantId: string;
  cleanItemId: string;
}): RuleEvaluationReport {
  const {
    authUid,
    emailVerified,
    isAdmin,
    memberDoc,
    projectDoc,
    existingItemDoc,
    patchKeys,
    patchPayload,
    cleanTenantId,
    cleanItemId,
  } = params;

  const passedChecks: string[] = [];
  const failedChecks: string[] = [];
  const disallowedKeys: string[] = [];
  const missingExistingKeys: string[] = [];

  if (!authUid) {
    failedChecks.push('isSignedIn(): auth.currentUser is null');
  } else if (!emailVerified) {
    failedChecks.push('isAuthed(): request.auth.token.email_verified is false');
  } else {
    passedChecks.push('isAuthed(): signed in with verified email');
  }

  let effectiveRole: string | null = isAdmin ? 'superadmin' : null;
  if (isAdmin) {
    passedChecks.push('role: bypassed via isAdmin()');
  } else if (!memberDoc.readable) {
    failedChecks.push(
      `isTenantActiveMember(): unable to read members/${authUid ?? 'none'} (${memberDoc.readError ?? 'unknown error'})`
    );
  } else if (!memberDoc.exists) {
    failedChecks.push(`isTenantActiveMember(): members/${authUid} does not exist`);
  } else {
    const mStatus = memberDoc.data?.status;
    const mRole = typeof memberDoc.data?.role === 'string' ? memberDoc.data.role : null;
    effectiveRole = mRole;
    if (mStatus !== 'ativo') {
      failedChecks.push(`isTenantActiveMember(): member status is "${String(mStatus)}", expected "ativo"`);
    } else if (!mRole || !['gestor', 'operador', 'assistente'].includes(mRole)) {
      failedChecks.push(
        `isTenantOperationalWriter(): member role "${String(mRole)}" cannot update items`
      );
    } else {
      passedChecks.push(`isTenantOperationalWriter(): active ${mRole}`);
    }
  }

  const allowedKeys =
    effectiveRole === 'superadmin' || effectiveRole === 'gestor'
      ? GESTOR_ALLOWED_UPDATE_KEYS
      : effectiveRole === 'operador'
        ? OPERADOR_ALLOWED_UPDATE_KEYS
        : effectiveRole === 'assistente'
          ? ASSISTENTE_ALLOWED_UPDATE_KEYS
          : new Set<string>();

  if (effectiveRole && allowedKeys.size > 0) {
    for (const k of patchKeys) {
      if (!allowedKeys.has(k)) {
        disallowedKeys.push(k);
      }
    }
    if (disallowedKeys.length > 0) {
      failedChecks.push(
        `affectedKeys().hasOnly() for role "${effectiveRole}" rejects keys: [${disallowedKeys.join(', ')}]`
      );
    } else {
      passedChecks.push(`affectedKeys() permitted for role "${effectiveRole}"`);
    }
  }

  const requiresResponsibleOperator =
    !isAdmin &&
    effectiveRole === 'operador' &&
    patchKeys.some((k) => !ASSISTENTE_ALLOWED_UPDATE_KEYS.has(k));

  if (requiresResponsibleOperator && projectDoc && projectDoc.readable) {
    if (!projectDoc.exists) {
      failedChecks.push(
        `isProjectResponsibleOperator(): project "${String(existingItemDoc.data?.projectId ?? '')}" does not exist`
      );
    } else {
      if (
        !isMemberResponsibleForProjectDoc({
          authUid,
          memberData: memberDoc.data,
          projectData: projectDoc.data,
        })
      ) {
        failedChecks.push(
          `isProjectResponsibleOperator(): uid "${authUid ?? 'none'}" (profileId "${String(memberDoc.data?.profileId ?? 'none')}") missing in project responsibleUids and responsibleOperatorIds for non-operational update`
        );
      } else {
        passedChecks.push('isProjectResponsibleOperator(): active operador responsible for project');
      }
    }
  }

  if (!existingItemDoc.readable) {
    failedChecks.push(
      `existing_doc_read: unable to read tenants/${cleanTenantId}/items/${cleanItemId} (${existingItemDoc.readError ?? 'unknown error'})`
    );
  } else if (!existingItemDoc.exists || !existingItemDoc.data) {
    failedChecks.push(
      `existing_doc_missing: tenants/${cleanTenantId}/items/${cleanItemId} does not exist (updateDoc/batch.update on missing doc is denied)`
    );
  } else {
    passedChecks.push(`existing_doc_present: ${cleanItemId}`);
    const data = existingItemDoc.data;
    const merged: Record<string, unknown> = { ...data, ...(patchPayload ?? {}) };
    for (const reqKey of WORK_ITEM_REQUIRED_FIELDS) {
      if (!(reqKey in merged)) {
        missingExistingKeys.push(reqKey);
      }
    }
    if (missingExistingKeys.length > 0) {
      failedChecks.push(
        `isValidWorkItem(incoming()): missing required fields: [${missingExistingKeys.join(', ')}]`
      );
    }
    if (data.id !== cleanItemId) {
      failedChecks.push(`immutable_field: existing().id (${String(data.id)}) !== itemId (${cleanItemId})`);
    }
    if (data.tenantId !== cleanTenantId) {
      failedChecks.push(
        `immutable_field: existing().tenantId (${String(data.tenantId)}) !== tenantId (${cleanTenantId})`
      );
    }
    if ('createdAt' in data && !isFirestoreTimestampLike(data.createdAt)) {
      failedChecks.push(
        `isValidWorkItem(): existing().createdAt is not a Firestore timestamp (${typeof data.createdAt})`
      );
    }
    if (typeof merged.listId !== 'string' || !BLUEPRINT_LIMITS.ID_PATTERN.test(merged.listId)) {
      failedChecks.push(`isValidWorkItem(): invalid listId "${String(merged.listId)}"`);
    }
    if (typeof merged.projectId !== 'string' || !BLUEPRINT_LIMITS.ID_PATTERN.test(merged.projectId)) {
      failedChecks.push(`isValidWorkItem(): invalid projectId "${String(merged.projectId)}"`);
    }
    if (
      'parentId' in merged &&
      merged.parentId !== null &&
      (typeof merged.parentId !== 'string' || !BLUEPRINT_LIMITS.ID_PATTERN.test(merged.parentId))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid parentId "${String(merged.parentId)}"`);
    }
    if (
      'assigneeId' in merged &&
      merged.assigneeId !== null &&
      (typeof merged.assigneeId !== 'string' || !BLUEPRINT_LIMITS.ID_PATTERN.test(merged.assigneeId))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid assigneeId "${String(merged.assigneeId)}"`);
    }
    if (typeof merged.itemType !== 'string' || !VALID_ITEM_TYPES.has(merged.itemType)) {
      failedChecks.push(`isValidWorkItem(): invalid itemType "${String(merged.itemType)}"`);
    }
    if (typeof merged.priority !== 'string' || !VALID_PRIORITIES.has(merged.priority)) {
      failedChecks.push(`isValidWorkItem(): invalid priority "${String(merged.priority)}"`);
    }
    if (typeof merged.status !== 'string' || !VALID_STATUSES.has(merged.status)) {
      failedChecks.push(`isValidWorkItem(): invalid status "${String(merged.status)}"`);
    }
    if (typeof merged.completed !== 'boolean') {
      failedChecks.push(`isValidWorkItem(): completed is "${typeof merged.completed}", expected boolean`);
    }
    if (
      typeof merged.name !== 'string' ||
      merged.name.length < 1 ||
      merged.name.length > BLUEPRINT_LIMITS.WORK_ITEM_NAME_MAX
    ) {
      failedChecks.push(`isValidWorkItem(): invalid name length`);
    }
    if (
      typeof merged.description !== 'string' ||
      merged.description.length > BLUEPRINT_LIMITS.WORK_ITEM_DESC_MAX
    ) {
      failedChecks.push(`isValidWorkItem(): invalid description`);
    }
    if (
      typeof merged.order !== 'number' ||
      merged.order < 0 ||
      merged.order > 100000
    ) {
      failedChecks.push(`isValidWorkItem(): invalid order "${String(merged.order)}"`);
    }
    if (
      typeof merged.ownerUid !== 'string' ||
      !BLUEPRINT_LIMITS.ID_PATTERN.test(merged.ownerUid)
    ) {
      failedChecks.push(`isValidWorkItem(): invalid ownerUid "${String(merged.ownerUid)}"`);
    }
    if (
      !Array.isArray(merged.memberUids) ||
      merged.memberUids.length > BLUEPRINT_LIMITS.MEMBER_UIDS_MAX ||
      (merged.memberUids.length > 0 && typeof merged.memberUids[0] !== 'string')
    ) {
      failedChecks.push(`isValidWorkItem(): invalid memberUids`);
    }
    const unknownKeys = Object.keys(merged).filter((k) => !WORK_ITEM_ALLOWED_FIELDS.has(k));
    if (unknownKeys.length > 0) {
      failedChecks.push(
        `isValidWorkItem(): unexpected fields not allowed by hasOnly: [${unknownKeys.join(', ')}]`
      );
    }
    if (
      'weight' in merged &&
      merged.weight !== null &&
      (typeof merged.weight !== 'number' || Number.isNaN(merged.weight) || merged.weight < 0 || merged.weight > 1000)
    ) {
      failedChecks.push(`isValidWorkItem(): invalid weight "${String(merged.weight)}"`);
    }
    if (
      'effortSize' in merged &&
      merged.effortSize !== null &&
      (typeof merged.effortSize !== 'string' ||
        !['PP', 'P', 'M', 'G', 'GG', 'manual'].includes(merged.effortSize))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid effortSize "${String(merged.effortSize)}"`);
    }
    if (
      'estimatedHours' in merged &&
      merged.estimatedHours !== null &&
      (typeof merged.estimatedHours !== 'number' ||
        !Number.isFinite(merged.estimatedHours) ||
        merged.estimatedHours < 0 ||
        merged.estimatedHours > 2000)
    ) {
      failedChecks.push(`isValidWorkItem(): invalid estimatedHours "${String(merged.estimatedHours)}"`);
    }
    for (const dateField of ['startDate', 'dueDate', 'completedDate'] as const) {
      if (
        dateField in merged &&
        merged[dateField] !== null &&
        (typeof merged[dateField] !== 'string' || (merged[dateField] as string).length > 20)
      ) {
        failedChecks.push(`isValidWorkItem(): invalid ${dateField} "${String(merged[dateField])}"`);
      }
    }
    if (
      !Array.isArray(merged.checklist) ||
      merged.checklist.length > 50 ||
      (merged.checklist.length > 0 &&
        (typeof merged.checklist[0] !== 'object' || merged.checklist[0] === null || Array.isArray(merged.checklist[0])))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid checklist array`);
    }
    if (
      'breakdownEnabled' in merged &&
      merged.breakdownEnabled !== null &&
      typeof merged.breakdownEnabled !== 'boolean'
    ) {
      failedChecks.push(`isValidWorkItem(): invalid breakdownEnabled "${String(merged.breakdownEnabled)}"`);
    }
    if (
      'breakdownItems' in merged &&
      merged.breakdownItems !== null &&
      (!Array.isArray(merged.breakdownItems) ||
        merged.breakdownItems.length > 50 ||
        (merged.breakdownItems.length > 0 &&
          (typeof merged.breakdownItems[0] !== 'object' ||
            merged.breakdownItems[0] === null ||
            Array.isArray(merged.breakdownItems[0]))))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid breakdownItems array`);
    }
    if (
      !Array.isArray(merged.attachments) ||
      merged.attachments.length > 30 ||
      (merged.attachments.length > 0 &&
        (typeof merged.attachments[0] !== 'object' ||
          merged.attachments[0] === null ||
          Array.isArray(merged.attachments[0])))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid attachments array`);
    }
    if (
      'timeLogs' in merged &&
      merged.timeLogs !== null &&
      (!Array.isArray(merged.timeLogs) ||
        merged.timeLogs.length > 80 ||
        (merged.timeLogs.length > 0 &&
          (typeof merged.timeLogs[0] !== 'object' ||
            merged.timeLogs[0] === null ||
            Array.isArray(merged.timeLogs[0]))))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid timeLogs array`);
    }
    if (
      'blockedByIds' in merged &&
      merged.blockedByIds !== null &&
      (!Array.isArray(merged.blockedByIds) ||
        merged.blockedByIds.length > 30 ||
        (merged.blockedByIds.length > 0 && typeof merged.blockedByIds[0] !== 'string'))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid blockedByIds array`);
    }
    if (
      'dependencies' in merged &&
      merged.dependencies !== null &&
      (!Array.isArray(merged.dependencies) ||
        merged.dependencies.length > 30 ||
        (merged.dependencies.length > 0 &&
          (typeof merged.dependencies[0] !== 'object' ||
            merged.dependencies[0] === null ||
            Array.isArray(merged.dependencies[0]))))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid dependencies array`);
    }
    if (
      !Array.isArray(merged.history) ||
      merged.history.length > BLUEPRINT_LIMITS.HISTORY_MAX ||
      (merged.history.length > 0 && (typeof merged.history[0] !== 'object' || merged.history[0] === null))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid history array`);
    }
    if (
      'comments' in merged &&
      merged.comments !== null &&
      (!Array.isArray(merged.comments) ||
        merged.comments.length > BLUEPRINT_LIMITS.COMMENTS_MAX ||
        (merged.comments.length > 0 &&
          (typeof merged.comments[0] !== 'object' ||
            merged.comments[0] === null ||
            Array.isArray(merged.comments[0]))))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid comments array`);
    }
    if (
      'impediments' in merged &&
      merged.impediments !== null &&
      (!Array.isArray(merged.impediments) ||
        merged.impediments.length > BLUEPRINT_LIMITS.IMPEDIMENTS_MAX ||
        (merged.impediments.length > 0 &&
          (typeof merged.impediments[0] !== 'object' ||
            merged.impediments[0] === null ||
            Array.isArray(merged.impediments[0]))))
    ) {
      failedChecks.push(`isValidWorkItem(): invalid impediments array`);
    }
    if ('recurrence' in merged && merged.recurrence !== null) {
      const rec = merged.recurrence as Record<string, unknown>;
      const recAllowed = new Set(['frequency', 'lastSpawnedItemId', 'originItemId', 'occurrenceNumber']);
      const recKeys =
        typeof rec === 'object' && rec !== null && !Array.isArray(rec) ? Object.keys(rec) : null;
      const validRec =
        recKeys !== null &&
        recKeys.includes('frequency') &&
        recKeys.every((k) => recAllowed.has(k)) &&
        typeof rec.frequency === 'string' &&
        ['semanal', 'quinzenal', 'mensal'].includes(rec.frequency);
      if (!validRec) {
        failedChecks.push(`isValidWorkItem(): invalid recurrence map`);
      }
    }
    for (const mentionField of ['mentionedProfileIds', 'mentionedUids'] as const) {
      if (
        mentionField in merged &&
        merged[mentionField] !== null &&
        (!Array.isArray(merged[mentionField]) ||
          (merged[mentionField] as unknown[]).length > BLUEPRINT_LIMITS.MENTIONS_MAX ||
          ((merged[mentionField] as unknown[]).length > 0 &&
            typeof (merged[mentionField] as unknown[])[0] !== 'string'))
      ) {
        failedChecks.push(`isValidWorkItem(): invalid ${mentionField} array`);
      }
    }
  }

  const indeterminate =
    !memberDoc.readable ||
    !existingItemDoc.readable ||
    (requiresResponsibleOperator && Boolean(projectDoc) && !projectDoc?.readable);
  const ruleVerdict =
    failedChecks.length > 0
      ? 'likely_denied'
      : indeterminate
        ? 'indeterminate'
        : 'likely_allowed';

  return {
    ruleVerdict,
    passedChecks,
    failedChecks,
    disallowedKeys,
    missingExistingKeys,
  };
}

export interface MemberConsistencyResult {
  isConsistent: boolean;
  userMissingInRemoteTenant: boolean;
  userMissingInLocalTenant: boolean;
  userMissingActiveMemberDoc: boolean;
  divergentUids: string[];
  warningMessage: string | null;
}

export function evaluateMemberUidsConsistency(params: {
  currentUid: string | null;
  isSuperAdmin: boolean;
  localOwnerUid: string | null;
  localMemberUids: string[];
  remoteOwnerUid: string | null;
  remoteMemberUids: string[];
  memberDocActive: boolean;
}): MemberConsistencyResult {
  const {
    currentUid,
    isSuperAdmin,
    localOwnerUid,
    localMemberUids,
    remoteOwnerUid,
    remoteMemberUids,
    memberDocActive,
  } = params;

  const remoteSet = new Set(remoteMemberUids);
  const localSet = new Set(localMemberUids);
  const divergentSet = new Set<string>();
  for (const uid of remoteSet) {
    if (!localSet.has(uid)) divergentSet.add(uid);
  }
  for (const uid of localSet) {
    if (!remoteSet.has(uid)) divergentSet.add(uid);
  }
  const divergentUids = Array.from(divergentSet);

  if (!currentUid) {
    return {
      isConsistent: false,
      userMissingInRemoteTenant: true,
      userMissingInLocalTenant: true,
      userMissingActiveMemberDoc: true,
      divergentUids,
      warningMessage: 'Aviso preventivo: nenhum usuário autenticado para validar acesso ao tenant.',
    };
  }

  const userInRemote = remoteSet.has(currentUid) || remoteOwnerUid === currentUid;
  const userInLocal = localSet.has(currentUid) || localOwnerUid === currentUid;
  const userMissingInRemoteTenant = !userInRemote;
  const userMissingInLocalTenant = !userInLocal;
  const userMissingActiveMemberDoc = !memberDocActive;

  if (isSuperAdmin) {
    return {
      isConsistent: true,
      userMissingInRemoteTenant,
      userMissingInLocalTenant,
      userMissingActiveMemberDoc,
      divergentUids,
      warningMessage: null,
    };
  }

  if (userMissingInRemoteTenant) {
    return {
      isConsistent: false,
      userMissingInRemoteTenant,
      userMissingInLocalTenant,
      userMissingActiveMemberDoc,
      divergentUids,
      warningMessage:
        'Aviso preventivo: seu usuário ainda não consta na lista de membros autorizados (memberUids) deste tenant no Firestore. Novas ações podem falhar até a ressincronização.',
    };
  }

  if (userMissingActiveMemberDoc) {
    return {
      isConsistent: false,
      userMissingInRemoteTenant,
      userMissingInLocalTenant,
      userMissingActiveMemberDoc,
      divergentUids,
      warningMessage:
        'Aviso preventivo: seu vínculo de membro ativo no Firestore ainda não foi confirmado para este tenant. Clique em "Ressincronizar acesso" ou solicite ao Gestor.',
    };
  }

  if (userMissingInLocalTenant) {
    return {
      isConsistent: false,
      userMissingInRemoteTenant,
      userMissingInLocalTenant,
      userMissingActiveMemberDoc,
      divergentUids,
      warningMessage:
        'Aviso preventivo: a lista local de membros autorizados (memberUids) divergiu dos dados do Firestore e ainda não inclui seu UID.',
    };
  }

  return {
    isConsistent: true,
    userMissingInRemoteTenant: false,
    userMissingInLocalTenant: false,
    userMissingActiveMemberDoc: false,
    divergentUids,
    warningMessage: null,
  };
}

