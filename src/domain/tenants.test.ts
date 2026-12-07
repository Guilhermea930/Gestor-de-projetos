import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canChangeTenantUserRole,
  canChangeTenantUserStatus,
  canChangeTenantUserTitle,
  canCreateTenantUser,
  createTenantWithGestor,
  getTenantSeatUsage,
  getUserSeatCategory,
  inviteUserToTenant,
  isTenantActive,
  isTenantExpired,
} from './tenants';
import {
  canInviteUsers,
  canManageTenants,
  getAssignableUsers,
  isProjectVisibleToUser,
} from './permissions';
import { INITIAL_PROJECTS, INITIAL_TENANTS, INITIAL_USERS, TODAY_ISO } from '../data/seed';

test('superadmin and gestor permissions are separated across platform vs tenant', () => {
  assert.equal(canManageTenants('superadmin'), true);
  assert.equal(canManageTenants('gestor'), false);
  assert.equal(canInviteUsers('gestor'), true);
  assert.equal(canInviteUsers('superadmin'), false);
  assert.equal(canInviteUsers('operador'), false);
});

test('tenant contract expiration deactivates on exact expiration date', () => {
  const tenant = INITIAL_TENANTS[0];
  const expiringTenant = { ...tenant, expiresAt: '2026-11-26' };

  assert.equal(isTenantExpired(expiringTenant, '2026-11-25'), false);
  assert.equal(isTenantActive(expiringTenant, '2026-11-25'), true);

  // Deactivates ON the configured expiration day
  assert.equal(isTenantExpired(expiringTenant, '2026-11-26'), true);
  assert.equal(isTenantActive(expiringTenant, '2026-11-26'), false);
  assert.equal(isTenantActive(expiringTenant, '2026-11-27'), false);
});

