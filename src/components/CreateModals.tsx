import { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type {
  ComputedProgress,
  ItemType,
  ListTemplate,
  Priority,
  Project,
  TaskList,
  Team,
  User,
  WorkItem,
} from '../types/pm';
import { formatWorkItemHierarchyLabel } from '../domain/dependencies';
import { getAssignableUsers, isListVersioned, ROLE_METADATA } from '../domain/permissions';
import { computeAssistantRecommendation } from '../domain/workload';
import { AssigneePicker, AssistantWorkloadHint } from './AssigneePicker';

export type ModalState =
  | { kind: 'none' }
  | { kind: 'create-team' }
  | { kind: 'edit-team'; teamId: string }
  | { kind: 'create-project'; defaultTeamId: string }
  | { kind: 'edit-project'; projectId: string }
  | { kind: 'delete-project'; projectId: string }
  | { kind: 'create-list'; projectId: string }
  | { kind: 'edit-list'; listId: string }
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
  }) => void;
  onUpdateProject: (data: {
    projectId: string;
    teamId: string;
    name: string;
    description: string;
    memberIds: string[];
  }) => void;
  onDeleteProject: (projectId: string) => void;
  onCreateList: (data: {
    projectId: string;
    name: string;
    description: string;
    templateId: string | null;
    versioned: boolean;
  }) => void;
  onUpdateList?: (data: {
    listId: string;
    name: string;
    description: string;
    versioned: boolean;
  }) => void;
  onCreateItem: (data: {
    projectId: string;
    listId: string;
    parentId: string | null;
    itemType: ItemType;
    name: string;
    startDate: string | null;
    dueDate: string | null;
    assigneeId: string | null;
    priority: Priority;
    description: string;
    blockedByIds: string[];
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

  if (modal.kind === 'edit-team' && !editingTeam) return null;
  if (modal.kind === 'edit-project' && !editingProject) return null;
  if (modal.kind === 'delete-project' && !deletingProject) return null;
  if (modal.kind === 'edit-list' && !editingList) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-[#D1D5DB] rounded-[2px] overflow-hidden max-h-[92vh] flex flex-col">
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
            onClose={onClose}
            onSubmit={(data) => onUpdateList?.(data)}
          />
        )}
        {modal.kind === 'create-item' && (
          <CreateItemForm
            key={`${modal.projectId}-${modal.listId}-${modal.parentId ?? 'root'}-${modal.defaultType}`}
            modal={modal}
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
    <div className="px-4 py-3 bg-[#F9FAFB] border-b border-[#E4E6EB] flex items-center justify-between shrink-0">
      <h2 className="text-[14px] font-semibold text-[#111827]">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar modal"
        className="p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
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
}: {
  users: User[];
  memberIds: string[];
  onChange: (nextIds: string[]) => void;
  teamMemberIds?: string[];
}) {
  const selectableUsers = users.filter(
    (u) => u.role !== 'superadmin' && (u.status !== 'inativo' || memberIds.includes(u.id))
  );

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#4B5563]">
          Participantes ({memberIds.length}/{selectableUsers.length})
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
              className="text-[#2563EB] hover:underline cursor-pointer"
            >
              Incluir da equipe
            </button>
          )}
          <button
            type="button"
            onClick={() => onChange(selectableUsers.map((u) => u.id))}
            className="text-[#2563EB] hover:underline cursor-pointer"
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[#6B7280] hover:underline cursor-pointer"
          >
            Limpar
          </button>
        </div>
      </div>

      <div className="space-y-1 border border-[#E4E6EB] p-2 rounded-[2px] max-h-40 overflow-y-auto">
        {selectableUsers.length === 0 ? (
          <div className="text-[11px] text-[#6B7280] py-1">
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
                <span className="text-[#6B7280]">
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
      <label htmlFor={id} className="block text-[11px] font-medium text-[#4B5563]">
        Cor identificadora
      </label>
      <div className="flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-[2px] border border-[#D1D5DB] shrink-0"
          style={{ backgroundColor: value }}
          aria-hidden="true"
        />
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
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
                  : 'border-[#D1D5DB] hover:scale-105'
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
          <label htmlFor="team-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome da Equipe *
          </label>
          <input
            id="team-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Operações Financeiras"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <TeamColorField id="team-color" value={color} onChange={setColor} />
        <MemberCheckboxes users={users} memberIds={memberIds} onChange={setMemberIds} />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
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
            <label htmlFor="edit-team-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Nome da Equipe *
            </label>
            <input
              id="edit-team-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
            />
          </div>
          <div>
            <label htmlFor="edit-team-code" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Sigla
            </label>
            <input
              id="edit-team-code"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-2.5 py-1.5 text-[12px] font-mono uppercase border border-[#D1D5DB] rounded-[2px]"
            />
          </div>
        </div>
        <TeamColorField id="edit-team-color" value={color} onChange={setColor} />
        <MemberCheckboxes users={users} memberIds={memberIds} onChange={setMemberIds} />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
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
  }) => void;
}) {
  const [teamId, setTeamId] = useState(defaultTeamId || teams[0]?.id || '');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [memberIds, setMemberIds] = useState<string[]>(
    users.filter((u) => u.role !== 'superadmin' && u.status !== 'inativo').map((u) => u.id)
  );

  const selectedTeam = teams.find((t) => t.id === teamId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !teamId) return;
    onSubmit({
      teamId,
      name: name.trim(),
      description: description.trim(),
      memberIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Novo Projeto" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="proj-team" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Equipe *
          </label>
          <select
            id="proj-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="proj-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome do Projeto *
          </label>
          <input
            id="proj-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Adequação PCI-DSS"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="proj-desc" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Descrição
          </label>
          <textarea
            id="proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <MemberCheckboxes
          users={users}
          memberIds={memberIds}
          onChange={setMemberIds}
          teamMemberIds={selectedTeam?.memberIds}
        />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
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
  }) => void;
}) {
  const [teamId, setTeamId] = useState(project.teamId);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [memberIds, setMemberIds] = useState<string[]>(project.memberIds);

  const selectedTeam = teams.find((t) => t.id === teamId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !teamId) return;
    onSubmit({
      projectId: project.id,
      teamId,
      name: name.trim(),
      description: description.trim(),
      memberIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title={`Editar Projeto — ${project.name}`} onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div>
          <label htmlFor="edit-proj-team" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Equipe responsável *
          </label>
          <select
            id="edit-proj-team"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-proj-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome do Projeto *
          </label>
          <input
            id="edit-proj-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="edit-proj-desc" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Descrição
          </label>
          <textarea
            id="edit-proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <MemberCheckboxes
          users={users}
          memberIds={memberIds}
          onChange={setMemberIds}
          teamMemberIds={selectedTeam?.memberIds}
        />
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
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
      <div className="p-4 space-y-2.5 text-[12px] text-[#374151]">
        <p>
          Tem certeza que deseja excluir o projeto{' '}
          <strong className="text-[#111827]">{project.name}</strong>
          {team ? ` (${team.name})` : ''}?
        </p>
        <p className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-[2px]">
          Esta ação remove permanentemente todas as listas, planejamento, histórico e{' '}
          <strong>{itemCount}</strong> demanda(s) vinculadas a este projeto.
        </p>
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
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
    versioned: boolean;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState<string>('');
  const [versioned, setVersioned] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      projectId,
      name: name.trim(),
      description: description.trim(),
      templateId: templateId || null,
      versioned,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <ModalHeader title="Nova Lista de Tarefas" onClose={onClose} />
      <div className="p-4 space-y-3">
        <div>
          <label htmlFor="list-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome da Lista *
          </label>
          <input
            id="list-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Plano de Contingência"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        {templates.length > 0 && (
          <div>
            <label htmlFor="list-tpl" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Iniciar a partir de um modelo (opcional)
            </label>
            <select
              id="list-tpl"
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
            >
              <option value="">Lista em branco</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.items.length} itens)
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="list-desc" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Descrição
          </label>
          <input
            id="list-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <label
          htmlFor="list-versioned"
          className="flex items-start gap-2.5 p-2.5 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px] cursor-pointer"
        >
          <input
            id="list-versioned"
            type="checkbox"
            checked={versioned}
            onChange={(e) => setVersioned(e.target.checked)}
            className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] cursor-pointer"
          />
          <span className="text-[11px] text-[#374151] leading-snug">
            <strong className="block text-[#111827]">Lista versionada</strong>
            Quando marcada, qualquer edição de estrutura, prazo ou exclusão após o cronograma entrar em vigor exige abrir nova revisão com justificativa. Desmarque para permitir edição livre.
          </span>
        </label>
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
        >
          Criar Lista
        </button>
      </div>
    </form>
  );
}

