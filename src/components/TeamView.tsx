import { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  FileText,
  Info,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityEntry,
  ComputedProgress,
  PersonalDemand,
  Project,
  ProjectPlanning,
  TaskList,
  Team,
  TeamTab,
  User,
  WorkItem,
} from '../types/pm';
import { computeTeamOverviewStats } from '../domain/planning';
import {
  computeTeamExecutionPanel,
  type TeamMemberExecutionRow,
  type TeamPeriodPreset,
} from '../domain/teamMetrics';
import { formatBRDate } from '../domain/reports';
import { formatDurationCompact } from '../domain/timeTracking';
import {
  canManageStructure,
  canViewOverview,
  isUserResponsibleForProject,
} from '../domain/permissions';
import {
  filterOverviewDemands,
  getEffectiveItemStatus,
  type OverviewDemandFilter,
} from '../domain/views';
import { FocalPointsView, type FocalPointRow } from './FocalPointsView';
import { OverviewDemandsFilterBar } from './OverviewDemandsFilterBar';
import { OverviewReportModal } from './OverviewReportModal';
import { ProjectFolderIcon } from './ProjectFolderIcon';
import {
  ITEM_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  formatShortDate,
  getDueTone,
} from '../utils/format';

interface TeamViewProps {
  team: Team;
  projects: Project[];
  lists: TaskList[];
  plannings: Record<string, ProjectPlanning>;
  allItems: WorkItem[];
  personalDemands?: PersonalDemand[];
  progressMap: Record<string, ComputedProgress>;
  users: User[];
  usersById: Record<string, User>;
  currentUser: User;
  activity: ActivityEntry[];
  referenceDateISO: string;
  activeTab: TeamTab;
  onChangeTab: (tab: TeamTab) => void;
  onSelectProject: (projectId: string) => void;
  onOpenCreateProject: (teamId: string) => void;
  onOpenEditTeam?: (teamId: string) => void;
  onOpenEditProject?: (projectId: string) => void;
  onOpenDeleteProject?: (projectId: string) => void;
  onOpenItem: (itemId: string) => void;
}

