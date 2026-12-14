import type {
  ItemType,
  ListType,
  Priority,
  TemplateItemBlueprint,
  WorkItem,
} from '../types/pm';
import { addDaysToIsoDate, diffDaysBetweenIsoDates } from './recurrence';
import { buildEqualWeightBreakdownItems } from './hierarchy';

export const SPREADSHEET_MOLDE_HEADERS = [
  'ID',
  'ID_PAI',
  'TIPO',
  'NOME',
  'PRIORIDADE',
  'PRAZO_DIAS_OU_DATA',
  'DESCRICAO',
  'ASSENTAMENTOS',
] as const;

export const SPREADSHEET_TEMPLATE_SAMPLE_ROWS: ReadonlyArray<ReadonlyArray<string | number>> = [
  ['1', '', 'Etapa', 'Fase 1 — Diagnóstico Inicial', 'Alta', 7, 'Levantamento de requisitos e escopo inicial.', ''],
  [
    '2',
    '1',
    'Tarefa',
    'Reunião de alinhamento com stakeholders',
    'Alta',
    3,
    'Consolidar metas, riscos e responsáveis.',
    'Confirmar pauta, Enviar convite, Registrar ata',
  ],
  [
    '3',
    '1',
    'Tarefa',
    'Validar documentação técnica',
    'Normal',
    7,
    'Revisar entregas técnicas obrigatórias.',
    'Revisar anexos, Conferir aprovações',
  ],
  ['4', '1', 'Marco', 'Aprovação do Plano Base', 'Urgente', 10, 'Validação formal da etapa 1.', ''],
];

export const SPREADSHEET_INSTRUCTIONS_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ['COLUNA', 'OBRIGATÓRIA', 'VALORES ACEITOS', 'EXEMPLO'],
  ['ID', 'Recomendada', 'Código único da linha para montar hierarquia (ex.: 1, 2, E1, T1)', '1'],
  ['ID_PAI', 'Opcional', 'ID da Etapa ou Tarefa pai. Deixe vazio para itens na raiz. Etapas ficam sempre na raiz.', '1'],
  ['TIPO', 'Sim', 'Etapa, Tarefa ou Marco (listas "Ações extras" aceitam somente Tarefa)', 'Tarefa'],
  ['NOME', 'Sim', 'Título da etapa, tarefa ou marco (até 240 caracteres)', 'Validar documentação'],
  ['PRIORIDADE', 'Opcional', 'Baixa, Normal, Alta ou Urgente (padrão: Normal)', 'Alta'],
  [
    'PRAZO_DIAS_OU_DATA',
    'Opcional',
    'Número de dias a partir de hoje (ex.: 7 ou +7) OU data (AAAA-MM-DD ou DD/MM/AAAA)',
    '7 ou 2026-12-20',
  ],
  ['DESCRICAO', 'Opcional', 'Descrição operacional detalhada da atividade', 'Revisar documentos'],
  [
    'ASSENTAMENTOS',
    'Opcional',
    'Assentamentos da atividade separados por vírgula (,) — até 50 itens. A ponderação é dividida igualmente arredondando para 100% (não aplicável a Etapas ou itens com subitens).',
    'Levantamento, Execução, Validação',
  ],
];

export interface SpreadsheetImportSummary {
  total: number;
  etapas: number;
  tarefas: number;
  marcos: number;
  breakdowns: number;
  checklists: number;
}

export interface ParsedSpreadsheetResultOk {
  ok: true;
  items: TemplateItemBlueprint[];
  explicitDueDatesByTempId: Record<string, string | null>;
  summary: SpreadsheetImportSummary;
  warnings: string[];
}

export interface ParsedSpreadsheetResultErr {
  ok: false;
  errors: string[];
}

export type ParsedSpreadsheetResult = ParsedSpreadsheetResultOk | ParsedSpreadsheetResultErr;

const MAX_SPREADSHEET_ITEMS = 100;

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/[\uFEFF\u200B-\u200D\u2060]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isBreakdownHeaderKey(normKey: string): boolean {
  return (
    normKey === 'ASSENTAMENTOS' ||
    normKey === 'ASSENTAMENTO' ||
    normKey.includes('ASSENTAMENT') ||
    normKey === 'DESDOBRAMENTOS' ||
    normKey === 'DESDOBRAMENTO' ||
    normKey === 'BREAKDOWNS' ||
    normKey === 'BREAKDOWN' ||
    normKey === 'SUBITENS' ||
    normKey === 'SUB_ITENS'
  );
}

