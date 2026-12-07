import { BarChart3, Pencil, Plus, Trash2, Users } from 'lucide-react';
import type { Project, Team, User } from '../types/pm';
import {
  canManageStructure,
  isProjectVisibleToUser,
  isUserResponsibleForProject,
} from '../domain/permissions';
import { ProjectFolderIcon } from './ProjectFolderIcon';

interface TeamsViewProps {
  teams: Team[];
  projects: Project[];
  users: User[];
  currentUser: User;
  onOpenCreateTeam: () => void;
  onOpenEditTeam?: (teamId: string) => void;
  onOpenTeamPanel?: (teamId: string) => void;
  onOpenCreateProject: (teamId: string) => void;
  onOpenEditProject?: (projectId: string) => void;
  onOpenDeleteProject?: (projectId: string) => void;
  onOpenInviteUsers?: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectTeam: (teamId: string) => void;
}

export function TeamsView({
  teams,
  projects,
  users,
  currentUser,
  onOpenCreateTeam,
  onOpenEditTeam,
  onOpenTeamPanel,
  onOpenCreateProject,
  onOpenEditProject,
  onOpenDeleteProject,
  onSelectProject,
  onSelectTeam,
}: TeamsViewProps) {
  const isGestor = canManageStructure(currentUser.role);
  const usersById = Object.fromEntries(users.map((u) => [u.id, u]));

  const visibleTeams = teams.filter(
    (t) =>
      currentUser.role === 'gestor' ||
      t.memberIds.includes(currentUser.id) ||
      projects.some((p) => p.teamId === t.id && isProjectVisibleToUser(p, currentUser))
  );

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
            Equipes e Estrutura Organizacional
          </h1>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
            Gerencie equipes, membros participantes e projetos vinculados.
          </p>
        </div>
        {isGestor && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCreateTeam}
              className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Equipe</span>
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {visibleTeams.map((team) => {
          const teamProjects = projects.filter(
            (p) => p.teamId === team.id && isProjectVisibleToUser(p, currentUser)
          );
          const members = team.memberIds.map((id) => usersById[id]).filter(Boolean);

          return (
            <div
              key={team.id}
              className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[2px] overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectTeam(team.id)}
                  className="flex items-center gap-2.5 text-left group cursor-pointer"
                >
                  <span
                    className="w-6 h-6 text-[12px] font-bold text-white flex items-center justify-center rounded-[2px]"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.code}
                  </span>
                  <div>
                    <h2 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] group-hover:text-[#2563EB] group-hover:underline">
                      {team.name}
                    </h2>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] flex items-center gap-1.5">
                      <Users className="w-3 h-3" />
                      <span>
                        {members.length} membro(s):{' '}
                        {members.map((m) => m.name).join(', ') || 'Nenhum'}
                      </span>
                    </div>
                  </div>
                </button>

                {isGestor && (
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenTeamPanel && (
                      <button
                        type="button"
                        onClick={() => onOpenTeamPanel(team.id)}
                        aria-label={`Painel da equipe ${team.name}`}
                        className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <BarChart3 className="w-3 h-3" />
                        <span>Painel</span>
                      </button>
                    )}
                    {onOpenEditTeam && (
                      <button
                        type="button"
                        onClick={() => onOpenEditTeam(team.id)}
                        aria-label={`Editar equipe ${team.name}`}
                        className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar Equipe</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenCreateProject(team.id)}
                      className="px-2.5 py-1 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Novo Projeto</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="p-4">
                {teamProjects.length === 0 ? (
                  <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                    Nenhum projeto visível nesta equipe.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
                    {teamProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="border border-[#E4E6EB] dark:border-[#252C38] hover:border-[#2563EB] bg-white dark:bg-[#161B22] rounded-[4px] transition-colors flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectProject(proj.id)}
                          className="text-left p-3.5 pb-2 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                            <ProjectFolderIcon
                              isResponsible={
                                currentUser.role === 'operador' &&
                                isUserResponsibleForProject(proj, currentUser)
                              }
                              className="w-3.5 h-3.5 text-[#4B5563] dark:text-[#94A3B8] shrink-0"
                            />
                            <span className="truncate">{proj.name}</span>
                          </div>
                          <p className="mt-1 text-[12px] text-[#4B5563] dark:text-[#94A3B8] line-clamp-2">
                            {proj.description || 'Sem descrição.'}
                          </p>
                        </button>

                        <div className="px-3.5 pb-3 pt-1 flex items-center justify-between gap-2 border-t border-[#F3F4F6] dark:border-[#1E2430]">
                          <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                            {proj.memberIds.length} participante(s)
                          </span>
                          {isGestor && (
                            <div className="flex items-center gap-1.5">
                              {onOpenEditProject && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditProject(proj.id)}
                                  aria-label={`Editar projeto ${proj.name}`}
                                  className="px-2 py-0.5 text-[11px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Editar</span>
                                </button>
                              )}
                              {onOpenDeleteProject && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDeleteProject(proj.id)}
                                  aria-label={`Excluir projeto ${proj.name}`}
                                  className="px-2 py-0.5 text-[11px] font-medium border border-[#FECACA] dark:border-[#B91C1C]/50 bg-[#FEF2F2] dark:bg-[#450A0A]/55 text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/50 rounded-[2px] flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Excluir</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
