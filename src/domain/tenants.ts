import type {
  Role,
  Team,
  Tenant,
  User,
  UserSeatCategory,
} from '../types/pm';

export interface TenantSeatUsage {
  operationUsed: number;
  operationMax: number;
  operationRemaining: number;
  viewerUsed: number;
  viewerMax: number;
  viewerRemaining: number;
  inactiveCount: number;
}

export function getUserSeatCategory(role: Role): UserSeatCategory {
  if (role === 'superadmin') return 'platform';
  if (role === 'visualizador') return 'viewer';
  return 'operation'; // gestor | operador | assistente
}

export function isSeatOccupyingUser(user: Pick<User, 'status'>): boolean {
  return user.status !== 'inativo';
}

export function isTenantExpired(
  tenant: Tenant,
  referenceDateISO: string
): boolean {
  if (!tenant.expiresAt) return false;
  return referenceDateISO >= tenant.expiresAt;
}

export function isTenantActive(
  tenant: Tenant,
  referenceDateISO: string
): boolean {
  if (tenant.manuallyDisabled) return false;
  return !isTenantExpired(tenant, referenceDateISO);
}

export function getTenantUsers(users: User[], tenantId: string): User[] {
  return users.filter((u) => u.tenantId === tenantId);
}

export function getTenantSeatUsage(
  tenant: Tenant,
  users: User[]
): TenantSeatUsage {
  const tenantUsers = getTenantUsers(users, tenant.id);
  const activeOrInvited = tenantUsers.filter((u) => isSeatOccupyingUser(u));
  const inactiveCount = tenantUsers.length - activeOrInvited.length;
  const operationUsed = activeOrInvited.filter(
    (u) => getUserSeatCategory(u.role) === 'operation'
  ).length;
  const viewerUsed = activeOrInvited.filter(
    (u) => getUserSeatCategory(u.role) === 'viewer'
  ).length;

  return {
    operationUsed,
    operationMax: tenant.maxOperationUsers,
    operationRemaining: Math.max(0, tenant.maxOperationUsers - operationUsed),
    viewerUsed,
    viewerMax: tenant.maxViewerUsers,
    viewerRemaining: Math.max(0, tenant.maxViewerUsers - viewerUsed),
    inactiveCount,
  };
}