function extractBreakdownCellFromRow(byNormKey: Record<string, unknown>): unknown {
  if (byNormKey.ASSENTAMENTOS !== undefined) return byNormKey.ASSENTAMENTOS;
  if (byNormKey.ASSENTAMENTO !== undefined) return byNormKey.ASSENTAMENTO;
  for (const [key, val] of Object.entries(byNormKey)) {
    if (isBreakdownHeaderKey(key) && String(val ?? '').trim() !== '') {
      return val;
    }
  }
  return '';
}

function countDelimiterOutsideQuotes(line: string, delim: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delim) {
      count += 1;
    }
  }
  return count;
}

function parseCsvMatrix(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/**
 * Converte conteúdo textual CSV (UTF-8 com ou sem BOM, separador ';', ',' ou '\t',
 * diretiva 'sep=;' do Excel, linhas vazias no topo e colunas extras na última coluna ASSENTAMENTOS)
 * em objetos indexados pelos cabeçalhos do molde.
 */
export function parseCsvTextToRows(rawText: string): Record<string, unknown>[] {
  const cleaned = rawText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const rawLines = cleaned.split('\n');
  let startLineIdx = 0;
  let forcedDelimiter: string | null = null;

  // Ignorar linhas iniciais vazias e detectar diretiva Excel "sep=;"
  while (startLineIdx < rawLines.length) {
    const trimmed = rawLines[startLineIdx].trim();
    if (!trimmed) {
      startLineIdx += 1;
      continue;
    }
    const sepMatch = /^sep\s*=\s*([;,\t|])$/i.exec(trimmed);
    if (sepMatch) {
      forcedDelimiter = sepMatch[1];
      startLineIdx += 1;
      continue;
    }
    break;
  }

  const effectiveText = rawLines.slice(startLineIdx).join('\n');
  if (!effectiveText.trim()) return [];

  const knownHeaderSet = new Set<string>([...SPREADSHEET_MOLDE_HEADERS, 'CHECKLIST']);

  const scoreDelimiterOnHeaders = (delim: string): number => {
    const sampleLines = rawLines
      .slice(startLineIdx)
      .filter((line) => line.trim().length > 0)
      .slice(0, 10);
    let best = 0;
    for (const line of sampleLines) {
      const parsedRow = parseCsvMatrix(line, delim)[0] ?? [];
      const matches = parsedRow
        .map((cell) => normalizeHeaderKey(cell))
        .filter((cell) => knownHeaderSet.has(cell) || isBreakdownHeaderKey(cell)).length;
      if (matches > best) best = matches;
    }
    return best;
  };

  // Escolher delimitador priorizando o que reconhece mais cabeçalhos oficiais do molde
  // (evita que muitas vírgulas dentro da coluna ASSENTAMENTOS confundam um CSV separado por ';')
  let delimiter = forcedDelimiter;
  if (!delimiter) {
    const candidates: Array<{ delim: string; headerMatches: number }> = [
      { delim: ';', headerMatches: scoreDelimiterOnHeaders(';') },
      { delim: ',', headerMatches: scoreDelimiterOnHeaders(',') },
      { delim: '\t', headerMatches: scoreDelimiterOnHeaders('\t') },
    ];
    candidates.sort((a, b) => b.headerMatches - a.headerMatches);

    if (candidates[0].headerMatches >= 2) {
      delimiter = candidates[0].delim;
    } else {
      const firstNonEmpty =
        rawLines.slice(startLineIdx).find((line) => line.trim().length > 0) ?? '';
      const semiCount = countDelimiterOutsideQuotes(firstNonEmpty, ';');
      const commaCount = countDelimiterOutsideQuotes(firstNonEmpty, ',');
      const tabCount = countDelimiterOutsideQuotes(firstNonEmpty, '\t');
      if (tabCount > semiCount && tabCount > commaCount) {
        delimiter = '\t';
      } else if (semiCount > 0 && semiCount >= commaCount) {
        delimiter = ';';
      } else {
        delimiter = ',';
      }
    }
  }

  const matrix = parseCsvMatrix(effectiveText, delimiter);
  if (matrix.length === 0) return [];

  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i += 1) {
    const normalizedCells = matrix[i].map((cell) => normalizeHeaderKey(cell));
    const matches = normalizedCells.filter(
      (cell) => knownHeaderSet.has(cell) || isBreakdownHeaderKey(cell)
    ).length;
    if (matches >= 2) {
      headerRowIdx = i;
      break;
    }
  }
  if (headerRowIdx === -1) {
    headerRowIdx = matrix.findIndex((r) => r.some((cell) => cell.trim().length > 0));
  }
  if (headerRowIdx === -1) return [];

  const rawHeaders = matrix[headerRowIdx].map((h) => h.replace(/^\uFEFF/, '').trim());
  // Remover colunas vazias sobressalentes no final do cabeçalho (ex.: "ASSENTAMENTOS;;;")
  let lastNonEmptyHeaderIdx = rawHeaders.length - 1;
  while (lastNonEmptyHeaderIdx >= 0 && !rawHeaders[lastNonEmptyHeaderIdx]) {
    lastNonEmptyHeaderIdx -= 1;
  }
  if (lastNonEmptyHeaderIdx < 0) return [];

  const headers = rawHeaders.slice(0, lastNonEmptyHeaderIdx + 1);
  const lastHeaderKey = headers[headers.length - 1];
  const lastHeaderNorm = normalizeHeaderKey(lastHeaderKey);
  const lastIsBreakdown = isBreakdownHeaderKey(lastHeaderNorm);
  const lastIsChecklist = lastHeaderNorm === 'CHECKLIST';

  const result: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    if (!cells.some((c) => c.trim().length > 0)) continue;

    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c] || `__EMPTY_${c}`;
      obj[key] = cells[c] ?? '';
    }

    // Se o usuário separou itens em ASSENTAMENTOS ou CHECKLIST usando o próprio delimitador ';'
    // sem aspas em um CSV separado por ';', recuperar as células extras que transbordaram
    if (cells.length > headers.length && (lastIsBreakdown || lastIsChecklist)) {
      const overflowParts = cells
        .slice(headers.length)
        .map((part) => part.trim())
        .filter(Boolean);
      if (overflowParts.length > 0) {
        const baseVal = String(obj[lastHeaderKey] ?? '').trim();
        const joiner = lastIsBreakdown ? ', ' : '; ';
        obj[lastHeaderKey] = [baseVal, ...overflowParts].filter(Boolean).join(joiner);
      }
    }

    result.push(obj);
  }

  return result;
}

