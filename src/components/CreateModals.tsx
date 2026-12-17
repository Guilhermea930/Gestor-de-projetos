import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Repeat,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ComputedProgress,
  DependencyType,
  ItemType,
  ListTemplate,
  ListType,
  Priority,
  Project,
  ProjectScheduleGovernance,
  RecurrenceFrequency,
  TaskList,
  Team,
  TemplateItemBlueprint,
  User,
  WorkDependency,
  WorkItem,
} from '../types/pm';
import {
  DEPENDENCY_TYPE_OPTIONS,
  formatWorkItemHierarchyLabel,
} from '../domain/dependencies';
import {
  getAllowedItemTypesForList,
  getAssignableUsers,
  getListType,
  ROLE_METADATA,
} from '../domain/permissions';
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  canItemTypeUseRecurrence,
} from '../domain/recurrence';
import {
  parseSpreadsheetRowsToBlueprints,
  type ParsedSpreadsheetResultOk,
} from '../domain/spreadsheetImport';
import { getTemplateItemDepth } from '../domain/templates';
import { computeAssistantRecommendation } from '../domain/workload';
import {
  downloadSpreadsheetTemplateXLSX,
  readSpreadsheetFile,
} from '../utils/spreadsheetFile';
import { ITEM_TYPE_LABEL, todayISOString } from '../utils/format';
import { AssigneePicker, AssistantWorkloadHint } from './AssigneePicker';
import { DateInputBR } from './DateInputBR';
import { ListTypeIcon } from './ListTypeIcon';
import { MentionTextarea } from './MentionTextarea';

export type ModalState =
  | { kind: 'none' }
  | { kind: 'create-team' }
  | { kind: 'edit-team'; teamId: string }
  | { kind: 'create-project'; defaultTeamId: string }
  | { kind: 'edit-project'; projectId: string }
  | { kind: 'delete-project'; projectId: string }
  | { kind: 'create-list'; projectId: string }
  | { kind: 'edit-list'; listId: string }
  | { kind: 'archive-list'; listId: string }
  | { kind: 'delete-list'; listId: string }
  | {
      kind: 'create-item';
      projectId: string;
      listId: string;
      parentId: string | null;
      defaultType: ItemType;
    };

interface CreateModalsProps {
  modal: ModalState;
  teams: Team[];
  projects: Project[];
  lists?: TaskList[];
  users: User[];
  templates: ListTemplate[];
  items: WorkItem[];
  progressMap?: Record<string, ComputedProgress>;
  onClose: () => void;
  onCreateTeam: (data: { name: string; code: string; color: string; memberIds: string[] }) => void;
  onUpdateTeam: (data: {
    teamId: string;
    name: string;
    code: string;
    color: string;
    memberIds: string[];
  }) => void;
  onCreateProject: (data: {
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
    responsibleOperatorIds: string[];
  }) => void;
  onUpdateProject: (data: {
    projectId: string;
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
    responsibleOperatorIds: string[];
  }) => void;
  onDeleteProject: (projectId: string) => void;
  onCreateList: (data: {
    projectId: string;
    name: string;
    description: string;
    templateId: string | null;
    listType: ListType;
    versioned: boolean;
    importedData?: {
      items: TemplateItemBlueprint[];
      explicitDueDatesByTempId: Record<string, string | null>;
    };
  }) => void;
  onUpdateList?: (data: {
    listId: string;
    name: string;
    description: string;
    listType: ListType;
    versioned: boolean;
  }) => void;
  onArchiveList?: (listId: string) => void;
  onRequestArchiveList?: (listId: string) => void;
  canArchiveList?: (list: TaskList) => boolean;
  onDeleteList?: (listId: string) => void;
  onRequestDeleteList?: (listId: string) => void;
  canDeleteList?: (list: TaskList) => boolean;
  scheduleGovernances?: Record<string, ProjectScheduleGovernance>;
  onCreateItem: (data: {
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
    weight?: number;
    startDate: string | null;
    dueDate: string | null;
    assigneeId: string | null;
    priority: Priority;
    description: string;
    blockedByIds: string[];
    dependencies?: WorkDependency[];
    recurrenceFrequency?: RecurrenceFrequency | null;
  }) => void;
}

