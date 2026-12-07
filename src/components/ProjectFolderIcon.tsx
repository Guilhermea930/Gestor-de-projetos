import { Folder, Star } from 'lucide-react';

interface ProjectFolderIconProps {
  isResponsible?: boolean;
  className?: string;
  title?: string;
}

export function ProjectFolderIcon({
  isResponsible = false,
  className = 'w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] shrink-0',
  title,
}: ProjectFolderIconProps) {
  if (!isResponsible) {
    return <Folder className={className} aria-hidden="true" />;
  }

  return (
    <span
      data-testid="responsible-project-folder"
      title={title ?? 'Projeto sob sua responsabilidade'}
      className="relative inline-flex items-center justify-center shrink-0"
    >
      <Folder className={className.replace('text-[#6B7280]', 'text-[#B45309] dark:text-[#FBBF24]').replace('text-[#4B5563]', 'text-[#B45309] dark:text-[#FBBF24]')} aria-hidden="true" />
      <Star
        className="w-2.5 h-2.5 text-[#D97706] fill-[#F59E0B] absolute -top-1 -right-1 drop-shadow-[0_0_1px_rgba(255,255,255,0.95)] dark:drop-shadow-[0_0_1px_rgba(14,17,23,0.95)]"
        aria-hidden="true"
      />
    </span>
  );
}