function normalizeToken(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function parseItemTypeCell(raw: unknown): ItemType | null {
  const token = normalizeToken(String(raw ?? ''));
  if (token === 'etapa' || token === 'fase' || token === 'stage') return 'etapa';
  if (token === 'tarefa' || token === 'acao' || token === 'task' || token === 'subtarefa') return 'tarefa';
  if (token === 'marco' || token === 'milestone') return 'marco';
  return null;
}

function parsePriorityCell(raw: unknown): Priority | null {
  const token = normalizeToken(String(raw ?? ''));
  if (!token) return 'normal';
  if (token === 'baixa' || token === 'low') return 'baixa';
  if (token === 'normal' || token === 'media' || token === 'medium') return 'normal';
  if (token === 'alta' || token === 'high') return 'alta';
  if (token === 'urgente' || token === 'critica' || token === 'urgent') return 'urgente';
  return null;
}

function excelSerialToIsoDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 25000 || serial > 80000) return null;
  // Excel epoch: 1899-12-30 UTC (accounts for Excel 1900 leap year bug)
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
  const dt = new Date(utcMs);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoOrBrDate(raw: string): string | null {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const probe = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (
      probe.getUTCFullYear() === Number(y) &&
      probe.getUTCMonth() + 1 === Number(m) &&
      probe.getUTCDate() === Number(d)
    ) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }

  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    const probe = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (
      probe.getUTCFullYear() === Number(y) &&
      probe.getUTCMonth() + 1 === Number(m) &&
      probe.getUTCDate() === Number(d)
    ) {
      return `${y}-${m}-${d}`;
    }
    return null;
  }
  return null;
}

