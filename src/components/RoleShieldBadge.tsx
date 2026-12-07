import { Eye, Star } from 'lucide-react';
import type { Role } from '../types/pm';

interface RoleShieldBadgeProps {
  role: Role;
  size?: 'sm' | 'md';
  tone?: 'dark-rail' | 'light';
}

export function RoleShieldBadge({
  role,
  size = 'md',
  tone = 'dark-rail',
}: RoleShieldBadgeProps) {
  const dim = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';

  const strokeClass =
    tone === 'dark-rail'
      ? role === 'superadmin'
        ? 'text-[#FBBF24]'
        : role === 'gestor'
          ? 'text-[#60A5FA]'
          : role === 'operador'
            ? 'text-[#34D399]'
            : role === 'assistente'
              ? 'text-[#FCD34D]'
              : 'text-[#CBD5E1]'
      : role === 'superadmin'
        ? 'text-[#B45309] dark:text-[#FBBF24]'
        : role === 'gestor'
          ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
          : role === 'operador'
            ? 'text-[#047857] dark:text-[#34D399]'
            : role === 'assistente'
              ? 'text-[#B45309] dark:text-[#FCD34D]'
              : 'text-[#4B5563] dark:text-[#CBD5E1]';

  const fillClass =
    tone === 'dark-rail' ? 'fill-[#222429] dark:fill-[#161B22]' : 'fill-[#F9FAFB] dark:fill-[#1C212B]';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${dim} ${strokeClass}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className={`w-full h-full ${fillClass}`}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2.5L4.5 5.6v5.8c0 5.1 3.2 9.4 7.5 10.6 4.3-1.2 7.5-5.5 7.5-10.6V5.6L12 2.5z" />
      </svg>

      <span className="absolute inset-0 flex items-center justify-center leading-none">
        {role === 'superadmin' && (
          <Star
            className={`${size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'} fill-current`}
          />
        )}
        {role === 'gestor' && (
          <span className="text-[10px] font-bold font-mono">1</span>
        )}
        {role === 'operador' && (
          <span className="text-[10px] font-bold font-mono">2</span>
        )}
        {role === 'assistente' && (
          <span className="text-[10px] font-bold font-mono">3</span>
        )}
        {role === 'visualizador' && (
          <Eye className={size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'} />
        )}
      </span>
    </span>
  );
}
