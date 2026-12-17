import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Images, Printer, Search, X } from 'lucide-react';
import {
  ACTIVITY_FIELD_GLOSSARY,
  APP_VERSION,
  LIST_TYPE_RULES,
  MANUAL_FAQ_ITEMS,
  MANUAL_ROLE_PROFILES,
  MANUAL_SCREENSHOTS,
  MANUAL_SCREEN_GUIDES,
  MANUAL_SECTIONS,
  PERMISSION_MATRIX_ROWS,
  SPREADSHEET_MOLDE_COLUMNS,
  filterManualContent,
  getManualScreenGuidesBySection,
  getManualScreenshotsBySection,
} from '../domain/manualData';
import {
  ManualScreenshotFigure,
  ManualScreenshotLightbox,
} from './ManualScreenshotFigure';
import { ThemeToggleButton } from './ThemeToggleButton';

interface UserManualViewProps {
  onBack?: () => void;
  backLabel?: string;
  standalone?: boolean;
}

export function UserManualView({
  onBack,
  backLabel = 'Voltar',
  standalone = false,
}: UserManualViewProps) {
  const [query, setQuery] = useState('');
  const [activeNavId, setActiveNavId] = useState<string>(MANUAL_SECTIONS[0].id);
  const [lightboxScreenshotId, setLightboxScreenshotId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => filterManualContent(query), [query]);
  const visibleSectionSet = useMemo(
    () => new Set(filtered.matchedSectionIds),
    [filtered.matchedSectionIds]
  );

  const jumpToSection = (sectionId: string) => {
    setActiveNavId(sectionId);
    const target = document.getElementById(`manual-sec-${sectionId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const visibleRoles = useMemo(() => {
    if (!filtered.isFiltering || filtered.matchedRoleIds.length === 0) {
      return MANUAL_ROLE_PROFILES;
    }
    const idSet = new Set(filtered.matchedRoleIds);
    return MANUAL_ROLE_PROFILES.filter((r) => idSet.has(r.id));
  }, [filtered.isFiltering, filtered.matchedRoleIds]);

  const visiblePermissionRows = useMemo(() => {
    if (!filtered.isFiltering || filtered.matchedPermissionRows.length === 0) {
      return PERMISSION_MATRIX_ROWS;
    }
    return filtered.matchedPermissionRows;
  }, [filtered.isFiltering, filtered.matchedPermissionRows]);

  const visibleGlossaryItems = useMemo(() => {
    if (!filtered.isFiltering || filtered.matchedGlossaryItems.length === 0) {
      return ACTIVITY_FIELD_GLOSSARY;
    }
    return filtered.matchedGlossaryItems;
  }, [filtered.isFiltering, filtered.matchedGlossaryItems]);

  const visibleFaqItems = useMemo(() => {
    if (!filtered.isFiltering || filtered.matchedFaqItems.length === 0) {
      return MANUAL_FAQ_ITEMS;
    }
    return filtered.matchedFaqItems;
  }, [filtered.isFiltering, filtered.matchedFaqItems]);

  const matchedScreenGuideIdSet = useMemo(
    () => new Set(filtered.matchedScreenGuideIds),
    [filtered.matchedScreenGuideIds]
  );

  const renderScreenGuides = (sectionId: string) => {
    const allGuides = getManualScreenGuidesBySection(sectionId);
    if (allGuides.length === 0) return null;

    const matchingGuides = filtered.isFiltering
      ? allGuides.filter((guide) => matchedScreenGuideIdSet.has(guide.id))
      : allGuides;
    const guidesToRender = matchingGuides.length > 0 ? matchingGuides : allGuides;

    return (
      <div className="space-y-4 pt-2 border-t border-[#E4E6EB] dark:border-[#252C38]">
        {guidesToRender.map((guide) => (
          <div
            key={guide.id}
            data-testid={`manual-screen-guide-${guide.id}`}
            className="border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] overflow-hidden bg-[#FCFDFF] dark:bg-[#0E1117]/60"
          >
            <div className="px-4 py-3 bg-[#F8F9FB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                  {guide.screenName}
                </h3>
                <span className="text-[11.5px] text-[#6B7280] dark:text-[#94A3B8]">
                  Onde encontrar: {guide.whereToFind}
                </span>
              </div>
              <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                {guide.purpose}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-[12px]">
                <thead>
                  <tr className="bg-white dark:bg-[#161B22] border-b border-[#E4E6EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                    <th className="py-2 px-3.5 font-semibold w-[26%]">Botão / Controle</th>
                    <th className="py-2 px-3.5 font-semibold w-[22%]">Quem pode usar</th>
                    <th className="py-2 px-3.5 font-semibold w-[52%]">Como usar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] text-[#374151] dark:text-[#CBD5E1] bg-white dark:bg-[#161B22]/80">
                  {guide.buttons.map((btn) => (
                    <tr
                      key={btn.name}
                      className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C212B]/50"
                    >
                      <td className="py-2.5 px-3.5 align-top font-semibold text-[#111827] dark:text-[#F1F5F9]">
                        {btn.name}
                      </td>
                      <td className="py-2.5 px-3.5 align-top text-[#4B5563] dark:text-[#94A3B8]">
                        {btn.whoCanUse}
                      </td>
                      <td className="py-2.5 px-3.5 align-top leading-relaxed">{btn.howToUse}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      ref={scrollContainerRef}
      data-testid="user-manual-view"
      className={`${
        standalone
          ? 'min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] text-[#111827] dark:text-[#F1F5F9]'
          : 'flex-1 w-full overflow-y-auto bg-[#F8F9FB] dark:bg-[#0E1117]'
      }`}
    >
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {/* Cabeçalho principal do Manual */}
        <header className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0 flex-1 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#2563EB] dark:text-[#60A5FA]">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Manual do Usuário</span>
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="manual-app-version"
                  className="font-mono tabular-nums text-[#374151] dark:text-[#CBD5E1]"
                >
                  Versão {APP_VERSION}
                </span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="w-full sm:w-auto">Guia oficial para esclarecer dúvidas</span>
              </div>

              <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-[#111827] dark:text-[#F8FAFC] leading-tight">
                Manual do Usuário — MainProject
              </h1>

              <p className="text-[13px] sm:text-[14px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                Consulte aqui o guia completo de cada tela do sistema, todos os botões disponíveis e
                como usá-los, além das regras de perfis, governança de cronogramas, glossário de
                campos, importação por planilha e prints atualizados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              {standalone && <ThemeToggleButton testId="manual-standalone-theme-toggle" />}
              <button
                type="button"
                data-testid="manual-gallery-btn"
                onClick={() => setLightboxScreenshotId(MANUAL_SCREENSHOTS[0]?.id ?? null)}
                className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Images className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ver prints ({MANUAL_SCREENSHOTS.length})</span>
              </button>
              <button
                type="button"
                data-testid="manual-print-btn"
                onClick={() => window.print()}
                className="h-8 px-3 text-[12px] font-medium border border-[#D1D5DB] dark:border-[#303847] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] rounded-[4px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Imprimir / PDF</span>
              </button>
              {onBack && (
                <button
                  type="button"
                  data-testid="manual-back-btn"
                  onClick={onBack}
                  className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{backLabel}</span>
                </button>
              )}
            </div>
          </div>

          {/* Busca rápida no manual */}
          <div className="pt-3 border-t border-[#E4E6EB] dark:border-[#252C38] flex flex-col sm:flex-row sm:items-center gap-2.5 print:hidden">
            <div className="relative flex-1 max-w-xl">
              <label htmlFor="manual-search-input" className="sr-only">
                Buscar dúvida, campo ou funcionalidade no manual
              </label>
              <Search
                className="w-4 h-4 text-[#6B7280] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="manual-search-input"
                type="search"
                data-testid="manual-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar tela, botão, campo ou dúvida (ex.: filtros, aplicar, alocado com, assumir, painel da equipe)..."
                className="w-full h-9 pl-9 pr-8 text-[13px] border border-[#D1D5DB] dark:border-[#303847] rounded-[4px] bg-[#F8F9FB] dark:bg-[#0E1117] text-[#111827] dark:text-[#F1F5F9] placeholder:text-[#6B7280] dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
              />
              {query && (
                <button
                  type="button"
                  data-testid="manual-search-clear-btn"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca do manual"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="text-[12px] text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
              {filtered.isFiltering
                ? `${filtered.totalMatches} de ${MANUAL_SECTIONS.length} seções correspondem à busca`
                : `${MANUAL_SECTIONS.length} seções · ${MANUAL_SCREEN_GUIDES.length} guias de telas · ${MANUAL_SCREENSHOTS.length} prints atualizados`}
            </div>
          </div>
        </header>

        {/* Navegação rápida compacta no Mobile (< lg) */}
        <nav
          aria-label="Índice rápido do manual"
          className="lg:hidden bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-3 print:hidden"
        >
          <div className="text-[11px] font-semibold text-[#4B5563] dark:text-[#94A3B8] mb-2">
            Ir direto para uma seção
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MANUAL_SECTIONS.filter((s) => visibleSectionSet.has(s.id)).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => jumpToSection(sec.id)}
                className={`px-2.5 py-1.5 text-[12px] rounded-[4px] border whitespace-nowrap transition-colors cursor-pointer ${
                  activeNavId === sec.id
                    ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD] border-[#93C5FD] dark:border-[#2563EB] font-medium'
                    : 'bg-[#F8F9FB] dark:bg-[#0E1117] text-[#374151] dark:text-[#CBD5E1] border-[#E4E6EB] dark:border-[#252C38] hover:border-[#9CA3AF]'
                }`}
              >
                <span className="font-mono text-[11px] mr-1 opacity-75">{sec.number}.</span>
                {sec.shortTitle}
              </button>
            ))}
          </div>
        </nav>

        {/* Corpo Principal: Sumário Lateral Fixo + Conteúdo */}
        <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-7 items-start">
          {/* Sumário Lateral Desktop */}
          <aside className="hidden lg:block sticky top-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-3 print:hidden">
            <div className="px-2 pb-2 mb-2 border-b border-[#E4E6EB] dark:border-[#252C38] flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Sumário
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#94A3B8]">
                v{APP_VERSION}
              </span>
            </div>
            <nav aria-label="Sumário do manual" className="space-y-0.5">
              {MANUAL_SECTIONS.map((sec) => {
                const isVisible = visibleSectionSet.has(sec.id);
                const isActive = activeNavId === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    disabled={!isVisible}
                    onClick={() => jumpToSection(sec.id)}
                    className={`w-full px-2.5 py-2 text-left text-[12px] rounded-[4px] flex items-center gap-2 transition-colors ${
                      !isVisible
                        ? 'opacity-35 cursor-not-allowed text-[#6B7280] dark:text-[#64748B]'
                        : isActive
                          ? 'bg-[#EFF6FF] dark:bg-[#172554]/60 text-[#1D4ED8] dark:text-[#93C5FD] font-medium cursor-pointer'
                          : 'text-[#374151] dark:text-[#CBD5E1] hover:bg-[#F3F4F6] dark:hover:bg-[#242B38] hover:text-[#111827] dark:hover:text-[#F8FAFC] cursor-pointer'
                    }`}
                  >
                    <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#94A3B8] shrink-0">
                      {sec.number}.
                    </span>
                    <span className="truncate">{sec.shortTitle}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Artigos e Tabelas do Manual */}
          <div className="min-w-0 space-y-6">
            {filtered.totalMatches === 0 && (
              <div
                data-testid="manual-empty-search"
                className="bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-8 text-center space-y-3"
              >
                <p className="text-[14px] font-medium text-[#111827] dark:text-[#F1F5F9]">
                  Nenhum tópico encontrado para &ldquo;{query}&rdquo;.
                </p>
                <p className="text-[13px] text-[#6B7280] dark:text-[#94A3B8]">
                  Tente buscar por termos como &ldquo;executor&rdquo;, &ldquo;recorrência&rdquo;,
                  &ldquo;assentamentos&rdquo;, &ldquo;cronograma&rdquo;, &ldquo;planilha&rdquo; ou
                  &ldquo;anexos&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="h-8 px-3 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[4px] cursor-pointer"
                >
                  Limpar busca
                </button>
              </div>
            )}

            {/* 01. Visão Geral e Navegação */}
            {visibleSectionSet.has('visao-geral') && (
              <section
                id="manual-sec-visao-geral"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    01. Visão Geral, Navegação e Botões Globais
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    O MainProject organiza projetos, cronogramas e equipes em ambientes isolados por
                    empresa, garantindo que dados, documentos e usuários de uma organização nunca se
                    misturem com os de outra.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <div className="space-y-2">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Barra Lateral de Navegação
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-4">
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">Projetos:</strong>{' '}
                        navegação hierárquica de Equipes, Projetos e Listas.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Visão Consolidada de Tarefas:
                        </strong>{' '}
                        painel unificado com todas as tarefas visíveis ao seu perfil.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Demandas Próprias:
                        </strong>{' '}
                        lista privada de tarefas individuais para perfis operacionais.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">Modelos:</strong>{' '}
                        biblioteca reutilizável de estruturas de cronograma e Planilha Molde.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">Usuários:</strong>{' '}
                        convites, cargos, status e controle de licenças (exclusivo do Gestor).
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Barra Superior e Aparência
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-4">
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Trilha de Navegação:
                        </strong>{' '}
                        exibe sempre em qual Equipe, Projeto ou Lista você está trabalhando.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Painel de Notificações (ícone de sino):
                        </strong>{' '}
                        concentra alertas em tempo real nas abas <strong>Atribuições</strong>{' '}
                        (quando uma atividade é atribuída a você) e <strong>Menções</strong>{' '}
                        (quando alguém cita seu <code>@usuário</code>). Clique no alerta para ir
                        direto à atividade ou na lixeira para excluí-lo.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Botão ? (Manual):
                        </strong>{' '}
                        acesso imediato a este guia de dúvidas a partir de qualquer tela.
                      </li>
                      <li>
                        <strong className="text-[#111827] dark:text-[#F1F5F9]">
                          Tema Claro, Escuro ou Automático:
                        </strong>{' '}
                        o seletor ao lado do Manual salva automaticamente sua preferência de
                        contraste no navegador.
                      </li>
                    </ul>
                  </div>
                </div>

                {renderScreenGuides('visao-geral')}

                <div className="space-y-4">
                  {getManualScreenshotsBySection('visao-geral').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 02. Perfis, Licenças e Matriz de Permissões */}
            {visibleSectionSet.has('perfis-permissoes') && (
              <section
                id="manual-sec-perfis-permissoes"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-5"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    02. Perfis de Usuário, Licenças e Matriz de Permissões
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    O acesso ao sistema é controlado por 5 perfis, além da designação especial de
                    Operador Responsável dentro de um projeto específico.
                  </p>
                </div>

                <div className="divide-y divide-[#E4E6EB] dark:divide-[#252C38]">
                  {visibleRoles.map((role) => (
                    <div key={role.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                          {role.name}
                        </h3>
                        <span className="text-[12px] text-[#6B7280] dark:text-[#94A3B8]">
                          · {role.scope}
                        </span>
                      </div>
                      <ul className="space-y-1 text-[13px] text-[#374151] dark:text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                        {role.bullets.map((bullet, idx) => (
                          <li key={idx}>{bullet}</li>
                        ))}
                      </ul>
                      {role.highlight && (
                        <p className="text-[12.5px] text-[#1E3A8A] dark:text-[#BFDBFE] bg-[#EFF6FF] dark:bg-[#172554]/45 border border-[#BFDBFE] dark:border-[#1D4ED8]/45 rounded-[4px] px-3.5 py-2.5 leading-relaxed">
                          {role.highlight}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Regra do Executor Único + Cotas */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E4E6EB] dark:border-[#252C38]">
                  <div className="p-4 bg-[#F8F9FB] dark:bg-[#0E1117] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] space-y-1.5">
                    <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Regra do Executor Único (Conclusão e Encerramento)
                    </h3>
                    <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                      Somente o <strong className="text-[#111827] dark:text-[#F1F5F9]">responsável atribuído</strong> à
                      atividade pode marcá-la como Concluída, Encerrada ou reabri-la. Mesmo um
                      Gestor ou Operador Responsável precisa clicar primeiro em{' '}
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">Assumir</strong> antes
                      de concluir uma tarefa que pertence a outra pessoa.
                    </p>
                  </div>

                  <div className="p-4 bg-[#F8F9FB] dark:bg-[#0E1117] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] space-y-1.5">
                    <h3 className="text-[13px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Cotas de Licenças e Status de Conta
                    </h3>
                    <p className="text-[12.5px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                      As licenças dividem-se em{' '}
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Usuários de Operação
                      </strong>{' '}
                      (Gestor, Operador e Assistente) e{' '}
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">Visualizadores</strong>.
                      Contas passam por <em>Convidado</em> → <em>Ativo</em> → <em>Inativo</em>.
                      Inativar uma conta bloqueia o acesso imediatamente sem apagar o histórico e
                      libera a vaga na cota.
                    </p>
                  </div>
                </div>

                {/* Matriz de Permissões */}
                <div className="space-y-2 pt-2">
                  <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Matriz Resumida de Permissões
                  </h3>
                  <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px]">
                    <table className="w-full min-w-[680px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                          <th className="py-2.5 px-3 font-semibold">Funcionalidade / Ação</th>
                          <th className="py-2.5 px-2.5 font-semibold text-center">Gestor</th>
                          <th className="py-2.5 px-2.5 font-semibold text-center">
                            Operador Resp.
                          </th>
                          <th className="py-2.5 px-2.5 font-semibold text-center">Operador</th>
                          <th className="py-2.5 px-2.5 font-semibold text-center">Assistente</th>
                          <th className="py-2.5 px-2.5 font-semibold text-center">Visualizador</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] text-[#374151] dark:text-[#CBD5E1]">
                        {visiblePermissionRows.map((row) => (
                          <tr
                            key={row.action}
                            className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C212B]/60"
                          >
                            <td className="py-2 px-3 font-medium text-[#111827] dark:text-[#F1F5F9]">
                              {row.action}
                            </td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.gestor}
                            </td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.operadorResponsavel}
                            </td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.operador}
                            </td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.assistente}
                            </td>
                            <td className="py-2 px-2.5 text-center whitespace-nowrap">
                              {row.visualizador}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11.5px] text-[#6B7280] dark:text-[#94A3B8]">
                    *Em listas do tipo Lista Cronograma, alterações estruturais (criar/excluir
                    itens, renomear, mudar nível, peso, datas ou bloqueios) só são liberadas quando
                    o cronograma está Em planejamento ou Modificando.
                  </p>
                </div>
              </section>
            )}

            {/* 03. Estrutura de Trabalho */}
            {visibleSectionSet.has('estrutura-trabalho') && (
              <section
                id="manual-sec-estrutura-trabalho"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    03. Equipes, Painel da Equipe, Painel de Entraves, Tarefas, Demandas Próprias e
                    Pontos Focais
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Equipes e Painel da Equipe (Alocação e Superlotação)
                    </h3>
                    <p>
                      Equipes agrupam projetos de uma mesma frente, cliente ou departamento. No{' '}
                      <strong>Painel da Equipe</strong> (exclusivo para Gestores), o gráfico de{' '}
                      <strong>Alocação e Superlotação em Horas Úteis</strong> cruza barras de carga
                      e linha de tendência com a <strong>Faixa ideal (4h–6h/dia)</strong> —
                      destacando em vermelho dias ou semanas superlotados (&gt;6h) e em azul
                      períodos subaproveitados (&lt;4h), com filtro por funcionário, visão{' '}
                      <em>Por dia</em> ou <em>Por semana</em> e botão <em>Parâmetros</em> para
                      ajustar <code>PP/P/M/G/GG</code>.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Painel de Entraves
                    </h3>
                    <p>
                      Acessível pela barra esquerda para <strong>Operadores</strong> (entraves dos
                      seus projetos) e <strong>Gestores</strong> (todos os projetos), com filtros
                      por com quem ocorreu o entrave (ente interno, externo ou sem vínculo), equipe,
                      projeto e status (em aberto ou solucionado). Totalmente oculto para
                      Visualizadores.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Visão Consolidada de Tarefas e Aba Menções
                    </h3>
                    <p>
                      Reúne em uma única tela duas abas: <strong>Atividades</strong> (todas as
                      tarefas dos projetos acessíveis ao usuário, com filtros por equipe, projeto,
                      status, prioridade, responsável, prazo/atraso e busca) e{' '}
                      <strong>Menções</strong> (todas as atividades em que você foi citado com{' '}
                      <code>@usuário</code> na Descrição ou na aba <em>Comentários</em> — inclusive
                      de projetos externos).
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Demandas Próprias e Pontos Focais
                    </h3>
                    <p>
                      <strong>Demandas Próprias</strong> é o painel individual de tarefas rápidas
                      (disponível para Gestores, Operadores e Assistentes). Já{' '}
                      <strong>Pontos Focais</strong> centraliza os contatos-chave do projeto para
                      todos os participantes — inclusive Assistentes e Visualizadores.
                    </p>
                  </div>
                </div>

                {renderScreenGuides('estrutura-trabalho')}

                <div className="space-y-4">
                  {getManualScreenshotsBySection('estrutura-trabalho').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 04. Planejamento do Projeto (PMBOK) */}
            {visibleSectionSet.has('planejamento-pmbok') && (
              <section
                id="manual-sec-planejamento-pmbok"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    04. Planejamento do Projeto (PMBOK)
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    Roteiro estruturado com campos opcionais preenchidos pelo Gestor ou Operador
                    Responsável, pronto para exportação em relatório.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-[13px] text-[#374151] dark:text-[#CBD5E1]">
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">Escopo</h3>
                    <p className="leading-relaxed">
                      Declaração de Escopo, Entregáveis principais incluídos e Exclusões explícitas
                      para evitar desvios de escopo.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Pessoas (Stakeholders)
                    </h3>
                    <p className="leading-relaxed">
                      Cadastro de partes interessadas com Nome, Parte (ex.: Cliente, Jurídico),
                      Função e Contato.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Premissas e Restrições
                    </h3>
                    <p className="leading-relaxed">
                      Condições assumidas como verdadeiras (Premissas) e limites de prazo,
                      orçamento ou normas (Restrições).
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Plano de Comunicação
                    </h3>
                    <p className="leading-relaxed">
                      Matriz com Público, Informação/Conteúdo, Canal, Frequência e Responsável.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Gestão de Qualidade
                    </h3>
                    <p className="leading-relaxed">
                      Entregas controladas com Critério de Aceitação e Forma de
                      Verificação/Aprovação.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Riscos e Remediação
                    </h3>
                    <p className="leading-relaxed">
                      Registro de riscos classificados por nível (Baixo, Médio, Alto) com plano de
                      mitigação e responsável.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E4E6EB] dark:border-[#252C38] text-[13px] text-[#374151] dark:text-[#CBD5E1] space-y-1.5 leading-relaxed">
                  <p>
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">
                      Relatórios e Anexos do Planejamento:
                    </strong>{' '}
                    use <em>Gerar Relatório de Planejamento</em> para compilar todas as seções em
                    documento/PDF, ou <em>Anexar Relatório</em> para armazenar arquivos externos
                    (até 450 KB).
                  </p>
                  <p>
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">
                      Lembrete de Relatório Mensal:
                    </strong>{' '}
                    ao ativar o lembrete e escolher o dia do mês (1 a 31), o projeto exibe um alerta
                    destacado nos 5 dias anteriores ao prazo (e em caso de atraso) até que seja
                    confirmado em <em>Marcar relatório como enviado</em>.
                  </p>
                </div>

                {renderScreenGuides('planejamento-pmbok')}

                {getManualScreenshotsBySection('planejamento-pmbok').map((shot) => (
                  <ManualScreenshotFigure
                    key={shot.id}
                    screenshot={shot}
                    onExpand={setLightboxScreenshotId}
                  />
                ))}
              </section>
            )}

            {/* 05. Tipos de Lista e Governança de Cronograma */}
            {visibleSectionSet.has('listas-cronograma') && (
              <section
                id="manual-sec-listas-cronograma"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-5"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    05. Tipos de Lista e Governança de Cronograma
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    Cada projeto aceita múltiplas listas, classificadas em 3 tipos identificados de
                    forma discreta por um pequeno círculo colorido no ícone (mantendo destaque de cor
                    na Lista Cronograma) e com indicador enxuto de governança na própria barra do
                    cronograma.
                  </p>
                </div>

                <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px]">
                  <table className="w-full min-w-[680px] text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                        <th className="py-2.5 px-3 font-semibold">Tipo de Lista</th>
                        <th className="py-2.5 px-3 font-semibold">Versionada?</th>
                        <th className="py-2.5 px-3 font-semibold">Nos Relatórios?</th>
                        <th className="py-2.5 px-3 font-semibold">Itens Permitidos</th>
                        <th className="py-2.5 px-3 font-semibold">Recorrência?</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] text-[#374151] dark:text-[#CBD5E1]">
                      {LIST_TYPE_RULES.map((row) => (
                        <tr key={row.name}>
                          <td className="py-2.5 px-3 font-semibold text-[#111827] dark:text-[#F1F5F9] align-top">
                            <div>{row.name}</div>
                            <div className="text-[11.5px] font-normal text-[#6B7280] dark:text-[#94A3B8] mt-0.5 max-w-xs">
                              {row.whenToUse}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 align-top">{row.versioned}</td>
                          <td className="py-2.5 px-3 align-top">{row.inReports}</td>
                          <td className="py-2.5 px-3 align-top">{row.allowedTypes}</td>
                          <td className="py-2.5 px-3 align-top">{row.recurrence}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2.5 pt-1">
                  <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Ciclo de Vida do Cronograma (Listas Versionadas)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12.5px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                    <div className="p-3.5 bg-[#F8F9FB] dark:bg-[#0E1117] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] space-y-1">
                      <div className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                        1. Em planejamento
                      </div>
                      <p>
                        Rascunho inicial totalmente liberado para criar etapas, tarefas, marcos,
                        datas, pesos e bloqueios. Ao clicar em <strong>Finalizar Planejamento</strong>,
                        ativa a Versão 1 (v1).
                      </p>
                    </div>
                    <div className="p-3.5 bg-[#F8F9FB] dark:bg-[#0E1117] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] space-y-1">
                      <div className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                        2. Em vigor
                      </div>
                      <p>
                        Trava estrutura, nomes, pesos, prazos, ordem e dependências das Listas
                        Cronograma. A execução diária (status, checklist, assentamentos, timer,
                        anexos e conclusão) segue livre.
                      </p>
                    </div>
                    <div className="p-3.5 bg-[#F8F9FB] dark:bg-[#0E1117] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] space-y-1">
                      <div className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                        3. Modificando
                      </div>
                      <p>
                        Salva um retrato da versão anterior e destrava a estrutura. Para finalizar é
                        obrigatório informar a <strong>justificativa</strong> (incrementa para v2,
                        v3...). Também permite <strong>Cancelar Modificação</strong> para restaurar
                        o estado anterior.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FEF2F2]/60 dark:bg-[#450A0A]/25 border border-[#FECACA] dark:border-[#991B1B]/60 rounded-[4px] space-y-1.5 text-[12.5px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <h3 className="text-[13.5px] font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                    Exclusão de Listas
                  </h3>
                  <p>
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">Quem pode excluir:</strong>{' '}
                    <strong>Operadores</strong> vinculados ao projeto, <strong>Gestores</strong> e{' '}
                    <strong>SuperAdmin</strong>. Perfis <strong>Assistente</strong> e{' '}
                    <strong>Visualizador</strong> não possuem acesso a esta ação.
                  </p>
                  <p>
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">Onde acionar:</strong>{' '}
                    clique no ícone de lixeira ao lado do título da lista na aba{' '}
                    <em>Listas do Projeto</em>, ao passar o mouse sobre a lista na barra lateral
                    esquerda, ou pelo botão <em>Excluir Lista</em> dentro do modal de edição da lista.
                  </p>
                  <p>
                    <strong className="text-[#111827] dark:text-[#F1F5F9]">Efeito:</strong>{' '}
                    antes de remover, o sistema solicita confirmação explícita indicando quantas
                    atividades serão afetadas (com alerta adicional se for uma{' '}
                    <em>Lista Cronograma</em> em vigor). Ao confirmar, a lista e todas as suas
                    etapas, tarefas e marcos são excluídos permanentemente.
                  </p>
                </div>

                {renderScreenGuides('listas-cronograma')}

                {getManualScreenshotsBySection('listas-cronograma').map((shot) => (
                  <ManualScreenshotFigure
                    key={shot.id}
                    screenshot={shot}
                    onExpand={setLightboxScreenshotId}
                  />
                ))}
              </section>
            )}

            {/* 06. Visualizações, Hierarquia e Cálculo de Progresso */}
            {visibleSectionSet.has('visualizacoes-progresso') && (
              <section
                id="manual-sec-visualizacoes-progresso"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    06. Visualizações, Hierarquia e Cálculo de Progresso
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Lista em Árvore
                    </h3>
                    <p>
                      Exibe Etapas (com destaque visual sutil sobre Tarefas), Sub-tarefas e Marcos,
                      símbolo discreto de atenção (⚠) quando há entrave em aberto, estimativa de
                      esforço em 1 clique (<code>PP/P/M/G/GG/Manual</code>), barras de progresso
                      pastéis hierárquicas, linhas concluídas levemente esmaecidas, arrastar e
                      soltar, botão <strong>Filtros → Aplicar</strong> e{' '}
                      <strong>ações em lote</strong>.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">Kanban</h3>
                    <p>
                      Colunas por status (Pendente, Em andamento, Em revisão, Concluído e
                      Encerrado), com sinalização discreta de entrave aberto (⚠), ajuste rápido de
                      esforço em 1 clique e respeito a bloqueios e à regra do executor único.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Gantt (Linha do Tempo)
                    </h3>
                    <p>
                      Barras de duração, losangos para Marcos e setas de dependências, com controle
                      de escala para enxergar sobreposições e atrasos rapidamente.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E4E6EB] dark:border-[#252C38] space-y-2 text-[13px] text-[#374151] dark:text-[#CBD5E1]">
                  <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    Como o Progresso (%) é Calculado Automaticamente
                  </h3>
                  <ol className="space-y-1.5 list-decimal pl-5 leading-relaxed">
                    <li>
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Atividade simples:
                      </strong>{' '}
                      vale 0% enquanto aberta e 100% quando marcada como Concluída.
                    </li>
                    <li>
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Atividade com Divisão em Assentamentos:
                      </strong>{' '}
                      o progresso é a soma dos percentuais dos assentamentos concluídos (total deve
                      fechar exatamente 100%). Quando todos os assentamentos são concluídos, a
                      atividade é finalizada automaticamente (desde que não haja bloqueio de
                      dependência nem pendências no <em>Checklist obrigatório</em>).
                    </li>
                    <li>
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Atividade pai / Etapa (conclusão automática em cascata):
                      </strong>{' '}
                      calcula automaticamente a média proporcional do avanço de seus subitens e
                      conclui automaticamente a etapa ou atividade pai quando todos os subitens
                      abaixo dela forem finalizados.
                    </li>
                    <li>
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Etapas com Peso:
                      </strong>{' '}
                      cada etapa pondera o progresso geral da lista conforme o seu{' '}
                      <em>Peso da etapa</em> (padrão 1).
                    </li>
                    <li>
                      <strong className="text-[#111827] dark:text-[#F1F5F9]">
                        Atividades Encerradas:
                      </strong>{' '}
                      ficam fechadas administrativamente sem distorcer as entregas concluídas
                      ativas — e podem ser reabertas exibindo-as pelo filtro de status{' '}
                      <em>Todos</em> ou <em>Encerrado</em>.
                    </li>
                  </ol>
                </div>

                {renderScreenGuides('visualizacoes-progresso')}

                <div className="space-y-4 pt-1">
                  {getManualScreenshotsBySection('visualizacoes-progresso').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 07. Glossário Completo dos Campos de uma Atividade */}
            {visibleSectionSet.has('glossario-campos') && (
              <section
                id="manual-sec-glossario-campos"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    07. Painel de Detalhes (4 Abas Inferiores) e Glossário de Campos
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    O Painel de Detalhes organiza a atividade em 4 abas compactas por ícone na base
                    (com nome exibido ao passar o mouse): <strong>Registro</strong>,{' '}
                    <strong>Comentários</strong> (com @menções), <strong>Entraves</strong> (oculto
                    para Visualizadores) e <strong>Histórico</strong> (apenas registro cronológico).
                  </p>
                </div>

                {renderScreenGuides('glossario-campos')}

                <div className="space-y-4">
                  {getManualScreenshotsBySection('glossario-campos').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>

                <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px]">
                  <table className="w-full min-w-[660px] text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                        <th className="py-2.5 px-3 font-semibold w-[24%]">Campo</th>
                        <th className="py-2.5 px-3 font-semibold w-[40%]">O que significa</th>
                        <th className="py-2.5 px-3 font-semibold w-[36%]">
                          Quem pode editar e regras
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] text-[#374151] dark:text-[#CBD5E1]">
                      {visibleGlossaryItems.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-[#F9FAFB] dark:hover:bg-[#1C212B]/50"
                        >
                          <td className="py-3 px-3 align-top">
                            <div className="font-semibold text-[#111827] dark:text-[#F1F5F9]">
                              {item.field}
                            </div>
                            {item.context && (
                              <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">
                                {item.context}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top leading-relaxed">{item.meaning}</td>
                          <td className="py-3 px-3 align-top leading-relaxed">{item.rules}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 08. Biblioteca de Modelos e Importação via Planilha */}
            {visibleSectionSet.has('modelos-planilha') && (
              <section
                id="manual-sec-modelos-planilha"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-5"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    08. Biblioteca de Modelos e Importação via Planilha (Excel / CSV)
                  </h2>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] mt-1">
                    Padronize entregas recorrentes em modelos reutilizáveis ou importe estruturas
                    prontas a partir da Planilha Molde oficial.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Recursos da Biblioteca de Modelos
                    </h3>
                    <ul className="space-y-1 list-disc pl-4">
                      <li>
                        <strong>Criar, Editar e Duplicar Modelos:</strong> disponível para Gestores
                        e Operadores, com suporte a Etapas, Tarefas, Marcos, prioridades, prazos em
                        dias relativos (+N dias), descrições e assentamentos.
                      </li>
                      <li>
                        <strong>Salvar Lista como Modelo:</strong> transforma qualquer lista de um
                        projeto (incluindo seus assentamentos) em um novo modelo reutilizável com um
                        clique.
                      </li>
                      <li>
                        <strong>Excluir Modelo:</strong> ação restrita ao perfil Gestor.
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Onde Baixar e Importar a Planilha Molde
                    </h3>
                    <ul className="space-y-1 list-disc pl-4">
                      <li>
                        Baixe{' '}
                        <span className="font-mono text-[12px]">
                          planilha_molde_cronograma.xlsx
                        </span>{' '}
                        na página <strong>Modelos</strong> ou dentro do modal{' '}
                        <strong>Nova Lista</strong>.
                      </li>
                      <li>
                        O arquivo traz a aba <em>Cronograma_Molde</em> (com 4 exemplos prontos e a
                        coluna <code>ASSENTAMENTOS</code> separada por vírgula) e a aba{' '}
                        <em>Instrucoes</em>. Os pesos dos assentamentos são divididos igualmente
                        arredondando para fechar exatamente <strong>100%</strong>.
                      </li>
                      <li>
                        Formatos aceitos: <strong>.xlsx, .xls e .csv</strong> (inclusive{' '}
                        <strong>CSV UTF-8 separado por ponto e vírgula</strong>, máximo 5 MB e até
                        100 itens por importação), com pré-visualização e validação automática de
                        hierarquia, IDs e tipos antes de salvar.
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                    As 8 Colunas Oficiais da Planilha Molde
                  </h3>
                  <div className="overflow-x-auto border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px]">
                    <table className="w-full min-w-[660px] text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-[#F9FAFB] dark:bg-[#1C212B] border-b border-[#E4E6EB] dark:border-[#252C38] text-[#4B5563] dark:text-[#94A3B8]">
                          <th className="py-2.5 px-3 font-semibold">Coluna</th>
                          <th className="py-2.5 px-3 font-semibold">Obrigatória</th>
                          <th className="py-2.5 px-3 font-semibold">Valores Aceitos</th>
                          <th className="py-2.5 px-3 font-semibold">Exemplo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E6EB] dark:divide-[#252C38] text-[#374151] dark:text-[#CBD5E1]">
                        {SPREADSHEET_MOLDE_COLUMNS.map((col) => (
                          <tr key={col.column}>
                            <td className="py-2 px-3 font-mono font-semibold text-[#111827] dark:text-[#F1F5F9] whitespace-nowrap">
                              {col.column}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">{col.required}</td>
                            <td className="py-2 px-3 leading-relaxed">{col.acceptedValues}</td>
                            <td className="py-2 px-3 font-mono text-[11.5px] whitespace-nowrap">
                              {col.example}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {renderScreenGuides('modelos-planilha')}

                <div className="space-y-4">
                  {getManualScreenshotsBySection('modelos-planilha').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 09. Relatórios e Resumo Diário por E-mail */}
            {visibleSectionSet.has('relatorios-email') && (
              <section
                id="manual-sec-relatorios-email"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    09. Usuários, Cotas, Relatórios e Resumo Diário por E-mail
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Status Report Executivo (PDF)
                    </h3>
                    <p>
                      Consolidado executivo do projeto com saúde geral, KPIs, progresso por lista
                      (exclui <em>Ações extras</em>), entregas concluídas, atrasos, próximos marcos,
                      riscos e opção configurável para <strong>incluir ou ocultar Pendências e Entraves</strong>{' '}
                      conforme o público do documento.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Relatório Geral e Visão Geral
                    </h3>
                    <p>
                      Gráficos de evolução, distribuição por status/prioridade e carga por
                      responsável na aba Visão Geral, sempre considerando Listas Cronograma e
                      Tarefas adicionais, também com opção de incluir ou omitir{' '}
                      <em>Pendências e Entraves</em> na exportação.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                      Relatório Diário por E-mail
                    </h3>
                    <p>
                      Resumo diário configurável com horário, fuso horário e opção de incluir
                      atividades sem prazo ou concluídas recentes, além de prévia e disparo manual.
                      Gestores podem gerenciar também os envios de toda a equipe.
                    </p>
                  </div>
                </div>

                {renderScreenGuides('relatorios-email')}

                <div className="space-y-4">
                  {getManualScreenshotsBySection('relatorios-email').map((shot) => (
                    <ManualScreenshotFigure
                      key={shot.id}
                      screenshot={shot}
                      onExpand={setLightboxScreenshotId}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 10. Perguntas Frequentes */}
            {visibleSectionSet.has('perguntas-frequentes') && (
              <section
                id="manual-sec-perguntas-frequentes"
                className="scroll-mt-5 bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[4px] p-5 sm:p-6 space-y-4"
              >
                <div className="pb-3 border-b border-[#E4E6EB] dark:border-[#252C38]">
                  <h2 className="text-[17px] font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    10. Perguntas Frequentes e Boas Práticas
                  </h2>
                </div>
                <div className="divide-y divide-[#E4E6EB] dark:divide-[#252C38]">
                  {visibleFaqItems.map((faq) => (
                    <div key={faq.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                      <h3 className="text-[13.5px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                        {faq.question}
                      </h3>
                      <p className="text-[13px] text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                        {faq.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Rodapé discreto com versão no Manual */}
            <footer className="pt-2 pb-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#6B7280] dark:text-[#94A3B8] border-t border-[#E4E6EB] dark:border-[#252C38]">
              <span>MainProject — Manual do Usuário</span>
              <span className="font-mono tabular-nums">Versão do aplicativo: {APP_VERSION}</span>
            </footer>
          </div>
        </div>
      </div>

      <ManualScreenshotLightbox
        screenshots={MANUAL_SCREENSHOTS}
        activeId={lightboxScreenshotId}
        onSelectId={setLightboxScreenshotId}
        onClose={() => setLightboxScreenshotId(null)}
      />
    </div>
  );
}
