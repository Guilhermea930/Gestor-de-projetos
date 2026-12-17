import type { ItemType, ListType, Project, Role, ScheduleStatus, TaskList, User, WorkItem } from '../types/pm';

export interface RoleMetadata {
  role: Role;
  label: string;
  summary: string;
  capabilities: string[];
}

export const ROLE_METADATA: Record<Role, RoleMetadata> = {
  superadmin: {
    role: 'superadmin',
    label: 'SuperAdmin',
    summary:
      'Administração da plataforma: cria tenants isolados, define limites de usuários, validade de contrato e cadastra gestores.',
    capabilities: [
      'Criar e gerenciar tenants (ambientes isolados)',
      'Definir data de desativação por vencimento de contrato',
      'Definir limite máximo de usuários de operação e visualização',
      'Cadastrar usuário Gestor responsável por cada tenant',
    ],
  },
  gestor: {
    role: 'gestor',
    label: 'Gestor',
    summary: 'Controle total sobre equipes, projetos, cronograma, bloqueios, modelos e convites do tenant.',
    capabilities: [
      'Criar, editar e excluir equipes, projetos e listas',
      'Convidar usuários respeitando as regras e cotas do tenant',
      'Finalizar e modificar cronograma com registro de justificativa',
      'Definir bloqueios/dependências e alterações estruturais do projeto',
    ],
  },
  operador: {
    role: 'operador',
    label: 'Operador',
    summary:
      'Participa dos projetos vinculados, pode excluir listas dos seus projetos e, quando Operador responsável, edita planejamento, cronograma e atribui tarefas.',
    capabilities: [
      'Executar e atualizar suas tarefas atribuídas nos projetos vinculados',
      'Excluir listas dos projetos vinculados (com confirmação de exclusão das atividades)',
      'Quando responsável pelo projeto: editar planejamento, cronograma e direcionar tarefas',
      'Inserir e editar modelos na Biblioteca de Modelos (sem permissão para excluir)',
      'Concluir ou reabrir suas atividades e subir anexos',
      'Sem permissão para criar/excluir equipes ou projetos ou convidar usuários',
    ],
  },
  visualizador: {
    role: 'visualizador',
    label: 'Visualizador',
    summary: 'Acesso somente leitura aos projetos aos quais está associado.',
    capabilities: [
      'Visualizar overview, listas e detalhes dos projetos associados',
      'Filtrar por projeto, responsável e vencimento',
      'Sem permissão para editar, concluir ou registrar movimentações',
    ],
  },
  assistente: {
    role: 'assistente',
    label: 'Assistente',
    summary: 'Visualiza exclusivamente suas demandas associadas e a lista de pontos focais.',
    capabilities: [
      'Ver exclusivamente ações atribuídas ao próprio usuário',
      'Consultar a lista de pontos focais dos projetos associados',
      'Concluir suas atividades, anexar arquivos e registrar movimentações',
    ],
  },
};

export function getListType(list?: Pick<TaskList, 'listType' | 'versioned'> | null): ListType {
  if (
    list?.listType === 'cronograma' ||
    list?.listType === 'tarefas_adicionais' ||
    list?.listType === 'acoes_extras'
  ) {
    return list.listType;
  }
  return list?.versioned === false ? 'tarefas_adicionais' : 'cronograma';
}

export function isListVersioned(list?: Pick<TaskList, 'listType' | 'versioned'> | null): boolean {
  return getListType(list) === 'cronograma';
}

export function isListArchived(list?: Pick<TaskList, 'archived'> | null): boolean {
  return Boolean(list?.archived);
}

export function isListIncludedInReports(
  list?: Pick<TaskList, 'listType' | 'versioned' | 'archived'> | null
): boolean {
  if (list?.archived) return false;
  return getListType(list) !== 'acoes_extras';
}

export function getAllowedItemTypesForList(
  list?: Pick<TaskList, 'listType' | 'versioned'> | null
): ItemType[] {
  return getListType(list) === 'acoes_extras' ? ['tarefa'] : ['etapa', 'tarefa', 'marco'];
}

export function canManageTenants(role: Role): boolean {
  return role === 'superadmin';
}

export function canInviteUsers(role: Role): boolean {
  return role === 'gestor';
}

export function canManageStructure(role: Role): boolean {
  return role === 'gestor';
}

