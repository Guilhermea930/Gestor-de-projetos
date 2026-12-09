import { HelpCircle } from 'lucide-react';

interface HelpManualButtonProps {
  onClick: () => void;
  isActive?: boolean;
  testId?: string;
  compactOnMobile?: boolean;
}

export function HelpManualButton({
  onClick,
  isActive = false,
  testId = 'help-manual-btn',
  compactOnMobile = true,
}: HelpManualButtonProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-pressed={isActive}
      aria-label="Manual do Usuário — Clique para esclarecer dúvidas sobre o sistema"
      title="Manual do Usuário — Tire suas dúvidas sobre o sistema"
      className={`h-8 px-2.5 inline-flex items-center justify-center gap-1.5 border rounded-[4px] text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:focus-visible:ring-[#60A5FA] ${
        isActive
          ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD] border-[#93C5FD] dark:border-[#2563EB]'
          : 'border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
      }`}
    >
      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className={compactOnMobile ? 'hidden sm:inline' : 'inline'}>Manual</span>
    </button>
  );
}