export function parseDueCell(
  raw: unknown,
  referenceDateISO: string
): { offsetDays: number | null; explicitDueDate: string | null; error?: string } {
  if (raw === null || raw === undefined) {
    return { offsetDays: null, explicitDueDate: null };
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Valores típicos de dias relativos (-365..3650) vs Excel serial dates (>= 25000)
    if (raw >= 25000 && raw <= 80000) {
      const iso = excelSerialToIsoDate(raw);
      if (iso) {
        const diff = diffDaysBetweenIsoDates(referenceDateISO, iso);
        return {
          offsetDays: diff !== null ? Math.max(0, Math.min(3650, diff)) : null,
          explicitDueDate: iso,
        };
      }
    }
    if (raw >= 0 && raw <= 3650) {
      const days = Math.round(raw);
      return { offsetDays: days, explicitDueDate: null };
    }
    return {
      offsetDays: null,
      explicitDueDate: null,
      error: `Prazo numérico inválido ("${raw}"). Use número de dias (0 a 3650) ou data.`,
    };
  }

  const str = String(raw).trim();
  if (!str) return { offsetDays: null, explicitDueDate: null };

  // Data ISO ou DD/MM/AAAA
  const parsedDate = parseIsoOrBrDate(str);
  if (parsedDate) {
    const diff = diffDaysBetweenIsoDates(referenceDateISO, parsedDate);
    return {
      offsetDays: diff !== null ? Math.max(0, Math.min(3650, diff)) : null,
      explicitDueDate: parsedDate,
    };
  }

  // Número de dias como string ("7", "+7", "7d", "+15d")
  const daysMatch = /^\+?(\d{1,4})d?$/i.exec(str);
  if (daysMatch) {
    const days = Number(daysMatch[1]);
    if (days >= 0 && days <= 3650) {
      return { offsetDays: days, explicitDueDate: null };
    }
  }

  return {
    offsetDays: null,
    explicitDueDate: null,
    error: `Prazo inválido ("${str}"). Informe dias (ex.: 7) ou data (AAAA-MM-DD ou DD/MM/AAAA).`,
  };
}

function parseChecklistCell(raw: unknown): string[] {
  const str = String(raw ?? '').trim();
  if (!str) return [];
  return str
    .split(/[;\n]+/)
    .map((part) => part.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 50);
}

function parseBreakdownCell(raw: unknown): string[] {
  const str = String(raw ?? '').trim();
  if (!str) return [];
  return str
    .split(/[,;\n|]+/)
    .map((part) => part.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 50);
}

/**
 * Valida rigorosamente se a planilha enviada segue o molde oficial
 * e converte as linhas em TemplateItemBlueprint[] + datas explícitas.
 */
