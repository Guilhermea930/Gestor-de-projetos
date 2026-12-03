import type { ComputedProgress, User, WorkItem } from '../types/pm';

export interface AssistantWorkload {
  userId: string;
  user: User;
  activeAssignedCount: number;
  totalAssignedCount: number;
}

export interface AssistantRecommendation {
  suggestedAssistantId: string | null;
  minActiveCount: number;
  activeCountByUserId: Record<string, number>;
  workloadsByUserId: Record<string, AssistantWorkload>;
  rankedAssistants: AssistantWorkload[];
}

function isOpenAssignedItem(
  item: WorkItem,
  progressMap?: Record<string, ComputedProgress>
): boolean {
  const isCompleted = progressMap?.[item.id]?.isCompleted ?? item.completed;
  if (isCompleted) return false;
  if (item.status === 'concluido' || item.status === 'encerrado') return false;
  return true;
}

/**
 * Calcula a carga atual (atividades atribuídas em aberto) de cada usuário
 * e destaca o assistente com menor número de atividades atribuídas no momento.
 * Em caso de empate, seleciona deterministicamente 1 assistente para sugestão.
 */
export function computeAssistantRecommendation(params: {
  users: User[];
  allItems: WorkItem[];
  progressMap?: Record<string, ComputedProgress>;
}): AssistantRecommendation {
  const { users, allItems, progressMap } = params;

  const activeCountByUserId: Record<string, number> = {};
  const totalCountByUserId: Record<string, number> = {};

  for (const u of users) {
    activeCountByUserId[u.id] = 0;
    totalCountByUserId[u.id] = 0;
  }

  for (const item of allItems) {
    const uid = item.assigneeId;
    if (!uid) continue;
    totalCountByUserId[uid] = (totalCountByUserId[uid] ?? 0) + 1;
    if (isOpenAssignedItem(item, progressMap)) {
      activeCountByUserId[uid] = (activeCountByUserId[uid] ?? 0) + 1;
    }
  }

  const assistants = users.filter((u) => u.role === 'assistente' && u.status !== 'inativo');
  const rankedAssistants: AssistantWorkload[] = assistants
    .map((u) => ({
      userId: u.id,
      user: u,
      activeAssignedCount: activeCountByUserId[u.id] ?? 0,
      totalAssignedCount: totalCountByUserId[u.id] ?? 0,
    }))
    .sort((a, b) => {
      if (a.activeAssignedCount !== b.activeAssignedCount) {
        return a.activeAssignedCount - b.activeAssignedCount;
      }
      return a.user.name.localeCompare(b.user.name, 'pt-BR');
    });

  const workloadsByUserId: Record<string, AssistantWorkload> = {};
  for (const entry of rankedAssistants) {
    workloadsByUserId[entry.userId] = entry;
  }

  const top = rankedAssistants[0] ?? null;
  return {
    suggestedAssistantId: top ? top.userId : null,
    minActiveCount: top ? top.activeAssignedCount : 0,
    activeCountByUserId,
    workloadsByUserId,
    rankedAssistants,
  };
}