function EditListForm({
  list,
  onClose,
  onSubmit,
}: {
  list: TaskList;
  onClose: () => void;
  onSubmit: (data: {
    listId: string;
    name: string;
    description: string;
    versioned: boolean;
  }) => void;
}) {
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description);
  const [versioned, setVersioned] = useState(isListVersioned(list));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      listId: list.id,
      name: name.trim(),
      description: description.trim(),
      versioned,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <ModalHeader title={`Editar Lista — ${list.name}`} onClose={onClose} />
      <div className="p-4 space-y-3">
        <div>
          <label htmlFor="edit-list-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome da Lista *
          </label>
          <input
            id="edit-list-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <div>
          <label htmlFor="edit-list-desc" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Descrição
          </label>
          <input
            id="edit-list-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>
        <label
          htmlFor="edit-list-versioned"
          className="flex items-start gap-2.5 p-2.5 border border-[#E4E6EB] bg-[#F9FAFB] rounded-[2px] cursor-pointer"
        >
          <input
            id="edit-list-versioned"
            type="checkbox"
            checked={versioned}
            onChange={(e) => setVersioned(e.target.checked)}
            className="mt-0.5 w-3.5 h-3.5 accent-[#18191C] cursor-pointer"
          />
          <span className="text-[11px] text-[#374151] leading-snug">
            <strong className="block text-[#111827]">Lista versionada</strong>
            Alterações nesta configuração são registradas no histórico de ações do projeto.
          </span>
        </label>
      </div>
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
        >
          Salvar Lista
        </button>
      </div>
    </form>
  );
}