export function parseSpreadsheetRowsToBlueprints(
  rows: Record<string, unknown>[],
  options: {
    mode: 'template' | 'list';
    listType?: ListType;
    referenceDateISO: string;
  }
): ParsedSpreadsheetResult {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      ok: false,
      errors: [
        'A planilha está vazia. Baixe a Planilha Molde oficial, preencha os itens na aba "Cronograma_Molde" e envie novamente.',
      ],
    };
  }

  // Coletar todas as chaves de cabeçalho presentes no arquivo
  const normalizedHeaders = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      normalizedHeaders.add(normalizeHeaderKey(key));
    }
  }

  // Verificação estrita do molde oficial: exige no mínimo TIPO e NOME + pelo menos 2 colunas canônicas do molde
  // (também aceita a coluna legada CHECKLIST e variações de cabeçalho para ASSENTAMENTOS)
  const recognizedHeaders = new Set<string>([...SPREADSHEET_MOLDE_HEADERS, 'CHECKLIST']);
  const hasBreakdownColumn = Array.from(normalizedHeaders).some((h) => isBreakdownHeaderKey(h));
  const canonicalMatches = Array.from(recognizedHeaders).filter((h) =>
    h === 'ASSENTAMENTOS' ? hasBreakdownColumn : normalizedHeaders.has(h)
  );
  const hasRequiredCore = normalizedHeaders.has('TIPO') && normalizedHeaders.has('NOME');
  if (!hasRequiredCore || canonicalMatches.length < 4) {
    return {
      ok: false,
      errors: [
        `Formato de planilha não reconhecido. Utilize exclusivamente a Planilha Molde oficial com as colunas: ${SPREADSHEET_MOLDE_HEADERS.join(', ')}.`,
      ],
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  type RawEntry = {
    rowNumber: number;
    rawId: string;
    rawParentId: string;
    itemType: ItemType;
    name: string;
    priority: Priority;
    offsetDays: number | null;
    explicitDueDate: string | null;
    description: string;
    checklistTitles: string[];
    breakdownTitles: string[];
  };

  const parsedEntries: RawEntry[] = [];
  const usedRawIds = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // linha 1 = cabeçalho
    const byNormKey: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      byNormKey[normalizeHeaderKey(k)] = v;
    }

    const name = String(byNormKey.NOME ?? '').trim();
    const rawType = String(byNormKey.TIPO ?? '').trim();
    const rawIdCell = String(byNormKey.ID ?? '').trim();
    const rawParentIdCell = String(byNormKey.ID_PAI ?? '').trim();
    const rawPrioCell = byNormKey.PRIORIDADE;
    const rawDueCell = byNormKey.PRAZO_DIAS_OU_DATA;
    const description = String(byNormKey.DESCRICAO ?? '').trim().slice(0, 4000);
    const checklistTitles = parseChecklistCell(byNormKey.CHECKLIST);
    const breakdownTitles = parseBreakdownCell(extractBreakdownCellFromRow(byNormKey));

    // Ignorar linhas completamente em branco
    const hasAnyValue =
      name ||
      rawType ||
      rawIdCell ||
      rawParentIdCell ||
      description ||
      checklistTitles.length > 0 ||
      breakdownTitles.length > 0 ||
      String(rawDueCell ?? '').trim();
    if (!hasAnyValue) return;

    if (!name) {
      errors.push(`Linha ${rowNumber}: o campo NOME é obrigatório.`);
      return;
    }

    const itemType = parseItemTypeCell(rawType);
    if (!itemType) {
      const normalizedRawType = normalizeToken(rawType);
      if (normalizedRawType.includes('assentament')) {
        errors.push(
          `Linha ${rowNumber} ("${name}"): Assentamentos não devem ser inseridos como linhas em TIPO. Preencha-os na coluna ASSENTAMENTOS da Tarefa/Marco correspondente, separados por vírgula.`
        );
      } else {
        errors.push(
          `Linha ${rowNumber} ("${name}"): TIPO inválido ("${rawType || 'vazio'}"). Use Etapa, Tarefa ou Marco.`
        );
      }
      return;
    }

    if (options.mode === 'list' && options.listType === 'acoes_extras' && itemType !== 'tarefa') {
      errors.push(
        `Linha ${rowNumber} ("${name}"): listas do tipo "Ações extras" aceitam exclusivamente itens do tipo Tarefa (encontrado: ${rawType}).`
      );
      return;
    }

    const priority = parsePriorityCell(rawPrioCell);
    if (!priority) {
      errors.push(
        `Linha ${rowNumber} ("${name}"): PRIORIDADE inválida ("${String(rawPrioCell)}"). Use Baixa, Normal, Alta ou Urgente.`
      );
      return;
    }

    const dueParsed = parseDueCell(rawDueCell, options.referenceDateISO);
    if (dueParsed.error) {
      errors.push(`Linha ${rowNumber} ("${name}"): ${dueParsed.error}`);
      return;
    }

    const effectiveRawId = rawIdCell || `row-${rowNumber}`;
    if (usedRawIds.has(effectiveRawId)) {
      errors.push(`Linha ${rowNumber} ("${name}"): ID duplicado ("${effectiveRawId}").`);
      return;
    }
    usedRawIds.add(effectiveRawId);

    parsedEntries.push({
      rowNumber,
      rawId: effectiveRawId,
      rawParentId: rawParentIdCell,
      itemType,
      name: name.slice(0, 240),
      priority,
      offsetDays: dueParsed.offsetDays,
      explicitDueDate: dueParsed.explicitDueDate,
      description,
      checklistTitles,
      breakdownTitles,
    });
  });

  if (parsedEntries.length > MAX_SPREADSHEET_ITEMS) {
    errors.push(
      `A planilha contém ${parsedEntries.length} itens. O limite máximo por importação é ${MAX_SPREADSHEET_ITEMS} itens.`
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 12) };
  }

  if (parsedEntries.length === 0) {
    return {
      ok: false,
      errors: ['Nenhum item válido encontrado na planilha. Preencha ao menos uma linha do molde.'],
    };
  }

  // Mapear rawId -> tempId estável
  const rawIdToTempId = new Map<string, string>();
  const rawIdToEntry = new Map<string, RawEntry>();
  parsedEntries.forEach((entry, idx) => {
    const tempId = `imp-${idx + 1}`;
    rawIdToTempId.set(entry.rawId, tempId);
    rawIdToEntry.set(entry.rawId, entry);
  });

  // Validar hierarquia e detectar ciclos
  const explicitDueDatesByTempId: Record<string, string | null> = {};
  const blueprints: TemplateItemBlueprint[] = [];

  for (const entry of parsedEntries) {
    const tempId = rawIdToTempId.get(entry.rawId)!;
    let parentTempId: string | null = null;

    if (entry.itemType === 'etapa') {
      if (entry.rawParentId) {
        warnings.push(
          `Linha ${entry.rowNumber} ("${entry.name}"): Etapas ficam sempre na raiz; ID_PAI "${entry.rawParentId}" foi ignorado.`
        );
      }
      parentTempId = null;
    } else if (entry.rawParentId) {
      const parentEntry = rawIdToEntry.get(entry.rawParentId);
      if (!parentEntry) {
        errors.push(
          `Linha ${entry.rowNumber} ("${entry.name}"): ID_PAI "${entry.rawParentId}" não corresponde a nenhum ID da planilha.`
        );
        continue;
      }
      if (parentEntry.itemType === 'marco') {
        errors.push(
          `Linha ${entry.rowNumber} ("${entry.name}"): um Marco ("${parentEntry.name}") não pode ser item pai.`
        );
        continue;
      }
      if (parentEntry.rawId === entry.rawId) {
        errors.push(`Linha ${entry.rowNumber} ("${entry.name}"): um item não pode ser pai de si mesmo.`);
        continue;
      }

      // Verificar ciclo
      const visited = new Set<string>([entry.rawId]);
      let cursor: RawEntry | undefined = parentEntry;
      let hasCycle = false;
      while (cursor && cursor.rawParentId) {
        if (visited.has(cursor.rawId)) {
          hasCycle = true;
          break;
        }
        visited.add(cursor.rawId);
        cursor = rawIdToEntry.get(cursor.rawParentId);
      }
      if (hasCycle || (cursor && visited.has(cursor.rawId))) {
        errors.push(`Linha ${entry.rowNumber} ("${entry.name}"): referência circular detectada em ID_PAI.`);
        continue;
      }

      parentTempId = rawIdToTempId.get(entry.rawParentId) ?? null;
    }

    let effectiveBreakdowns = entry.breakdownTitles;
    if (entry.itemType === 'etapa' && effectiveBreakdowns.length > 0) {
      warnings.push(
        `Linha ${entry.rowNumber} ("${entry.name}"): Etapas não utilizam assentamentos; a coluna ASSENTAMENTOS foi ignorada.`
      );
      effectiveBreakdowns = [];
    }

    explicitDueDatesByTempId[tempId] = entry.explicitDueDate;
    blueprints.push({
      tempId,
      parentTempId,
      itemType: entry.itemType,
      name: entry.name,
      priority: entry.priority,
      description: entry.description,
      offsetDays: entry.offsetDays,
      checklistTitles: entry.checklistTitles,
      ...(effectiveBreakdowns.length > 0 ? { breakdownTitles: effectiveBreakdowns } : {}),
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 12) };
  }

  // Assentamentos aplicam-se apenas a atividades folha (sem subitens)
  const parentTempIdsWithChildren = new Set<string>();
  for (const bp of blueprints) {
    if (bp.parentTempId) parentTempIdsWithChildren.add(bp.parentTempId);
  }
  const normalizedBlueprints: TemplateItemBlueprint[] = blueprints.map((bp): TemplateItemBlueprint => {
    if (bp.breakdownTitles && bp.breakdownTitles.length > 0 && parentTempIdsWithChildren.has(bp.tempId)) {
      warnings.push(
        `Item "${bp.name}": atividades com subitens não utilizam assentamentos; a coluna ASSENTAMENTOS foi ignorada.`
      );
      const { breakdownTitles: _ignored, ...rest } = bp;
      return rest;
    }
    return bp;
  });

  const summary: SpreadsheetImportSummary = {
    total: normalizedBlueprints.length,
    etapas: normalizedBlueprints.filter((i) => i.itemType === 'etapa').length,
    tarefas: normalizedBlueprints.filter((i) => i.itemType === 'tarefa').length,
    marcos: normalizedBlueprints.filter((i) => i.itemType === 'marco').length,
    breakdowns: normalizedBlueprints.reduce(
      (acc, i) => acc + (i.breakdownTitles?.length ?? 0),
      0
    ),
    checklists: normalizedBlueprints.reduce((acc, i) => acc + i.checklistTitles.length, 0),
  };

  if (!hasBreakdownColumn && summary.checklists > 0) {
    warnings.push(
      'Coluna legada CHECKLIST detectada: os itens foram importados como checklist. Para importar como assentamentos com ponderação automática (100%), renomeie a coluna para ASSENTAMENTOS.'
    );
  }

  return {
    ok: true,
    items: normalizedBlueprints,
    explicitDueDatesByTempId,
    summary,
    warnings,
  };
}