export function CreateModals({
  modal,
  teams,
  projects,
  lists = [],
  users,
  templates,
  items,
  progressMap,
  onClose,
  onCreateTeam,
  onUpdateTeam,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onCreateList,
  onUpdateList,
  onArchiveList,
  onRequestArchiveList,
  canArchiveList,
  onDeleteList,
  onRequestDeleteList,
  canDeleteList,
  scheduleGovernances,
  onCreateItem,
}: CreateModalsProps) {
  if (modal.kind === 'none') return null;

  const editingTeam = modal.kind === 'edit-team' ? teams.find((t) => t.id === modal.teamId) : undefined;
  const editingProject =
    modal.kind === 'edit-project' ? projects.find((p) => p.id === modal.projectId) : undefined;
  const deletingProject =
    modal.kind === 'delete-project' ? projects.find((p) => p.id === modal.projectId) : undefined;
  const editingList =
    modal.kind === 'edit-list' ? lists.find((l) => l.id === modal.listId) : undefined;
  const archivingList =
    modal.kind === 'archive-list' ? lists.find((l) => l.id === modal.listId) : undefined;
  const deletingList =
    modal.kind === 'delete-list' ? lists.find((l) => l.id === modal.listId) : undefined;

  if (modal.kind === 'edit-team' && !editingTeam) return null;
  if (modal.kind === 'edit-project' && !editingProject) return null;
  if (modal.kind === 'delete-project' && !deletingProject) return null;
  if (modal.kind === 'edit-list' && !editingList) return null;
  if (modal.kind === 'archive-list' && !archivingList) return null;
  if (modal.kind === 'delete-list' && !deletingList) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 dark:bg-black/65 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${
          modal.kind === 'create-list' ? 'max-w-lg' : 'max-w-md'
        } bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden max-h-[92vh] flex flex-col`}
      >
        {modal.kind === 'create-team' && (
          <CreateTeamForm users={users} onClose={onClose} onSubmit={onCreateTeam} />
        )}
        {modal.kind === 'edit-team' && editingTeam && (
          <EditTeamForm
            key={editingTeam.id}
            team={editingTeam}
            users={users}
            onClose={onClose}
            onSubmit={onUpdateTeam}
          />
        )}
        {modal.kind === 'create-project' && (
          <CreateProjectForm
            teams={teams}
            users={users}
            defaultTeamId={modal.defaultTeamId}
            onClose={onClose}
            onSubmit={onCreateProject}
          />
        )}
        {modal.kind === 'edit-project' && editingProject && (
          <EditProjectForm
            key={editingProject.id}
            project={editingProject}
            teams={teams}
            users={users}
            onClose={onClose}
            onSubmit={onUpdateProject}
          />
        )}
        {modal.kind === 'delete-project' && deletingProject && (
          <DeleteProjectConfirm
            project={deletingProject}
            team={teams.find((t) => t.id === deletingProject.teamId)}
            itemCount={items.filter((i) => i.projectId === deletingProject.id).length}
            onClose={onClose}
            onConfirm={() => onDeleteProject(deletingProject.id)}
          />
        )}
        {modal.kind === 'create-list' && (
          <CreateListForm
            projectId={modal.projectId}
            templates={templates}
            onClose={onClose}
            onSubmit={onCreateList}
          />
        )}
        {modal.kind === 'edit-list' && editingList && (
          <EditListForm
            key={editingList.id}
            list={editingList}
            canArchive={Boolean(!editingList.archived && canArchiveList?.(editingList) && onRequestArchiveList)}
            onRequestArchive={
              onRequestArchiveList ? () => onRequestArchiveList(editingList.id) : undefined
            }
            canDelete={Boolean(canDeleteList?.(editingList) && onRequestDeleteList)}
            onRequestDelete={
              onRequestDeleteList ? () => onRequestDeleteList(editingList.id) : undefined
            }
            onClose={onClose}
            onSubmit={(data) => onUpdateList?.(data)}
          />
        )}
        {modal.kind === 'archive-list' && archivingList && (
          <ArchiveListConfirm
            list={archivingList}
            project={projects.find((p) => p.id === archivingList.projectId)}
            pendingCount={
              items.filter(
                (i) =>
                  i.listId === archivingList.id &&
                  !(progressMap?.[i.id]?.isCompleted ?? i.completed)
              ).length
            }
            completedCount={
              items.filter(
                (i) =>
                  i.listId === archivingList.id &&
                  Boolean(progressMap?.[i.id]?.isCompleted ?? i.completed)
              ).length
            }
            onClose={onClose}
            onConfirm={() => onArchiveList?.(archivingList.id)}
          />
        )}
        {modal.kind === 'delete-list' && deletingList && (
          <DeleteListConfirm
            list={deletingList}
            project={projects.find((p) => p.id === deletingList.projectId)}
            itemCount={items.filter((i) => i.listId === deletingList.id).length}
            isActiveScheduleList={
              getListType(deletingList) === 'cronograma' &&
              scheduleGovernances?.[deletingList.projectId]?.status === 'em_vigor'
            }
            onClose={onClose}
            onConfirm={() => onDeleteList?.(deletingList.id)}
          />
        )}
        {modal.kind === 'create-item' && (
          <CreateItemForm
            key={`${modal.projectId}-${modal.listId}-${modal.parentId ?? 'root'}-${modal.defaultType}`}
            modal={modal}
            targetList={lists.find((l) => l.id === modal.listId)}
            users={users}
            allItems={items}
            progressMap={progressMap}
            projectItems={items.filter((i) => i.projectId === modal.projectId)}
            onClose={onClose}
            onSubmit={onCreateItem}
          />
        )}
      </div>
    </div>
  );
}

function ModalHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between shrink-0">
      <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar modal"
        className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function MemberCheckboxes({
  users,
  memberIds,
  onChange,
  teamMemberIds,
  label = 'Participantes',
}: {
  users: User[];
  memberIds: string[];
  onChange: (nextIds: string[]) => void;
  teamMemberIds?: string[];
  label?: string;
}) {
  const selectableUsers = users.filter(
    (u) => u.role !== 'superadmin' && (u.status !== 'inativo' || memberIds.includes(u.id))
  );

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
          {label} ({memberIds.length}/{selectableUsers.length})
        </span>
        <div className="flex items-center gap-2 text-[11px]">
          {teamMemberIds && teamMemberIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onChange(
                  Array.from(
                    new Set([
                      ...memberIds,
                      ...teamMemberIds.filter((id) => selectableUsers.some((u) => u.id === id)),
                    ])
                  )
                )
              }
              className="text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Incluir da equipe
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange(selectableUsers.map((u) => u.id))}
            className="text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[#6B7280] dark:text-[#94A3B8] hover:underline cursor-pointer"
          >
            Limpar
          </button>
        </div>
      </div>

      <div className="space-y-1 border border-[#E4E6EB] dark:border-[#252C38] p-2 rounded-[2px] max-h-40 overflow-y-auto">
        {selectableUsers.length === 0 ? (
          <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] py-1">
            Nenhum usuário disponível no tenant.
          </div>
        ) : (
          selectableUsers.map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-[12px] cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={memberIds.includes(u.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? Array.from(new Set([...memberIds, u.id]))
                      : memberIds.filter((id) => id !== u.id)
                  )
                }
              />
              <span className="truncate">
                {u.name}{' '}
                <span className="text-[#6B7280] dark:text-[#94A3B8]">
                  ({ROLE_METADATA[u.role].label}
                  {u.status === 'inativo'
                    ? ' · inativo'
                    : u.status === 'convidado'
                      ? ' · convidado'
                      : ''})
                </span>
              </span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}

function ResponsibleOperatorSelector({
  users,
  memberIds,
  responsibleOperatorIds,
  onChange,
}: {
  users: User[];
  memberIds: string[];
  responsibleOperatorIds: string[];
  onChange: (nextIds: string[]) => void;
}) {
  const memberSet = new Set(memberIds);
  const eligibleOperators = users.filter(
    (u) =>
      u.role === 'operador' &&
      memberSet.has(u.id) &&
      (u.status !== 'inativo' || responsibleOperatorIds.includes(u.id))
  );

  return (
    <div className="space-y-1.5" data-testid="project-responsible-operators-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
          Operador(es) responsável(eis) ({responsibleOperatorIds.length}/{eligibleOperators.length})
        </span>
        {eligibleOperators.length > 0 && (
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onChange(eligibleOperators.map((u) => u.id))}
              className="text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[#6B7280] dark:text-[#94A3B8] hover:underline cursor-pointer"
            >
              Limpar
            </button>
          </div>
        )}
      </div>
      <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] leading-snug">
        Somente o Gestor e os Operadores responsáveis marcados abaixo podem editar o cronograma e direcionar tarefas deste projeto.
      </p>
      <div className="space-y-1 border border-[#E4E6EB] dark:border-[#252C38] bg-[#FFFBEB]/50 p-2 rounded-[2px] max-h-32 overflow-y-auto">
        {eligibleOperators.length === 0 ? (
          <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] py-1">
            Vincule ao menos um usuário com perfil Operador na equipe vinculada para selecioná-lo como responsável.
          </div>
        ) : (
          eligibleOperators.map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-[12px] cursor-pointer py-0.5">
              <input
                type="checkbox"
                data-testid={`responsible-operator-checkbox-${u.id}`}
                checked={responsibleOperatorIds.includes(u.id)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? Array.from(new Set([...responsibleOperatorIds, u.id]))
                      : responsibleOperatorIds.filter((id) => id !== u.id)
                  )
                }
              />
              <span className="truncate font-medium text-[#111827] dark:text-[#F1F5F9]">
                {u.name}
                <span className="text-[#6B7280] dark:text-[#94A3B8] font-normal">
                  {u.status === 'convidado' ? ' (convidado)' : ''}
                </span>
              </span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}

const TEAM_COLOR_OPTIONS = [
  { value: '#DC2626', label: 'Vermelho Corporativo' },
  { value: '#2563EB', label: 'Azul Cobalto' },
  { value: '#0F766E', label: 'Verde Petróleo' },
  { value: '#374151', label: 'Grafite Neutro' },
  { value: '#7C3AED', label: 'Roxo Violeta' },
  { value: '#D97706', label: 'Âmbar Dourado' },
  { value: '#059669', label: 'Verde Esmeralda' },
  { value: '#0284C7', label: 'Azul Celeste' },
];

function TeamColorField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (nextColor: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
        Cor identificadora
      </label>
      <div className="flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-[2px] border border-[#D1D5DB] dark:border-[#303847] shrink-0"
          style={{ backgroundColor: value }}
          aria-hidden="true"
        />
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
        >
          {TEAM_COLOR_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5" role="group" aria-label="Paleta de cores da equipe">
        {TEAM_COLOR_OPTIONS.map((opt) => {
          const isSelected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              title={opt.label}
              aria-label={opt.label}
              aria-pressed={isSelected}
              className={`w-6 h-6 rounded-[2px] border cursor-pointer transition-transform ${
                isSelected
                  ? 'border-[#111827] ring-2 ring-[#2563EB] ring-offset-1 scale-105'
                  : 'border-[#D1D5DB] dark:border-[#303847] hover:scale-105'
              }`}
              style={{ backgroundColor: opt.value }}
            />
          );
        })}
      </div>
    </div>
  );
}

function CreateTeamForm({
  users,
  onClose,
  onSubmit,
}: {
  users: User[];
  onClose: () => void;
  onSubmit: (data: { name: string; code: string; color: string; memberIds: string[] }) => void;
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0F766E');
  const [memberIds, setMemberIds] = useState<string[]>(
    users.filter((u) => u.role !== 'superadmin' && u.status !== 'inativo').map((u) => u.id)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      code: name.trim().charAt(0).toUpperCase(),
      color,
      memberIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Nova Equipe" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="team-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome da Equipe *
          </label>
          <input
            id="team-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Operações Financeiras"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <TeamColorField id="team-color" value={color} onChange={setColor} />
        <MemberCheckboxes users={users} memberIds={memberIds} onChange={setMemberIds} />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
        >
          Criar Equipe
        </button>
      </div>
    </form>
  );
}

function EditTeamForm({
  team,
  users,
  onClose,
  onSubmit,
}: {
  team: Team;
  users: User[];
  onClose: () => void;
  onSubmit: (data: {
    teamId: string;
    name: string;
    code: string;
    color: string;
    memberIds: string[];
  }) => void;
}) {
  const [name, setName] = useState(team.name);
  const [code, setCode] = useState(team.code);
  const [color, setColor] = useState(team.color);
  const [memberIds, setMemberIds] = useState<string[]>(team.memberIds);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      teamId: team.id,
      name: name.trim(),
      code: (code.trim() || name.trim().charAt(0)).toUpperCase().slice(0, 4),
      color,
      memberIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title={`Editar Equipe — ${team.name}`} onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div className="grid grid-cols-[1fr_84px] gap-2.5">
          <div>
            <label htmlFor="edit-team-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Nome da Equipe *
            </label>
            <input
              id="edit-team-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            />
          </div>
          <div>
            <label htmlFor="edit-team-code" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Sigla
            </label>
            <input
              id="edit-team-code"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-2.5 py-1.5 text-[12px] font-mono uppercase border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            />
          </div>
        </div>
        <TeamColorField id="edit-team-color" value={color} onChange={setColor} />
        <MemberCheckboxes users={users} memberIds={memberIds} onChange={setMemberIds} />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
        >
          Salvar Equipe
        </button>
      </div>
    </form>
  );
}

function CreateProjectForm({
  teams,
  users,
  defaultTeamId,
  onClose,
  onSubmit,
}: {
  teams: Team[];
  users: User[];
  defaultTeamId: string;
  onClose: () => void;
  onSubmit: (data: {
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
    responsibleOperatorIds: string[];
  }) => void;
}) {
  const [teamId, setTeamId] = useState(defaultTeamId || teams[0]?.id || '');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>(
    users.filter((u) => u.role !== 'superadmin' && u.status !== 'inativo').map((u) => u.id)
  );
  const [responsibleOperatorIds, setResponsibleOperatorIds] = useState<string[]>([]);

  const selectedTeam = teams.find((t) => t.id === teamId);

  const handleMemberIdsChange = (nextIds: string[]) => {
    setMemberIds(nextIds);
    const nextSet = new Set(nextIds);
    setResponsibleOperatorIds((prev) => prev.filter((id) => nextSet.has(id)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !teamId) return;
    const memberSet = new Set(memberIds);
    onSubmit({
      teamId,
      name: name.trim(),
      description: description.trim(),
      memberIds,
      responsibleOperatorIds: responsibleOperatorIds.filter((id) => memberSet.has(id)),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Novo Projeto" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="proj-team" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Equipe *
          </label>
          <select
            id="proj-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="proj-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome do Projeto *
          </label>
          <input
            id="proj-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Adequação PCI-DSS"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="proj-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Descrição
          </label>
          <textarea
            id="proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <MemberCheckboxes
          users={users}
          memberIds={memberIds}
          onChange={handleMemberIdsChange}
          teamMemberIds={selectedTeam?.memberIds}
          label="Equipe vinculada"
        />
        <ResponsibleOperatorSelector
          users={users}
          memberIds={memberIds}
          responsibleOperatorIds={responsibleOperatorIds}
          onChange={setResponsibleOperatorIds}
        />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
        >
          Criar Projeto
        </button>
      </div>
    </form>
  );
}

function EditProjectForm({
  project,
  teams,
  users,
  onClose,
  onSubmit,
}: {
  project: Project;
  teams: Team[];
  users: User[];
  onClose: () => void;
  onSubmit: (data: {
    projectId: string;
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
    responsibleOperatorIds: string[];
  }) => void;
}) {
  const [teamId, setTeamId] = useState(project.teamId);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [memberIds, setMemberIds] = useState<string[]>(project.memberIds);
  const [responsibleOperatorIds, setResponsibleOperatorIds] = useState<string[]>(
    project.responsibleOperatorIds ?? []
  );

  const selectedTeam = teams.find((t) => t.id === teamId);

  const handleMemberIdsChange = (nextIds: string[]) => {
    setMemberIds(nextIds);
    const nextSet = new Set(nextIds);
    setResponsibleOperatorIds((prev) => prev.filter((id) => nextSet.has(id)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !teamId) return;
    const memberSet = new Set(memberIds);
    onSubmit({
      projectId: project.id,
      teamId,
      name: name.trim(),
      description: description.trim(),
      memberIds,
      responsibleOperatorIds: responsibleOperatorIds.filter((id) => memberSet.has(id)),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title={`Editar Projeto — ${project.name}`} onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="edit-proj-team" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Equipe responsável *
          </label>
          <select
            id="edit-proj-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-proj-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome do Projeto *
          </label>
          <input
            id="edit-proj-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="edit-proj-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Descrição
          </label>
          <textarea
            id="edit-proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <MemberCheckboxes
          users={users}
          memberIds={memberIds}
          onChange={handleMemberIdsChange}
          teamMemberIds={selectedTeam?.memberIds}
          label="Equipe vinculada"
        />
        <ResponsibleOperatorSelector
          users={users}
          memberIds={memberIds}
          responsibleOperatorIds={responsibleOperatorIds}
          onChange={setResponsibleOperatorIds}
        />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
        >
          Salvar Alterações
        </button>
      </div>
    </form>
  );
}

function DeleteProjectConfirm({
  project,
  team,
  itemCount,
  onClose,
  onConfirm,
}: {
  project: Project;
  team: Team | undefined;
  itemCount: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div>
      <ModalHeader title="Excluir Projeto" onClose={onClose} />
      <div className="p-4 space-y-2.5 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
        <p>
          Tem certeza que deseja excluir o projeto{' '}
          <strong className="text-[#111827] dark:text-[#F1F5F9]">{project.name}</strong>
          {team ? ` (${team.name})` : ''}?
        </p>
        <p className="p-2.5 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#991B1B] dark:text-[#FCA5A5] rounded-[2px]">
          Esta ação remove permanentemente todas as listas, planejamento, histórico e{' '}
          <strong>{itemCount}</strong> demanda(s) vinculadas a este projeto.
        </p>
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-3 py-1.5 text-[12px] font-medium bg-[#DC2626] text-white hover:bg-[#B91C1C] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Confirmar Exclusão</span>
        </button>
      </div>
    </div>
  );
}

function DeleteListConfirm({
  list,
  project,
  itemCount,
  isActiveScheduleList,
  onClose,
  onConfirm,
}: {
  list: TaskList;
  project: Project | undefined;
  itemCount: number;
  isActiveScheduleList: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div>
      <ModalHeader title="Excluir Lista" onClose={onClose} />
      <div className="p-4 space-y-2.5 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
        <p>
          Tem certeza que deseja excluir a lista{' '}
          <strong className="text-[#111827] dark:text-[#F1F5F9]">{list.name}</strong>
          {project ? ` do projeto ${project.name}` : ''}?
        </p>
        <p className="p-2.5 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 text-[#991B1B] dark:text-[#FCA5A5] rounded-[2px]">
          Esta ação é irreversível e remove permanentemente esta lista e{' '}
          <strong>{itemCount}</strong> atividade(s) (etapas, tarefas e marcos) vinculadas a ela.
        </p>
        {isActiveScheduleList && (
          <p className="p-2.5 bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#B45309]/60 text-[#92400E] dark:text-[#FCD34D] rounded-[2px]">
            Atenção: esta é uma <strong>Lista Cronograma</strong> de um projeto com cronograma{' '}
            <strong>em vigor</strong>. Confirme apenas se deseja remover esta estrutura do projeto.
          </p>
        )}
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          data-testid="confirm-delete-list-btn"
          onClick={onConfirm}
          className="px-3 py-1.5 text-[12px] font-medium bg-[#DC2626] text-white hover:bg-[#B91C1C] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Confirmar Exclusão</span>
        </button>
      </div>
    </div>
  );
}

function ArchiveListConfirm({
  list,
  project,
  pendingCount,
  completedCount,
  onClose,
  onConfirm,
}: {
  list: TaskList;
  project: Project | undefined;
  pendingCount: number;
  completedCount: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div>
      <ModalHeader title="Arquivar Lista" onClose={onClose} />
      <div className="p-4 space-y-2.5 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
        <p>
          Deseja arquivar a lista{' '}
          <strong className="text-[#111827] dark:text-[#F1F5F9]">{list.name}</strong>
          {project ? ` do projeto ${project.name}` : ''}?
        </p>
        <div className="p-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] space-y-1.5 text-[11px] leading-relaxed">
          <p>
            • As <strong>{pendingCount}</strong> atividade(s) pendente(s), comentários, menções,
            entraves e registros desta lista deixarão de aparecer em todas as visualizações e
            relatórios.
          </p>
          <p>
            • As <strong>{completedCount}</strong> operação(ões) já concluída(s) continuarão
            registradas no histórico de atividades feitas.
          </p>
          <p>
            • Apenas o papel administrativo do projeto poderá consultar a lista arquivada e
            desarquivá-la quando precisar.
          </p>
        </div>
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          data-testid="confirm-archive-list-btn"
          onClick={onConfirm}
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Arquivar Lista</span>
        </button>
      </div>
    </div>
  );
}

const LIST_TYPE_OPTIONS: Array<{
  value: ListType;
  label: string;
  tag: string;
  description: string;
}> = [
  {
    value: 'cronograma',
    label: 'Lista Cronograma',
    tag: 'Versionamento controlado',
    description:
      'Substitui a lista versionada: após o cronograma entrar em vigor, bloqueia inserções, exclusões, alteração de prazos, pesos e dependências. Apenas o executor e informações internas das atividades podem ser ajustados.',
  },
  {
    value: 'tarefas_adicionais',
    label: 'Tarefas adicionais',
    tag: 'Sem versionamento · nos relatórios',
    description:
      'Não exige versionamento e o botão de versionamento fica oculto nesta lista. Pode ser editada livremente a qualquer momento e suas entregas entram normalmente no relatório mensal.',
  },
  {
    value: 'acoes_extras',
    label: 'Ações extras',
    tag: 'Sem versionamento · fora dos relatórios',
    description:
      'Não exige versionamento, não aparece nos relatórios do projeto e aceita exclusivamente ações do tipo Tarefa (sem etapas ou marcos).',
  },
];

function ListTypeSelector({
  value,
  onChange,
  idPrefix,
}: {
  value: ListType;
  onChange: (nextType: ListType) => void;
  idPrefix: string;
}) {
  const activeOption =
    LIST_TYPE_OPTIONS.find((opt) => opt.value === value) ?? LIST_TYPE_OPTIONS[0];

  return (
    <div className="space-y-2">
      <span className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
        Tipo da Lista *
      </span>
      <div className="grid grid-cols-1 gap-1.5" role="radiogroup" aria-label="Tipo da lista">
        {LIST_TYPE_OPTIONS.map((opt) => {
          const isSelected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-testid={`${idPrefix}-type-${opt.value}`}
              onClick={() => onChange(opt.value)}
              className={`w-full text-left px-3 py-2 border rounded-[2px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                isSelected
                  ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F3F4F6] dark:bg-[#1E2430] text-[#111827] dark:text-[#F1F5F9]'
                  : 'border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <ListTypeIcon listType={opt.value} size="md" showTitle={false} />
                <span className="text-[12px] font-semibold">{opt.label}</span>
              </span>
              <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">{opt.tag}</span>
            </button>
          );
        })}
      </div>
      <div
        data-testid={`${idPrefix}-type-description`}
        className="p-2.5 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] text-[11px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed"
      >
        <strong className="text-[#111827] dark:text-[#F1F5F9]">{activeOption.label}:</strong>{' '}
        {activeOption.description}
      </div>
    </div>
  );
}

