export type Role =
  | 'superadmin'
  | 'gestor'
  | 'operador'
  | 'visualizador'
  | 'assistente';

export type UserSeatCategory = 'platform' | 'operation' | 'viewer';

export type ItemType = 'etapa' | 'tarefa' | 'marco';

export type Priority = 'baixa' | 'normal' | 'alta' | 'urgente';

export type ItemStatus = 'pendente' | 'em_andamento' | 'revisao' | 'concluido' | 'encerrado';

export type ProjectTab = 'overview' | 'planejamento' | 'listas' | 'pontos_focais';

export type ListViewMode = 'lista' | 'kanban' | 'gantt';

export type ScopeMode = 'minhas_tarefas' | 'meus_projetos' | 'projetos_associados';

export type DueFilter = 'all' | 'overdue' | 'today' | '7d' | '15d' | '30d' | 'no-date';

export type StatusFilter = 'not_closed' | 'all' | ItemStatus;

export type EffortSizeKey = 'PP' | 'P' | 'M' | 'G' | 'GG';

export type EffortSize = EffortSizeKey | 'manual';

export interface EffortConfig {
  PP: number;
  P: number;
  M: number;
  G: number;
  GG: number;
  dailyWorkHours: number;
  idealMinHours: number;
  idealMaxHours: number;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  expiresAt: string | null; // YYYY-MM-DD: desativar no dia (vencimento de contrato)
  maxOperationUsers: number;
  maxViewerUsers: number;
  manuallyDisabled?: boolean;
  effortConfig?: EffortConfig;
  createdAt: string;
}

export interface User {
  id: string;
  uid?: string | null;
  tenantId: string | null; // null apenas para SuperAdmin
  name: string;
  initials: string;
  role: Role;
  title: string;
  email: string;
  status?: 'ativo' | 'convidado' | 'inativo';
  invitedAt?: string;
}

export interface Team {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  color: string;
  memberIds: string[];
}

export interface Project {
  id: string;
  tenantId: string;
  teamId: string;
  name: string;
  description: string;
  memberIds: string[];
  associatedUids?: string[];
  responsibleOperatorIds?: string[];
  responsibleUids?: string[];
  createdAt: string;
}

export type ListType = 'cronograma' | 'tarefas_adicionais' | 'acoes_extras';

export interface TaskList {
  id: string;
  tenantId: string;
  projectId: string;
  name: string;
  description: string;
  order: number;
  listType?: ListType;
  versioned?: boolean;
  archived?: boolean;
  archivedAt?: string | null;
  archivedBy?: string | null;
}

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface WorkDependency {
  itemId: string;
  type: DependencyType;
}

export type BreakdownAllocationType = 'internal' | 'external';

export interface BreakdownItem {
  id: string;
  title: string;
  weight: number;
  completed: boolean;
  allocatedType?: BreakdownAllocationType | null;
  allocatedUserId?: string | null;
  allocatedExternalName?: string | null;
}

export interface ChecklistItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  fileType: string;
  sizeLabel: string;
  uploadedAt: string;
  uploadedBy: string;
  url?: string;
}

export interface ActivityEntry {
  id: string;
  tenantId?: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  projectId?: string;
  itemId?: string;
}

export interface TaskTimeLog {
  id: string;
  userId: string;
  userName: string;
  accumulatedSeconds: number;
  status: 'running' | 'paused' | 'finalized';
  activeStartedAtMs: number | null;
  startedAt: string;
  updatedAt: string;
  endedAt: string | null;
}

export type RecurrenceFrequency = 'semanal' | 'quinzenal' | 'mensal';

export interface WorkItemRecurrence {
  frequency: RecurrenceFrequency;
  lastSpawnedItemId?: string | null;
  originItemId?: string | null;
  occurrenceNumber?: number;
}

export interface WorkItemComment {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  text: string;
}

export interface WorkItemImpediment {
  id: string;
  description: string;
  resolved: boolean;
  partyType?: BreakdownAllocationType | null;
  partyUserId?: string | null;
  partyExternalName?: string | null;
  createdAt: string;
  createdById: string;
  createdByName: string;
  updatedAt?: string | null;
  resolvedAt?: string | null;
  resolvedByName?: string | null;
}

export interface WorkItem {
  id: string;
  tenantId?: string;
  listId: string;
  projectId: string;
  parentId: string | null;
  itemType: ItemType;
  name: string;
  weight?: number;
  startDate?: string | null;
  dueDate: string | null;
  completedDate?: string | null;
  assigneeId: string | null;
  description: string;
  checklist: ChecklistItem[];
  breakdownEnabled?: boolean;
  breakdownItems?: BreakdownItem[];
  priority: Priority;
  status: ItemStatus;
  completed: boolean;
  attachments: Attachment[];
  timeLogs?: TaskTimeLog[];
  history: ActivityEntry[];
  comments?: WorkItemComment[];
  impediments?: WorkItemImpediment[];
  order: number;
  effortSize?: EffortSize | null;
  estimatedHours?: number | null;
  blockedByIds?: string[];
  dependencies?: WorkDependency[];
  recurrence?: WorkItemRecurrence | null;
  mentionedProfileIds?: string[];
  mentionedUids?: string[];
}

export type NotificationType = 'assignment' | 'mention';