function CreateItemForm({
  modal,
  users,
  allItems,
  progressMap,
  projectItems,
  onClose,
  onSubmit,
}: {
  modal: Extract<ModalState, { kind: 'create-item' }>;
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
    startDate: string | null;
    dueDate: string | null;
    assigneeId: string | null;
    priority: Priority;
    description: string;
    blockedByIds: string[];
  }) => void;
}) {
  const [itemType, setItemType] = useState<ItemType>(modal.defaultType);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [description, setDescription] = useState('');
  const [blockedByIds, setBlockedByIds] = useState<string[]>([]);
  const projectItemsById = Object.fromEntries(projectItems.map((p) => [p.id, p]));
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const normalizedDue = dueDate || null;
    let normalizedStart = itemType === 'marco' ? normalizedDue : startDate || null;
    if (normalizedStart && normalizedDue && normalizedStart > normalizedDue) {
      normalizedStart = normalizedDue;
    }
    onSubmit({
      projectId: modal.projectId,
      listId: modal.listId,
      parentId: modal.parentId,
      itemType,
      name: name.trim(),
      startDate: normalizedStart,
      dueDate: normalizedDue,
      assigneeId: assigneeId || null,
      priority,
      description: description.trim(),
      blockedByIds,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <ModalHeader title="Nova Ação na Hierarquia" onClose={onClose} />
      <div className="p-4 space-y-3 overflow-y-auto">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="item-type" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Nível hierárquico
            </label>
            <select
              id="item-type"
              value={itemType}
              onChange={(e) => setItemType(e.target.value as ItemType)}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
            >
              <option value="etapa">Etapa</option>
              <option value="tarefa">Tarefa</option>
              <option value="marco">Marco</option>
            </select>
          </div>
          <div>
            <label htmlFor="item-prio" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Prioridade
            </label>
            <select
              id="item-prio"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
            >
              <option value="baixa">Baixa</option>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="item-name" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Nome da Ação *
          </label>
          <input
            id="item-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Validar evidências de conformidade"
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {itemType !== 'marco' && (
            <div>
              <label htmlFor="item-start" className="block text-[11px] font-medium text-[#4B5563] mb-1">
                Data de início
              </label>
              <input
                id="item-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (val && dueDate && val > dueDate) {
                    setDueDate(val);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] rounded-[2px]"
              />
            </div>
          )}
          <div>
            <label htmlFor="item-due" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              {itemType === 'marco' ? 'Data do marco' : 'Vencimento'}
            </label>
            <input
              id="item-due"
              type="date"
              value={dueDate}
              onChange={(e) => {
                const val = e.target.value;
                setDueDate(val);
                if (val && startDate && startDate > val) {
                  setStartDate(val);
                }
              }}
              className="w-full px-2.5 py-1.5 text-[12px] font-mono border border-[#D1D5DB] rounded-[2px]"
            />
          </div>
          <div className={itemType === 'marco' ? '' : 'sm:col-span-2'}>
            <label htmlFor="item-assignee" className="block text-[11px] font-medium text-[#4B5563] mb-1">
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
          <label htmlFor="item-desc" className="block text-[11px] font-medium text-[#4B5563] mb-1">
            Descrição
          </label>
          <textarea
            id="item-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
          />
        </div>

        {projectItems.length > 0 && (
          <div>
            <label htmlFor="item-blockedby" className="block text-[11px] font-medium text-[#4B5563] mb-1">
              Bloqueada por (opcional)
            </label>
            <select
              id="item-blockedby"
              value=""
              onChange={(e) => {
                const val = e.target.value;
                if (val && !blockedByIds.includes(val)) {
                  setBlockedByIds((prev) => [...prev, val]);
                }
              }}
              className="w-full px-2.5 py-1.5 text-[12px] border border-[#D1D5DB] rounded-[2px]"
            >
              <option value="">Selecionar atividade bloqueadora...</option>
              {projectItems
                .filter((p) => !blockedByIds.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatWorkItemHierarchyLabel(p, projectItemsById)}
                  </option>
                ))}
            </select>
            <p className="mt-1 text-[10px] text-[#6B7280]">
              As atividades selecionadas aqui exibirão esta nova ação automaticamente em &ldquo;Bloqueia&rdquo;.
            </p>
            {blockedByIds.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                {blockedByIds.map((bId) => {
                  const target = projectItems.find((p) => p.id === bId);
                  if (!target) return null;
                  const targetLabel = formatWorkItemHierarchyLabel(target, projectItemsById);
                  return (
                    <span
                      key={bId}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] rounded-[2px]"
                    >
                      <span className="truncate max-w-[240px]" title={targetLabel}>
                        {targetLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setBlockedByIds((prev) => prev.filter((id) => id !== bId))
                        }
                        aria-label={`Remover bloqueio inicial ${target.name}`}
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
      <div className="px-4 py-3 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-[12px] border border-[#D1D5DB] bg-white rounded-[2px] cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white rounded-[2px] cursor-pointer"
        >
          Adicionar
        </button>
      </div>
    </form>
  );
}