test('creating tenant with initial gestor and enforcing operation & viewer user quotas', () => {
  const { tenant, gestor } = createTenantWithGestor({
    name: 'Acme Compliance',
    expiresAt: '2027-03-15',
    maxOperationUsers: 2,
    maxViewerUsers: 1,
    gestorName: 'Marcos Silva',
    gestorEmail: 'marcos@acme.com',
    createdAt: TODAY_ISO,
  });

  assert.equal(gestor.role, 'gestor');
  assert.equal(gestor.tenantId, tenant.id);
  assert.equal(getUserSeatCategory('gestor'), 'operation');
  assert.equal(getUserSeatCategory('operador'), 'operation');
  assert.equal(getUserSeatCategory('assistente'), 'operation');
  assert.equal(getUserSeatCategory('visualizador'), 'viewer');

  let users = [gestor];
  let usage = getTenantSeatUsage(tenant, users);
  assert.equal(usage.operationUsed, 1);
  assert.equal(usage.operationRemaining, 1);
  assert.equal(usage.viewerUsed, 0);
  assert.equal(usage.viewerRemaining, 1);

  // Invite 1 operador -> reaches maxOperationUsers (2/2)
  const op = inviteUserToTenant({
    tenant,
    users,
    name: 'Ana Paula',
    email: 'ana@acme.com',
    title: 'Analista',
    role: 'operador',
    referenceDateISO: TODAY_ISO,
  });
  users = [...users, op];
  usage = getTenantSeatUsage(tenant, users);
  assert.equal(usage.operationUsed, 2);
  assert.equal(usage.operationRemaining, 0);

  // Next operational invite (assistente) must be blocked
  const opBlocked = canCreateTenantUser({
    tenant,
    users,
    targetRole: 'assistente',
    email: 'pedro@acme.com',
    name: 'Pedro',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(opBlocked.allowed, false);
  assert.ok(opBlocked.reason?.includes('operação'));

  // Invite 1 visualizador -> reaches maxViewerUsers (1/1)
  const viewer = inviteUserToTenant({
    tenant,
    users,
    name: 'Roberto Auditor',
    email: 'roberto@acme.com',
    title: 'Diretor',
    role: 'visualizador',
    referenceDateISO: TODAY_ISO,
  });
  users = [...users, viewer];

  // 2nd visualizador must be blocked
  assert.throws(() =>
    inviteUserToTenant({
      tenant,
      users,
      name: 'Clara Auditora',
      email: 'clara@acme.com',
      title: 'Conselho',
      role: 'visualizador',
      referenceDateISO: TODAY_ISO,
    })
  );
});

test('inactivating a user replenishes a seat ticket and reactivation enforces quota', () => {
  const { tenant, gestor } = createTenantWithGestor({
    name: 'Beta Ops',
    expiresAt: '2027-06-30',
    maxOperationUsers: 2,
    maxViewerUsers: 1,
    gestorName: 'Carla Lima',
    gestorEmail: 'carla@beta.com',
    createdAt: TODAY_ISO,
  });

  const op1 = inviteUserToTenant({
    tenant,
    users: [gestor],
    name: 'Lucas Operador',
    email: 'lucas@beta.com',
    title: 'Operador',
    role: 'operador',
    referenceDateISO: TODAY_ISO,
  });
  let users = [gestor, { ...op1, status: 'ativo' as const }];

  // Full operation quota (2/2)
  assert.equal(getTenantSeatUsage(tenant, users).operationRemaining, 0);

  // Gestor cannot inactivate self
  const selfInactivate = canChangeTenantUserStatus({
    tenant,
    users,
    targetUser: gestor,
    nextActive: false,
    actorUserId: gestor.id,
    actorRole: 'gestor',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(selfInactivate.allowed, false);

  // Gestor inactivates Lucas -> ticket replenished (1/2)
  const inactivateOp = canChangeTenantUserStatus({
    tenant,
    users,
    targetUser: users[1],
    nextActive: false,
    actorUserId: gestor.id,
    actorRole: 'gestor',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(inactivateOp.allowed, true);

  users = users.map((u) => (u.id === op1.id ? { ...u, status: 'inativo' as const } : u));
  const afterInactivateUsage = getTenantSeatUsage(tenant, users);
  assert.equal(afterInactivateUsage.operationUsed, 1);
  assert.equal(afterInactivateUsage.operationRemaining, 1);
  assert.equal(afterInactivateUsage.inactiveCount, 1);

  // Inactive user is no longer assignable
  assert.equal(
    getAssignableUsers(users).some((u) => u.id === op1.id),
    false
  );

  // Freed ticket lets Gestor invite a new assistente
  const assist = inviteUserToTenant({
    tenant,
    users,
    name: 'Marina Assistente',
    email: 'marina@beta.com',
    title: 'Assistente',
    role: 'assistente',
    referenceDateISO: TODAY_ISO,
  });
  users = [...users, assist];
  assert.equal(getTenantSeatUsage(tenant, users).operationRemaining, 0);

  // Trying to reactivate Lucas while quota is full must be rejected
  const reactivateBlocked = canChangeTenantUserStatus({
    tenant,
    users,
    targetUser: users.find((u) => u.id === op1.id)!,
    nextActive: true,
    actorUserId: gestor.id,
    actorRole: 'gestor',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(reactivateBlocked.allowed, false);
  assert.ok(reactivateBlocked.reason?.includes('Limite de usuários de operação'));
});

test('superadmin can replace sole gestor on 1-seat tenant via inactivation and change roles across quotas', () => {
  const { tenant, gestor } = createTenantWithGestor({
    name: 'Solo Plan',
    expiresAt: '2027-06-30',
    maxOperationUsers: 1,
    maxViewerUsers: 1,
    gestorName: 'Rafael Antigo',
    gestorEmail: 'rafael@solo.com',
    createdAt: TODAY_ISO,
  });

  const viewer = inviteUserToTenant({
    tenant,
    users: [gestor],
    name: 'Bruno Leitor',
    email: 'bruno@solo.com',
    title: 'Auditor',
    role: 'visualizador',
    referenceDateISO: TODAY_ISO,
  });
  let users = [gestor, viewer];

  // Viewer -> operador blocked when operation quota is 1/1
  const promoteBlocked = canChangeTenantUserRole({
    tenant,
    users,
    targetUser: viewer,
    nextRole: 'operador',
    actorRole: 'superadmin',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(promoteBlocked.allowed, false);

  // SuperAdmin CAN inactivate sole gestor on 1-seat plan to free the ticket
  const superInactivateGestor = canChangeTenantUserStatus({
    tenant,
    users,
    targetUser: gestor,
    nextActive: false,
    actorRole: 'superadmin',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(superInactivateGestor.allowed, true);

  users = users.map((u) => (u.id === gestor.id ? { ...u, status: 'inativo' as const } : u));
  assert.equal(getTenantSeatUsage(tenant, users).operationRemaining, 1);

  // Now SuperAdmin can promote Bruno from visualizador -> gestor using the freed operation ticket
  const promoteAllowed = canChangeTenantUserRole({
    tenant,
    users,
    targetUser: viewer,
    nextRole: 'gestor',
    actorRole: 'superadmin',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(promoteAllowed.allowed, true);

  // Changing an inactive user's role across categories does not fail while inactive
  const inactiveRoleChange = canChangeTenantUserRole({
    tenant,
    users,
    targetUser: users.find((u) => u.id === gestor.id)!,
    nextRole: 'visualizador',
    actorRole: 'superadmin',
    referenceDateISO: TODAY_ISO,
  });
  assert.equal(inactiveRoleChange.allowed, true);
});

test('projects are strictly isolated per tenantId', () => {
  const alphaGestor = INITIAL_USERS.find((u) => u.id === 'u-gestor')!;
  const betaGestor = INITIAL_USERS.find((u) => u.id === 'u-beta-gestor')!;
  const neoconsig = INITIAL_PROJECTS.find((p) => p.id === 'proj-neoconsig')!;
  const betaProject = INITIAL_PROJECTS.find((p) => p.id === 'proj-beta-frota')!;

  assert.equal(isProjectVisibleToUser(neoconsig, alphaGestor), true);
  assert.equal(isProjectVisibleToUser(betaProject, alphaGestor), false);

  assert.equal(isProjectVisibleToUser(betaProject, betaGestor), true);
  assert.equal(isProjectVisibleToUser(neoconsig, betaGestor), false);
});

test('canChangeTenantUserTitle validates gestor/superadmin permissions, non-empty title, and 120-char clamp', () => {
  const alpha = INITIAL_TENANTS.find((t) => t.id === 'tenant-alpha')!;
  const gestor = INITIAL_USERS.find((u) => u.id === 'u-gestor')!;
  const operador = INITIAL_USERS.find((u) => u.id === 'u-operador')!;
  const betaOperador = INITIAL_USERS.find((u) => u.id === 'u-beta-gestor')!;

  const okByGestor = canChangeTenantUserTitle({
    tenant: alpha,
    targetUser: operador,
    nextTitle: '  Coordenador de Projetos  ',
    actorRole: 'gestor',
  });
  assert.equal(okByGestor.allowed, true);
  assert.equal(okByGestor.sanitizedTitle, 'Coordenador de Projetos');

  const okBySuperAdmin = canChangeTenantUserTitle({
    tenant: alpha,
    targetUser: gestor,
    nextTitle: 'A'.repeat(150),
    actorRole: 'superadmin',
  });
  assert.equal(okBySuperAdmin.allowed, true);
  assert.equal(okBySuperAdmin.sanitizedTitle.length, 120);

  const deniedOperador = canChangeTenantUserTitle({
    tenant: alpha,
    targetUser: operador,
    nextTitle: 'Nova Função',
    actorRole: 'operador',
  });
  assert.equal(deniedOperador.allowed, false);

  const deniedEmpty = canChangeTenantUserTitle({
    tenant: alpha,
    targetUser: operador,
    nextTitle: '   ',
    actorRole: 'gestor',
  });
  assert.equal(deniedEmpty.allowed, false);

  const deniedCrossTenant = canChangeTenantUserTitle({
    tenant: alpha,
    targetUser: betaOperador,
    nextTitle: 'Outra Função',
    actorRole: 'gestor',
  });
  assert.equal(deniedCrossTenant.allowed, false);
});