export function canCreateTenantUser(params: {
  tenant: Tenant;
  users: User[];
  targetRole: Role;
  email: string;
  name: string;
  referenceDateISO: string;
}): { allowed: boolean; reason?: string } {
  const { tenant, users, targetRole, email, name, referenceDateISO } = params;

  if (!name.trim()) {
    return { allowed: false, reason: 'Informe o nome do usuário.' };
  }
  if (!email.trim() || !email.includes('@')) {
    return { allowed: false, reason: 'Informe um e-mail válido.' };
  }
  if (targetRole === 'superadmin') {
    return {
      allowed: false,
      reason: 'Não é permitido criar SuperAdmin dentro de um tenant.',
    };
  }
  if (!isTenantActive(tenant, referenceDateISO)) {
    return {
      allowed: false,
      reason: 'Este tenant está desativado por vencimento de contrato ou bloqueio.',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const tenantUsers = getTenantUsers(users, tenant.id);
  const existingByEmail = tenantUsers.find(
    (u) => u.email.trim().toLowerCase() === normalizedEmail
  );
  if (existingByEmail) {
    return {
      allowed: false,
      reason:
        existingByEmail.status === 'inativo'
          ? 'Já existe um usuário inativo com este e-mail neste tenant. Reative-o na lista abaixo.'
          : 'Já existe um usuário com este e-mail neste tenant.',
    };
  }

  const usage = getTenantSeatUsage(tenant, users);
  const category = getUserSeatCategory(targetRole);
  if (category === 'operation' && usage.operationRemaining <= 0) {
    return {
      allowed: false,
      reason: `Limite de usuários de operação (${usage.operationMax}) atingido pelas regras do tenant.`,
    };
  }
  if (category === 'viewer' && usage.viewerRemaining <= 0) {
    return {
      allowed: false,
      reason: `Limite de usuários de visualização (${usage.viewerMax}) atingido pelas regras do tenant.`,
    };
  }

  return { allowed: true };
}

export function canChangeTenantUserStatus(params: {
  tenant: Tenant;
  users: User[];
  targetUser: User;
  nextActive: boolean;
  actorUserId?: string;
  actorRole: Role;
  referenceDateISO: string;
}): { allowed: boolean; reason?: string } {
  const {
    tenant,
    users,
    targetUser,
    nextActive,
    actorUserId,
    actorRole,
    referenceDateISO,
  } = params;

  if (targetUser.role === 'superadmin' || targetUser.tenantId !== tenant.id) {
    return { allowed: false, reason: 'Usuário não pertence a este tenant.' };
  }

  const isSuperAdmin = actorRole === 'superadmin';
  if (!isSuperAdmin && actorRole !== 'gestor') {
    return {
      allowed: false,
      reason: 'Apenas Gestores do tenant ou SuperAdmin podem alterar o status de usuários.',
    };
  }

  const isCurrentlyInactive = targetUser.status === 'inativo';
  if (!nextActive) {
    if (isCurrentlyInactive) {
      return { allowed: true };
    }
    if (actorUserId && targetUser.id === actorUserId) {
      return {
        allowed: false,
        reason: 'Você não pode inativar sua própria conta em uso.',
      };
    }
    if (!isSuperAdmin && targetUser.role === 'gestor') {
      const otherActiveGestores = getTenantUsers(users, tenant.id).filter(
        (u) => u.id !== targetUser.id && u.role === 'gestor' && isSeatOccupyingUser(u)
      );
      if (otherActiveGestores.length === 0) {
        return {
          allowed: false,
          reason: 'Deve haver pelo menos um Gestor ativo no tenant.',
        };
      }
    }
    return { allowed: true };
  }

  // Reactivating user
  if (!isCurrentlyInactive) {
    return { allowed: true };
  }
  if (!isTenantActive(tenant, referenceDateISO)) {
    return {
      allowed: false,
      reason: 'Este tenant está desativado por vencimento de contrato ou bloqueio.',
    };
  }

  const usage = getTenantSeatUsage(tenant, users);
  const category = getUserSeatCategory(targetUser.role);
  if (category === 'operation' && usage.operationRemaining <= 0) {
    return {
      allowed: false,
      reason: `Limite de usuários de operação (${usage.operationMax}) atingido. Inative outro usuário ou amplie a cota para reativar.`,
    };
  }
  if (category === 'viewer' && usage.viewerRemaining <= 0) {
    return {
      allowed: false,
      reason: `Limite de usuários de visualização (${usage.viewerMax}) atingido. Inative outro usuário ou amplie a cota para reativar.`,
    };
  }

  return { allowed: true };
}

export function canChangeTenantUserRole(params: {
  tenant: Tenant;
  users: User[];
  targetUser: User;
  nextRole: Role;
  actorUserId?: string;
  actorRole: Role;
  referenceDateISO: string;
}): { allowed: boolean; reason?: string } {
  const {
    tenant,
    users,
    targetUser,
    nextRole,
    actorUserId,
    actorRole,
    referenceDateISO,
  } = params;

  if (targetUser.role === 'superadmin' || targetUser.tenantId !== tenant.id) {
    return { allowed: false, reason: 'Usuário não pertence a este tenant.' };
  }
  if (nextRole === 'superadmin') {
    return {
      allowed: false,
      reason: 'Não é permitido promover um usuário de tenant para SuperAdmin.',
    };
  }

  const isSuperAdmin = actorRole === 'superadmin';
  if (!isSuperAdmin && actorRole !== 'gestor') {
    return {
      allowed: false,
      reason: 'Apenas Gestores do tenant ou SuperAdmin podem alterar o tipo de usuário.',
    };
  }

  if (targetUser.role === nextRole) {
    return { allowed: true };
  }

  if (!isSuperAdmin && targetUser.role === 'gestor' && nextRole !== 'gestor') {
    if (actorUserId && targetUser.id === actorUserId) {
      return {
        allowed: false,
        reason: 'Você não pode alterar seu próprio perfil de Gestor.',
      };
    }
    const otherActiveGestores = getTenantUsers(users, tenant.id).filter(
      (u) => u.id !== targetUser.id && u.role === 'gestor' && isSeatOccupyingUser(u)
    );
    if (otherActiveGestores.length === 0) {
      return {
        allowed: false,
        reason: 'Deve haver pelo menos um Gestor ativo no tenant.',
      };
    }
  }

  if (isSeatOccupyingUser(targetUser)) {
    if (!isTenantActive(tenant, referenceDateISO)) {
      return {
        allowed: false,
        reason: 'Este tenant está desativado por vencimento de contrato ou bloqueio.',
      };
    }
    const currentCategory = getUserSeatCategory(targetUser.role);
    const nextCategory = getUserSeatCategory(nextRole);
    if (currentCategory !== nextCategory) {
      const usage = getTenantSeatUsage(tenant, users);
      if (nextCategory === 'operation' && usage.operationRemaining <= 0) {
        return {
          allowed: false,
          reason: `Limite de usuários de operação (${usage.operationMax}) atingido para mudar este usuário para Operação.`,
        };
      }
      if (nextCategory === 'viewer' && usage.viewerRemaining <= 0) {
        return {
          allowed: false,
          reason: `Limite de usuários de visualização (${usage.viewerMax}) atingido para mudar este usuário para Visualização.`,
        };
      }
    }
  }

  return { allowed: true };
}

export function canChangeTenantUserTitle(params: {
  tenant: Tenant;
  targetUser: User;
  nextTitle: string;
  actorRole: Role;
}): { allowed: boolean; sanitizedTitle: string; reason?: string } {
  const { tenant, targetUser, nextTitle, actorRole } = params;

  if (targetUser.role === 'superadmin' || targetUser.tenantId !== tenant.id) {
    return {
      allowed: false,
      sanitizedTitle: '',
      reason: 'Usuário não pertence a este tenant.',
    };
  }

  if (actorRole !== 'superadmin' && actorRole !== 'gestor') {
    return {
      allowed: false,
      sanitizedTitle: '',
      reason: 'Apenas Gestores do tenant ou SuperAdmin podem editar a função de um colaborador.',
    };
  }

  const sanitizedTitle = nextTitle.trim().slice(0, 120);
  if (!sanitizedTitle) {
    return {
      allowed: false,
      sanitizedTitle: '',
      reason: 'Informe o cargo ou função do colaborador.',
    };
  }

  return { allowed: true, sanitizedTitle };
}

export function buildUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function slugifyTenantName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'tenant';
}

export function createTenantWithGestor(params: {
  name: string;
  slug?: string;
  expiresAt: string | null;
  maxOperationUsers: number;
  maxViewerUsers: number;
  gestorName: string;
  gestorEmail: string;
  gestorTitle?: string;
  createdAt: string;
}): { tenant: Tenant; gestor: User; initialTeam: Team } {
  const cleanName = params.name.trim();
  const cleanGestorName = params.gestorName.trim();
  const cleanGestorEmail = params.gestorEmail.trim();

  if (!cleanName) {
    throw new Error('Informe o nome do tenant.');
  }
  if (params.maxOperationUsers < 1) {
    throw new Error('O tenant deve permitir pelo menos 1 usuário de operação (Gestor).');
  }
  if (params.maxViewerUsers < 0) {
    throw new Error('O número máximo de usuários de visualização não pode ser negativo.');
  }
  if (!cleanGestorName) {
    throw new Error('Informe o nome do usuário Gestor inicial.');
  }
  if (!cleanGestorEmail || !cleanGestorEmail.includes('@')) {
    throw new Error('Informe um e-mail válido para o usuário Gestor.');
  }

  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  const tenantId = `tenant-${stamp}-${rand}`;
  const gestorId = `u-${stamp}-${rand}`;
  const teamId = `team-${stamp}-${rand}`;

  const tenant: Tenant = {
    id: tenantId,
    name: cleanName,
    slug: params.slug?.trim() || slugifyTenantName(cleanName),
    expiresAt: params.expiresAt ? params.expiresAt.trim() : null,
    maxOperationUsers: params.maxOperationUsers,
    maxViewerUsers: params.maxViewerUsers,
    manuallyDisabled: false,
    createdAt: params.createdAt,
  };

  const gestor: User = {
    id: gestorId,
    tenantId,
    name: cleanGestorName,
    initials: buildUserInitials(cleanGestorName),
    role: 'gestor',
    title: params.gestorTitle?.trim() || 'Gestor do Tenant',
    email: cleanGestorEmail,
    status: 'ativo',
    invitedAt: params.createdAt,
  };

  const initialTeam: Team = {
    id: teamId,
    tenantId,
    name: 'Equipe Principal',
    code: cleanName.slice(0, 1).toUpperCase() || 'E',
    color: '#2563EB',
    memberIds: [gestorId],
  };

  return { tenant, gestor, initialTeam };
}

export function inviteUserToTenant(params: {
  tenant: Tenant;
  users: User[];
  name: string;
  email: string;
  title: string;
  role: Role;
  referenceDateISO: string;
}): User {
  const check = canCreateTenantUser({
    tenant: params.tenant,
    users: params.users,
    targetRole: params.role,
    email: params.email,
    name: params.name,
    referenceDateISO: params.referenceDateISO,
  });

  if (!check.allowed) {
    throw new Error(check.reason || 'Não foi possível convidar o usuário.');
  }

  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);

  return {
    id: `u-${stamp}-${rand}`,
    tenantId: params.tenant.id,
    name: params.name.trim(),
    initials: buildUserInitials(params.name),
    role: params.role,
    title: params.title.trim() || 'Membro do Tenant',
    email: params.email.trim(),
    status: 'convidado',
    invitedAt: params.referenceDateISO,
  };
}