/**
 * Converte itens validados de uma planilha em WorkItems reais para uma nova lista.
 */
export function buildWorkItemsFromSpreadsheetImport(params: {
  items: TemplateItemBlueprint[];
  explicitDueDatesByTempId: Record<string, string | null>;
  tenantId: string;
  projectId: string;
  listId: string;
  referenceDateISO: string;
  actorId: string;
  actorName: string;
  timestamp: string;
  idPrefix: string;
}): WorkItem[] {
  const {
    items,
    explicitDueDatesByTempId,
    tenantId,
    projectId,
    listId,
    referenceDateISO,
    actorId,
    actorName,
    timestamp,
    idPrefix,
  } = params;

  const tempToRealId = new Map<string, string>();
  items.forEach((bp, idx) => {
    tempToRealId.set(bp.tempId, `${idPrefix}-${idx + 1}`);
  });

  const siblingCountByParent = new Map<string, number>();

  const parentTempIdsWithChildren = new Set<string>();
  for (const bp of items) {
    if (bp.itemType !== 'etapa' && bp.parentTempId) {
      parentTempIdsWithChildren.add(bp.parentTempId);
    }
  }

  return items.map((bp, idx) => {
    const id = tempToRealId.get(bp.tempId)!;
    const parentId =
      bp.itemType === 'etapa' || !bp.parentTempId
        ? null
        : (tempToRealId.get(bp.parentTempId) ?? null);
    const parentKey = parentId ?? '__root__';
    const order = (siblingCountByParent.get(parentKey) ?? 0) + 1;
    siblingCountByParent.set(parentKey, order);

    const explicitDue = explicitDueDatesByTempId[bp.tempId] ?? null;
    const dueDate =
      explicitDue ??
      (bp.offsetDays !== null ? addDaysToIsoDate(referenceDateISO, bp.offsetDays) : null);

    const canHaveBreakdowns =
      bp.itemType !== 'etapa' && !parentTempIdsWithChildren.has(bp.tempId);
    const breakdownItems =
      canHaveBreakdowns && bp.breakdownTitles && bp.breakdownTitles.length > 0
        ? buildEqualWeightBreakdownItems(bp.breakdownTitles, id)
        : [];
    const breakdownEnabled = breakdownItems.length > 0;

    return {
      id,
      tenantId,
      projectId,
      listId,
      parentId,
      itemType: bp.itemType,
      name: bp.name,
      weight: bp.itemType === 'etapa' ? 1 : undefined,
      startDate: null,
      dueDate,
      completedDate: null,
      assigneeId: null,
      description: bp.description,
      checklist: (bp.checklistTitles ?? []).map((title, cIdx) => ({
        id: `chk-${id}-${cIdx + 1}`,
        title,
        completed: false,
      })),
      breakdownEnabled,
      breakdownItems,
      priority: bp.priority,
      status: 'pendente',
      completed: false,
      attachments: [],
      timeLogs: [],
      blockedByIds: [],
      dependencies: [],
      history: [
        {
          id: `h-${id}-${idx + 1}`,
          timestamp,
          actorId,
          actorName,
          action: 'Importado via planilha',
          detail: `Criado automaticamente a partir da Planilha Molde.`,
        },
      ],
      order,
    };
  });
}
