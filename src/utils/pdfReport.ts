import { jsPDF } from 'jspdf';
import type { ExecutiveStatusReportData } from '../domain/executiveStatusReport';
import {
  formatEffortHours,
  type AllocationReportData,
  type TeamAllocationResult,
} from '../domain/effortAllocation';
import { formatBRDate, type OverviewReportData } from '../domain/reports';
import type { ProjectTasksExportData } from '../domain/projectTasksExport';
import type { Project, ProjectPlanning } from '../types/pm';

const PAGE_WIDTH = 210; // A4 mm
const PAGE_HEIGHT = 297;
const MARGIN_X = 14;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 16;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ');
}

export function buildOverviewReportPDFDoc(report: OverviewReportData): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(title), MARGIN_X, y);
    y += 2;
    doc.setDrawColor(228, 230, 235);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
    y += 5;
  };

  const drawTable = (
    headers: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: string[][],
    emptyText: string
  ) => {
    if (rows.length === 0) {
      ensureSpace(10);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(emptyText), MARGIN_X + 3, y + 5.2);
      y += 11;
      return;
    }

    const drawHeaderRow = () => {
      ensureSpace(10);
      doc.setFillColor(249, 250, 251);
      doc.setDrawColor(228, 230, 235);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 6.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      let x = MARGIN_X;
      for (const col of headers) {
        const text = sanitizeWinAnsi(col.label);
        if (col.align === 'right') {
          doc.text(text, x + col.width - 2.5, y + 4.4, { align: 'right' });
        } else {
          doc.text(text, x + 2.5, y + 4.4);
        }
        x += col.width;
      }
      y += 6.5;
    };

    drawHeaderRow();

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);

    for (const row of rows) {
      const wrappedCells = headers.map((col, idx) =>
        doc.splitTextToSize(sanitizeWinAnsi(row[idx] ?? ''), col.width - 5)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
      const rowHeight = Math.max(6.5, maxLines * 3.9 + 2.8);

      if (y + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
        doc.addPage();
        y = MARGIN_TOP;
        drawHeaderRow();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
      }

      doc.setDrawColor(241, 243, 245);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight, 'FD');

      let x = MARGIN_X;
      headers.forEach((col, idx) => {
        const lines = wrappedCells[idx];
        doc.setTextColor(17, 24, 39);
        if (col.align === 'right') {
          lines.forEach((line: string, lineIdx: number) => {
            doc.text(line, x + col.width - 2.5, y + 4.2 + lineIdx * 3.9, {
              align: 'right',
            });
          });
        } else {
          lines.forEach((line: string, lineIdx: number) => {
            doc.text(line, x + 2.5, y + 4.2 + lineIdx * 3.9);
          });
        }
        x += col.width;
      });
      y += rowHeight;
    }

    y += 4;
  };

  // --- CABEÇALHO DO DOCUMENTO ---
  const typeLabel =
    report.reportType === 'cliente'
      ? 'Relatório do Cliente'
      : report.reportType === 'completo'
        ? 'Relatório Completo'
        : report.reportType === 'cronograma'
          ? 'Relatório de Cronograma'
          : 'Relatório de Indicadores';

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`${report.scopeSubtitle} · ${typeLabel}`),
    MARGIN_X,
    y
  );
  doc.text(
    sanitizeWinAnsi(`Emitido por: ${report.authorName}`),
    PAGE_WIDTH - MARGIN_X,
    y,
    { align: 'right' }
  );
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(sanitizeWinAnsi(report.scopeTitle), MARGIN_X, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`Data/Hora: ${report.generatedAt}`),
    PAGE_WIDTH - MARGIN_X,
    y - 1,
    { align: 'right' }
  );
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(55, 65, 81);
  doc.text(sanitizeWinAnsi(`Período: ${report.period.label}`), MARGIN_X, y);
  y += 3.5;

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 7;

  // --- LINHA DE BASE (BASELINE DO CRONOGRAMA) ---
  {
    const { baseline } = report;
    drawSectionHeading('Linha de Base (Baseline do Cronograma)');

    ensureSpace(64);
    const gap = 3;
    const cardW = (CONTENT_WIDTH - gap * 2) / 3;
    const statusColor: [number, number, number] =
      baseline.status === 'adiantado'
        ? [21, 128, 61]
        : baseline.status === 'atrasado'
          ? [220, 38, 38]
          : [29, 78, 216];
    const signedDelta = `${baseline.deltaPercent >= 0 ? `+${baseline.deltaPercent}` : baseline.deltaPercent}%`;

    const baselineCards = [
      { title: 'Previsto até a data', value: `${baseline.plannedPercent}%`, color: [71, 85, 105] as [number, number, number] },
      { title: 'Realizado atual', value: `${baseline.actualPercent}%`, color: [37, 99, 235] as [number, number, number] },
      { title: 'Situação / Desvio', value: signedDelta, color: statusColor },
    ];

    baselineCards.forEach((card, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(cx, y, cardW, 13.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(card.title), cx + 2.5, y + 4.3);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(card.color[0], card.color[1], card.color[2]);
      doc.text(sanitizeWinAnsi(card.value), cx + 2.5, y + 10.6);
    });
    y += 16;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(statusColor[0], statusColor[1], statusColor[2]);
    doc.text(sanitizeWinAnsi(`Status da linha de base: ${baseline.statusLabel}`), MARGIN_X, y + 2);
    y += 5;

    // Caixa do gráfico vetorial
    const boxH = 42;
    doc.setDrawColor(228, 230, 235);
    doc.setFillColor(255, 255, 255);
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH, 'FD');

    const chartX = MARGIN_X + 12;
    const chartW = CONTENT_WIDTH - 17;
    const chartY = y + 5;
    const chartH = 26;
    const pts = baseline.series;

    const xFor = (idx: number) =>
      pts.length <= 1 ? chartX + chartW / 2 : chartX + (idx / (pts.length - 1)) * chartW;
    const yFor = (pct: number) =>
      chartY + chartH - (Math.max(0, Math.min(100, pct)) / 100) * chartH;

    // Grade horizontal
    for (const tick of [0, 50, 100]) {
      const ty = yFor(tick);
      doc.setDrawColor(tick === 0 ? 203 : 226, tick === 0 ? 213 : 232, tick === 0 ? 225 : 240);
      doc.setLineWidth(0.25);
      doc.line(chartX, ty, chartX + chartW, ty);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(`${tick}%`, chartX - 2, ty + 1, { align: 'right' });
    }

    // Linha tracejada: Previsto
    if (pts.length >= 2) {
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.55);
      doc.setLineDashPattern([2, 1.4], 0);
      for (let i = 0; i < pts.length - 1; i++) {
        doc.line(
          xFor(i),
          yFor(pts[i].plannedPercent),
          xFor(i + 1),
          yFor(pts[i + 1].plannedPercent)
        );
      }
      doc.setLineDashPattern([], 0);
    }

    // Linha sólida: Realizado
    const actualPts = pts
      .map((p, idx) => ({ ...p, idx }))
      .filter((p) => p.actualPercent !== null);
    if (actualPts.length >= 2) {
      doc.setDrawColor(37, 99, 235);
      doc.setLineWidth(0.75);
      for (let i = 0; i < actualPts.length - 1; i++) {
        doc.line(
          xFor(actualPts[i].idx),
          yFor(actualPts[i].actualPercent as number),
          xFor(actualPts[i + 1].idx),
          yFor(actualPts[i + 1].actualPercent as number)
        );
      }
    }

    // Marcadores e rótulos do eixo X
    pts.forEach((p, idx) => {
      const px = xFor(idx);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(100, 116, 139);
      doc.setLineWidth(0.4);
      doc.circle(px, yFor(p.plannedPercent), 0.9, 'FD');

      if (p.actualPercent !== null) {
        doc.setFillColor(37, 99, 235);
        doc.setDrawColor(255, 255, 255);
        doc.circle(px, yFor(p.actualPercent), 1.1, 'FD');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizeWinAnsi(p.label), px, chartY + chartH + 4.2, { align: 'center' });
    });

    // Legenda inferior
    const legendY = y + boxH - 2.3;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.5);
    doc.setLineDashPattern([1.6, 1.2], 0);
    doc.line(chartX, legendY - 1, chartX + 6, legendY - 1);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(7);
    doc.setTextColor(75, 85, 99);
    doc.text('Previsto (Cronograma)', chartX + 7.5, legendY);

    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.7);
    doc.line(chartX + 42, legendY - 1, chartX + 48, legendY - 1);
    doc.text('Realizado (Projeto)', chartX + 49.5, legendY);

    y += boxH + 6;
  }

  // --- RELATÓRIO DO CLIENTE (SEPARADO POR LISTA) ---
  if (report.reportType === 'cliente') {
    const { indicators } = report;
    drawSectionHeading('Indicadores Gerais');

    ensureSpace(22);
    const gap = 3;
    const cardW = (CONTENT_WIDTH - gap * 3) / 4;
    const clientKpis = [
      {
        title: 'Conclusão Geral',
        value: `${indicators.overallProgressPercent}%`,
        sub: `${indicators.totalCompletedItems}/${indicators.totalItems} concluídas`,
        color: [22, 163, 74] as [number, number, number],
      },
      {
        title: 'Esperadas no Período',
        value: `${indicators.periodPlannedCount}`,
        sub: `Aderência: ${indicators.periodAdherencePercent}%`,
        color: [17, 24, 39] as [number, number, number],
      },
      {
        title: 'Realizadas / Adiantadas',
        value: `${indicators.periodCompletedCount} / ${report.earlyItems.length}`,
        sub: 'concluídas / antecipadas',
        color: [37, 99, 235] as [number, number, number],
      },
      {
        title: 'Em Atraso no Período',
        value: `${indicators.periodDelayedCount}`,
        sub: 'com justificativa abaixo',
        color:
          indicators.periodDelayedCount > 0
            ? ([220, 38, 38] as [number, number, number])
            : ([17, 24, 39] as [number, number, number]),
      },
    ];

    clientKpis.forEach((kpi, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(255, 255, 255);
      doc.rect(cx, y, cardW, 18, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(kpi.title), cx + 2.5, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
      doc.text(sanitizeWinAnsi(kpi.value), cx + 2.5, y + 11.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(kpi.sub), cx + 2.5, y + 15.8);
    });
    y += 23;

    if (report.byListSections.length === 0) {
      ensureSpace(12);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 9, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi('Nenhuma lista encontrada neste escopo.'), MARGIN_X + 3, y + 5.8);
      y += 12;
    } else {
      for (const sec of report.byListSections) {
        ensureSpace(24);
        const headingTitle = sec.projectName
          ? `${sec.projectName} · ${sec.listName}`
          : sec.listName;

        doc.setFillColor(243, 244, 246);
        doc.setDrawColor(209, 213, 219);
        doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        doc.text(
          sanitizeWinAnsi(`Lista: ${headingTitle} (${sec.listTypeLabel})`),
          MARGIN_X + 3,
          y + 5.4
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(37, 99, 235);
        doc.text(
          sanitizeWinAnsi(
            `${sec.progressPercent}% concluída (${sec.completedTotalCount}/${sec.totalItems})`
          ),
          PAGE_WIDTH - MARGIN_X - 3,
          y + 5.4,
          { align: 'right' }
        );
        y += 11;

        const drawSubHeading = (label: string) => {
          ensureSpace(9);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(17, 24, 39);
          doc.text(sanitizeWinAnsi(label), MARGIN_X, y);
          y += 3.5;
        };

        drawSubHeading('No período eram esperadas realizar estas atividades:');
        drawTable(
          [
            { label: 'Atividade', width: CONTENT_WIDTH * 0.45 },
            { label: 'Responsável', width: CONTENT_WIDTH * 0.24 },
            { label: 'Situação', width: CONTENT_WIDTH * 0.16 },
            { label: 'Prazo', width: CONTENT_WIDTH * 0.15, align: 'right' },
          ],
          sec.plannedItems.map((row) => [
            `[${row.itemTypeLabel}] ${row.item.name}`,
            row.assigneeName,
            row.statusLabel,
            row.dueDateLabel,
          ]),
          'Nenhuma atividade esperada no período nesta lista.'
        );

        drawSubHeading('Foram realizadas estas atividades:');
        drawTable(
          [
            { label: 'Atividade Concluída', width: CONTENT_WIDTH * 0.52 },
            { label: 'Responsável', width: CONTENT_WIDTH * 0.28 },
            { label: 'Conclusão', width: CONTENT_WIDTH * 0.2, align: 'right' },
          ],
          sec.completedItems.map((row) => [
            `[${row.itemTypeLabel}] ${row.item.name}`,
            row.assigneeName,
            formatBRDate(row.completionDateISO ?? row.item.dueDate),
          ]),
          'Nenhuma atividade realizada no período nesta lista.'
        );

        drawSubHeading('Estas atividades foram adiantadas:');
        drawTable(
          [
            { label: 'Atividade Adiantada', width: CONTENT_WIDTH * 0.48 },
            { label: 'Responsável', width: CONTENT_WIDTH * 0.22 },
            { label: 'Previsto', width: CONTENT_WIDTH * 0.15, align: 'right' },
            { label: 'Concluída em', width: CONTENT_WIDTH * 0.15, align: 'right' },
          ],
          sec.earlyItems.map((row) => [
            `[${row.itemTypeLabel}] ${row.item.name}`,
            row.assigneeName,
            row.dueDateLabel,
            formatBRDate(row.completionDateISO),
          ]),
          'Nenhuma atividade adiantada nesta lista.'
        );

        drawSubHeading('Estas estão atrasadas e o porquê:');
        if (sec.delayedItems.length === 0) {
          ensureSpace(10);
          doc.setDrawColor(187, 247, 208);
          doc.setFillColor(240, 253, 244);
          doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(21, 128, 61);
          doc.text(
            sanitizeWinAnsi('Nenhuma atividade em atraso nesta lista para o período.'),
            MARGIN_X + 3,
            y + 5.2
          );
          y += 11;
        } else {
          for (const row of sec.delayedItems) {
            const titleLines = doc.splitTextToSize(
              sanitizeWinAnsi(`[${row.itemTypeLabel}] ${row.item.name}`),
              CONTENT_WIDTH - 55
            );
            const reasonLines = doc.splitTextToSize(
              sanitizeWinAnsi(`Por quê: ${row.delayReason || 'Motivo não informado.'}`),
              CONTENT_WIDTH - 6
            );
            const boxH = 4.5 + titleLines.length * 4 + 4 + reasonLines.length * 4 + 2.5;
            ensureSpace(boxH + 3);
            doc.setDrawColor(254, 202, 202);
            doc.setFillColor(254, 242, 242);
            doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8);
            doc.setTextColor(17, 24, 39);
            titleLines.forEach((line: string, idx: number) => {
              doc.text(line, MARGIN_X + 3, y + 4.6 + idx * 4);
            });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(220, 38, 38);
            doc.text(
              sanitizeWinAnsi(`Prazo: ${row.dueDateLabel} · ${row.daysOverdue} dia(s) de atraso`),
              PAGE_WIDTH - MARGIN_X - 3,
              y + 4.6,
              { align: 'right' }
            );
            const reasonY = y + 4.6 + titleLines.length * 4 + 3.5;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.setTextColor(127, 29, 29);
            reasonLines.forEach((line: string, idx: number) => {
              doc.text(line, MARGIN_X + 3, reasonY + idx * 4);
            });
            y += boxH + 2.5;
          }
          y += 2;
        }
      }
    }
  }

  // --- INDICADORES ---
  if (report.reportType === 'indicadores' || report.reportType === 'completo') {
    drawSectionHeading('Indicadores de Desempenho');
    const { indicators } = report;

    // 4 KPI cards
    ensureSpace(22);
    const gap = 3;
    const cardW = (CONTENT_WIDTH - gap * 3) / 4;
    const kpis = [
      {
        title: 'Progresso Geral',
        value: `${indicators.overallProgressPercent}%`,
        sub: `${indicators.totalCompletedItems}/${indicators.totalItems} itens concluídos`,
        color: [17, 24, 39] as [number, number, number],
      },
      {
        title: 'Previstas no Período',
        value: `${indicators.periodPlannedCount}`,
        sub: `Aderência: ${indicators.periodAdherencePercent}%`,
        color: [17, 24, 39] as [number, number, number],
      },
      {
        title: 'Realizadas no Período',
        value: `${indicators.periodCompletedCount}`,
        sub: 'concluídas no intervalo',
        color: [21, 128, 61] as [number, number, number],
      },
      {
        title: 'Em Atraso no Período',
        value: `${indicators.periodDelayedCount}`,
        sub: `${indicators.periodOnTrackPendingCount} no prazo em aberto`,
        color:
          indicators.periodDelayedCount > 0
            ? ([220, 38, 38] as [number, number, number])
            : ([17, 24, 39] as [number, number, number]),
      },
    ];

    kpis.forEach((kpi, idx) => {
      const cx = MARGIN_X + idx * (cardW + gap);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(255, 255, 255);
      doc.rect(cx, y, cardW, 18, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(kpi.title), cx + 2.5, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
      doc.text(sanitizeWinAnsi(kpi.value), cx + 2.5, y + 11.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(kpi.sub), cx + 2.5, y + 15.8);
    });
    y += 22;

    // Distribuição por Hierarquia e Status
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    ensureSpace(8);
    doc.text(sanitizeWinAnsi('Distribuição por Hierarquia e Status'), MARGIN_X, y);
    y += 2.5;

    drawTable(
      [
        { label: 'Dimensão', width: CONTENT_WIDTH * 0.5 },
        { label: 'Resumo', width: CONTENT_WIDTH * 0.5, align: 'right' },
      ],
      [
        [
          'Etapas',
          `${indicators.byType.etapa.completed}/${indicators.byType.etapa.total} concluídas`,
        ],
        [
          'Tarefas',
          `${indicators.byType.tarefa.completed}/${indicators.byType.tarefa.total} concluídas`,
        ],
        [
          'Marcos',
          `${indicators.byType.marco.completed}/${indicators.byType.marco.total} atingidos`,
        ],
        [
          'Status (Pendente / Em andamento / Revisão / Concluído)',
          `${indicators.byStatus.pendente} · ${indicators.byStatus.em_andamento} · ${indicators.byStatus.revisao} · ${indicators.byStatus.concluido}`,
        ],
      ],
      'Sem registros.'
    );

    // Andamento por Lista / Projeto
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(
      sanitizeWinAnsi(
        `Andamento por ${report.scopeKind === 'projeto' ? 'Lista' : 'Projeto'}`
      ),
      MARGIN_X,
      y
    );
    y += 2.5;

    drawTable(
      [
        { label: 'Nome', width: CONTENT_WIDTH * 0.55 },
        { label: 'Itens', width: CONTENT_WIDTH * 0.15, align: 'right' },
        { label: 'Atraso', width: CONTENT_WIDTH * 0.15, align: 'right' },
        { label: 'Progresso', width: CONTENT_WIDTH * 0.15, align: 'right' },
      ],
      indicators.byContainer.map((c) => [
        c.name,
        `${c.completed}/${c.total}`,
        `${c.delayed}`,
        `${c.percent}%`,
      ]),
      'Nenhum agrupamento disponível.'
    );

    // Carga por Responsável
    ensureSpace(8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi('Carga e Entregas por Responsável'), MARGIN_X, y);
    y += 2.5;

    drawTable(
      [
        { label: 'Responsável', width: CONTENT_WIDTH * 0.55 },
        { label: 'Total', width: CONTENT_WIDTH * 0.15, align: 'right' },
        { label: 'Concluídas', width: CONTENT_WIDTH * 0.15, align: 'right' },
        { label: 'Em atraso', width: CONTENT_WIDTH * 0.15, align: 'right' },
      ],
      indicators.byAssignee.map((a) => [
        a.name,
        `${a.total}`,
        `${a.completed}`,
        `${a.delayed}`,
      ]),
      'Nenhum responsável associado.'
    );
  }

  // --- CRONOGRAMA (separado por lista) ---
  if (report.reportType === 'cronograma' || report.reportType === 'completo') {
    drawSectionHeading(
      `Cronograma e Execução do Período (${formatBRDate(report.period.startISO)} a ${formatBRDate(report.period.endISO)})`
    );

    if (report.byListSections.length === 0) {
      ensureSpace(12);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 9, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi('Nenhuma lista encontrada neste escopo.'), MARGIN_X + 3, y + 5.8);
      y += 12;
    } else {
      for (const sec of report.byListSections) {
        ensureSpace(24);
        const headingTitle = sec.projectName
          ? `${sec.projectName} · ${sec.listName}`
          : sec.listName;

        doc.setFillColor(243, 244, 246);
        doc.setDrawColor(209, 213, 219);
        doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(17, 24, 39);
        doc.text(
          sanitizeWinAnsi(`Lista: ${headingTitle} (${sec.listTypeLabel})`),
          MARGIN_X + 3,
          y + 5.4
        );
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(37, 99, 235);
        doc.text(
          sanitizeWinAnsi(
            `${sec.progressPercent}% concluída (${sec.completedTotalCount}/${sec.totalItems})`
          ),
          PAGE_WIDTH - MARGIN_X - 3,
          y + 5.4,
          { align: 'right' }
        );
        y += 11;

        const drawScheduleSubHeading = (label: string) => {
          ensureSpace(9);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(17, 24, 39);
          doc.text(sanitizeWinAnsi(label), MARGIN_X, y);
          y += 3.5;
        };

        drawScheduleSubHeading('Conforme cronograma, as atividades previstas para o período eram:');
        drawTable(
          [
            { label: 'Atividade', width: CONTENT_WIDTH * 0.45 },
            { label: 'Responsável', width: CONTENT_WIDTH * 0.24 },
            { label: 'Situação', width: CONTENT_WIDTH * 0.16 },
            { label: 'Prazo', width: CONTENT_WIDTH * 0.15, align: 'right' },
          ],
          sec.plannedItems.map((row) => [
            `[${row.itemTypeLabel}] ${row.item.name}`,
            row.assigneeName,
            row.statusLabel,
            row.dueDateLabel,
          ]),
          'Nenhuma atividade prevista com vencimento neste período nesta lista.'
        );

        drawScheduleSubHeading('Foram realizadas estas no período:');
        drawTable(
          [
            { label: 'Atividade Concluída', width: CONTENT_WIDTH * 0.52 },
            { label: 'Responsável', width: CONTENT_WIDTH * 0.28 },
            { label: 'Conclusão', width: CONTENT_WIDTH * 0.2, align: 'right' },
          ],
          sec.completedItems.map((row) => [
            `[${row.itemTypeLabel}] ${row.item.name}`,
            row.assigneeName,
            formatBRDate(row.completionDateISO ?? row.item.dueDate),
          ]),
          'Nenhuma atividade concluída neste período nesta lista.'
        );

        if (sec.earlyItems.length > 0) {
          drawScheduleSubHeading('Atividades adiantadas no período:');
          drawTable(
            [
              { label: 'Atividade Adiantada', width: CONTENT_WIDTH * 0.48 },
              { label: 'Responsável', width: CONTENT_WIDTH * 0.22 },
              { label: 'Previsto', width: CONTENT_WIDTH * 0.15, align: 'right' },
              { label: 'Concluída em', width: CONTENT_WIDTH * 0.15, align: 'right' },
            ],
            sec.earlyItems.map((row) => [
              `[${row.itemTypeLabel}] ${row.item.name}`,
              row.assigneeName,
              row.dueDateLabel,
              formatBRDate(row.completionDateISO),
            ]),
            'Nenhuma atividade adiantada nesta lista.'
          );
        }

        drawScheduleSubHeading(
          sec.delayedItems.length > 0
            ? 'Tais atividades estão atrasadas pelos seguintes motivos:'
            : 'Situação de atrasos no período:'
        );
        if (sec.delayedItems.length === 0) {
          ensureSpace(10);
          doc.setDrawColor(187, 247, 208);
          doc.setFillColor(240, 253, 244);
          doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.2);
          doc.setTextColor(21, 128, 61);
          doc.text(
            sanitizeWinAnsi('Nenhuma atividade em atraso identificada nesta lista para o período selecionado.'),
            MARGIN_X + 3,
            y + 5.2
          );
          y += 11;
        } else {
          for (const row of sec.delayedItems) {
            const titleLines = doc.splitTextToSize(
              sanitizeWinAnsi(`[${row.itemTypeLabel}] ${row.item.name}`),
              CONTENT_WIDTH - 55
            );
            const reasonLines = doc.splitTextToSize(
              sanitizeWinAnsi(`Motivo: ${row.delayReason || 'Motivo não informado.'}`),
              CONTENT_WIDTH - 6
            );
            const boxH = 4.5 + titleLines.length * 4 + 4 + reasonLines.length * 4 + 2.5;
            ensureSpace(boxH + 3);
            doc.setDrawColor(254, 202, 202);
            doc.setFillColor(254, 242, 242);
            doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8);
            doc.setTextColor(17, 24, 39);
            titleLines.forEach((line: string, idx: number) => {
              doc.text(line, MARGIN_X + 3, y + 4.6 + idx * 4);
            });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(220, 38, 38);
            doc.text(
              sanitizeWinAnsi(`Prazo: ${row.dueDateLabel} · ${row.daysOverdue} dia(s) de atraso`),
              PAGE_WIDTH - MARGIN_X - 3,
              y + 4.6,
              { align: 'right' }
            );
            const reasonY = y + 4.6 + titleLines.length * 4 + 3.5;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.2);
            doc.setTextColor(127, 29, 29);
            reasonLines.forEach((line: string, idx: number) => {
              doc.text(line, MARGIN_X + 3, reasonY + idx * 4);
            });
            y += boxH + 2.5;
          }
          y += 2;
        }
      }
    }
  }

  // --- PENDÊNCIAS E ENTRAVES (OPCIONAL) ---
  if (report.includeImpediments) {
    drawSectionHeading(`Pendências e Entraves (${report.impediments.length})`);
    drawTable(
      [
        { label: 'Situação', width: CONTENT_WIDTH * 0.14 },
        { label: 'Entrave / Pendência', width: CONTENT_WIDTH * 0.38 },
        { label: 'Com quem ocorreu', width: CONTENT_WIDTH * 0.2 },
        { label: 'Atividade / Origem', width: CONTENT_WIDTH * 0.28 },
      ],
      report.impediments.map((imp) => [
        imp.statusLabel,
        imp.description,
        imp.partyLabel,
        `[${imp.itemTypeLabel}] ${imp.itemName} (${imp.containerName})`,
      ]),
      'Nenhuma pendência ou entrave registrado para este escopo.'
    );
  }

  // --- PONTOS DE ATENÇÃO ---
  if (report.attentionPoints?.trim()) {
    drawSectionHeading('Pontos de Atenção');
    const noteLines = doc.splitTextToSize(
      sanitizeWinAnsi(report.attentionPoints.trim()),
      CONTENT_WIDTH - 6
    );
    const boxH = Math.max(12, noteLines.length * 4.2 + 6);
    ensureSpace(boxH + 4);
    doc.setDrawColor(252, 211, 77);
    doc.setFillColor(255, 251, 235);
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(120, 53, 15);
    noteLines.forEach((line: string, idx: number) => {
      doc.text(line, MARGIN_X + 3, y + 5 + idx * 4.2);
    });
    y += boxH + 5;
  }

  // Rodapé com numeração em todas as páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi(`${report.scopeTitle} · ${typeLabel}`),
      MARGIN_X,
      PAGE_HEIGHT - 8
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 8,
      { align: 'right' }
    );
  }

  return doc;
}

