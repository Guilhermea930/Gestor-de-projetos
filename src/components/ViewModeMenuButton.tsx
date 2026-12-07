import { useEffect, useRef, useState } from 'react';
import { Check, Columns3, Eye, GanttChart, ListTodo } from 'lucide-react';
import type { ListViewMode } from '../types/pm';

interface ViewModeMenuButtonProps {
  mode: ListViewMode;
  onChange: (mode: ListViewMode) => void;
  testId?: string;
}

const VIEW_OPTIONS: Array<{
  value: ListViewMode;
  label: string;
  Icon: typeof ListTodo;
}> = [
  { value: 'lista', label: 'Lista', Icon: ListTodo },
  { value: 'kanban', label: 'Kanban', Icon: Columns3 },
  { value: 'gantt', label: 'Gantt', Icon: GanttChart },
];

export function ViewModeMenuButton({
  mode,
  onChange,
  testId = 'view-mode-menu-trigger',
}: ViewModeMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Modo de visualização"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Alterar visualização (Lista, Kanban ou Gantt)"
        className="h-7 w-7 inline-flex items-center justify-center bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F9FAFB] dark:hover:bg-[#242B38] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] transition-colors cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Escolher modo de visualização"
          data-testid={`${testId}-menu`}
          className="absolute right-0 top-full mt-1.5 w-44 z-30 bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] shadow-md py-1"
        >
          <div className="px-2.5 py-1 text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8] border-b border-[#F1F3F5] dark:border-[#252C38]">
            Visualização
          </div>
          {VIEW_OPTIONS.map(({ value, label, Icon }) => {
            const isSelected = mode === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setOpen(false);
                  onChange(value);
                }}
                className={`w-full px-2.5 py-1.5 text-left text-[12px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD]'
                    : 'text-[#111827] dark:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected
                        ? 'text-[#1D4ED8] dark:text-[#93C5FD]'
                        : 'text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  />
                  <span>{label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#93C5FD] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
