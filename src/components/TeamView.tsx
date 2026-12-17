import { useEffect, useMemo, useState } from 'react';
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
  EffortConfig,
  PersonalDemand,
  Project,
  ProjectPlanning,
  TaskList,
  Team,
  TeamTab,
  User,
  WorkItem,
} from '../types/pm';
import { DEFAULT_EFFORT_CONFIG } from '../domain/effortAllocation';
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
  canViewImpediments,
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
import { HoverTooltip } from './HoverTooltip';
import { DateInputBR } from './DateInputBR';
import { ProjectFolderIcon } from './ProjectFolderIcon';
import { TeamAllocationChart } from './TeamAllocationChart';
import {
  ITEM_TYPE_LABEL,
  STATUS_LABEL,
  STATUS_STYLE,
  formatShortDate,
  getDueTone,
} from '../utils/format';

interface TeamViewProps {
  team: Team;
  allTeams?: Team[];
  projects: Project[];
  lists: TaskList[];
  plannings: Record<string, ProjectPlanning>;
  allItems: WorkItem[];
  archivedCompletedItems?: WorkItem[];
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
  effortConfig?: EffortConfig;
  onUpdateEffortConfig?: (nextConfig: EffortConfig) => Promise<void> | void;
}

export function TeamView({
  team,
  allTeams,
  projects,
  lists,
  plannings,
  allItems,
  archivedCompletedItems = [],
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
  effortConfig = DEFAULT_EFFORT_CONFIG,
  onUpdateEffortConfig,
}: TeamViewProps) {
  const [statusFilter, setStatusFilter] = useState<OverviewDemandFilter>('all');
  const [overviewDemandFilter, setOverviewDemandFilter] = useState<OverviewDemandFilter>('all');
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [panelPreset, setPanelPreset] = useState<TeamPeriodPreset>('semana');
  const [panelRefDate, setPanelRefDate] = useState<string>(referenceDateISO);
  const [inspectedMemberId, setInspectedMemberId] = useState<string | null>(null);
  const [panelTeamIds, setPanelTeamIds] = useState<string[]>([team.id]);
  const isGestor = canManageStructure(currentUser.role);
  const showOverview = canViewOverview(currentUser.role);
  const isAssistente = currentUser.role === 'assistente';

  useEffect(() => {
    setPanelTeamIds([team.id]);
    setInspectedMemberId(null);
  }, [team.id]);

  const availablePanelTeams = useMemo(
    () => (allTeams && allTeams.length > 0 ? allTeams : [team]),
    [allTeams, team]
  );

  const panelScopeTeams = useMemo(() => {
    const selected = availablePanelTeams.filter((t) => panelTeamIds.includes(t.id));
    return selected.length > 0 ? selected : [team];
  }, [availablePanelTeams, panelTeamIds, team]);

  const isAllTeamsSelected =
    availablePanelTeams.length > 1 &&
    panelScopeTeams.length === availablePanelTeams.length;

  const togglePanelTeam = (targetTeamId: string) => {
    setInspectedMemberId(null);
    setPanelTeamIds((prev) => {
      const exists = prev.includes(targetTeamId);
      if (exists) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== targetTeamId);
      }
      return [...prev, targetTeamId];
    });
  };

  const selectAllPanelTeams = () => {
    setInspectedMemberId(null);
    setPanelTeamIds(availablePanelTeams.map((t) => t.id));
  };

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
            teams: panelScopeTeams,
            projects,
            items: allItems,
            archivedCompletedItems,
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
      panelScopeTeams,
      projects,
      allItems,
      archivedCompletedItems,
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
    `px-3 py-2.5 flex items-center justify-center border-b-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA] ${
      isActive
        ? 'border-[#18191C] dark:border-[#2563EB] text-[#111827] dark:text-[#F1F5F9]'
        : 'border-transparent text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
    }`;

  const projectsTabLabel = `${isAssistente ? 'Minhas Demandas' : 'Projetos e Demandas'} (${
    isAssistente ? stats.visibleItems.length : stats.totalProjects
  })`;
  const focalPointsTabLabel = `Pontos Focais (${teamFocalPoints.length})`;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Abas da Equipe */}
      <div
        role="tablist"
        aria-label="Abas da equipe"
        className="relative z-20 px-3 sm:px-4 bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {showOverview && (
            <HoverTooltip label="Overview" align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'overview'}
                aria-label="Overview"
                onClick={() => onChangeTab('overview')}
                className={tabClass(effectiveTab === 'overview')}
              >
                <Info className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}

          {isGestor && (
            <HoverTooltip label="Painel da Equipe" align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'painel'}
                aria-label="Painel da Equipe"
                onClick={() => onChangeTab('painel')}
                data-testid="team-panel-tab"
                className={tabClass(effectiveTab === 'painel')}
              >
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}

          <HoverTooltip label={projectsTabLabel} align="left">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'projetos'}
              aria-label={projectsTabLabel}
              onClick={() => onChangeTab('projetos')}
              className={tabClass(effectiveTab === 'projetos')}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
            </button>
          </HoverTooltip>

          {isAssistente && (
            <HoverTooltip label={focalPointsTabLabel} align="left">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'pontos_focais'}
                aria-label={focalPointsTabLabel}
                onClick={() => onChangeTab('pontos_focais')}
                className={tabClass(effectiveTab === 'pontos_focais')}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
              </button>
            </HoverTooltip>
          )}
        </div>

        {isGestor && (
          <div className="flex items-center gap-1.5 shrink-0 py-1.5">
            {onOpenEditTeam && (
              <HoverTooltip label="Editar Equipe" align="right">
                <button
                  type="button"
                  onClick={() => onOpenEditTeam(team.id)}
                  aria-label={`Editar equipe ${team.name}`}
                  className="h-7 w-7 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </HoverTooltip>
            )}
            <HoverTooltip label="Novo Projeto" align="right">
              <button
                type="button"
                onClick={() => onOpenCreateProject(team.id)}
                aria-label="Novo Projeto"
                className="h-7 w-7 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </HoverTooltip>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {effectiveTab === 'overview' && showOverview && (
          <div className="w-full p-4 sm:p-6 space-y-5">
            {/* Cabeçalho Consolidado da Equipe */}
            <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 sm:p-5 rounded-[4px]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0 max-w-4xl">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 text-[11px] font-bold text-white flex items-center justify-center rounded-[4px]"
                      style={{ backgroundColor: team.color }}
                    >
                      {team.code}
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      Visão Consolidada da Equipe · {teamMembers.length} membro(s)
                    </span>
                  </div>
                  <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
                    {team.name}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center sm:items-start justify-between sm:justify-end gap-4 sm:gap-6 w-full sm:w-auto">
                  {currentUser.role !== 'visualizador' && (
                    <button
                      type="button"
                      onClick={() => setIsReportOpen(true)}
                      className="px-3 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Gerar Relatório</span>
                    </button>
                  )}
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      Progresso Consolidado
                    </div>
                    <div className="text-[28px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums leading-tight">
                      {stats.overallProgress.percent}%
                    </div>
                    <div className="w-36 sm:w-40 h-2 bg-[#E5E7EB] dark:bg-[#2B3240] mt-1.5 rounded-[1px] overflow-hidden">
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
              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Projetos da Área</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {stats.totalProjects}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Etapas</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {stats.completedEtapas}/{stats.totalEtapas}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Tarefas e Marcos</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[22px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {stats.completedTarefas + stats.completedMarcos}/
                    {stats.totalTarefas + stats.totalMarcos}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">Prazos Críticos</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <span className="text-[22px] font-semibold font-mono text-[#DC2626] dark:text-[#F87171] tabular-nums">
                    {stats.overdueCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Tabela de Projetos Consolidados */}
            <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px]">
              <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Projetos Consolidados da Equipe
                </h2>
                <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                  {stats.projectSummaries.length} projeto(s)
                </span>
              </div>
              {stats.projectSummaries.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhum projeto visível nesta equipe.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4E6EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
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
                          className="border-b border-[#F1F3F5] dark:border-[#1E2430] last:border-b-0 hover:bg-[#F9FAFB] dark:hover:bg-[#202632]"
                        >
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => onSelectProject(sum.project.id)}
                              className="flex items-center gap-1.5 text-[13px] font-medium text-[#111827] dark:text-[#F1F5F9] hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline text-left cursor-pointer"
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
                          <td className="py-2.5 px-3 text-right text-[12px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                            {sum.listCount}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[12px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                            {sum.completedItems}/{sum.totalItems}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[12px] font-mono tabular-nums">
                            <span
                              className={
                                sum.overdueCount > 0
                                  ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                                  : 'text-[#6B7280] dark:text-[#94A3B8]'
                              }
                            >
                              {sum.overdueCount}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                                <div
                                  className="h-full bg-[#2563EB]"
                                  style={{ width: `${sum.progress.percent}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono font-medium text-[#111827] dark:text-[#F1F5F9] w-9 text-right tabular-nums">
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
                                    className="p-1 border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                                {onOpenDeleteProject && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDeleteProject(sum.project.id)}
                                    aria-label={`Excluir projeto ${sum.project.name}`}
                                    className="p-1 border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-[2px] cursor-pointer"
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
            <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] px-4 py-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Integrantes da Equipe
                </div>
                {isGestor && onOpenEditTeam && (
                  <button
                    type="button"
                    onClick={() => onOpenEditTeam(team.id)}
                    className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    Editar membros
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                {teamMembers.length === 0 ? (
                  <span className="text-[#6B7280] dark:text-[#94A3B8]">Nenhum integrante associado.</span>
                ) : (
                  teamMembers.map((m) => (
                    <span key={m.id}>
                      {m.name} <span className="text-[#9CA3AF] dark:text-[#64748B]">({m.role})</span>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Demandas da Equipe por Prazo */}
            <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Demandas da Equipe por Prazo ({overviewFilteredDemands.length})
                  </h2>
                </div>
                <OverviewDemandsFilterBar
                  value={overviewDemandFilter}
                  onChange={setOverviewDemandFilter}
                  testId="team-overview-demands-filter"
                />
              </div>
              <div className="overflow-x-auto">
                <div className="min-w-[700px]">
                  <div className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] px-4 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    <div>Demanda</div>
                    <div>Projeto</div>
                    <div>Status</div>
                    <div>Responsável</div>
                    <div className="text-right">Vencimento</div>
                  </div>
                  {overviewFilteredDemands.length === 0 ? (
                    <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                      Nenhuma demanda encontrada neste filtro.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {overviewFilteredDemands.map((item) => {
                        const proj = projects.find((p) => p.id === item.projectId);
                        const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                        const done = progressMap[item.id]?.isCompleted ?? item.completed;
                        const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
                        const dueTone = getDueTone(item.dueDate, done, referenceDateISO);

                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-[minmax(220px,1fr)_160px_115px_140px_90px] items-center px-4 py-2 text-[12px] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                                {ITEM_TYPE_LABEL[item.itemType]}
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenItem(item.id)}
                                className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                                  done ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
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
                                  className="text-[12px] text-[#374151] dark:text-[#CBD5E1] hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline truncate cursor-pointer"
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
                            <div className="pr-2 truncate text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                              {assignee ? assignee.name : 'Sem responsável'}
                            </div>
                            <div className="text-right">
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  dueTone === 'overdue'
                                    ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                                    : dueTone === 'soon'
                                      ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                                      : 'text-[#4B5563] dark:text-[#94A3B8]'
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

            {/* Atividades recentes da equipe */}
            <div className="w-full bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] flex flex-col">
              <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                  Últimas Movimentações da Equipe
                </h2>
                <Clock className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8]" />
              </div>
              <div className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                {teamActivity.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                    Nenhuma movimentação registrada nesta equipe.
                  </div>
                ) : (
                  teamActivity.map((act) => (
                    <div key={act.id} className="px-4 py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#111827] dark:text-[#F1F5F9]">{act.actorName}</span>
                        <span className="font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
                          {act.timestamp}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                        <span className="font-medium text-[#1D4ED8] dark:text-[#93C5FD]">{act.action}:</span>{' '}
                        {act.detail}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {effectiveTab === 'painel' && isGestor && panelData && (
          <div className="w-full p-4 sm:p-6 space-y-5" data-testid="team-execution-panel">
            {/* Cabeçalho + Filtros de Equipes e Período */}
            <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 sm:p-5 rounded-[4px] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1">
                      {panelScopeTeams.map((tm) => (
                        <span
                          key={tm.id}
                          className="w-5 h-5 text-[11px] font-bold text-white flex items-center justify-center rounded-[4px]"
                          style={{ backgroundColor: tm.color }}
                        >
                          {tm.code}
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                      Painel da Equipe · Exclusivo para Gestores
                    </span>
                  </div>
                  <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
                    {panelScopeTeams.length === 1
                      ? `${panelScopeTeams[0].name} — Distribuição de Entregas`
                      : `Visão Combinada (${panelScopeTeams.map((t) => t.name).join(' + ')}) — Distribuição de Entregas`}
                  </h1>
                  <div className="text-[12px] font-mono text-[#4B5563] dark:text-[#94A3B8] tabular-nums">
                    {panelData.window.label}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Período de apuração"
                    className="inline-flex border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden bg-white dark:bg-[#161B22]"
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
                          className={`px-3 py-1.5 text-[11px] font-medium border-r border-[#E5E7EB] dark:border-[#252C38] last:border-r-0 cursor-pointer ${
                            active
                              ? 'bg-[#18191C] dark:bg-[#2563EB] text-white'
                              : 'bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {panelPreset !== 'desde_sempre' && (
                    <div className="w-[132px]">
                      <DateInputBR
                        ariaLabel="Data de referência do painel"
                        value={panelRefDate}
                        allowClear={false}
                        onChange={(val) => {
                          if (val) setPanelRefDate(val);
                        }}
                        className="w-full px-2.5 py-1.5 text-[11px] font-mono border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9]"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Combinação de equipes no painel (ex.: duas ou todas as equipes juntas) */}
              {availablePanelTeams.length > 1 && (
                <div className="pt-2.5 border-t border-[#EEF0F3] dark:border-[#252C38] flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Equipes no painel:
                  </span>
                  <div
                    role="group"
                    aria-label="Selecionar equipes exibidas no painel"
                    className="inline-flex flex-wrap items-center gap-1.5"
                  >
                    {availablePanelTeams.map((tm) => {
                      const active = panelScopeTeams.some((s) => s.id === tm.id);
                      return (
                        <button
                          key={tm.id}
                          type="button"
                          data-testid={`team-panel-scope-${tm.id}`}
                          aria-pressed={active}
                          onClick={() => togglePanelTeam(tm.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border rounded-[2px] transition-colors cursor-pointer ${
                            active
                              ? 'border-[#18191C] dark:border-[#2563EB] bg-[#18191C] dark:bg-[#2563EB] text-white'
                              : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-[1px] shrink-0"
                            style={{ backgroundColor: tm.color }}
                          />
                          <span>{tm.name}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      data-testid="team-panel-scope-all"
                      aria-pressed={isAllTeamsSelected}
                      onClick={selectAllPanelTeams}
                      className={`px-2.5 py-1 text-[11px] font-medium border rounded-[2px] transition-colors cursor-pointer ${
                        isAllTeamsSelected
                          ? 'border-[#18191C] dark:border-[#2563EB] bg-[#F3F4F6] dark:bg-[#1E293B] text-[#111827] dark:text-[#F1F5F9]'
                          : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                      }`}
                    >
                      Todas juntas ({availablePanelTeams.length})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* KPIs Numéricos do Período */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  Atividades Executadas
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span
                    data-testid="panel-total-executed"
                    className="text-[24px] font-semibold font-mono text-[#15803D] dark:text-[#86EFAC] tabular-nums"
                  >
                    {panelData.totalExecutedInPeriod}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  {panelScopeTeams.length > 1 ? 'Membros nas Equipes' : 'Membros na Equipe'}
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {panelData.members.length}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  Em Aberto Atribuídas
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
                    {panelData.totalActiveAssigned}
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 rounded-[2px]">
                <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  Tempo Dedicado Total
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="text-[24px] font-semibold font-mono text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
                    {formatDurationCompact(panelData.totalDedicatedSeconds)}
                  </span>
                </div>
              </div>
            </div>

            {/* Gráfico de Alocação e Superlotação em Horas Úteis */}
            <TeamAllocationChart
              team={team}
              teams={panelScopeTeams}
              projects={projects}
              items={allItems}
              progressMap={progressMap}
              users={users}
              referenceDateISO={panelRefDate || referenceDateISO}
              effortConfig={effortConfig}
              canEditConfig={isGestor}
              authorName={currentUser.name}
              onUpdateEffortConfig={onUpdateEffortConfig}
              onOpenItem={onOpenItem}
            />

            {/* Distribuição por Membro */}
            <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden">
              <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Distribuição de Atividades Executadas por Membro
                  </h2>
                </div>
                {panelData.unassignedExecutedInPeriod > 0 && (
                  <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                    + {panelData.unassignedExecutedInPeriod} concluída(s) sem responsável
                  </span>
                )}
              </div>

              {panelData.members.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhum integrante vinculado a esta equipe ou aos seus projetos.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#FAFAFA] dark:bg-[#1A1F28] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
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
                    <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {panelData.members.map((row) => {
                        const barWidth =
                          panelData.maxExecutedByMember > 0
                            ? Math.round(
                                (row.executedInPeriodCount / panelData.maxExecutedByMember) * 100
                              )
                            : 0;
                        return (
                          <tr key={row.user.id} className="hover:bg-[#F9FAFB] dark:hover:bg-[#202632]">
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-[#111827] dark:text-[#F1F5F9]">{row.user.name}</span>
                                <button
                                  type="button"
                                  data-testid={`team-member-inspect-${row.user.id}`}
                                  onClick={() => setInspectedMemberId(row.user.id)}
                                  aria-label={`Ver entregas concluídas de ${row.user.name}`}
                                  title="Ver atividades concluídas no período"
                                  className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/60 rounded-[2px] cursor-pointer shrink-0"
                                >
                                  <Search className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">
                                {row.user.title ? `${row.user.title} · ` : ''}
                                <span className="font-mono uppercase">{row.user.role}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[15px] text-[#15803D] dark:text-[#86EFAC] tabular-nums">
                              {row.executedInPeriodCount}
                            </td>
                            <td
                              data-testid={`member-personal-count-${row.user.id}`}
                              className="py-2.5 px-3 text-right font-mono font-semibold text-[#1D4ED8] dark:text-[#93C5FD] tabular-nums"
                            >
                              {row.personalCompletedInPeriodCount}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 bg-[#E5E7EB] dark:bg-[#2B3240] rounded-[1px] overflow-hidden">
                                  <div
                                    className="h-full bg-[#18191C] dark:bg-[#2563EB] transition-all"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className="w-9 text-right text-[11px] font-mono text-[#374151] dark:text-[#CBD5E1] tabular-nums">
                                  {row.sharePercent}%
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#374151] dark:text-[#CBD5E1] tabular-nums">
                              {row.assignedTotalCount}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#1D4ED8] dark:text-[#93C5FD] tabular-nums">
                              {row.inProgressCount}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                                row.overdueCount > 0
                                  ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                                  : 'text-[#6B7280] dark:text-[#94A3B8]'
                              }`}
                            >
                              {row.overdueCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-[#111827] dark:text-[#F1F5F9] tabular-nums">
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
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#111827] dark:text-[#F1F5F9]">
                  {isAssistente
                    ? `Minhas Demandas Associadas (${filteredDemands.length})`
                    : `Todas as Demandas da Equipe (${filteredDemands.length})`}
                </h2>
              </div>
              <OverviewDemandsFilterBar
                value={statusFilter}
                onChange={setStatusFilter}
                testId="team-demands-filter"
              />
            </div>

            <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-x-auto">
              <div className="min-w-[720px]">
              <div className="grid grid-cols-[minmax(240px,1fr)_170px_115px_150px_90px] px-3 py-2 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                <div>Demanda</div>
                <div>Projeto</div>
                <div>Status</div>
                <div>Responsável</div>
                <div className="text-right">Vencimento</div>
              </div>
              {filteredDemands.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                  Nenhuma demanda encontrada neste filtro.
                </div>
              ) : (
                <div className="divide-y divide-[#E5E7EB] dark:divide-[#252C38]">
                  {filteredDemands.map((item) => {
                    const proj = projects.find((p) => p.id === item.projectId);
                    const assignee = item.assigneeId ? usersById[item.assigneeId] : null;
                    const done = progressMap[item.id]?.isCompleted ?? item.completed;
                    const effectiveStatus = getEffectiveItemStatus(item, progressMap[item.id]);
                    const dueTone = getDueTone(item.dueDate, done, referenceDateISO);

                    return (
                      <div
                        key={item.id}
                        className="grid grid-cols-[minmax(240px,1fr)_170px_115px_150px_90px] items-center px-3 py-2 text-[12px] hover:bg-[#F9FAFB] dark:hover:bg-[#202632]"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <span className="text-[10px] font-mono uppercase text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                            {ITEM_TYPE_LABEL[item.itemType]}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenItem(item.id)}
                            className={`text-left truncate hover:text-[#2563EB] dark:hover:text-[#93C5FD] cursor-pointer ${
                              done ? 'line-through text-[#6B7280] dark:text-[#94A3B8]' : 'font-medium text-[#111827] dark:text-[#F1F5F9]'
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
                              className="text-[12px] text-[#374151] dark:text-[#CBD5E1] hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline truncate cursor-pointer"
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
                        <div className="pr-2 truncate text-[12px] text-[#374151] dark:text-[#CBD5E1]">
                          {assignee ? assignee.name : 'Sem responsável'}
                        </div>
                        <div className="text-right">
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              dueTone === 'overdue'
                                ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                                : dueTone === 'soon'
                                  ? 'text-[#D97706] dark:text-[#FBBF24] font-medium'
                                  : 'text-[#4B5563] dark:text-[#94A3B8]'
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
          className="fixed inset-0 z-50 bg-black/45 dark:bg-black/70 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#F3F4F6] dark:bg-[#1E2430] border-b border-[#D1D5DB] dark:border-[#303847] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate">
                  Entregas concluídas — {inspectedMember.user.name}
                </h2>
                <p className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8] truncate">
                  {panelData.window.label} · {inspectedMember.executedInPeriodCount} de projeto ·{' '}
                  {inspectedMember.personalCompletedInPeriodCount} própria(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMemberId(null)}
                aria-label="Fechar relatório de entregas do colaborador"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[2px] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {inspectedMember.completedActivitiesInPeriod.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8] border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#1C212B] rounded-[2px]">
                  Nenhuma atividade ou demanda própria concluída no período selecionado.
                </div>
              ) : (
                <div className="border border-[#E5E7EB] dark:border-[#252C38] rounded-[2px] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E5E7EB] dark:border-[#252C38] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                        <th className="py-2 px-3">Atividade</th>
                        <th className="py-2 px-3">Origem / Projeto</th>
                        <th className="py-2 px-3 text-right">Conclusão</th>
                        <th className="py-2 px-3 text-right">Timer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] dark:divide-[#1E2430]">
                      {inspectedMember.completedActivitiesInPeriod.map((act) => (
                        <tr key={`${act.kind}-${act.id}`} className="hover:bg-[#F9FAFB] dark:hover:bg-[#202632]">
                          <td className="py-2 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">
                            {act.kind === 'project' && !act.archivedList ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setInspectedMemberId(null);
                                  onOpenItem(act.id);
                                }}
                                className="text-left hover:text-[#2563EB] dark:hover:text-[#93C5FD] hover:underline cursor-pointer"
                              >
                                {act.title}
                              </button>
                            ) : (
                              <span>
                                {act.title}
                                {act.archivedList && (
                                  <span className="ml-1.5 text-[10px] font-normal text-[#6B7280] dark:text-[#94A3B8]">
                                    (lista arquivada)
                                  </span>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[#4B5563] dark:text-[#94A3B8]">
                            {act.kind === 'personal' ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium border border-[#BFDBFE] dark:border-[#1D4ED8]/50 bg-[#EFF6FF] dark:bg-[#172554]/55 text-[#1D4ED8] dark:text-[#93C5FD] rounded-[2px]">
                                Demanda própria
                              </span>
                            ) : (
                              act.projectName
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-[#4B5563] dark:text-[#94A3B8] tabular-nums whitespace-nowrap">
                            {formatBRDate(act.completionDateISO)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[11px] text-[#2563EB] dark:text-[#60A5FA] tabular-nums whitespace-nowrap">
                            {act.dedicatedSeconds > 0 ? formatDurationCompact(act.dedicatedSeconds) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-t border-[#E4E6EB] dark:border-[#252C38] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setInspectedMemberId(null)}
                className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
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
          canIncludeImpediments={canViewImpediments(currentUser.role)}
        />
      )}
    </div>
  );
}
