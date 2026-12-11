import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, X } from 'lucide-react';
import type { ManualScreenshot } from '../domain/manualData';

interface ManualScreenshotFigureProps {
  screenshot: ManualScreenshot;
  onExpand: (screenshotId: string) => void;
}

export function ManualScreenshotFigure({
  screenshot,
  onExpand,
}: ManualScreenshotFigureProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <figure
      data-testid={`manual-figure-${screenshot.id}`}
      className="break-inside-avoid border border-[#E4E6EB] dark:border-[#252C38] rounded-[6px] overflow-hidden bg-[#F8F9FB] dark:bg-[#0E1117]"
    >
      {/* Barra superior da figura */}
      <div className="px-3.5 py-2.5 bg-[#F9FAFB] dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-3">
        <div className="min-w-0 flex items-center gap-2 text-[12px]">
          <span className="font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap shrink-0">
            Figura {screenshot.figureNumber}
          </span>
          <span aria-hidden="true" className="text-[#9CA3AF] dark:text-[#64748B]">
            ·
          </span>
          <span className="font-medium text-[#111827] dark:text-[#F1F5F9] truncate">
            {screenshot.title}
          </span>
        </div>

        <button
          type="button"
          data-testid={`manual-expand-${screenshot.id}`}
          onClick={() => onExpand(screenshot.id)}
          className="h-7 px-2.5 text-[11.5px] font-medium text-[#374151] dark:text-[#CBD5E1] bg-white dark:bg-[#0E1117] border border-[#D1D5DB] dark:border-[#303847] hover:bg-[#F3F4F6] dark:hover:bg-[#1C212B] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer print:hidden"
        >
          <Maximize2 className="w-3 h-3" aria-hidden="true" />
          <span>Ampliar</span>
        </button>
      </div>

      {/* Área da captura de tela clicável */}
      <button
        type="button"
        onClick={() => onExpand(screenshot.id)}
        aria-label={`Ampliar ${screenshot.title}`}
        className="group relative block w-full text-left bg-white dark:bg-[#0E1117] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-zoom-in"
      >
        {hasError ? (
          <div className="aspect-[16/10] w-full flex flex-col items-center justify-center gap-2 px-6 py-10 text-center bg-[#F3F4F6] dark:bg-[#161B22] text-[#6B7280] dark:text-[#94A3B8]">
            <ImageOff className="w-6 h-6 opacity-70" aria-hidden="true" />
            <div className="text-[13px] font-medium text-[#111827] dark:text-[#F1F5F9]">
              {screenshot.title}
            </div>
            <p className="text-[12px] max-w-md">{screenshot.caption}</p>
          </div>
        ) : (
          <div className="relative overflow-hidden">
            <img
              src={screenshot.imageSrc}
              alt={screenshot.alt}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setHasError(true)}
              className="w-full h-auto block transition-transform duration-200 ease-out group-hover:scale-[1.008]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[#0B0F17]/0 group-hover:bg-[#0B0F17]/6 transition-colors duration-150 print:hidden"
            />
          </div>
        )}
      </button>

      {/* Legenda e destaques numerados */}
      <figcaption className="px-4 py-3.5 bg-white dark:bg-[#161B22] border-t border-[#E4E6EB] dark:border-[#252C38] space-y-2.5">
        <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
          {screenshot.caption}
        </p>
        {screenshot.highlights.length > 0 && (
          <ol className="space-y-1.5 text-[12px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
            {screenshot.highlights.map((text, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] mt-[1px] shrink-0">
                  {idx + 1}.
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        )}
      </figcaption>
    </figure>
  );
}

interface ManualScreenshotLightboxProps {
  screenshots: ReadonlyArray<ManualScreenshot>;
  activeId: string | null;
  onSelectId: (id: string) => void;
  onClose: () => void;
}

export function ManualScreenshotLightbox({
  screenshots,
  activeId,
  onSelectId,
  onClose,
}: ManualScreenshotLightboxProps) {
  const activeIndex = activeId ? screenshots.findIndex((s) => s.id === activeId) : -1;
  const active = activeIndex >= 0 ? screenshots[activeIndex] : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = screenshots[(activeIndex + 1) % screenshots.length];
        if (next) onSelectId(next.id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = screenshots[(activeIndex - 1 + screenshots.length) % screenshots.length];
        if (prev) onSelectId(prev.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, activeIndex, screenshots, onSelectId, onClose]);

  if (!active) return null;

  const goPrev = () => {
    const prev = screenshots[(activeIndex - 1 + screenshots.length) % screenshots.length];
    if (prev) onSelectId(prev.id);
  };

  const goNext = () => {
    const next = screenshots[(activeIndex + 1) % screenshots.length];
    if (next) onSelectId(next.id);
  };

  const isFailed = failedSrc === active.imageSrc;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visualização ampliada: ${active.title}`}
      data-testid="manual-screenshot-lightbox"
      className="fixed inset-0 z-50 bg-[#0B0F17]/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 print:hidden"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1220px] max-h-[92vh] bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[6px] overflow-hidden flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho da galeria ampliada */}
        <div className="px-4 py-3 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between gap-3 shrink-0 bg-[#F9FAFB] dark:bg-[#11151C]">
          <div className="min-w-0 flex items-center gap-2 text-[13px]">
            <span className="font-mono tabular-nums font-semibold text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap shrink-0">
              Figura {active.figureNumber}
            </span>
            <span aria-hidden="true" className="text-[#9CA3AF] dark:text-[#64748B]">
              ·
            </span>
            <h3 className="font-semibold text-[#111827] dark:text-[#F8FAFC] truncate">
              {active.title}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[12px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8] px-1">
              {activeIndex + 1} / {screenshots.length}
            </span>
            <button
              type="button"
              data-testid="manual-lightbox-prev"
              onClick={goPrev}
              aria-label="Print anterior"
              className="h-8 w-8 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="manual-lightbox-next"
              onClick={goNext}
              aria-label="Próximo print"
              className="h-8 w-8 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="manual-lightbox-close"
              onClick={onClose}
              aria-label="Fechar visualização ampliada"
              className="h-8 w-8 inline-flex items-center justify-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[4px] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corpo com rolagem se necessário */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-[#F3F4F6] dark:bg-[#0B0F17] p-3 sm:p-5 flex items-center justify-center">
          {isFailed ? (
            <div className="aspect-[16/10] w-full max-w-3xl flex flex-col items-center justify-center gap-2 rounded-[4px] border border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] text-[#6B7280] dark:text-[#94A3B8] p-8 text-center">
              <ImageOff className="w-7 h-7 opacity-70" aria-hidden="true" />
              <div className="text-[14px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                {active.title}
              </div>
              <p className="text-[12.5px] max-w-md">{active.caption}</p>
            </div>
          ) : (
            <img
              src={active.imageSrc}
              alt={active.alt}
              referrerPolicy="no-referrer"
              onError={() => setFailedSrc(active.imageSrc)}
              className="max-w-full max-h-[68vh] w-auto h-auto rounded-[4px] border border-[#D1D5DB] dark:border-[#303847] shadow-sm bg-white"
            />
          )}
        </div>

        {/* Rodapé com legenda e destaques */}
        <div className="px-5 py-3.5 border-t border-[#E4E6EB] dark:border-[#252C38] bg-white dark:bg-[#161B22] shrink-0 space-y-2">
          <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
            {active.caption}
          </p>
          {active.highlights.length > 0 && (
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-1.5 text-[12px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
              {active.highlights.map((text, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] mt-[1px] shrink-0">
                    {idx + 1}.
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