export function isUserResponsibleForProject(
  project?: Project | null,
  user?: User | null
): boolean {
  if (!project || !user) return false;
  if (!user.tenantId || project.tenantId !== user.tenantId) return false;
  if (user.role === 'gestor') return true;
  if (user.role === 'operador') {
    return (
      project.memberIds.includes(user.id) &&
      Boolean(project.responsibleOperatorIds?.includes(user.id))
    );
  }
  return false;
}

function isOperadorAllowedInProject(project?: Project | null, user?: User | null): boolean {
  if (project === undefined && user === undefined) return true;
  return isUserResponsibleForProject(project, user);
}

export function canManageProjectLists(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

/**
 * Papel administrativo do projeto (SuperAdmin, Gestor ou Operador responsável pelo projeto):
 * pode arquivar, desarquivar e consultar listas arquivadas do projeto.
 */
export function canArchiveProjectLists(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'superadmin') return true;
  return canManageProjectLists(role, project, user);
}

export function canDeleteProjectLists(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'superadmin') return true;
  if (role === 'gestor') {
    if (project && user) {
      return Boolean(user.tenantId && project.tenantId === user.tenantId);
    }
    return true;
  }
  if (role === 'operador') {
    if (project === undefined && user === undefined) return true;
    if (!project || !user) return false;
    if (!user.tenantId || project.tenantId !== user.tenantId) return false;
    return project.memberIds.includes(user.id);
  }
  return false;
}

export function canManageDependencies(
  role: Role,
  scheduleStatus: ScheduleStatus = 'em_planejamento',
  listVersioned = true,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role !== 'gestor' && role !== 'operador') return false;
  if (role === 'operador' && !isOperadorAllowedInProject(project, user)) return false;
  if (!listVersioned) return true;
  return scheduleStatus === 'em_planejamento' || scheduleStatus === 'modificando';
}

export function canManageScheduleLifecycle(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

export function canEditScheduleStructure(
  role: Role,
  scheduleStatus: ScheduleStatus = 'em_planejamento',
  listVersioned = true,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role !== 'gestor' && role !== 'operador') return false;
  if (role === 'operador' && !isOperadorAllowedInProject(project, user)) return false;
  if (!listVersioned) return true;
  return scheduleStatus === 'em_planejamento' || scheduleStatus === 'modificando';
}

export function canManageTemplates(role: Role): boolean {
  return role === 'gestor' || role === 'operador';
}

export function canDeleteTemplates(role: Role): boolean {
  return role === 'gestor';
}

export function canCreateItems(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

export function canCreateItemsInList(
  role: Role,
  scheduleStatus: ScheduleStatus = 'em_planejamento',
  list?: Pick<TaskList, 'listType' | 'versioned'> | null,
  project?: Project | null,
  user?: User | null
): boolean {
  if (!canCreateItems(role, project, user)) return false;
  if (!isListVersioned(list)) return true;
  return scheduleStatus === 'em_planejamento' || scheduleStatus === 'modificando';
}

export function canDeleteItems(
  role: Role,
  scheduleStatus: ScheduleStatus = 'em_planejamento',
  listVersioned = true,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role !== 'gestor' && role !== 'operador') return false;
  if (role === 'operador' && !isOperadorAllowedInProject(project, user)) return false;
  if (!listVersioned) return true;
  return scheduleStatus === 'em_planejamento' || scheduleStatus === 'modificando';
}

export function canRenameOrReassignAny(
  role: Role,
  scheduleStatus: ScheduleStatus = 'em_planejamento',
  listVersioned = true,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role !== 'gestor' && role !== 'operador') return false;
  if (role === 'operador' && !isOperadorAllowedInProject(project, user)) return false;
  if (!listVersioned) return true;
  return scheduleStatus === 'em_planejamento' || scheduleStatus === 'modificando';
}