export function buildOverviewReportPDFBytes(report: OverviewReportData): Uint8Array {
  const doc = buildOverviewReportPDFDoc(report);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function exportOverviewReportPDF(
  report: OverviewReportData,
  referenceDateISO: string
): void {
  const doc = buildOverviewReportPDFDoc(report);
  const slug = report.scopeTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`relatorio_${report.reportType}_${slug || 'overview'}_${referenceDateISO}.pdf`);
}

export function buildProjectTasksHierarchyPDFDoc(
  data: ProjectTasksExportData
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
      return true;
    }
    return false;
  };

  // --- CABEÇALHO DO DOCUMENTO ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`${data.teamName} · Estrutura de Tarefas e Marcos`),
    MARGIN_X,
    y
  );
  doc.text(
    sanitizeWinAnsi(`Emitido por: ${data.authorName}`),
    PAGE_WIDTH - MARGIN_X,
    y,
    { align: 'right' }
  );
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(sanitizeWinAnsi(data.project.name), MARGIN_X, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`Data: ${data.generatedAtLabel}`),
    PAGE_WIDTH - MARGIN_X,
    y - 1,
    { align: 'right' }
  );
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 81);
  doc.text(
    sanitizeWinAnsi(
      `Escopo: ${data.scopeLabel} · Listas: ${data.selectedListLabel} · Filtros: ${data.activeFilterSummary}`
    ),
    MARGIN_X,
    y
  );
  y += 4.5;

  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  doc.text(
    sanitizeWinAnsi(
      `Total exportado: ${data.totalItems} item(ns) (${data.countsByType.etapa} etapa(s) · ${data.countsByType.tarefa} tarefa(s) · ${data.countsByType.marco} marco(s))`
    ),
    MARGIN_X,
    y
  );
  y += 3.5;

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 6.5;

  const cols: { label: string; width: number; align?: 'left' | 'right' }[] = [
    { label: 'Hierarquia / Atividade', width: 90 },
    { label: 'Responsável', width: 34 },
    { label: 'Status', width: 24 },
    { label: 'Prazo', width: 20, align: 'right' },
    { label: 'Prog.', width: 14, align: 'right' },
  ];

  const drawListTableHeader = () => {
    ensureSpace(8);
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(228, 230, 235);
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, 6.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(107, 114, 128);
    let x = MARGIN_X;
    for (const col of cols) {
      const text = sanitizeWinAnsi(col.label);
      if (col.align === 'right') {
        doc.text(text, x + col.width - 2.2, y + 4.4, { align: 'right' });
      } else {
        doc.text(text, x + 2.2, y + 4.4);
      }
      x += col.width;
    }
    y += 6.5;
  };

  if (data.lists.length === 0) {
    ensureSpace(12);
    doc.setDrawColor(228, 230, 235);
    doc.setFillColor(249, 250, 251);
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, 9, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi('Nenhuma lista encontrada neste projeto.'),
      MARGIN_X + 3,
      y + 5.8
    );
  } else {
    for (const group of data.lists) {
      ensureSpace(18);

      // Cabeçalho da lista
      doc.setFillColor(243, 244, 246);
      doc.setDrawColor(209, 213, 219);
      const hasDesc = Boolean(group.list.description?.trim());
      const bannerH = hasDesc ? 10.5 : 7.5;
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, bannerH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(17, 24, 39);
      doc.text(sanitizeWinAnsi(group.list.name), MARGIN_X + 2.5, y + 5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(75, 85, 99);
      doc.text(
        sanitizeWinAnsi(
          `${group.completedItems}/${group.totalItems} concluídos · ${group.progressPercent}%`
        ),
        PAGE_WIDTH - MARGIN_X - 2.5,
        y + 5,
        { align: 'right' }
      );

      if (hasDesc) {
        doc.setFontSize(7.5);
        doc.setTextColor(107, 114, 128);
        const descLines = doc.splitTextToSize(
          sanitizeWinAnsi(group.list.description.trim()),
          CONTENT_WIDTH - 5
        );
        doc.text(descLines[0] ?? '', MARGIN_X + 2.5, y + 8.8);
      }

      y += bannerH;

      if (group.rows.length === 0) {
        ensureSpace(9);
        doc.setDrawColor(228, 230, 235);
        doc.setFillColor(255, 255, 255);
        doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(107, 114, 128);
        doc.text(
          sanitizeWinAnsi('Nenhum item visível nesta lista com os filtros atuais.'),
          MARGIN_X + 3,
          y + 5.2
        );
        y += 12;
        continue;
      }

      drawListTableHeader();

      for (const row of group.rows) {
        const indentMm = Math.min(row.depth, 6) * 4.5;
        const treeConnector = row.depth > 0 ? '|-- ' : '';
        const checkMark = row.isCompleted ? '[x]' : row.isBlocked ? '[!]' : '[ ]';
        const typeTag = `[${row.itemTypeLabel.toUpperCase()}]`;
        const primaryLabel = sanitizeWinAnsi(
          `${treeConnector}${checkMark} ${typeTag} ${row.item.name}`
        );
        const col0Width = cols[0].width;
        const textMaxWidth = Math.max(24, col0Width - 4.4 - indentMm);

        doc.setFont('helvetica', row.itemType === 'etapa' ? 'bold' : 'normal');
        doc.setFontSize(8.2);
        const titleLines = doc.splitTextToSize(primaryLabel, textMaxWidth);
        const parentLines = row.parentContextName
          ? doc.splitTextToSize(
              sanitizeWinAnsi(`Em: ${row.parentContextName}`),
              textMaxWidth
            )
          : [];

        const assigneeLines = doc.splitTextToSize(
          sanitizeWinAnsi(row.assigneeName),
          cols[1].width - 4.4
        );
        const statusLines = doc.splitTextToSize(
          sanitizeWinAnsi(row.statusLabel),
          cols[2].width - 4.4
        );

        const col0TotalLines = titleLines.length + parentLines.length;
        const maxLines = Math.max(
          1,
          col0TotalLines,
          assigneeLines.length,
          statusLines.length
        );
        const rowHeight = Math.max(6.4, maxLines * 3.8 + 2.6);

        if (y + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
          doc.addPage();
          y = MARGIN_TOP;
          drawListTableHeader();
        }

        doc.setDrawColor(235, 238, 242);
        if (row.itemType === 'etapa') {
          doc.setFillColor(248, 250, 252);
        } else if (row.itemType === 'marco') {
          doc.setFillColor(255, 251, 235);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight, 'FD');

        // Guias visuais sutis de hierarquia por nível
        if (row.depth > 0) {
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.25);
          for (let d = 1; d <= Math.min(row.depth, 6); d++) {
            const gx = MARGIN_X + 2.2 + (d - 1) * 4.5 + 1.4;
            doc.line(gx, y, gx, y + rowHeight);
          }
          doc.setLineWidth(0.35);
        }

        // Col 0: Hierarquia + Nome
        doc.setFont('helvetica', row.itemType === 'etapa' ? 'bold' : 'normal');
        doc.setFontSize(8.2);
        if (row.isCompleted) {
          doc.setTextColor(107, 114, 128);
        } else if (row.itemType === 'marco') {
          doc.setTextColor(146, 64, 14);
        } else {
          doc.setTextColor(17, 24, 39);
        }

        const col0TextX = MARGIN_X + 2.2 + indentMm;
        titleLines.forEach((line: string, idx: number) => {
          doc.text(line, col0TextX, y + 4.1 + idx * 3.8);
        });
        if (parentLines.length > 0) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.2);
          doc.setTextColor(107, 114, 128);
          parentLines.forEach((line: string, idx: number) => {
            doc.text(
              line,
              col0TextX,
              y + 4.1 + (titleLines.length + idx) * 3.8
            );
          });
        }

        // Col 1: Responsável
        let x = MARGIN_X + cols[0].width;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(55, 65, 81);
        assigneeLines.forEach((line: string, idx: number) => {
          doc.text(line, x + 2.2, y + 4.1 + idx * 3.8);
        });

        // Col 2: Status
        x += cols[1].width;
        if (row.isCompleted) {
          doc.setTextColor(21, 128, 61);
        } else if (row.isBlocked) {
          doc.setTextColor(185, 28, 28);
        } else {
          doc.setTextColor(55, 65, 81);
        }
        statusLines.forEach((line: string, idx: number) => {
          doc.text(line, x + 2.2, y + 4.1 + idx * 3.8);
        });

        // Col 3: Prazo
        x += cols[2].width;
        doc.setTextColor(55, 65, 81);
        doc.text(sanitizeWinAnsi(row.dueDateLabel), x + cols[3].width - 2.2, y + 4.1, {
          align: 'right',
        });

        // Col 4: Progresso
        x += cols[3].width;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(17, 24, 39);
        doc.text(`${row.progressPercent}%`, x + cols[4].width - 2.2, y + 4.1, {
          align: 'right',
        });

        y += rowHeight;
      }

      y += 5;
    }
  }

  // Rodapé com numeração em todas as páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi(`${data.project.name} · Tarefas e Marcos`),
      MARGIN_X,
      PAGE_HEIGHT - 8
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 8,
      { align: 'right' }
    );
  }

  return doc;
}

