import { ListTodo } from 'lucide-react';
import type { ListType } from '../types/pm';

export const LIST_TYPE_SHORT_LABEL: Record<ListType, string> = {
  cronograma: 'Lista Cronograma',
  tarefas_adicionais: 'Tarefas adicionais',
  acoes_extras: 'Ações extras',
};

interface ListTypeIconProps {
  listType: ListType;
  size?: 'sm' | 'md';
  title?: string;
  showTitle?: boolean;
  inverted?: boolean;
}

export function ListTypeIcon({
  listType,
  size = 'sm',
  title,
  showTitle = true,
  inverted = false,
}: ListTypeIconProps) {
  const baseSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const dotSize = size === 'md' ? 'w-[6px] h-[6px]' : 'w-[5px] h-[5px]';
  const resolvedTitle = showTitle ? (title ?? LIST_TYPE_SHORT_LABEL[listType]) : undefined;

  const ringClass = inverted
    ? 'ring-[1px] ring-[#18191C] dark:ring-[#2563EB]'
    : 'ring-[1px] ring-white dark:ring-[#11151C]';

  const iconColorClass =
    listType === 'cronograma'
      ? inverted
        ? 'text-white/95'
        : 'text-[#3B82F6]/85 dark:text-[#60A5FA]'
      : listType === 'acoes_extras'
        ? inverted
          ? 'text-white/85'
          : 'text-[#6B7280] dark:text-[#64748B]'
        : inverted
          ? 'text-white/95'
          : 'text-[#4B5563] dark:text-[#94A3B8]';

  const dotColorClass =
    listType === 'cronograma'
      ? inverted
        ? 'bg-[#93C5FD]'
        : 'bg-[#2563EB] dark:bg-[#60A5FA]'
      : listType === 'acoes_extras'
        ? inverted
          ? 'bg-[#FCD34D]'
          : 'bg-[#D97706] dark:bg-[#FBBF24]'
        : inverted
          ? 'bg-[#6EE7B7]'
          : 'bg-[#10B981] dark:bg-[#34D399]';

  return (
    <span
      data-testid={`list-type-icon-${listType}`}
      title={resolvedTitle}
      className="relative inline-flex items-center justify-center shrink-0"
    >
      <ListTodo className={`${baseSize} ${iconColorClass} shrink-0`} aria-hidden="true" />
      <span
        aria-hidden="true"
        className={`${dotSize} rounded-full ${dotColorClass} ${ringClass} absolute -top-[2px] -right-[2px]`}
      />
    </span>
  );
}