function CreateListForm({
  projectId,
  templates,
  onClose,
  onSubmit,
}: {
  projectId: string;
  templates: ListTemplate[];
  onClose: () => void;
  onSubmit: (data: {
    projectId: string;
    name: string;
    description: string;
    templateId: string | null;
    listType: ListType;
    versioned: boolean;
    importedData?: {
      items: TemplateItemBlueprint[];
      explicitDueDatesByTempId: Record<string, string | null>;
    };
  }) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sourceMode, setSourceMode] = useState<'empty' | 'template' | 'import'>('empty');
  const [templateId, setTemplateId] = useState<string>('');
  const [listType, setListType] = useState<ListType>('cronograma');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[] | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [readError, setReadError] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);

  const importValidation = useMemo(() => {
    if (!rawRows) return null;
    return parseSpreadsheetRowsToBlueprints(rawRows, {
      mode: 'list',
      listType,
      referenceDateISO: todayISOString(),
    });
  }, [rawRows, listType]);

  const parsedOk: ParsedSpreadsheetResultOk | null =
    importValidation && importValidation.ok ? importValidation : null;
  const importErrors: string[] = readError
    ? [readError]
    : importValidation && !importValidation.ok
      ? importValidation.errors
      : [];

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReadingFile(true);
    setReadError(null);
    setImportFileName(file.name);
    try {
      const rows = await readSpreadsheetFile(file);
      setRawRows(rows);
      if (!name.trim()) {
        const cleanBase = file.name.replace(/\.(xlsx|xls|csv)$/i, '').replace(/[_\-]+/g, ' ').trim();
        if (cleanBase) setName(cleanBase.slice(0, 120));
      }
    } catch (err) {
      setRawRows(null);
      setReadError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a planilha. Utilize a Planilha Molde oficial.'
      );
    } finally {
      setIsReadingFile(false);
    }
  };

  const canSubmit =
    Boolean(name.trim()) &&
    (sourceMode !== 'import' || Boolean(parsedOk)) &&
    (sourceMode !== 'template' || Boolean(templateId));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      projectId,
      name: name.trim(),
      description: description.trim(),
      templateId: sourceMode === 'template' ? templateId || null : null,
      listType,
      versioned: listType === 'cronograma',
      importedData:
        sourceMode === 'import' && parsedOk
          ? {
              items: parsedOk.items,
              explicitDueDatesByTempId: parsedOk.explicitDueDatesByTempId,
            }
          : undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Nova Lista de Tarefas" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="list-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome da Lista *
          </label>
          <input
            id="list-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Plano de Contingência"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>

        {/* Modo de origem: Lista vazia / Modelo / Importar Excel-CSV */}
        <div className="space-y-2">
          <span className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
            Origem dos itens
          </span>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Origem dos itens da lista">
            <button
              type="button"
              role="radio"
              aria-checked={sourceMode === 'empty'}
              data-testid="create-list-source-empty"
              onClick={() => setSourceMode('empty')}
              className={`px-2 py-1.5 text-[11px] font-medium border rounded-[2px] cursor-pointer transition-colors ${
                sourceMode === 'empty'
                  ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F3F4F6] dark:bg-[#1E2430] text-[#111827] dark:text-[#F1F5F9]'
                  : 'border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
              }`}
            >
              Lista em branco
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={sourceMode === 'template'}
              disabled={templates.length === 0}
              data-testid="create-list-source-template"
              onClick={() => {
                setSourceMode('template');
                if (!templateId && templates[0]) setTemplateId(templates[0].id);
              }}
              className={`px-2 py-1.5 text-[11px] font-medium border rounded-[2px] cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                sourceMode === 'template'
                  ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F3F4F6] dark:bg-[#1E2430] text-[#111827] dark:text-[#F1F5F9]'
                  : 'border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
              }`}
            >
              Usar modelo
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={sourceMode === 'import'}
              data-testid="create-list-source-import"
              onClick={() => setSourceMode('import')}
              className={`px-2 py-1.5 text-[11px] font-medium border rounded-[2px] cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                sourceMode === 'import'
                  ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F3F4F6] dark:bg-[#1E2430] text-[#111827] dark:text-[#F1F5F9]'
                  : 'border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]'
              }`}
            >
              <FileSpreadsheet className="w-3 h-3 shrink-0" />
              <span>Importar Excel/CSV</span>
            </button>
          </div>

          {sourceMode === 'template' && templates.length > 0 && (
            <div>
              <label htmlFor="list-tpl" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Selecionar modelo da biblioteca *
              </label>
              <select
                id="list-tpl"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.items.length} itens)
                  </option>
                ))}
              </select>
            </div>
          )}

          {sourceMode === 'import' && (
            <div
              data-testid="create-list-import-panel"
              className="p-3 border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#374151] dark:text-[#CBD5E1] leading-snug">
                  Preencha os itens na <strong>Planilha Molde oficial</strong> e envie abaixo.
                </span>
                <button
                  type="button"
                  data-testid="create-list-download-molde-btn"
                  onClick={downloadSpreadsheetTemplateXLSX}
                  className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Download className="w-3 h-3 text-[#2563EB] dark:text-[#60A5FA]" />
                  <span>Baixar Molde (.xlsx)</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-2 border border-dashed border-[#CBD5E1] dark:border-[#3A4354] bg-white dark:bg-[#161B22] rounded-[2px]">
                <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] truncate max-w-[260px]">
                  {importFileName || 'Nenhum arquivo (.xlsx, .xls, .csv)'}
                </span>
                <label className="px-2.5 py-1 text-[11px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] inline-flex items-center gap-1 cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>{isReadingFile ? 'Lendo...' : importFileName ? 'Trocar arquivo' : 'Enviar planilha'}</span>
                  <input
                    type="file"
                    data-testid="create-list-import-file-input"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleSpreadsheetUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {importErrors.length > 0 && (
                <div
                  role="alert"
                  data-testid="create-list-import-errors"
                  className="p-2 bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/60 text-[#991B1B] dark:text-[#FCA5A5] rounded-[2px] text-[11px] space-y-1"
                >
                  <div className="flex items-center gap-1 font-semibold">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Erro de validação da planilha</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {importErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {parsedOk && (
                <div
                  data-testid="create-list-import-preview"
                  className="space-y-1.5"
                >
                  <div className="px-2 py-1.5 bg-[#F0FDF4] dark:bg-[#052E16]/55 border border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC] rounded-[2px] flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Molde validado</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {parsedOk.summary.etapas}E · {parsedOk.summary.tarefas}T · {parsedOk.summary.marcos}M
                      {parsedOk.summary.breakdowns > 0 ? ` · ${parsedOk.summary.breakdowns} assent.` : ''}
                      {parsedOk.summary.checklists > 0 ? ` · ${parsedOk.summary.checklists} chk` : ''}
                    </span>
                  </div>
                  {parsedOk.warnings.length > 0 && (
                    <div className="px-2 py-1.5 bg-[#FFFBEB] dark:bg-[#451A03]/45 border border-[#FDE68A] dark:border-[#B45309]/50 text-[#92400E] dark:text-[#FCD34D] rounded-[2px] text-[10px] space-y-0.5">
                      {parsedOk.warnings.map((w, idx) => (
                        <div key={idx}>{w}</div>
                      ))}
                    </div>
                  )}
                  <div className="border border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] rounded-[2px] max-h-32 overflow-y-auto divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                    {parsedOk.items.map((it) => {
                      const depth = getTemplateItemDepth(parsedOk.items, it);
                      return (
                        <div
                          key={it.tempId}
                          className="px-2.5 py-1 flex items-center justify-between gap-2 text-[11px]"
                          style={{ paddingLeft: `${10 + depth * 14}px` }}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[9px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                              {ITEM_TYPE_LABEL[it.itemType]}
                            </span>
                            <span className="truncate text-[#111827] dark:text-[#F1F5F9]">
                              {it.name}
                            </span>
                            {(it.breakdownTitles?.length ?? 0) > 0 && (
                              <span className="text-[10px] font-mono text-[#2563EB] dark:text-[#60A5FA] shrink-0">
                                · {it.breakdownTitles!.length} assent.
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8] shrink-0 tabular-nums">
                            {parsedOk.explicitDueDatesByTempId[it.tempId]
                              ? parsedOk.explicitDueDatesByTempId[it.tempId]
                              : it.offsetDays !== null
                                ? `+${it.offsetDays}d`
                                : '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="list-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Descrição
          </label>
          <input
            id="list-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <ListTypeSelector value={listType} onChange={setListType} idPrefix="create-list" />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={!canSubmit}
          data-testid="create-list-submit-btn"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white disabled:opacity-45 disabled:cursor-not-allowed rounded-[2px] cursor-pointer"
        >
          {sourceMode === 'import' && parsedOk
            ? `Criar Lista (${parsedOk.summary.total} itens)`
            : 'Criar Lista'}
        </button>
      </div>
    </form>
  );
}

function EditListForm({
  list,
  canArchive = false,
  onRequestArchive,
  canDelete = false,
  onRequestDelete,
  onClose,
  onSubmit,
}: {
  list: TaskList;
  canArchive?: boolean;
  onRequestArchive?: () => void;
  canDelete?: boolean;
  onRequestDelete?: () => void;
  onClose: () => void;
  onSubmit: (data: {
    listId: string;
    name: string;
    description: string;
    listType: ListType;
    versioned: boolean;
  }) => void;
}) {
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description);
  const [listType, setListType] = useState<ListType>(getListType(list));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      listId: list.id,
      name: name.trim(),
      description: description.trim(),
      listType,
      versioned: listType === 'cronograma',
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title={`Editar Lista — ${list.name}`} onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="edit-list-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome da Lista *
          </label>
          <input
            id="edit-list-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="edit-list-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Descrição
          </label>
          <input
            id="edit-list-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>
        <ListTypeSelector value={listType} onChange={setListType} idPrefix="edit-list" />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {canArchive && onRequestArchive && (
            <button
              type="button"
              data-testid="edit-list-archive-btn"
              onClick={onRequestArchive}
              className="px-2.5 py-1.5 text-[12px] font-medium text-[#4B5563] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arquivar</span>
            </button>
          )}
          {canDelete && onRequestDelete && (
            <button
              type="button"
              data-testid="edit-list-delete-btn"
              onClick={onRequestDelete}
              className="px-2.5 py-1.5 text-[12px] font-medium text-[#DC2626] dark:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px] flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Excluir Lista</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
          >
            Salvar Lista
          </button>
        </div>
      </div>
    </form>
  );
}

function CreateItemForm({
  modal,
  targetList,
  users,
  allItems,
  progressMap,
  projectItems,
  onClose,
  onSubmit,
}: {
  modal: Extract<ModalState, { kind: 'create-item' }>;
  targetList?: TaskList;
  users: User[];
  allItems: WorkItem[];
  progressMap?: Record<string, ComputedProgress>;
  projectItems: WorkItem[];
  onClose: () => void;
  onSubmit: (data: {
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
    weight?: number;
    startDate: string | null;
    dueDate: string | null;
    assigneeId: string | null;
    priority: Priority;
    description: string;
    blockedByIds: string[];
    dependencies?: WorkDependency[];
    recurrenceFrequency?: RecurrenceFrequency | null;
  }) => void;
}) {
  const allowedTypes = getAllowedItemTypesForList(targetList);
  const initialType: ItemType = allowedTypes.includes(modal.defaultType)
    ? modal.defaultType
    : allowedTypes[0];
  const [itemType, setItemType] = useState<ItemType>(initialType);
  const [weightInput, setWeightInput] = useState<string>('1');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [description, setDescription] = useState('');
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency | ''>('');
  const [selectedDeps, setSelectedDeps] = useState<WorkDependency[]>([]);
  const [depType, setDepType] = useState<DependencyType>('FS');
  const projectItemsById = Object.fromEntries(projectItems.map((p) => [p.id, p]));
  const canUseRecurrence = canItemTypeUseRecurrence(itemType, targetList);
  const assignableUsers = useMemo(() => getAssignableUsers(users), [users]);
  const assistantRecommendation = useMemo(
    () =>
      computeAssistantRecommendation({
        users,
        allItems,
        progressMap,
      }),
    [users, allItems, progressMap]
  );

  const selectedDepIds = new Set(selectedDeps.map((d) => d.itemId));
  const selectedDepRule =
    DEPENDENCY_TYPE_OPTIONS.find((opt) => opt.type === depType)?.rule ?? '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const normalizedDue = dueDate || null;
    let normalizedStart = itemType === 'marco' ? normalizedDue : startDate || null;
    if (normalizedStart && normalizedDue && normalizedStart > normalizedDue) {
      normalizedStart = normalizedDue;
    }
    const parsedWeight = Number(weightInput);
    const effectiveWeight =
      itemType === 'etapa' && Number.isFinite(parsedWeight) && parsedWeight > 0
        ? parsedWeight
        : undefined;
    onSubmit({
      projectId: modal.projectId,
      listId: modal.listId,
      parentId: modal.parentId,
      itemType,
      name: name.trim(),
      weight: effectiveWeight,
      startDate: normalizedStart,
      dueDate: normalizedDue,
      assigneeId: assigneeId || null,
      priority,
      description: description.trim(),
      blockedByIds: selectedDeps.map((d) => d.itemId),
      dependencies: selectedDeps,
      recurrenceFrequency: canUseRecurrence && recurrenceFrequency ? recurrenceFrequency : null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Nova Ação na Hierarquia" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="item-type" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Nível hierárquico
            </label>
            <select
              id="item-type"
              value={itemType}
              onChange={(e) => setItemType(e.target.value as ItemType)}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            >
              {allowedTypes.includes('etapa') && <option value="etapa">Etapa</option>}
              {allowedTypes.includes('tarefa') && <option value="tarefa">Tarefa</option>}
              {allowedTypes.includes('marco') && <option value="marco">Marco</option>}
            </select>
            {allowedTypes.length === 1 && allowedTypes[0] === 'tarefa' && (
              <p className="mt-1 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                A lista &ldquo;Ações extras&rdquo; aceita apenas atividades do tipo Tarefa.
              </p>
            )}
          </div>
          <div>
            <label htmlFor="item-prio" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Prioridade
            </label>
            <select
              id="item-prio"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            >
              <option value="baixa">Baixa</option>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
        </div>

        {itemType === 'etapa' && (
          <div>
            <label htmlFor="item-weight" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Peso da etapa no progresso total
            </label>
            <input
              id="item-weight"
              type="number"
              min="0.1"
              step="0.1"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              className="w-full px-3 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            />
            <p className="mt-1 text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
              Define a representatividade desta etapa no cálculo da porcentagem total da lista e do projeto (padrão: 1).
            </p>
          </div>
        )}

        <div>
          <label htmlFor="item-name" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Nome da Ação *
          </label>
          <input
            id="item-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Validar evidências de conformidade"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {itemType !== 'marco' && (
            <div>
              <label htmlFor="item-start" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
                Data de início
              </label>
              <DateInputBR
                id="item-start"
                value={startDate}
                ariaLabel="Data de início"
                onChange={(val) => {
                  setStartDate(val);
                  if (val && dueDate && val > dueDate) {
                    setDueDate(val);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
              />
            </div>
          )}
          <div>
            <label htmlFor="item-due" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              {itemType === 'marco' ? 'Data do marco' : 'Vencimento'}
            </label>
            <DateInputBR
              id="item-due"
              value={dueDate}
              ariaLabel={itemType === 'marco' ? 'Data do marco' : 'Vencimento'}
              onChange={(val) => {
                setDueDate(val);
                if (val && startDate && startDate > val) {
                  setStartDate(val);
                }
              }}
              className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            />
          </div>
          <div className={itemType === 'marco' ? '' : 'sm:col-span-2'}>
            <label htmlFor="item-assignee" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
              Responsável
            </label>
            <AssigneePicker
              id="item-assignee"
              variant="field"
              ariaLabel="Responsável"
              testId="create-item-assignee-picker"
              value={assigneeId || null}
              users={assignableUsers}
              recommendation={assistantRecommendation}
              onChange={(nextId) => setAssigneeId(nextId ?? '')}
            />
            <AssistantWorkloadHint
              users={assignableUsers}
              recommendation={assistantRecommendation}
              selectedAssigneeId={assigneeId || null}
              onSelectSuggested={(suggestedId) => setAssigneeId(suggestedId)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="item-desc" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8] mb-1">
            Descrição
          </label>
          <MentionTextarea
            id="item-desc"
            rows={2}
            value={description}
            onChange={setDescription}
            users={users}
            placeholder="Descreva a atividade ou use @usuário para mencionar alguém..."
            helperHint="Digite @usuário para mencionar qualquer colaborador do ambiente."
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
        </div>

        {canUseRecurrence && (
          <div
            data-testid="create-item-recurrence-field"
            className="p-2.5 border border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px] space-y-1.5"
          >
            <label
              htmlFor="item-recurrence"
              className="flex items-center gap-1.5 text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1]"
            >
              <Repeat className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>Recorrência automática (opcional)</span>
            </label>
            <select
              id="item-recurrence"
              data-testid="create-item-recurrence-select"
              value={recurrenceFrequency}
              onChange={(e) =>
                setRecurrenceFrequency(e.target.value as RecurrenceFrequency | '')
              }
              className="w-full px-2.5 py-1.5 text-[12px] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
            >
              <option value="">Sem recorrência</option>
              {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8] leading-snug">
              Ao concluir esta tarefa, a próxima ocorrência será criada automaticamente com o checklist zerado e o próximo prazo calculado.
            </p>
          </div>
        )}

        {projectItems.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="item-blockedby" className="block text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
              Dependência / Bloqueada por (opcional)
            </label>
            <div className="grid grid-cols-[150px_1fr] gap-2">
              <select
                id="item-blockedby-type"
                aria-label="Tipo de dependência"
                value={depType}
                onChange={(e) => setDepType(e.target.value as DependencyType)}
                className="px-2 py-1.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]"
              >
                {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.type} value={opt.type}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                id="item-blockedby"
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val && !selectedDepIds.has(val)) {
                    setSelectedDeps((prev) => [...prev, { itemId: val, type: depType }]);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px]"
              >
                <option value="">Selecionar atividade predecessora...</option>
                {projectItems
                  .filter((p) => !selectedDepIds.has(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatWorkItemHierarchyLabel(p, projectItemsById)}
                    </option>
                  ))}
              </select>
            </div>
            <p className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">{selectedDepRule}</p>
            {selectedDeps.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {selectedDeps.map((dep) => {
                  const target = projectItems.find((p) => p.id === dep.itemId);
                  if (!target) return null;
                  const targetLabel = formatWorkItemHierarchyLabel(target, projectItemsById);
                  return (
                    <span
                      key={dep.itemId}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#991B1B] dark:text-[#FCA5A5] rounded-[2px]"
                    >
                      <span className="font-mono font-semibold text-[10px]">[{dep.type}]</span>
                      <span className="truncate max-w-[200px]" title={targetLabel}>
                        {targetLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDeps((prev) => prev.filter((d) => d.itemId !== dep.itemId))
                        }
                        aria-label={`Remover dependência ${target.name}`}
                        className="cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white rounded-[2px] cursor-pointer"
        >
          Adicionar
        </button>
      </div>
    </form>
  );
}