export function buildProjectTasksHierarchyPDFBytes(
  data: ProjectTasksExportData
): Uint8Array {
  const doc = buildProjectTasksHierarchyPDFDoc(data);
  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function exportProjectTasksHierarchyPDF(data: ProjectTasksExportData): void {
  const doc = buildProjectTasksHierarchyPDFDoc(data);
  const slug = data.project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`tarefas_${slug || 'projeto'}_${data.referenceDateISO}.pdf`);
}

export function buildPlanningReportPDFDoc(params: {
  project: Project;
  teamName: string;
  planning: ProjectPlanning;
  authorName: string;
  generatedAt: string;
}): jsPDF {
  const { project, teamName, planning, authorName, generatedAt } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(title), MARGIN_X, y);
    y += 2;
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
    y += 5;
  };

  const drawTable = (
    headers: { label: string; width: number }[],
    rows: string[][],
    emptyText: string
  ) => {
    if (rows.length === 0) {
      ensureSpace(10);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(emptyText), MARGIN_X + 3, y + 5.2);
      y += 11;
      return;
    }

    const drawHeaderRow = () => {
      ensureSpace(9);
      doc.setFillColor(243, 244, 246);
      doc.setDrawColor(209, 213, 219);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 6.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(75, 85, 99);
      let x = MARGIN_X;
      for (const col of headers) {
        doc.text(sanitizeWinAnsi(col.label), x + 2.2, y + 4.4);
        x += col.width;
      }
      y += 6.5;
    };

    drawHeaderRow();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);

    for (const row of rows) {
      const wrappedCells = headers.map((col, idx) =>
        doc.splitTextToSize(sanitizeWinAnsi(row[idx] ?? '—'), col.width - 4.4)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
      const rowH = Math.max(6.4, maxLines * 3.8 + 2.6);
      if (y + rowH > PAGE_HEIGHT - MARGIN_BOTTOM) {
        doc.addPage();
        y = MARGIN_TOP;
        drawHeaderRow();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
      }
      doc.setDrawColor(235, 238, 242);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowH, 'FD');

      let x = MARGIN_X;
      headers.forEach((col, idx) => {
        doc.setTextColor(17, 24, 39);
        wrappedCells[idx].forEach((line: string, lineIdx: number) => {
          doc.text(line, x + 2.2, y + 4.1 + lineIdx * 3.8);
        });
        x += col.width;
      });
      y += rowH;
    }
    y += 4.5;
  };

  // Cabeçalho
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(sanitizeWinAnsi(`${teamName} · Relatório Executivo de Planejamento (PMBOK)`), MARGIN_X, y);
  doc.text(sanitizeWinAnsi(`Emitido por: ${authorName}`), PAGE_WIDTH - MARGIN_X, y, { align: 'right' });
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(sanitizeWinAnsi(project.name), MARGIN_X, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(sanitizeWinAnsi(`Gerado em: ${generatedAt}`), PAGE_WIDTH - MARGIN_X, y - 1, { align: 'right' });
  y += 5;
  doc.setDrawColor(209, 213, 219);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 6.5;

  // Resumo quantitativo
  ensureSpace(20);
  const restricoes = planning.restricoes ?? [];
  const comunicacao = planning.comunicacao ?? [];
  const qualidade = planning.qualidade ?? [];
  const summaryStats = [
    { label: 'Entregáveis', value: `${planning.escopoEntregaveis.length}` },
    { label: 'Stakeholders', value: `${planning.pessoas.length}` },
    { label: 'Premissas/Restr.', value: `${planning.premissas.length + restricoes.length}` },
    { label: 'Comunicação', value: `${comunicacao.length}` },
    { label: 'Qualidade', value: `${qualidade.length}` },
    { label: 'Riscos', value: `${planning.riscos.length}` },
  ];
  const statGap = 2.4;
  const statW = (CONTENT_WIDTH - statGap * (summaryStats.length - 1)) / summaryStats.length;
  summaryStats.forEach((st, idx) => {
    const sx = MARGIN_X + idx * (statW + statGap);
    doc.setDrawColor(228, 230, 235);
    doc.setFillColor(249, 250, 251);
    doc.rect(sx, y, statW, 14, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(st.label), sx + 2, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(st.value, sx + 2, y + 10.8);
  });
  y += 19;

  // 1. Escopo
  drawSectionHeading('1. Declaração de Escopo, Entregáveis e Exclusões');
  const scopeText = planning.escopoDeclaracao.trim() || 'Declaração de escopo não preenchida.';
  const scopeLines = doc.splitTextToSize(sanitizeWinAnsi(scopeText), CONTENT_WIDTH - 6);
  const scopeBoxH = Math.max(10, scopeLines.length * 4 + 5);
  ensureSpace(scopeBoxH + 3);
  doc.setDrawColor(228, 230, 235);
  doc.setFillColor(249, 250, 251);
  doc.rect(MARGIN_X, y, CONTENT_WIDTH, scopeBoxH, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(31, 41, 55);
  scopeLines.forEach((line: string, idx: number) => {
    doc.text(line, MARGIN_X + 3, y + 4.8 + idx * 4);
  });
  y += scopeBoxH + 4;

  drawTable(
    [
      { label: 'Entregáveis Principais', width: CONTENT_WIDTH * 0.5 },
      { label: 'Exclusões do Escopo', width: CONTENT_WIDTH * 0.5 },
    ],
    Array.from(
      { length: Math.max(planning.escopoEntregaveis.length, planning.escopoExclusoes.length) },
      (_, idx) => [
        planning.escopoEntregaveis[idx]?.text || '—',
        planning.escopoExclusoes[idx]?.text || '—',
      ]
    ),
    'Nenhum entregável ou exclusão cadastrada.'
  );

  // 2. Pessoas
  drawSectionHeading('2. Partes Interessadas (Pessoas)');
  drawTable(
    [
      { label: 'Nome', width: CONTENT_WIDTH * 0.28 },
      { label: 'Parte / Organização', width: CONTENT_WIDTH * 0.24 },
      { label: 'Função', width: CONTENT_WIDTH * 0.24 },
      { label: 'Contato', width: CONTENT_WIDTH * 0.24 },
    ],
    planning.pessoas.map((p) => [p.nome || '—', p.parte || '—', p.funcao || '—', p.contato || '—']),
    'Nenhuma parte interessada cadastrada.'
  );

  // 3. Premissas e Restrições
  drawSectionHeading('3. Premissas e Restrições');
  drawTable(
    [
      { label: 'Tipo', width: CONTENT_WIDTH * 0.16 },
      { label: 'Título', width: CONTENT_WIDTH * 0.3 },
      { label: 'Descrição', width: CONTENT_WIDTH * 0.54 },
    ],
    [
      ...planning.premissas.map((p) => ['Premissa', p.titulo || '—', p.descricao || '—']),
      ...restricoes.map((r) => ['Restrição', r.titulo || '—', r.descricao || '—']),
    ],
    'Nenhuma premissa ou restrição cadastrada.'
  );

  // 4. Plano de Comunicação
  drawSectionHeading('4. Plano de Comunicação');
  drawTable(
    [
      { label: 'Público', width: CONTENT_WIDTH * 0.2 },
      { label: 'Informação / Conteúdo', width: CONTENT_WIDTH * 0.28 },
      { label: 'Canal', width: CONTENT_WIDTH * 0.17 },
      { label: 'Frequência', width: CONTENT_WIDTH * 0.15 },
      { label: 'Responsável', width: CONTENT_WIDTH * 0.2 },
    ],
    comunicacao.map((c) => [
      c.publico || '—',
      c.informacao || '—',
      c.canal || '—',
      c.frequencia || '—',
      c.responsavel || '—',
    ]),
    'Nenhum item de plano de comunicação cadastrado.'
  );

  // 5. Gestão de Qualidade
  drawSectionHeading('5. Gestão de Qualidade');
  drawTable(
    [
      { label: 'Entrega do Projeto', width: CONTENT_WIDTH * 0.3 },
      { label: 'Critério de Aceitação', width: CONTENT_WIDTH * 0.35 },
      { label: 'Forma de Assumir o Critério', width: CONTENT_WIDTH * 0.35 },
    ],
    qualidade.map((q) => [q.entrega || '—', q.criterioAceitacao || '—', q.formaAssumir || '—']),
    'Nenhum critério de qualidade cadastrado.'
  );

  // 6. Riscos e Remediação
  drawSectionHeading('6. Matriz de Riscos e Remediação');
  drawTable(
    [
      { label: 'Risco', width: CONTENT_WIDTH * 0.32 },
      { label: 'Nível', width: CONTENT_WIDTH * 0.12 },
      { label: 'Ação de Remediação', width: CONTENT_WIDTH * 0.36 },
      { label: 'Responsável', width: CONTENT_WIDTH * 0.2 },
    ],
    planning.riscos.map((r) => [
      r.risco || '—',
      r.nivel.toUpperCase(),
      r.remediacao || '—',
      r.responsavel || '—',
    ]),
    'Nenhum risco registrado.'
  );

  // Rodapé
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(`${project.name} · Planejamento PMBOK`), MARGIN_X, PAGE_HEIGHT - 8);
    doc.text(`Página ${p} de ${totalPages}`, PAGE_WIDTH - MARGIN_X, PAGE_HEIGHT - 8, { align: 'right' });
  }

  return doc;
}

