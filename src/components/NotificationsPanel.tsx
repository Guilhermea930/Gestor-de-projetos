import { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  CheckCheck,
  ExternalLink,
  FolderOpen,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Project, User, UserNotification } from '../types/pm';
import {
  countUnreadNotifications,
  filterNotificationsByTab,
  type NotificationTab,
} from '../domain/notifications';
import { isProjectVisibleToUser } from '../domain/permissions';
import { MentionHighlightedText } from './MentionTextarea';

interface NotificationsPanelProps {
  isOpen: boolean;
  notifications: UserNotification[];
  users: User[];
  projectsById: Record<string, Project>;
  currentUser: User;
  onClose: () => void;
  onOpenNotification: (notification: UserNotification) => void;
  onDeleteNotification: (notificationId: string) => void;
  onMarkAllRead: (tab: NotificationTab) => void;
  onOpenMentionsTabInTasks?: () => void;
}

export function NotificationsPanel({
  isOpen,
  notifications,
  users,
  projectsById,
  currentUser,
  onClose,
  onOpenNotification,
  onDeleteNotification,
  onMarkAllRead,
  onOpenMentionsTabInTasks,
}: NotificationsPanelProps) {
  const counts = useMemo(() => countUnreadNotifications(notifications), [notifications]);
  const [activeTab, setActiveTab] = useState<NotificationTab>('assignments');

  useEffect(() => {
    if (!isOpen) return;
    if (counts.assignments === 0 && counts.mentions > 0) {
      setActiveTab('mentions');
    } else if (counts.assignments > 0 && counts.mentions === 0) {
      setActiveTab('assignments');
    }
  }, [isOpen, counts.assignments, counts.mentions]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const assignmentNotifications = useMemo(
    () => filterNotificationsByTab(notifications, 'assignments'),
    [notifications]
  );
  const mentionNotifications = useMemo(
    () => filterNotificationsByTab(notifications, 'mentions'),
    [notifications]
  );

  if (!isOpen) return null;

  const visibleList =
    activeTab === 'mentions' ? mentionNotifications : assignmentNotifications;
  const unreadInActiveTab =
    activeTab === 'mentions' ? counts.mentions : counts.assignments;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/25 dark:bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Painel de Notificações"
      data-testid="notifications-panel"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[490px] h-full bg-white dark:bg-[#161B22] border-l border-[#D1D5DB] dark:border-[#303847] flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-[4px] bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0 mt-0.5">
              <Bell className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9] leading-tight">
                Painel de Notificações
              </h2>
              <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                Acompanhe atividades atribuídas a você e menções com @usuário.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-notifications-panel-btn"
            onClick={onClose}
            aria-label="Fechar painel de notificações"
            className="h-8 w-8 inline-flex items-center justify-center rounded-[4px] border border-[#E4E6EB] dark:border-[#303847] text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs + Mark all read */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#F8F9FB] dark:bg-[#12161D] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Categorias de notificação"
            className="inline-flex items-center border border-[#D1D5DB] dark:border-[#303847] bg-[#F3F4F6] dark:bg-[#1E2430] p-0.5 rounded-[4px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'assignments'}
              data-testid="notifications-tab-assignments"
              onClick={() => setActiveTab('assignments')}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-[2px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'assignments'
                  ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] border border-transparent'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Atribuições</span>
              <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                ({assignmentNotifications.length})
              </span>
              {counts.assignments > 0 && (
                <span
                  data-testid="notifications-assignments-unread"
                  className="px-1.5 py-0.2 text-[10px] font-mono font-semibold tabular-nums rounded-[2px] bg-[#2563EB] text-white"
                >
                  {counts.assignments}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mentions'}
              data-testid="notifications-tab-mentions"
              onClick={() => setActiveTab('mentions')}
              className={`px-3 py-1.5 text-[12px] font-medium rounded-[2px] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'mentions'
                  ? 'bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] border border-[#D1D5DB] dark:border-[#303847]'
                  : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] border border-transparent'
              }`}
            >
              <AtSign className="w-3.5 h-3.5" />
              <span>Menções</span>
              <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                ({mentionNotifications.length})
              </span>
              {counts.mentions > 0 && (
                <span
                  data-testid="notifications-mentions-unread"
                  className="px-1.5 py-0.2 text-[10px] font-mono font-semibold tabular-nums rounded-[2px] bg-[#2563EB] text-white"
                >
                  {counts.mentions}
                </span>
              )}
            </button>
          </div>

          {unreadInActiveTab > 0 && (
            <button
              type="button"
              data-testid="notifications-mark-all-read"
              onClick={() => onMarkAllRead(activeTab)}
              className="px-2 py-1 text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#172554]/50 rounded-[3px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Marcar como lidas</span>
            </button>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#E4E6EB] dark:divide-[#252C38]">
          {visibleList.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-[4px] border border-[#E4E6EB] dark:border-[#252C38] bg-[#F8F9FB] dark:bg-[#1C212B] flex items-center justify-center text-[#6B7280] dark:text-[#94A3B8]">
                {activeTab === 'mentions' ? (
                  <AtSign className="w-5 h-5" />
                ) : (
                  <UserCheck className="w-5 h-5" />
                )}
              </div>
              <p className="text-[13px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                {activeTab === 'mentions'
                  ? 'Nenhuma menção recebida ainda'
                  : 'Nenhuma atribuição recebida ainda'}
              </p>
              <p className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] max-w-[320px] mx-auto leading-relaxed">
                {activeTab === 'mentions'
                  ? 'Quando alguém mencionar você com @usuário na descrição ou histórico de uma atividade, o alerta aparecerá aqui — mesmo se o projeto for externo.'
                  : 'Quando alguém atribuir uma atividade para você, a notificação aparecerá aqui para acesso direto.'}
              </p>
            </div>
          ) : (
            visibleList.map((notification) => {
              const project = projectsById[notification.projectId];
              const isExternalProject =
                Boolean(project) && !isProjectVisibleToUser(project, currentUser);

              return (
                <div
                  key={notification.id}
                  data-testid={`notification-item-${notification.id}`}
                  className={`group relative flex items-start gap-2.5 px-4 sm:px-5 py-3.5 border-l-[3px] transition-colors ${
                    !notification.read
                      ? 'border-l-[#2563EB] bg-[#F8FAFC] dark:bg-[#182130]'
                      : 'border-l-transparent bg-white dark:bg-[#161B22]'
                  } hover:bg-[#F3F4F6] dark:hover:bg-[#1E2532]`}
                >
                  <button
                    type="button"
                    data-testid={`notification-open-${notification.id}`}
                    onClick={() => onOpenNotification(notification)}
                    className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 w-7 h-7 rounded-[3px] flex items-center justify-center shrink-0 border ${
                        notification.type === 'mention'
                          ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 border-[#BFDBFE] dark:border-[#1D4ED8]/50 text-[#1D4ED8] dark:text-[#93C5FD]'
                          : 'bg-[#F0FDF4] dark:bg-[#052E16]/55 border-[#BBF7D0] dark:border-[#15803D]/50 text-[#15803D] dark:text-[#86EFAC]'
                      }`}
                    >
                      {notification.type === 'mention' ? (
                        <AtSign className="w-3.5 h-3.5" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4B5563] dark:text-[#94A3B8]">
                          {notification.type === 'mention' ? 'Menção' : 'Atribuição'}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                          {notification.createdAt}
                        </span>
                      </div>

                      <p
                        className={`text-[12.5px] leading-snug ${
                          !notification.read
                            ? 'font-semibold text-[#111827] dark:text-[#F8FAFC]'
                            : 'font-medium text-[#374151] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {notification.message}
                      </p>

                      {notification.contextSnippet && (
                        <div className="px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[#374151] dark:text-[#CBD5E1] bg-white dark:bg-[#12161D] border border-[#E4E6EB] dark:border-[#252C38] rounded-[3px] break-words">
                          <MentionHighlightedText
                            text={notification.contextSnippet}
                            users={users}
                          />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <FolderOpen className="w-3 h-3 shrink-0" />
                          <span className="truncate">{notification.projectName}</span>
                        </span>
                        {isExternalProject && (
                          <span className="text-[10px] font-mono text-[#1D4ED8] dark:text-[#93C5FD]">
                            · Projeto externo
                          </span>
                        )}
                        <span className="inline-flex items-center gap-0.5 text-[#2563EB] dark:text-[#60A5FA] font-medium ml-auto">
                          <span>Abrir atividade</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid={`notification-delete-${notification.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNotification(notification.id);
                    }}
                    aria-label={`Excluir notificação sobre ${notification.itemName}`}
                    title="Excluir notificação"
                    className="p-1.5 text-[#9CA3AF] dark:text-[#64748B] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/55 rounded-[3px] shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {activeTab === 'mentions' && onOpenMentionsTabInTasks && (
          <div className="px-4 sm:px-5 py-3 bg-[#F8F9FB] dark:bg-[#12161D] border-t border-[#E4E6EB] dark:border-[#252C38] shrink-0">
            <button
              type="button"
              data-testid="notifications-go-to-mentions-tasks"
              onClick={() => {
                onClose();
                onOpenMentionsTabInTasks();
              }}
              className="w-full h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <AtSign className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
              <span>Abrir aba Menções em Tarefas</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
