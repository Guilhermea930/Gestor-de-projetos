import { useState } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { EffortConfig, EffortSizeKey } from '../types/pm';
import {
  DEFAULT_EFFORT_CONFIG,
  EFFORT_SIZE_KEYS,
  normalizeEffortConfig,
} from '../domain/effortAllocation';

interface EffortConfigModalProps {
  config: EffortConfig;
  isSaving?: boolean;
  onSave: (nextConfig: EffortConfig) => Promise<void> | void;
  onClose: () => void;
}

const PRESET_DESCRIPTIONS: Record<EffortSizeKey, string> = {
  PP: 'Ação rápida / ajuste pontual',
  P: 'Entrega curta e direta',
  M: 'Atividade padrão de meio período',
  G: 'Entrega robusta (~1 dia útil)',
  GG: 'Demanda complexa (múltiplos dias)',
};

export function EffortConfigModal({
  config,
  isSaving = false,
  onSave,
  onClose,
}: EffortConfigModalProps) {
  const [presets, setPresets] = useState<Record<EffortSizeKey, string>>(() => ({
    PP: String(config.PP),
    P: String(config.P),
    M: String(config.M),
    G: String(config.G),
    GG: String(config.GG),
  }));
  const [dailyWorkHours, setDailyWorkHours] = useState(String(config.dailyWorkHours));
  const [idealMinHours, setIdealMinHours] = useState(String(config.idealMinHours));
  const [idealMaxHours, setIdealMaxHours] = useState(String(config.idealMaxHours));
  const [error, setError] = useState<string | null>(null);

  const handleRestoreDefaults = () => {
    setPresets({
      PP: String(DEFAULT_EFFORT_CONFIG.PP),
      P: String(DEFAULT_EFFORT_CONFIG.P),
      M: String(DEFAULT_EFFORT_CONFIG.M),
      G: String(DEFAULT_EFFORT_CONFIG.G),
      GG: String(DEFAULT_EFFORT_CONFIG.GG),
    });
    setDailyWorkHours(String(DEFAULT_EFFORT_CONFIG.dailyWorkHours));
    setIdealMinHours(String(DEFAULT_EFFORT_CONFIG.idealMinHours));
    setIdealMaxHours(String(DEFAULT_EFFORT_CONFIG.idealMaxHours));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPresets = {} as Record<EffortSizeKey, number>;
    for (const key of EFFORT_SIZE_KEYS) {
      const val = Number(presets[key].replace(',', '.').trim());
      if (!Number.isFinite(val) || val <= 0 || val > 2000) {
        setError(`Informe um valor válido em horas úteis para o tamanho ${key}.`);
        return;
      }
      parsedPresets[key] = Math.round(val * 100) / 100;
    }

    const parsedDaily = Number(dailyWorkHours.replace(',', '.').trim());
    const parsedMin = Number(idealMinHours.replace(',', '.').trim());
    const parsedMax = Number(idealMaxHours.replace(',', '.').trim());

    if (!Number.isFinite(parsedDaily) || parsedDaily < 1 || parsedDaily > 24) {
      setError('A jornada útil diária deve ficar entre 1h e 24h.');
      return;
    }
    if (!Number.isFinite(parsedMin) || parsedMin <= 0 || parsedMin >= parsedDaily) {
      setError('O limite inferior da faixa ideal deve ser maior que 0 e menor que a jornada útil.');
      return;
    }
    if (!Number.isFinite(parsedMax) || parsedMax <= parsedMin || parsedMax > parsedDaily) {
      setError(
        'O limite superior da faixa ideal deve ser maior que o mínimo e menor ou igual à jornada útil.'
      );
      return;
    }

    const normalized = normalizeEffortConfig({
      ...parsedPresets,
      dailyWorkHours: parsedDaily,
      idealMinHours: parsedMin,
      idealMaxHours: parsedMax,
    });

    await onSave(normalized);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="effort-config-modal-title"
      data-testid="effort-config-modal"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] w-full max-w-[520px] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#252C38] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
            <h2
              id="effort-config-modal-title"
              className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9] truncate"
            >
              Parâmetros de Esforço e Faixa Ideal
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar parâmetros de esforço"
            className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Tabela PP - P - M - G - GG */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-[#94A3B8]">
                Escala padrão (horas úteis)
              </h3>
              <span className="text-[11px] text-[#9CA3AF] dark:text-[#64748B]">
                + opção Manual livre por atividade
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {EFFORT_SIZE_KEYS.map((key) => (
                <div
                  key={key}
                  className="border border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#11151C] rounded-[2px] p-2"
                >
                  <label
                    htmlFor={`effort-preset-${key}`}
                    className="block text-[11px] font-semibold text-[#111827] dark:text-[#F1F5F9] mb-1"
                    title={PRESET_DESCRIPTIONS[key]}
                  >
                    {key}
                  </label>
                  <div className="flex items-center border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] rounded-[2px] focus-within:border-[#2563EB]">
                    <input
                      id={`effort-preset-${key}`}
                      type="number"
                      min={0.25}
                      max={2000}
                      step={0.5}
                      value={presets[key]}
                      onChange={(e) =>
                        setPresets((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full px-1.5 py-1 text-[12px] font-mono tabular-nums bg-transparent text-[#111827] dark:text-[#F1F5F9] focus:outline-none"
                    />
                    <span className="pr-1.5 text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                      h
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Jornada útil e Faixa ideal */}
          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#252C38]">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-[#94A3B8] mb-2.5">
              Jornada útil e faixa ideal diária (por colaborador)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="effort-daily-hours"
                  className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Jornada útil (h/dia)
                </label>
                <input
                  id="effort-daily-hours"
                  type="number"
                  min={1}
                  max={24}
                  step={0.5}
                  value={dailyWorkHours}
                  onChange={(e) => setDailyWorkHours(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono tabular-nums border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="effort-ideal-min"
                  className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Faixa ideal mín. (h/dia)
                </label>
                <input
                  id="effort-ideal-min"
                  type="number"
                  min={0.5}
                  max={23}
                  step={0.5}
                  value={idealMinHours}
                  onChange={(e) => setIdealMinHours(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono tabular-nums border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label
                  htmlFor="effort-ideal-max"
                  className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Faixa ideal máx. (h/dia)
                </label>
                <input
                  id="effort-ideal-max"
                  type="number"
                  min={1}
                  max={24}
                  step={0.5}
                  value={idealMaxHours}
                  onChange={(e) => setIdealMaxHours(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-[12px] font-mono tabular-nums border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[2px] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-2 leading-relaxed">
              Acima de{' '}
              <strong className="font-mono tabular-nums text-[#DC2626] dark:text-[#F87171]">
                {idealMaxHours || '6'}h/dia
              </strong>{' '}
              o colaborador é destacado em vermelho (superlotado); abaixo de{' '}
              <strong className="font-mono tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                {idealMinHours || '4'}h/dia
              </strong>{' '}
              como subaproveitado.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 text-[12px] text-[#B91C1C] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/55 border border-[#FECACA] dark:border-[#B91C1C]/50 rounded-[2px]"
            >
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E5E7EB] dark:border-[#252C38] bg-[#F9FAFB] dark:bg-[#11151C] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC] hover:bg-[#E5E7EB]/60 dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-3 py-1.5 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-3.5 py-1.5 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Salvando...' : 'Salvar parâmetros'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