export function canReassignTask(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

export function canBeAssignedToTask(role: Role): boolean {
  return role === 'operador' || role === 'gestor' || role === 'assistente';
}

export function getAssignableUsers(users: User[]): User[] {
  return users.filter((u) => canBeAssignedToTask(u.role) && u.status !== 'inativo');
}

export function canToggleCompletion(role: Role, item: WorkItem, userId: string): boolean {
  if (role !== 'gestor' && role !== 'operador' && role !== 'assistente') return false;
  return Boolean(item.assigneeId && item.assigneeId === userId);
}

export function canAssumeItem(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

function isResponsibleOperatorIdInProject(
  userId: string,
  project?: Project | null
): boolean {
  if (project === undefined) return true;
  return Boolean(
    project &&
      project.memberIds.includes(userId) &&
      project.responsibleOperatorIds?.includes(userId)
  );
}

export function canEditOperationalFields(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') {
    return isResponsibleOperatorIdInProject(userId, project) || item.assigneeId === userId;
  }
  if (role === 'assistente') return item.assigneeId === userId;
  return false;
}

export function canEditBreakdown(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  if (role === 'visualizador' || role === 'superadmin') return false;
  if (role === 'gestor') return true;
  if (role === 'operador') {
    return isResponsibleOperatorIdInProject(userId, project) || item.assigneeId === userId;
  }
  if (role === 'assistente') return item.assigneeId === userId;
  return false;
}

export function canAddManualHistory(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  if (role === 'visualizador' || role === 'superadmin') return false;
  if (role === 'gestor') return true;
  if (item.mentionedProfileIds?.includes(userId)) return true;
  if (role === 'operador') {
    return isResponsibleOperatorIdInProject(userId, project) || item.assigneeId === userId;
  }
  if (role === 'assistente') return item.assigneeId === userId;
  return false;
}

export function canAddComment(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  return canAddManualHistory(role, item, userId, project);
}

/**
 * Pendências e entraves nunca são visíveis para visualizadores.
 */
export function canViewImpediments(role: Role): boolean {
  return role !== 'visualizador';
}

/**
 * Painel global de entraves disponível para operadores (seus projetos) e gestores (todos os projetos).
 */
export function canAccessImpedimentsPanel(role: Role): boolean {
  return role === 'gestor' || role === 'operador' || role === 'superadmin';
}

/**
 * Permite criar, editar, concluir ou excluir registros de entraves em uma atividade.
 * Operadores vinculados ao projeto e gestores podem gerenciar entraves; visualizadores nunca.
 */
export function canManageImpediments(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  if (role === 'visualizador' || role === 'superadmin') return false;
  if (role === 'gestor') return true;
  if (role === 'operador') {
    if (project === undefined) return true;
    return Boolean(project && project.memberIds.includes(userId)) || item.assigneeId === userId;
  }
  if (role === 'assistente') return item.assigneeId === userId;
  return false;
}

export function canUploadAttachment(
  role: Role,
  item: WorkItem,
  userId: string,
  project?: Project | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') {
    return isResponsibleOperatorIdInProject(userId, project) || item.assigneeId === userId;
  }
  if (role === 'assistente') return item.assigneeId === userId;
  return false;
}

export function canUseScopeToggle(role: Role): boolean {
  return role !== 'visualizador' && role !== 'superadmin';
}

export function canEditPlanning(
  role: Role,
  project?: Project | null,
  user?: User | null
): boolean {
  if (role === 'gestor') return true;
  if (role === 'operador') return isOperadorAllowedInProject(project, user);
  return false;
}

export function canViewOverview(role: Role): boolean {
  return role !== 'assistente' && role !== 'superadmin';
}

export function canViewFullPlanning(role: Role): boolean {
  return role !== 'assistente' && role !== 'superadmin';
}

export function isProjectVisibleToUser(project: Project, user: User): boolean {
  if (user.role === 'superadmin') return false;
  if (!user.tenantId || project.tenantId !== user.tenantId) return false;
  if (user.role === 'gestor') return true;
  return project.memberIds.includes(user.id);
}

export function isItemVisibleToUser(
  item: WorkItem,
  user: User,
  projectsById: Record<string, Project>,
  allItemsById?: Record<string, WorkItem>
): boolean {
  if (user.role === 'superadmin') return false;
  const project = projectsById[item.projectId];
  if (!project) return false;
  if (!user.tenantId || project.tenantId !== user.tenantId) return false;

  if (user.role === 'gestor') return true;

  if (user.role === 'assistente') {
    return item.assigneeId === user.id;
  }

  void allItemsById;
  return project.memberIds.includes(user.id);
}

/**
 * Returns every item in the user's tenant where the user was `@mentioned`,
 * intentionally including items belonging to projects the user does not have direct access to.
 */
export function getMentionedItemsForUser(
  items: WorkItem[],
  user: User,
  projectsById: Record<string, Project>,
  isMentionedFn: (item: WorkItem, targetUser: User) => boolean
): WorkItem[] {
  if (user.role === 'superadmin' || !user.tenantId) return [];
  return items.filter((item) => {
    const project = projectsById[item.projectId];
    const itemTenantId = item.tenantId ?? project?.tenantId;
    if (!itemTenantId || itemTenantId !== user.tenantId) return false;
    return isMentionedFn(item, user);
  });
}

