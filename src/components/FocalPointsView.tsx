import { useState } from 'react';
import { Search, Users } from 'lucide-react';
import type { StakeholderPerson } from '../types/pm';

export interface FocalPointRow extends StakeholderPerson {
  projectName?: string;
}

interface FocalPointsViewProps {
  title: string;
  subtitle: string;
  focalPoints: FocalPointRow[];
  showProjectColumn?: boolean;
}

export function FocalPointsView({
  title,
  subtitle,
  focalPoints,
  showProjectColumn = false,
}: FocalPointsViewProps) {
  const [query, setQuery] = useState('');

  const normalized = query.trim().toLowerCase();
  const filtered = focalPoints.filter((fp) => {
    if (!normalized) return true;
    return (
      fp.nome.toLowerCase().includes(normalized) ||
      fp.parte.toLowerCase().includes(normalized) ||
      fp.funcao.toLowerCase().includes(normalized) ||
      fp.contato.toLowerCase().includes(normalized) ||
      (fp.projectName ?? '').toLowerCase().includes(normalized)
    );
  });

  return (
    <div className="w-full p-4 sm:p-6 space-y-5">
      <div className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] p-4 sm:p-5 rounded-[4px] flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8]" />
            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[#111827] dark:text-[#F1F5F9] leading-snug">
              {title}
            </h1>
          </div>
          <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-0.5">{subtitle}</p>
        </div>

        <div className="relative flex items-center w-full sm:w-auto">
          <Search className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#94A3B8] absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            aria-label="Filtrar pontos focais"
            placeholder="Filtrar ponto focal..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-8 pl-8 pr-3 text-[12px] border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#111827] dark:text-[#F1F5F9] rounded-[4px] w-full sm:w-[240px] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
          />
        </div>
      </div>

      <div
        data-testid="focal-points-table"
        className="bg-white dark:bg-[#161B22] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
            Lista de Pontos Focais ({filtered.length})
          </h2>
          <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">Consulta somente leitura</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
            Nenhum ponto focal cadastrado para este escopo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#252C38] bg-[#FAFAFA] dark:bg-[#1A1F28] text-[11px] font-medium text-[#6B7280] dark:text-[#94A3B8]">
                  {showProjectColumn && <th className="py-2 px-4">Projeto</th>}
                  <th className="py-2 px-4">Nome</th>
                  <th className="py-2 px-4">Parte / Área</th>
                  <th className="py-2 px-4">Função</th>
                  <th className="py-2 px-4">Contato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#252C38] text-[12px]">
                {filtered.map((fp) => (
                  <tr key={`${fp.projectName ?? ''}-${fp.id}`} className="hover:bg-[#F9FAFB] dark:hover:bg-[#202632]">
                    {showProjectColumn && (
                      <td className="py-2.5 px-4 text-[#4B5563] dark:text-[#94A3B8] font-medium">
                        {fp.projectName || '—'}
                      </td>
                    )}
                    <td className="py-2.5 px-4 font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      {fp.nome || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-[#374151] dark:text-[#CBD5E1]">{fp.parte || '—'}</td>
                    <td className="py-2.5 px-4 text-[#374151] dark:text-[#CBD5E1]">{fp.funcao || '—'}</td>
                    <td className="py-2.5 px-4 font-mono text-[#1D4ED8] dark:text-[#93C5FD]">
                      {fp.contato || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