export interface UserNotification {
  id: string;
  tenantId: string;
  recipientProfileId: string;
  recipientUid: string | null;
  type: NotificationType;
  title: string;
  message: string;
  projectId: string;
  projectName: string;
  listId?: string | null;
  itemId: string;
  itemName: string;
  actorProfileId: string;
  actorUid?: string | null;
  actorName: string;
  contextSnippet?: string | null;
  read: boolean;
  createdAt: string;
  createdAtMs?: number;
}

export interface TemplateItemBlueprint {
  tempId: string;
  parentTempId: string | null;
  itemType: ItemType;
  name: string;
  priority: Priority;
  description: string;
  offsetDays: number | null;
  checklistTitles: string[];
  breakdownTitles?: string[];
}

export interface ListTemplate {
  id: string;
  tenantId?: string;
  name: string;
  category: string;
  description: string;
  updatedAt: string;
  createdBy: string;
  items: TemplateItemBlueprint[];
}

export interface FilterState {
  teamId?: string; // 'all' or specific team id
  projectId: string; // 'all' or specific project id
  assigneeId: string; // 'all' | 'unassigned' | user id
  allocatedTo?: string; // 'all' | 'none' | 'external_any' | 'internal:<userId>' | 'external:<normalizedName>'
  dueFilter: DueFilter;
  statusFilter?: StatusFilter;
  search: string;
  globalSearch?: boolean;
}

export interface ComputedProgress {
  percent: number; // 0 to 100
  completedUnits: number;
  totalUnits: number;
  isCompleted: boolean;
}

export type TeamTab = 'overview' | 'projetos' | 'painel' | 'pontos_focais';

export type PlanningSection =
  | 'escopo'
  | 'pessoas'
  | 'premissas'
  | 'riscos'
  | 'comunicacao'
  | 'qualidade';

export interface ScopeTopicItem {
  id: string;
  text: string;
}

export interface StakeholderPerson {
  id: string;
  nome: string;
  parte: string;
  funcao: string;
  contato: string;
}

export interface ProjectAssumption {
  id: string;
  titulo: string;
  descricao: string;
}

export type RiskLevel = 'baixo' | 'medio' | 'alto';

export interface ProjectRisk {
  id: string;
  risco: string;
  nivel: RiskLevel;
  remediacao: string;
  responsavel: string;
}

export interface CommunicationPlanItem {
  id: string;
  publico: string;
  informacao: string;
  canal: string;
  frequencia: string;
  responsavel: string;
}

export interface QualityItem {
  id: string;
  entrega: string;
  criterioAceitacao: string;
  formaAssumir: string;
}

export interface PlanningReport {
  id: string;
  name: string;
  kind: 'gerado' | 'anexado';
  fileType: string;
  sizeLabel: string;
  createdAt: string;
  createdBy: string;
  content?: string;
  url?: string;
}

export interface ProjectPlanning {
  projectId: string;
  escopoDeclaracao: string;
  escopoEntregaveis: ScopeTopicItem[];
  escopoExclusoes: ScopeTopicItem[];
  pessoas: StakeholderPerson[];
  premissas: ProjectAssumption[];
  restricoes?: ProjectAssumption[];
  riscos: ProjectRisk[];
  comunicacao?: CommunicationPlanItem[];
  qualidade?: QualityItem[];
  relatorios: PlanningReport[];
  reportReminderEnabled?: boolean;
  reportReminderDay?: number | null;
  reportLastSentMonth?: string | null;
  reportLastSentAt?: string | null;
  reportLastSentBy?: string | null;
}

export type ScheduleStatus = 'em_planejamento' | 'em_vigor' | 'modificando';

export interface ScheduleRevision {
  id: string;
  version: number;
  timestamp: string;
  actorId: string;
  actorName: string;
  action: 'finalizado' | 'modificado';
  reason: string;
  changesSummary: string;
}

export interface ProjectScheduleGovernance {
  projectId: string;
  status: ScheduleStatus;
  version: number;
  publishedAt: string | null;
  publishedBy: string | null;
  revisions: ScheduleRevision[];
}

export type DailyDigestDeliveryStatus =
  | 'pendente'
  | 'enviado'
  | 'falha'
  | 'sem_provedor';

export interface DailyDigestConfig {
  id: string; // matches profileId
  tenantId: string;
  profileId: string;
  recipientUid?: string | null;
  recipientName: string;
  enabled: boolean;
  sendTime: string; // HH:mm in timezone
  timezone: string; // e.g. America/Sao_Paulo
  includeCompleted: boolean;
  includeNoDueDate: boolean;
  lastSentDate: string | null; // YYYY-MM-DD
  lastSentAt: string | null;
  lastStatus: DailyDigestDeliveryStatus;
  lastError: string | null;
  lastTaskCount: number;
}

export interface DailyDigestDispatchLog {
  id: string;
  tenantId: string;
  profileId: string;
  recipientName: string;
  triggerMode: 'manual' | 'automatico';
  reportDate: string; // YYYY-MM-DD
  taskCount: number;
  status: Exclude<DailyDigestDeliveryStatus, 'pendente'>;
  error: string | null;
  sentAt: string;
}

export interface PersonalDemand {
  id: string;
  tenantId: string;
  ownerProfileId: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  completed: boolean;
  completedDate: string | null;
  order: number;
  createdAt: string;
}