export function buildPlanningReportPDFBytes(params: {
  project: Project;
  teamName: string;
  planning: ProjectPlanning;
  authorName: string;
  generatedAt: string;
}): Uint8Array {
  const doc = buildPlanningReportPDFDoc(params);
  return new Uint8Array(doc.output('arraybuffer'));
}

export function exportPlanningReportPDF(params: {
  project: Project;
  teamName: string;
  planning: ProjectPlanning;
  authorName: string;
  generatedAt: string;
}): void {
  const doc = buildPlanningReportPDFDoc(params);
  const slug = params.project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`planejamento_${slug || 'projeto'}.pdf`);
}

export function buildExecutiveStatusReportPDFDoc(
  report: ExecutiveStatusReportData
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(title), MARGIN_X, y);
    y += 2;
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
    y += 4.8;
  };

  const drawTable = (
    headers: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: string[][],
    emptyText: string
  ) => {
    if (rows.length === 0) {
      ensureSpace(10);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 8, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(emptyText), MARGIN_X + 3, y + 5.2);
      y += 10.5;
      return;
    }

    const drawHeaderRow = () => {
      ensureSpace(9);
      doc.setFillColor(243, 244, 246);
      doc.setDrawColor(209, 213, 219);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 6.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(75, 85, 99);
      let x = MARGIN_X;
      for (const col of headers) {
        const text = sanitizeWinAnsi(col.label);
        if (col.align === 'right') {
          doc.text(text, x + col.width - 2.2, y + 4.4, { align: 'right' });
        } else {
          doc.text(text, x + 2.2, y + 4.4);
        }
        x += col.width;
      }
      y += 6.5;
    };

    drawHeaderRow();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);

    for (const row of rows) {
      const wrappedCells = headers.map((col, idx) =>
        doc.splitTextToSize(sanitizeWinAnsi(row[idx] ?? '-'), col.width - 4.4)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
      const rowH = Math.max(6.4, maxLines * 3.8 + 2.6);
      if (y + rowH > PAGE_HEIGHT - MARGIN_BOTTOM) {
        doc.addPage();
        y = MARGIN_TOP;
        drawHeaderRow();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.2);
      }

      doc.setDrawColor(235, 238, 242);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowH, 'FD');

      let x = MARGIN_X;
      headers.forEach((col, idx) => {
        doc.setTextColor(17, 24, 39);
        wrappedCells[idx].forEach((line: string, lineIdx: number) => {
          if (col.align === 'right') {
            doc.text(line, x + col.width - 2.2, y + 4.1 + lineIdx * 3.8, { align: 'right' });
          } else {
            doc.text(line, x + 2.2, y + 4.1 + lineIdx * 3.8);
          }
        });
        x += col.width;
      });
      y += rowH;
    }

    y += 4.5;
  };

  // --- CABEÇALHO EXECUTIVO ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`${report.teamName} · Status Report Executivo`),
    MARGIN_X,
    y
  );
  doc.text(
    sanitizeWinAnsi(`Emitido por: ${report.authorName}`),
    PAGE_WIDTH - MARGIN_X,
    y,
    { align: 'right' }
  );
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(sanitizeWinAnsi(report.project.name), MARGIN_X, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    sanitizeWinAnsi(`Referência: ${report.referenceDateLabel} · ${report.generatedAt}`),
    PAGE_WIDTH - MARGIN_X,
    y - 1,
    { align: 'right' }
  );
  y += 4.8;

  const healthColor: [number, number, number] =
    report.health.status === 'critico'
      ? [220, 38, 38]
      : report.health.status === 'atencao'
        ? [217, 119, 6]
        : [22, 163, 74];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(healthColor[0], healthColor[1], healthColor[2]);
  doc.text(
    sanitizeWinAnsi(`Situação: ${report.health.label} · ${report.governanceLabel}`),
    MARGIN_X,
    y
  );
  y += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(75, 85, 99);
  doc.text(sanitizeWinAnsi(report.health.summary), MARGIN_X, y);
  y += 3.5;

  doc.setDrawColor(209, 213, 219);
  doc.setLineWidth(0.4);
  doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
  y += 6;

  // --- ESCOPO & RESUMO EXECUTIVO ---
  if (report.scopeDeclaration || report.executiveNotes) {
    drawSectionHeading('Resumo Executivo e Escopo');
    if (report.scopeDeclaration) {
      const scopeLines = doc.splitTextToSize(
        sanitizeWinAnsi(`Escopo: ${report.scopeDeclaration}`),
        CONTENT_WIDTH
      );
      ensureSpace(scopeLines.length * 4.2 + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(31, 41, 55);
      scopeLines.forEach((line: string, idx: number) => {
        doc.text(line, MARGIN_X, y + idx * 4.2);
      });
      y += scopeLines.length * 4.2 + 3;
    }

    if (report.executiveNotes) {
      const noteLines = doc.splitTextToSize(
        sanitizeWinAnsi(`Considerações e Próximos Passos: ${report.executiveNotes}`),
        CONTENT_WIDTH - 6
      );
      const boxH = Math.max(11, noteLines.length * 4.1 + 5.5);
      ensureSpace(boxH + 4);
      doc.setDrawColor(209, 213, 219);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, boxH, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(17, 24, 39);
      noteLines.forEach((line: string, idx: number) => {
        doc.text(line, MARGIN_X + 3, y + 4.8 + idx * 4.1);
      });
      y += boxH + 4.5;
    }
  }

  // --- INDICADORES CHAVE (4 CARDS) ---
  drawSectionHeading('Indicadores Consolidados');
  ensureSpace(22);
  const gap = 3;
  const cardW = (CONTENT_WIDTH - gap * 3) / 4;
  const kpis = [
    {
      title: 'Progresso Geral',
      value: `${report.kpis.overallProgressPercent}%`,
      sub: `${report.kpis.totalCompletedItems}/${report.kpis.totalItems} concluídos`,
      color: [22, 163, 74] as [number, number, number],
    },
    {
      title: 'Marcos Atingidos',
      value: `${report.kpis.marcosCompleted}/${report.kpis.marcosTotal}`,
      sub: `${report.kpis.etapasCompleted}/${report.kpis.etapasTotal} etapas`,
      color: [37, 99, 235] as [number, number, number],
    },
    {
      title: 'Prazos Críticos',
      value: `${report.kpis.overdueCount}`,
      sub: `atraso · ${report.kpis.due15dCount} em 15d`,
      color:
        report.kpis.overdueCount > 0
          ? ([220, 38, 38] as [number, number, number])
          : ([17, 24, 39] as [number, number, number]),
    },
    {
      title: 'Horas Apontadas',
      value: report.kpis.totalLoggedLabel,
      sub: `${report.kpis.activeRisksCount} risco(s) mapeado(s)`,
      color: [17, 24, 39] as [number, number, number],
    },
  ];

  kpis.forEach((kpi, idx) => {
    const cx = MARGIN_X + idx * (cardW + gap);
    doc.setDrawColor(228, 230, 235);
    doc.setFillColor(255, 255, 255);
    doc.rect(cx, y, cardW, 18, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(kpi.title), cx + 2.5, y + 4.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(sanitizeWinAnsi(kpi.value), cx + 2.5, y + 11.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(kpi.sub), cx + 2.5, y + 15.8);
  });
  y += 23;

  // --- ANDAMENTO POR LISTA ---
  drawSectionHeading('Andamento por Lista / Cronograma');
  drawTable(
    [
      { label: 'Lista', width: CONTENT_WIDTH * 0.42 },
      { label: 'Tipo', width: CONTENT_WIDTH * 0.18 },
      { label: 'Concluídos', width: CONTENT_WIDTH * 0.14, align: 'right' },
      { label: 'Em Atraso', width: CONTENT_WIDTH * 0.12, align: 'right' },
      { label: 'Avanço', width: CONTENT_WIDTH * 0.14, align: 'right' },
    ],
    report.listsSummary.map((l) => [
      l.name,
      l.listTypeLabel,
      `${l.completedItems}/${l.totalItems}`,
      `${l.delayedItems}`,
      `${l.progressPercent}%`,
    ]),
    'Nenhuma lista incluída em relatórios neste projeto.'
  );

  // --- MARCOS DO PROJETO ---
  drawSectionHeading('Marcos do Projeto');
  drawTable(
    [
      { label: 'Marco', width: CONTENT_WIDTH * 0.42 },
      { label: 'Lista', width: CONTENT_WIDTH * 0.22 },
      { label: 'Responsável', width: CONTENT_WIDTH * 0.18 },
      { label: 'Prazo', width: CONTENT_WIDTH * 0.1, align: 'right' },
      { label: 'Situação', width: CONTENT_WIDTH * 0.08, align: 'right' },
    ],
    report.milestones.map((m) => [
      m.name,
      m.listName,
      m.assigneeName,
      m.dueDateLabel,
      m.statusLabel,
    ]),
    'Nenhum marco cadastrado neste projeto.'
  );

  // --- ITENS CRÍTICOS E PRÓXIMOS VENCIMENTOS ---
  drawSectionHeading('Pendências em Atraso e Próximos Vencimentos (15 dias)');
  drawTable(
    [
      { label: 'Item', width: CONTENT_WIDTH * 0.42 },
      { label: 'Responsável', width: CONTENT_WIDTH * 0.22 },
      { label: 'Prioridade', width: CONTENT_WIDTH * 0.12 },
      { label: 'Prazo', width: CONTENT_WIDTH * 0.12, align: 'right' },
      { label: 'Situação', width: CONTENT_WIDTH * 0.12, align: 'right' },
    ],
    report.attentionItems.map((it) => [
      `[${it.itemTypeLabel}] ${it.name}`,
      it.assigneeName,
      it.priorityLabel,
      it.dueDateLabel,
      it.isOverdue ? `+${it.daysDelta}d atraso` : `Em ${it.daysDelta}d`,
    ]),
    'Nenhuma pendência vencida ou a vencer nos próximos 15 dias.'
  );

  // --- RISCOS DO PLANEJAMENTO ---
  drawSectionHeading('Riscos Ativos e Planos de Mitigação');
  drawTable(
    [
      { label: 'Risco', width: CONTENT_WIDTH * 0.34 },
      { label: 'Nível', width: CONTENT_WIDTH * 0.1 },
      { label: 'Plano de Remediação', width: CONTENT_WIDTH * 0.38 },
      { label: 'Responsável', width: CONTENT_WIDTH * 0.18 },
    ],
    report.risks.map((r) => [
      r.risco,
      r.nivel === 'alto' ? 'Alto' : r.nivel === 'medio' ? 'Médio' : 'Baixo',
      r.remediacao || '-',
      r.responsavel || '-',
    ]),
    'Nenhum risco registrado no planejamento do projeto.'
  );

  // --- HORAS REGISTRADAS ---
  drawSectionHeading('Horas Registradas por Colaborador');
  drawTable(
    [
      { label: 'Colaborador', width: CONTENT_WIDTH * 0.56 },
      { label: 'Sessões', width: CONTENT_WIDTH * 0.2, align: 'right' },
      { label: 'Tempo Total', width: CONTENT_WIDTH * 0.24, align: 'right' },
    ],
    report.timeByCollaborator.map((entry) => [
      entry.userName,
      `${entry.sessionCount}`,
      entry.formattedDuration,
    ]),
    'Nenhum apontamento de horas registrado neste projeto.'
  );

  // --- PENDÊNCIAS E ENTRAVES (OPCIONAL) ---
  if (report.includeImpediments) {
    drawSectionHeading(`Pendências e Entraves (${report.impediments.length})`);
    drawTable(
      [
        { label: 'Situação', width: CONTENT_WIDTH * 0.14 },
        { label: 'Entrave / Pendência', width: CONTENT_WIDTH * 0.38 },
        { label: 'Com quem ocorreu', width: CONTENT_WIDTH * 0.2 },
        { label: 'Atividade / Lista', width: CONTENT_WIDTH * 0.28 },
      ],
      report.impediments.map((imp) => [
        imp.statusLabel,
        imp.description,
        imp.partyLabel,
        `[${imp.itemTypeLabel}] ${imp.itemName} (${imp.listName})`,
      ]),
      'Nenhuma pendência ou entrave registrado neste projeto.'
    );
  }

  // Rodapé com numeração em todas as páginas
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi(`${report.project.name} · Status Report Executivo`),
      MARGIN_X,
      PAGE_HEIGHT - 8
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 8,
      { align: 'right' }
    );
  }

  return doc;
}

