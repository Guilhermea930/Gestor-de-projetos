import type { ReactNode } from 'react';

interface HoverTooltipProps {
  label: string;
  align?: 'left' | 'center' | 'right';
  disabled?: boolean;
  children: ReactNode;
}

export function HoverTooltip({
  label,
  align = 'center',
  disabled = false,
  children,
}: HoverTooltipProps) {
  const positionClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="relative inline-flex group">
      {children}
      {!disabled && (
        <span
          role="tooltip"
          className={`pointer-events-none select-none absolute ${positionClass} top-full mt-1.5 z-50 px-2 py-1 text-[11px] font-medium leading-tight whitespace-nowrap rounded-[4px] bg-[#111827] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] shadow-md opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-opacity duration-150`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