export function TeamView({
  team,
  projects,
  lists,
  plannings,
  allItems,
  personalDemands = [],
  progressMap,
  users,
  usersById,
  currentUser,
  activity,
  referenceDateISO,
  activeTab,
  onChangeTab,
  onSelectProject,
  onOpenCreateProject,
  onOpenEditTeam,
  onOpenEditProject,
  onOpenDeleteProject,
  onOpenItem,
}: TeamViewProps) {
  const [statusFilter, setStatusFilter] = useState<OverviewDemandFilter>('all');
  const [overviewDemandFilter, setOverviewDemandFilter] = useState<OverviewDemandFilter>('all');
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [panelPreset, setPanelPreset] = useState<TeamPeriodPreset>('semana');
  const [panelRefDate, setPanelRefDate] = useState<string>(referenceDateISO);
  const [inspectedMemberId, setInspectedMemberId] = useState<string | null>(null);
  const isGestor = canManageStructure(currentUser.role);
  const showOverview = canViewOverview(currentUser.role);
  const isAssistente = currentUser.role === 'assistente';

  const effectiveTab: TeamTab = (() => {
    if (!showOverview && activeTab === 'overview') return 'projetos';
    if (!isAssistente && activeTab === 'pontos_focais') return 'projetos';
    if (!isGestor && activeTab === 'painel') return showOverview ? 'overview' : 'projetos';
    return activeTab;
  })();

  const panelData = useMemo(
    () =>
      isGestor
        ? computeTeamExecutionPanel({
            team,
            projects,
            items: allItems,
            progressMap,
            users,
            activity,
            personalDemands,
            preset: panelPreset,
            referenceDateISO: panelRefDate,
          })
        : null,
    [
      isGestor,
      team,
      projects,
      allItems,
      progressMap,
      users,
      activity,
      personalDemands,
      panelPreset,
      panelRefDate,
    ]
  );

  const inspectedMember: TeamMemberExecutionRow | null =
    panelData && inspectedMemberId
      ? panelData.members.find((m) => m.user.id === inspectedMemberId) ?? null
      : null;

  const stats = computeTeamOverviewStats({
    team,
    projects,
    lists,
    allItems,
    progressMap,
    currentUser,
    referenceDateISO,
  });

  const teamProjectIds = new Set(stats.projectSummaries.map((s) => s.project.id));
  const teamActivity = activity
    .filter((a) => a.projectId && teamProjectIds.has(a.projectId))
    .slice(0, 8);
  const teamMembers = users.filter((u) => team.memberIds.includes(u.id));

  const teamFocalPoints: FocalPointRow[] = stats.projectSummaries.flatMap((sum) => {
    const plan = plannings[sum.project.id];
    if (!plan) return [];
    return plan.pessoas.map((p) => ({
      ...p,
      projectName: sum.project.name,
    }));
  });

  const filteredDemands = filterOverviewDemands({
    items: stats.visibleItems,
    filter: statusFilter,
    progressMap,
    referenceDateISO,
  });

  const overviewFilteredDemands = filterOverviewDemands({
    items: stats.visibleItems,
    filter: overviewDemandFilter,
    progressMap,
    referenceDateISO,
  });

  const tabClass = (isActive: boolean) =>
    `px-3 py-2.5 text-[12px] flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
      isActive
        ? 'border-[#18191C] text-[#111827] font-semibold'
        : 'border-transparent text-[#6B7280] hover:text-[#111827] font-medium'
    }`;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Abas da Equipe */}
      <div
        role="tablist"
        aria-label="Abas da equipe"
        className="px-3 sm:px-4 bg-white border-b border-[#E4E6EB] flex items-center justify-between gap-3 shrink-0 overflow-x-auto"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showOverview && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'overview'}
              onClick={() => onChangeTab('overview')}
              className={tabClass(effectiveTab === 'overview')}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
          )}

          {isGestor && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'painel'}
              onClick={() => onChangeTab('painel')}
              data-testid="team-panel-tab"
              className={tabClass(effectiveTab === 'painel')}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Painel da Equipe</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'projetos'}
            onClick={() => onChangeTab('projetos')}
            className={tabClass(effectiveTab === 'projetos')}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAssistente ? 'Minhas Demandas' : 'Projetos e Demandas'}</span>
            <span className="text-[11px] font-mono text-[#6B7280]">
              ({isAssistente ? stats.visibleItems.length : stats.totalProjects})
            </span>
          </button>

          {isAssistente && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'pontos_focais'}
              onClick={() => onChangeTab('pontos_focais')}
              className={tabClass(effectiveTab === 'pontos_focais')}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Pontos Focais</span>
              <span className="text-[11px] font-mono text-[#6B7280]">
                ({teamFocalPoints.length})
              </span>
            </button>
          )}
        </div>

        {isGestor && (
          <div className="flex items-center gap-2 shrink-0">
            {onOpenEditTeam && (
              <button
                type="button"
                onClick={() => onOpenEditTeam(team.id)}
                aria-label={`Editar equipe ${team.name}`}
                className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Editar Equipe</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenCreateProject(team.id)}
              className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Novo Projeto</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {effectiveTab === 'overview' && showOverview && (
          <div className="w-full p-4 sm:p-6 space-y-5">
            {/* Cabeçalho Consolidado da Equipe */}
            <div className="bg-white border border-[#E4E6EB] p-4 sm:p-5 rounded-[4px]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0 max-w-4xl">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 text-[11px] font-bold text-white flex items-center justify-center rounded-[4px]"
                      style={{ backgroundColor: team.color }}
                    >
                      {team.code}
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      Visão Consolidada da Equipe · {teamMembers.length} membro(s)
                    </span>
                  </div>
                  <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] leading-snug">
                    {team.name}
                  </h1>
                  <p className="text-[13px] text-[#4B5563] leading-relaxed">
                    Consolidação de {stats.totalProjects} projeto(s) e{' '}
                    {stats.visibleItems.length} demanda(s) registradas nesta área.
                  </p>
                </div>

                <div className="flex flex-wrap items-center sm:items-start justify-between sm:justify-end gap-4 sm:gap-6 w-full sm:w-auto">
                  {currentUser.role !== 'visualizador' && (
                    <button
                      type="button"
                      onClick={() => setIsReportOpen(true)}
                      className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] text-white hover:bg-[#2C2E33] rounded-[2px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Gerar Relatório</span>
                    </button>
                  )}
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] font-medium text-[#6B7280]">
                      Progresso Consolidado
                    </div>
                    <div className="text-[28px] font-semibold font-mono text-[#111827] tabular-nums leading-tight">
                      {stats.overallProgress.percent}%
                    </div>
                    <div className="w-36 sm:w-40 h-2 bg-[#E5E7EB] mt-1.5 rounded-[1px] overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A] transition-all"
                        style={{ width: `${stats.overallProgress.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* KPI Strip da Equipe */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">Projetos da Área</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
                    {stats.totalProjects}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">ativos</span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">Etapas</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
                    {stats.completedEtapas}/{stats.totalEtapas}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">concluídas</span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">Tarefas e Marcos</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] tabular-nums">
                    {stats.completedTarefas + stats.completedMarcos}/
                    {stats.totalTarefas + stats.totalMarcos}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">concluídos</span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">Prazos Críticos</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-[22px] font-semibold font-mono text-[#DC2626] tabular-nums">
                    {stats.overdueCount}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">
                    vencidas ·{' '}
                    <strong className="font-mono text-[#D97706]">{stats.due7dCount}</strong> em 7d ·{' '}
                    <strong className="font-mono text-[#111827]">{stats.due15dCount}</strong> em 15d ·{' '}
                    <strong className="font-mono text-[#111827]">{stats.due30dCount}</strong> em 30d
                  </span>
                </div>
              </div>
            </div>

            {/* Tabela de Projetos Consolidados + Atividades da Equipe */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white border border-[#E4E6EB] rounded-[2px]">
                  <div className="px-4 py-3 border-b border-[#E4E6EB] flex items-center justify-between">
                    <h2 className="text-[13px] font-semibold text-[#111827]">
                      Projetos Consolidados da Equipe
                    </h2>
                    <span className="text-[11px] font-mono text-[#6B7280]">
                      {stats.projectSummaries.length} projeto(s)
                    </span>
                  </div>
                  {stats.projectSummaries.length === 0 ? (
                    <div className="p-6 text-center text-[12px] text-[#6B7280]">
                      Nenhum projeto visível nesta equipe.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E4E6EB] bg-[#F9FAFB] text-[11px] font-medium text-[#6B7280]">
                            <th className="py-2 px-4">Projeto</th>
                            <th className="py-2 px-3 text-right">Listas</th>
                            <th className="py-2 px-3 text-right">Demandas</th>
                            <th className="py-2 px-3 text-right">Vencidas</th>
                            <th className="py-2 px-4 w-40">Conclusão</th>
                            {isGestor && (onOpenEditProject || onOpenDeleteProject) && (
                              <th className="py-2 px-3 text-right">Ações</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {stats.projectSummaries.map((sum) => (
                            <tr
                              key={sum.project.id}
                              className="border-b border-[#F1F3F5] last:border-b-0 hover:bg-[#F9FAFB]"
                            >
                              <td className="py-2.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => onSelectProject(sum.project.id)}
                                  className="flex items-center gap-1.5 text-[13px] font-medium text-[#111827] hover:text-[#2563EB] hover:underline text-left cursor-pointer"
                                >
                                  <ProjectFolderIcon
                                    isResponsible={
                                      currentUser.role === 'operador' &&
                                      isUserResponsibleForProject(sum.project, currentUser)
                                    }
                                  />
                                  <span>{sum.project.name}</span>
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-right text-[12px] font-mono text-[#4B5563] tabular-nums">
                                {sum.listCount}
                              </td>
                              <td className="py-2.5 px-3 text-right text-[12px] font-mono text-[#4B5563] tabular-nums">
                                {sum.completedItems}/{sum.totalItems}
                              </td>
                              <td className="py-2.5 px-3 text-right text-[12px] font-mono tabular-nums">
                                <span
                                  className={
                                    sum.overdueCount > 0
                                      ? 'text-[#DC2626] font-semibold'
                                      : 'text-[#6B7280]'
                                  }
                                >
                                  {sum.overdueCount}
                                </span>
                              </td>
                              <td className="py-2.5 px-4">
                                <div className="flex items-center gap-2">
                                  <div className="flex-1 h-1.5 bg-[#E5E7EB] rounded-[1px] overflow-hidden">
                                    <div
                                      className="h-full bg-[#2563EB]"
                                      style={{ width: `${sum.progress.percent}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] font-mono font-medium text-[#111827] w-9 text-right tabular-nums">
                                    {sum.progress.percent}%
                                  </span>
                                </div>
                              </td>
                              {isGestor && (onOpenEditProject || onOpenDeleteProject) && (
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    {onOpenEditProject && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenEditProject(sum.project.id)}
                                        aria-label={`Editar projeto ${sum.project.name}`}
                                        className="p-1 border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6] rounded-[2px] cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                    )}
                                    {onOpenDeleteProject && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenDeleteProject(sum.project.id)}
                                        aria-label={`Excluir projeto ${sum.project.name}`}
                                        className="p-1 border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] rounded-[2px] cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Membros da equipe */}
                <div className="bg-white border border-[#E4E6EB] rounded-[2px] px-4 py-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="text-[12px] font-semibold text-[#111827]">
                      Integrantes da Equipe
                    </div>
                    {isGestor && onOpenEditTeam && (
                      <button
                        type="button"
                        onClick={() => onOpenEditTeam(team.id)}
                        className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Editar membros
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-[#374151]">
                    {teamMembers.length === 0 ? (
                      <span className="text-[#6B7280]">Nenhum integrante associado.</span>
                    ) : (
                      teamMembers.map((m) => (
                        <span key={m.id}>
                          {m.name} <span className="text-[#9CA3AF]">({m.role})</span>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Atividades recentes da equipe */}
              <div className="lg:col-span-5 bg-white border border-[#E4E6EB] rounded-[2px] flex flex-col">
                <div className="px-4 py-3 border-b border-[#E4E6EB] flex items-center justify-between">
                  <h2 className="text-[13px] font-semibold text-[#111827]">
                    Últimas Movimentações da Equipe
                  </h2>
                  <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
                </div>
                <div className="divide-y divide-[#F1F3F5]">
                  {teamActivity.length === 0 ? (
                    <div className="p-6 text-center text-[12px] text-[#6B7280]">
                      Nenhuma movimentação registrada nesta equipe.
                    </div>
                  ) : (
                    teamActivity.map((act) => (
                      <div key={act.id} className="px-4 py-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#111827]">{act.actorName}</span>
                          <span className="font-mono text-[#6B7280] tabular-nums">
                            {act.timestamp}
                          </span>
                        </div>
                        <div className="text-[12px] text-[#374151]">
                          <span className="font-medium text-[#1D4ED8]">{act.action}:</span>{' '}
                          {act.detail}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Demandas da Equipe por Prazo */}
            <div className="bg-white border border-[#E4E6EB] rounded-[2px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E4E6EB] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#111827]">
                    Demandas da Equipe por Prazo ({overviewFilteredDemands.length})
                  </h2>
                  <p className="text-[11px] text-[#6B7280]">
                    Filtre demandas em aberto por vencimento nos próximos 7, 15 ou 30 dias.
                  </p>
                </div>
                <OverviewDemandsFilterBar
                  value={overviewDemandFilter}
                  onChange={setOverviewDemandFilter}
                  testId="team-overview-demands-filter"
                />
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[700px]">
                  <div className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] px-4 py-2 bg-[#F9FAFB] border-b border-[#E4E6EB] text-[11px] font-medium text-[#6B7280]">
                    <div>Demanda</div>
                    <div>Projeto</div>
                    <div>Status</div>
                    <div>Responsável</div>
                    <div className="text-right">Vencimento</div>
                  </div>
                  {overviewFilteredDemands.length === 0 ? (
                    <div className="p-6 text-center text-[12px] text-[#6B7280]">
                      Nenhuma demanda encontrada neste filtro.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1F3F5]">
                      {overviewFilteredDemands.map((item) => {
                        const proj = projects.find((p) => p.id === item.projectId);
                        const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                        const done = progressMap[item.id]?.isCompleted ?? item.completed;
                        const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
                        const dueTone = getDueTone(item.dueDate, done, referenceDateISO);

                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] items-center px-4 py-2 text-[12px] hover:bg-[#F9FAFB]"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="text-[10px] font-mono uppercase text-[#6B7280] shrink-0">
                                {ITEM_TYPE_LABEL[item.itemType]}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenItem(item.id)}
                                className={`text-left truncate hover:text-[#2563EB] cursor-pointer ${
                                  done ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                                }`}
                              >
                                {item.name}
                              </button>
                            </div>
                            <div className="pr-2 truncate">
                              {proj && (
                                <button
                                  type="button"
                                  onClick={() => onSelectProject(proj.id)}
                                  className="text-[12px] text-[#374151] hover:text-[#2563EB] hover:underline truncate cursor-pointer"
                                >
                                  {proj.name}
                                </button>
                              )}
                            </div>
                            <div className="pr-2">
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                                  STATUS_STYLE[effectiveStatus]
                                }`}
                              >
                                {STATUS_LABEL[effectiveStatus]}
                              </span>
                            </div>
                            <div className="pr-2 truncate text-[12px] text-[#374151]">
                              {assignee ? assignee.name : 'Sem responsável'}
                            </div>
                            <div className="text-right">
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  dueTone === 'overdue'
                                    ? 'text-[#DC2626] font-semibold'
                                    : dueTone === 'soon'
                                      ? 'text-[#D97706] font-medium'
                                      : 'text-[#4B5563]'
                                }`}
                              >
                                {formatShortDate(item.dueDate)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {effectiveTab === 'painel' && isGestor && panelData && (
          <div className="w-full p-4 sm:p-6 space-y-5" data-testid="team-execution-panel">
            {/* Cabeçalho + Filtros de Período */}
            <div className="bg-white border border-[#E4E6EB] p-4 sm:p-5 rounded-[4px] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-5 h-5 text-[11px] font-bold text-white flex items-center justify-center rounded-[4px]"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.code}
                  </span>
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    Painel da Equipe · Exclusivo para Gestores
                  </span>
                </div>
                <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] leading-snug">
                  {team.name} — Distribuição de Entregas
                </h1>
                <div className="text-[12px] font-mono text-[#4B5563] tabular-nums">
                  {panelData.window.label}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Período de apuração"
                  className="inline-flex border border-[#D1D5DB] rounded-[2px] overflow-hidden bg-white"
                >
                  {(
                    [
                      { id: 'dia', label: 'Dia' },
                      { id: 'semana', label: 'Semana' },
                      { id: 'quinzena', label: 'Quinzena' },
                      { id: 'mes', label: 'Mês' },
                      { id: 'desde_sempre', label: 'Desde sempre' },
                    ] as { id: TeamPeriodPreset; label: string }[]
                  ).map((opt) => {
                    const active = panelPreset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`team-period-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => setPanelPreset(opt.id)}
                        className={`px-3 py-1.5 text-[11px] font-medium border-r border-[#E5E7EB] last:border-r-0 cursor-pointer ${
                          active
                            ? 'bg-[#18191C] text-white'
                            : 'bg-white text-[#374151] hover:bg-[#F3F4F6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {panelPreset !== 'desde_sempre' && (
                  <input
                    type="date"
                    aria-label="Data de referência do painel"
                    value={panelRefDate}
                    onChange={(e) => {
                      if (e.target.value) setPanelRefDate(e.target.value);
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-mono border border-[#D1D5DB] rounded-[2px] bg-white text-[#111827]"
                  />
                )}
              </div>
            </div>

            {/* KPIs Numéricos do Período */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">
                  Atividades Executadas
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span
                    data-testid="panel-total-executed"
                    className="text-[24px] font-semibold font-mono text-[#15803D] tabular-nums"
                  >
                    {panelData.totalExecutedInPeriod}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">
                    {panelData.totalPersonalCompletedInPeriod > 0
                      ? `+${panelData.totalPersonalCompletedInPeriod} próprias`
                      : 'no período'}
                  </span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">
                  Membros na Equipe
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#111827] tabular-nums">
                    {panelData.members.length}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">integrantes</span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">
                  Em Aberto Atribuídas
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#111827] tabular-nums">
                    {panelData.totalActiveAssigned}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">pendentes/curso</span>
                </div>
              </div>

              <div className="bg-white border border-[#E4E6EB] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280]">
                  Tempo Dedicado Total
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#2563EB] tabular-nums">
                    {formatDurationCompact(panelData.totalDedicatedSeconds)}
                  </span>
                  <span className="text-[11px] text-[#6B7280]">registrado</span>
                </div>
              </div>
            </div>

            {/* Distribuição por Membro */}
            <div className="bg-white border border-[#D1D5DB] rounded-[2px] overflow-hidden">
              <div className="px-4 py-3 bg-[#F9FAFB] border-b border-[#E4E6EB] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#111827]">
                    Distribuição de Atividades Executadas por Membro
                  </h2>
                  <p className="text-[11px] text-[#6B7280]">
                    Quantidade concluída no intervalo selecionado, atividades próprias, participação e carga atual.
                  </p>
                </div>
                {panelData.unassignedExecutedInPeriod > 0 && (
                  <span className="text-[11px] font-mono text-[#6B7280]">
                    + {panelData.unassignedExecutedInPeriod} concluída(s) sem responsável
                  </span>
                )}
              </div>

              {panelData.members.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280]">
                  Nenhum integrante vinculado a esta equipe ou aos seus projetos.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[11px] font-medium text-[#6B7280]">
                        <th className="py-2 px-4">Integrante</th>
                        <th className="py-2 px-3 text-right">Executadas</th>
                        <th className="py-2 px-3 text-right">Atividades próprias</th>
                        <th className="py-2 px-4 w-48">Participação</th>
                        <th className="py-2 px-3 text-right">Atribuídas</th>
                        <th className="py-2 px-3 text-right">Em andamento</th>
                        <th className="py-2 px-3 text-right">Atrasadas</th>
                        <th className="py-2 px-4 text-right">Tempo dedicado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5]">
                      {panelData.members.map((row) => {
                        const barWidth =
                          panelData.maxExecutedByMember > 0
                            ? Math.round(
                                (row.executedInPeriodCount / panelData.maxExecutedByMember) * 100
                              )
                            : 0;
                        return (
                          <tr key={row.user.id} className="hover:bg-[#F9FAFB]">
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-[#111827]">{row.user.name}</span>
                                <button
                                  type="button"
                                  data-testid={`team-member-inspect-${row.user.id}`}
                                  onClick={() => setInspectedMemberId(row.user.id)}
                                  aria-label={`Ver entregas concluídas de ${row.user.name}`}
                                  title="Ver atividades concluídas no período"
                                  className="p-1 text-[#6B7280] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[2px] cursor-pointer shrink-0"
                                >
                                  <Search className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-[10px] text-[#6B7280]">
                                {row.user.title ? `${row.user.title} · ` : ''}
                                <span className="font-mono uppercase">{row.user.role}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[15px] text-[#15803D] tabular-nums">
                              {row.executedInPeriodCount}
                            </td>
                            <td
                              data-testid={`member-personal-count-${row.user.id}`}
                              className="py-2.5 px-3 text-right font-mono font-semibold text-[#1D4ED8] tabular-nums"
                            >
                              {row.personalCompletedInPeriodCount}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-[#E5E7EB] rounded-[1px] overflow-hidden">
                                  <div
                                    className="h-full bg-[#18191C] transition-all"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className="w-9 text-right text-[11px] font-mono text-[#374151] tabular-nums">
                                  {row.sharePercent}%
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#374151] tabular-nums">
                              {row.assignedTotalCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#1D4ED8] tabular-nums">
                              {row.inProgressCount}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                row.overdueCount > 0
                                  ? 'text-[#DC2626] font-semibold'
                                  : 'text-[#6B7280]'
                              }`}
                            >
                              {row.overdueCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-[#111827] tabular-nums">
                              {formatDurationCompact(row.dedicatedSecondsTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {effectiveTab === 'pontos_focais' && (
          <FocalPointsView
            title={`Pontos Focais — ${team.name}`}
            subtitle="Lista de pontos focais e partes interessadas dos projetos associados."
            focalPoints={teamFocalPoints}
            showProjectColumn={true}
          />
        )}

        {effectiveTab === 'projetos' && (
          <div className="w-full p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#111827]">
                  {isAssistente
                    ? `Minhas Demandas Associadas (${filteredDemands.length})`
                    : `Todas as Demandas da Equipe (${filteredDemands.length})`}
                </h2>
                <p className="text-[13px] text-[#4B5563] mt-0.5">
                  Clique em qualquer item para abrir o painel de detalhes ou selecione um projeto.
                </p>
              </div>
              <OverviewDemandsFilterBar
                value={statusFilter}
                onChange={setStatusFilter}
                testId="team-demands-filter"
              />
            </div>

            <div className="bg-white border border-[#D1D5DB] rounded-[2px] overflow-x-auto">
              <div className="min-w-[720px]">
              <div className="grid grid-cols-[minmax(240px,1fr)_170px_115px_150px_90px] px-3 py-2 bg-[#F3F4F6] border-b border-[#D1D5DB] text-[11px] font-medium text-[#6B7280]">
                <div>Demanda</div>
                <div>Projeto</div>
                <div>Status</div>
                <div>Responsável</div>
                <div className="text-right">Vencimento</div>
              </div>
              {filteredDemands.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280]">
                  Nenhuma demanda encontrada neste filtro.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB]">
                  {filteredDemands.map((item) => {
                    const proj = projects.find((p) => p.id === item.projectId);
                    const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                    const done = progressMap[item.id]?.isCompleted ?? item.completed;
                    const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
                    const dueTone = getDueTone(item.dueDate, done, referenceDateISO);

                    return (
                      <div
                        key={item.id}
                        className="grid grid-cols-[minmax(240px,1fr)_170px_115px_150px_90px] items-center px-3 py-2 text-[12px] hover:bg-[#F9FAFB]"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <span className="text-[10px] font-mono uppercase text-[#6B7280] shrink-0">
                            {ITEM_TYPE_LABEL[item.itemType]}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenItem(item.id)}
                            className={`text-left truncate hover:text-[#2563EB] cursor-pointer ${
                              done ? 'line-through text-[#6B7280]' : 'font-medium text-[#111827]'
                            }`}
                          >
                            {item.name}
                          </button>
                        </div>
                        <div className="pr-2 truncate">
                          {proj && (
                            <button
                              type="button"
                              onClick={() => onSelectProject(proj.id)}
                              className="text-[12px] text-[#374151] hover:text-[#2563EB] hover:underline truncate cursor-pointer"
                            >
                              {proj.name}
                            </button>
                          )}
                        </div>
                        <div className="pr-2">
                          <span
                            className={`inline-block px-1.5 py-0.5 text-[10px] font-medium border rounded-[2px] whitespace-nowrap ${
                              STATUS_STYLE[effectiveStatus]
                            }`}
                          >
                            {STATUS_LABEL[effectiveStatus]}
                          </span>
                        </div>
                        <div className="pr-2 truncate text-[12px] text-[#374151]">
                          {assignee ? assignee.name : 'Sem responsável'}
                        </div>
                        <div className="text-right">
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              dueTone === 'overdue'
                                ? 'text-[#DC2626] font-semibold'
                                : dueTone === 'soon'
                                  ? 'text-[#D97706] font-medium'
                                  : 'text-[#4B5563]'
                            }`}
                          >
                            {formatShortDate(item.dueDate)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
            </div>
          </div>
        )}
      </div>

      {inspectedMember && panelData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Entregas concluídas de ${inspectedMember.user.name}`}
          data-testid="team-member-completed-modal"
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D1D5DB] rounded-[2px] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#F3F4F6] border-b border-[#D1D5DB] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold text-[#111827] truncate">
                  Entregas concluídas — {inspectedMember.user.name}
                </h2>
                <p className="text-[11px] font-mono text-[#6B7280] truncate">
                  {panelData.window.label} · {inspectedMember.executedInPeriodCount} de projeto ·{' '}
                  {inspectedMember.personalCompletedInPeriodCount} própria(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMemberId(null)}
                aria-label="Fechar relatório de entregas do colaborador"
                className="p-1 text-[#6B7280] hover:text-[#111827] rounded-[2px] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {inspectedMember.completedActivitiesInPeriod.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280] border border-[#E5E7EB] bg-[#F9FAFB] rounded-[2px]">
                  Nenhuma atividade ou demanda própria concluída no período selecionado.
                </div>
              ) : (
                <div className="border border-[#E5E7EB] rounded-[2px] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[11px] font-medium text-[#6B7280]">
                        <th className="py-2 px-3">Atividade</th>
                        <th className="py-2 px-3">Origem / Projeto</th>
                        <th className="py-2 px-3 text-right">Conclusão</th>
                        <th className="py-2 px-3 text-right">Timer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5]">
                      {inspectedMember.completedActivitiesInPeriod.map((act) => (
                        <tr key={`${act.kind}-${act.id}`} className="hover:bg-[#F9FAFB]">
                          <td className="py-2 px-3 font-medium text-[#111827]">
                            {act.kind === 'project' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedMemberId(null);
                                  onOpenItem(act.id);
                                }}
                                className="text-left hover:text-[#2563EB] hover:underline cursor-pointer"
                              >
                                {act.title}
                              </button>
                            ) : (
                              <span>{act.title}</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[#4B5563]">
                            {act.kind === 'personal' ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] rounded-[2px]">
                                Demanda própria
                              </span>
                            ) : (
                              act.projectName
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-[#4B5563] tabular-nums whitespace-nowrap">
                            {formatBRDate(act.completionDateISO)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-[#2563EB] tabular-nums whitespace-nowrap">
                            {act.dedicatedSeconds > 0 ? formatDurationCompact(act.dedicatedSeconds) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 bg-[#F9FAFB] border-t border-[#E4E6EB] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setInspectedMemberId(null)}
                className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6] rounded-[2px] cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {isReportOpen && currentUser.role !== 'visualizador' && (
        <OverviewReportModal
          onClose={() => setIsReportOpen(false)}
          scopeKind="equipe"
          scopeTitle={team.name}
          scopeSubtitle={`Visão consolidada da equipe (${stats.totalProjects} projeto(s))`}
          items={stats.visibleItems}
          allItems={allItems}
          progressMap={progressMap}
          lists={lists.filter((l) => teamProjectIds.has(l.projectId))}
          projects={stats.projectSummaries.map((s) => s.project)}
          usersById={usersById}
          activity={activity}
          referenceDateISO={referenceDateISO}
          authorName={currentUser.name}
        />
      )}
    </div>
  );
}