export function buildExecutiveStatusReportPDFBytes(
  report: ExecutiveStatusReportData
): Uint8Array {
  const doc = buildExecutiveStatusReportPDFDoc(report);
  return new Uint8Array(doc.output('arraybuffer'));
}

export function exportExecutiveStatusReportPDF(
  report: ExecutiveStatusReportData
): void {
  const doc = buildExecutiveStatusReportPDFDoc(report);
  const slug = report.project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`status_report_${slug || 'projeto'}_${report.referenceDateISO}.pdf`);
}

// ---------------------------------------------------------------------------
// Relatório de Alocação, Superlotação e Previsão Mensal de Colaboradores
// ---------------------------------------------------------------------------

export function buildAllocationReportPDFDoc(report: AllocationReportData): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = MARGIN_TOP;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_HEIGHT - MARGIN_BOTTOM) {
      doc.addPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(subtitle ? 15 : 11);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(title), MARGIN_X, y);
    if (subtitle) {
      y += 4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(subtitle), MARGIN_X, y);
    }
    y += 2;
    doc.setDrawColor(228, 230, 235);
    doc.setLineWidth(0.35);
    doc.line(MARGIN_X, y, PAGE_WIDTH - MARGIN_X, y);
    y += 4.5;
  };

  const drawMiniAllocationChart = (
    x: number,
    topY: number,
    width: number,
    height: number,
    title: string,
    series: TeamAllocationResult
  ) => {
    // Card border
    doc.setDrawColor(218, 222, 228);
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(0.25);
    doc.rect(x, topY, width, height, 'FD');

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(title), x + 2, topY + 4.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi(
        `${formatEffortHours(series.totalRemainingHoursInHorizon)} / ${formatEffortHours(series.totalCapacityHoursInHorizon)}`
      ),
      x + width - 2,
      topY + 4.2,
      { align: 'right' }
    );

    const padL = 7.5;
    const padR = 2;
    const padT = 7;
    const padB = 6.5;
    const plotX = x + padL;
    const plotY = topY + padT;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const baseY = plotY + plotH;

    const maxY = Math.max(series.maxYHours, 8);
    const yOf = (val: number) => {
      const clamped = Math.max(0, Math.min(val, maxY));
      return baseY - (clamped / maxY) * plotH;
    };

    // Light Y gridlines (0, 50%, 100%)
    doc.setDrawColor(238, 240, 243);
    doc.setLineWidth(0.18);
    for (const frac of [0, 0.5, 1]) {
      const val = maxY * frac;
      const gy = yOf(val);
      doc.line(plotX, gy, plotX + plotW, gy);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.4);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(formatEffortHours(val)), plotX - 1, gy + 1.2, { align: 'right' });
    }

    const buckets = series.buckets;
    const count = Math.max(1, buckets.length);
    const slotW = plotW / count;
    const barW = Math.max(1.8, Math.min(5.5, slotW * 0.58));

    // Faixa ideal shaded band per bucket (handles variable businessDaysCount in monthly view)
    for (let i = 0; i < buckets.length; i += 1) {
      const b = buckets[i];
      if (b.idealMaxHours > b.idealMinHours) {
        const bx = plotX + i * slotW;
        const bandTop = yOf(b.idealMaxHours);
        const bandBottom = yOf(b.idealMinHours);
        doc.setFillColor(220, 252, 231);
        doc.rect(bx + 0.3, bandTop, Math.max(0.5, slotW - 0.6), Math.max(0.4, bandBottom - bandTop), 'F');
        doc.setDrawColor(22, 163, 74);
        doc.setLineWidth(0.2);
        doc.line(bx + 0.3, bandTop, bx + slotW - 0.3, bandTop);
      }
      if (b.capacityHours > 0) {
        const bx = plotX + i * slotW;
        const capY = yOf(b.capacityHours);
        doc.setDrawColor(156, 163, 175);
        doc.setLineWidth(0.18);
        doc.line(bx + 0.4, capY, bx + slotW - 0.4, capY);
      }
    }

    // Bars & X labels
    const linePts: { cx: number; cy: number }[] = [];
    const labelStep = buckets.length > 8 ? 2 : 1;
    for (let i = 0; i < buckets.length; i += 1) {
      const b = buckets[i];
      const cx = plotX + i * slotW + slotW / 2;
      const topBarY = yOf(b.allocatedHours);
      const barH = Math.max(b.allocatedHours > 0 ? 0.8 : 0.25, baseY - topBarY);
      linePts.push({ cx, cy: topBarY });

      if (b.allocatedHours <= 0) {
        doc.setFillColor(209, 213, 219);
      } else if (b.zone === 'overloaded') {
        doc.setFillColor(220, 38, 38);
      } else if (b.zone === 'ideal') {
        doc.setFillColor(22, 163, 74);
      } else {
        doc.setFillColor(96, 165, 250);
      }
      doc.rect(cx - barW / 2, baseY - barH, barW, barH, 'F');

      if (i % labelStep === 0 || i === buckets.length - 1) {
        const shortLabel =
          series.granularity === 'week'
            ? b.label.split('–')[0] ?? b.label
            : b.label;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5);
        doc.setTextColor(75, 85, 99);
        doc.text(sanitizeWinAnsi(shortLabel), cx, baseY + 3.2, { align: 'center' });
      }
    }

    // Trend polyline
    if (linePts.length > 1) {
      doc.setDrawColor(24, 25, 28);
      doc.setLineWidth(0.3);
      for (let i = 0; i < linePts.length - 1; i += 1) {
        doc.line(linePts[i].cx, linePts[i].cy, linePts[i + 1].cx, linePts[i + 1].cy);
      }
    }

    // X baseline
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.25);
    doc.line(plotX, baseY, plotX + plotW, baseY);
  };

  const drawSimpleTable = (
    headers: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: string[][],
    emptyText: string,
    cellColorFn?: (rowIdx: number, colIdx: number) => [number, number, number] | null
  ) => {
    if (rows.length === 0) {
      ensureSpace(9);
      doc.setDrawColor(228, 230, 235);
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 7.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(sanitizeWinAnsi(emptyText), MARGIN_X + 2.5, y + 4.8);
      y += 10;
      return;
    }

    const drawHeader = () => {
      ensureSpace(9);
      doc.setFillColor(243, 244, 246);
      doc.setDrawColor(228, 230, 235);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, 6, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(75, 85, 99);
      let x = MARGIN_X;
      for (const col of headers) {
        const text = sanitizeWinAnsi(col.label);
        if (col.align === 'right') {
          doc.text(text, x + col.width - 2, y + 4.1, { align: 'right' });
        } else {
          doc.text(text, x + 2, y + 4.1);
        }
        x += col.width;
      }
      y += 6;
    };

    drawHeader();

    for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
      const row = rows[rIdx];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const wrappedCells = headers.map((col, idx) =>
        doc.splitTextToSize(sanitizeWinAnsi(row[idx] ?? ''), col.width - 4)
      );
      const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
      const rowHeight = Math.max(5.8, maxLines * 3.4 + 2.4);

      if (y + rowHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
        doc.addPage();
        y = MARGIN_TOP;
        drawHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
      }

      doc.setDrawColor(241, 243, 245);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN_X, y, CONTENT_WIDTH, rowHeight, 'FD');

      let x = MARGIN_X;
      headers.forEach((col, cIdx) => {
        const lines = wrappedCells[cIdx];
        const customColor = cellColorFn ? cellColorFn(rIdx, cIdx) : null;
        if (customColor) {
          doc.setTextColor(customColor[0], customColor[1], customColor[2]);
          doc.setFont('helvetica', 'bold');
        } else {
          doc.setTextColor(17, 24, 39);
          doc.setFont('helvetica', 'normal');
        }
        if (col.align === 'right') {
          lines.forEach((line: string, lineIdx: number) => {
            doc.text(line, x + col.width - 2, y + 3.8 + lineIdx * 3.4, { align: 'right' });
          });
        } else {
          lines.forEach((line: string, lineIdx: number) => {
            doc.text(line, x + 2, y + 3.8 + lineIdx * 3.4);
          });
        }
        x += col.width;
      });

      y += rowHeight;
    }

    y += 4;
  };

  // Cabeçalho do Relatório
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(37, 99, 235);
  doc.text(sanitizeWinAnsi('RELATORIO DE ALOCACAO E PREVISAO DE CAPACIDADE'), MARGIN_X, y);
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(17, 24, 39);
  const titleLines = doc.splitTextToSize(sanitizeWinAnsi(report.scopeTitle), CONTENT_WIDTH);
  doc.text(titleLines, MARGIN_X, y);
  y += titleLines.length * 6 + 1;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(75, 85, 99);
  doc.text(
    sanitizeWinAnsi(
      `Data-base: ${formatBRDate(report.referenceDateISO)} · Gerado em: ${report.generatedAt} · Por: ${report.authorName}`
    ),
    MARGIN_X,
    y
  );
  y += 4;
  doc.text(
    sanitizeWinAnsi(
      `Parâmetros: PP=${formatEffortHours(report.config.PP)}, P=${formatEffortHours(report.config.P)}, M=${formatEffortHours(report.config.M)}, G=${formatEffortHours(report.config.G)}, GG=${formatEffortHours(report.config.GG)} · Faixa ideal ${formatEffortHours(report.config.idealMinHours)}-${formatEffortHours(report.config.idealMaxHours)}/dia · Jornada ${formatEffortHours(report.config.dailyWorkHours)}/dia`
    ),
    MARGIN_X,
    y
  );
  y += 5;

  // 4 KPI Cards
  const kpiGap = 3;
  const kpiW = (CONTENT_WIDTH - kpiGap * 3) / 4;
  const kpiH = 16;
  const kpis = [
    {
      label: 'Colaboradores ativos',
      value: String(report.currentActiveCollaborators),
      sub: `${report.scopeTeams.length} equipe(s)`,
    },
    {
      label: 'Mín. pico (Faixa ideal)',
      value: String(report.peakMinCollaboratorsIdeal),
      sub: report.peakMonthLabel ? `Pico em ${report.peakMonthLabel}` : 'Sem demanda futura',
    },
    {
      label: 'Mín. pico (Cap. 100%)',
      value: String(report.peakMinCollaboratorsMaxCapacity),
      sub: `Jornada ${formatEffortHours(report.config.dailyWorkHours)}/dia`,
    },
    {
      label: 'Horas restantes abertas',
      value: formatEffortHours(report.totalRemainingHoursAllOpen),
      sub: `${report.totalMissingEffortItems} sem estimativa`,
    },
  ];
  kpis.forEach((k, idx) => {
    const kx = MARGIN_X + idx * (kpiW + kpiGap);
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(228, 230, 235);
    doc.rect(kx, y, kpiW, kpiH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(k.label), kx + 2.5, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(k.value), kx + 2.5, y + 10.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(107, 114, 128);
    doc.text(sanitizeWinAnsi(k.sub), kx + 2.5, y + 14.2);
  });
  y += kpiH + 6;

  // Seção 1: Previsão mensal de quantidade mínima de colaboradores necessários
  drawSectionHeading(
    '1. Previsão Mensal — Mínimo de Colaboradores Necessários',
    `Baseado nas horas úteis estimadas restantes: Faixa ideal (${formatEffortHours(report.config.idealMaxHours)}/dia) vs. Capacidade máxima (${formatEffortHours(report.config.dailyWorkHours)}/dia).`
  );

  const forecastHeaders: { label: string; width: number; align?: 'left' | 'right' }[] = [
    { label: 'Mês', width: 22 },
    { label: 'Dias úteis', width: 18, align: 'right' },
    { label: 'Demanda', width: 24, align: 'right' },
    { label: 'Cap. Ideal/col.', width: 26, align: 'right' },
    { label: 'Mín. (Ideal)', width: 24, align: 'right' },
    { label: 'Mín. (Máx.)', width: 24, align: 'right' },
    { label: 'Atual', width: 18, align: 'right' },
    { label: 'Saldo (Ideal)', width: 26, align: 'right' },
  ];

  const forecastRows = report.monthlyForecast.map((r) => [
    r.fullLabel,
    String(r.businessDaysCount),
    formatEffortHours(r.demandedHours),
    formatEffortHours(r.idealCapacityPerCollaborator),
    String(r.minCollaboratorsIdeal),
    String(r.minCollaboratorsMaxCapacity),
    String(r.currentActiveCollaborators),
    r.balanceVsIdeal < 0 ? `${r.balanceVsIdeal}` : `+${r.balanceVsIdeal}`,
  ]);

  drawSimpleTable(
    forecastHeaders,
    forecastRows,
    'Nenhum mês no horizonte de previsão.',
    (rowIdx, colIdx) => {
      if (colIdx !== 7) return null;
      const bal = report.monthlyForecast[rowIdx]?.balanceVsIdeal ?? 0;
      return bal < 0 ? [220, 38, 38] : [21, 128, 61];
    }
  );

  // Seção 2: Detalhamento por Colaborador (3 Gráficos + Atividades)
  drawSectionHeading(
    `2. Alocação e Atividades por Colaborador (${report.collaborators.length})`,
    'Gráficos Diário, Semanal e Mensal com Faixa ideal (verde) e superlotação (vermelho), seguido das atividades em aberto.'
  );

  const showTeamCol = report.scopeTeams.length > 1;
  const activityHeaders: { label: string; width: number; align?: 'left' | 'right' }[] = showTeamCol
    ? [
        { label: 'Atividade', width: 64 },
        { label: 'Projeto / Equipe', width: 42 },
        { label: 'Prazo', width: 20, align: 'right' },
        { label: 'Estimativa', width: 22, align: 'right' },
        { label: 'Reg.', width: 16, align: 'right' },
        { label: 'Rest.', width: 18, align: 'right' },
      ]
    : [
        { label: 'Atividade', width: 72 },
        { label: 'Projeto', width: 34 },
        { label: 'Prazo', width: 20, align: 'right' },
        { label: 'Estimativa', width: 22, align: 'right' },
        { label: 'Reg.', width: 16, align: 'right' },
        { label: 'Rest.', width: 18, align: 'right' },
      ];

  for (const colab of report.collaborators) {
    // Keep collaborator header + 3 mini-charts together on the same page
    ensureSpace(58);

    // Collaborator banner
    doc.setFillColor(243, 244, 246);
    doc.setDrawColor(209, 213, 219);
    doc.rect(MARGIN_X, y, CONTENT_WIDTH, 11, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(sanitizeWinAnsi(colab.user.name), MARGIN_X + 3, y + 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(75, 85, 99);
    const metaLine = `${colab.user.title ? `${colab.user.title} · ` : ''}${colab.totalOpenActivities} atividade(s) em aberto · Estimado: ${formatEffortHours(colab.totalEstimatedHours)} · Registrado: ${formatEffortHours(colab.totalLoggedHours)} · Restante: ${formatEffortHours(colab.totalRemainingHours)}`;
    doc.text(sanitizeWinAnsi(metaLine), MARGIN_X + 3, y + 9);
    y += 13;

    // 3 charts side by side: Diário, Semanal, Mensal
    const chartGap = 2.5;
    const chartW = (CONTENT_WIDTH - chartGap * 2) / 3;
    const chartH = 38;
    drawMiniAllocationChart(MARGIN_X, y, chartW, chartH, 'Diário (10d úteis)', colab.dailySeries);
    drawMiniAllocationChart(
      MARGIN_X + chartW + chartGap,
      y,
      chartW,
      chartH,
      'Semanal (8 sem.)',
      colab.weeklySeries
    );
    drawMiniAllocationChart(
      MARGIN_X + (chartW + chartGap) * 2,
      y,
      chartW,
      chartH,
      `Mensal (${colab.monthlySeries.buckets.length}m)`,
      colab.monthlySeries
    );
    y += chartH + 3;

    // Collaborator's open activities table
    const actRows = colab.activities.map((a) => [
      a.name,
      showTeamCol ? `${a.projectName} (${a.teamName})` : a.projectName,
      a.dueDate ? formatBRDate(a.dueDate) : 'Sem prazo',
      a.effortLabel,
      formatEffortHours(a.loggedHours),
      formatEffortHours(a.remainingHours),
    ]);
    drawSimpleTable(
      activityHeaders,
      actRows,
      'Nenhuma atividade em aberto atribuída a este colaborador.',
      (rIdx, cIdx) => {
        if (cIdx === 2 && colab.activities[rIdx]?.isOverdue) {
          return [220, 38, 38];
        }
        return null;
      }
    );
  }

  // Atividades sem responsável, se houver
  if (report.unassignedActivities.length > 0) {
    drawSectionHeading(
      `3. Atividades em Aberto Sem Responsável (${report.unassignedActivities.length})`,
      'Consideradas na previsão mensal de equipe, mas ainda não atribuídas individualmente.'
    );
    const unRows = report.unassignedActivities.map((a) => [
      a.name,
      showTeamCol ? `${a.projectName} (${a.teamName})` : a.projectName,
      a.dueDate ? formatBRDate(a.dueDate) : 'Sem prazo',
      a.effortLabel,
      formatEffortHours(a.loggedHours),
      formatEffortHours(a.remainingHours),
    ]);
    drawSimpleTable(activityHeaders, unRows, 'Nenhuma atividade sem responsável.');
  }

  // Rodapé paginado
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      sanitizeWinAnsi(`${report.scopeTitle} · Relatório de Alocação e Capacidade`),
      MARGIN_X,
      PAGE_HEIGHT - 8
    );
    doc.text(
      `Página ${p} de ${totalPages}`,
      PAGE_WIDTH - MARGIN_X,
      PAGE_HEIGHT - 8,
      { align: 'right' }
    );
  }

  return doc;
}

export function exportAllocationReportPDF(report: AllocationReportData): void {
  const doc = buildAllocationReportPDFDoc(report);
  const slug = report.scopeTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`relatorio_alocacao_${slug || 'equipe'}_${report.referenceDateISO}.pdf`);
}



