import * as XLSX from 'xlsx';
import {
  SPREADSHEET_INSTRUCTIONS_ROWS,
  SPREADSHEET_MOLDE_HEADERS,
  SPREADSHEET_TEMPLATE_SAMPLE_ROWS,
} from '../domain/spreadsheetImport';

export const SPREADSHEET_TEMPLATE_FILENAME = 'planilha_molde_cronograma.xlsx';

/**
 * Gera e inicia o download da Planilha Molde oficial (.xlsx)
 * com aba de preenchimento (Cronograma_Molde) + aba de instruções (Instrucoes).
 */
export function downloadSpreadsheetTemplateXLSX(): void {
  const wb = XLSX.utils.book_new();

  const mainSheetData: (string | number)[][] = [
    [...SPREADSHEET_MOLDE_HEADERS],
    ...SPREADSHEET_TEMPLATE_SAMPLE_ROWS.map((row) => [...row]),
  ];
  const mainSheet = XLSX.utils.aoa_to_sheet(mainSheetData);
  mainSheet['!cols'] = [
    { wch: 8 },
    { wch: 10 },
    { wch: 12 },
    { wch: 40 },
    { wch: 14 },
    { wch: 22 },
    { wch: 42 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, mainSheet, 'Cronograma_Molde');

  const instructionsSheet = XLSX.utils.aoa_to_sheet(
    SPREADSHEET_INSTRUCTIONS_ROWS.map((row) => [...row])
  );
  instructionsSheet['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 62 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, instructionsSheet, 'Instrucoes');

  XLSX.writeFile(wb, SPREADSHEET_TEMPLATE_FILENAME);
}

const MAX_SPREADSHEET_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Lê um arquivo .xlsx, .xls ou .csv enviado pelo usuário e retorna
 * as linhas da primeira aba (ou da aba "Cronograma_Molde", se existir).
 */
export async function readSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  if (file.size > MAX_SPREADSHEET_BYTES) {
    throw new Error('O arquivo excede o limite de 5 MB.');
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error('Formato não suportado. Envie um arquivo .xlsx, .xls ou .csv preenchido no molde oficial.');
  }

  let workbook: XLSX.WorkBook;
  if (isCsv) {
    const text = await file.text();
    // Detecta separador ';' comum em CSVs exportados pelo Excel em PT-BR
    const firstLine = text.split(/\r?\n/)[0] ?? '';
    const semicolonCount = (firstLine.match(/;/g) ?? []).length;
    const commaCount = (firstLine.match(/,/g) ?? []).length;
    workbook = XLSX.read(text, {
      type: 'string',
      FS: semicolonCount > commaCount ? ';' : ',',
      raw: true,
    });
  } else {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  }

  const sheetName =
    workbook.SheetNames.find((name) => name.toLowerCase().includes('molde')) ??
    workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error('Nenhuma aba encontrada na planilha.');
  }

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error('Não foi possível ler o conteúdo da planilha.');
  }

  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });
}
