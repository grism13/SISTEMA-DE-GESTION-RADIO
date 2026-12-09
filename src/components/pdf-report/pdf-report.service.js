import {
  getState,
  selectProgramasEnriquecidos,
  selectTalentosEnriquecidos,
  selectHorariosConChoques,
} from '../../core/state.js';
import {
  DIAS_SEMANA,
  ESTATUS_PROGRAMA,
  escapeHtml,
  formatDateShort,
  timeToMinutes,
} from '../../core/formatters.js';
import { showToast } from '../toast/toast.view.js';

const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const AUTOTABLE_CDN = 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js';

let pdfLibsPromise = null;

function loadExternalScript(src, timeoutMs = 6500) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pdf-src="${src}"]`);
    if (existing && existing.dataset.loaded === 'true') {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.pdfSrc = src;

    const timer = setTimeout(() => {
      script.remove();
      reject(new Error(`Timeout cargando ${src}`));
    }, timeoutMs);

    script.onload = () => {
      clearTimeout(timer);
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error(`Error cargando ${src}`));
    };
    document.head.appendChild(script);
  });
}

async function loadJsPdfLibraries() {
  if (window.jspdf?.jsPDF && window.jspdf.jsPDF.API?.autoTable) {
    return window.jspdf.jsPDF;
  }
  if (!pdfLibsPromise) {
    pdfLibsPromise = (async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('Sin conexión a internet');
      }
      await loadExternalScript(JSPDF_CDN);
      await loadExternalScript(AUTOTABLE_CDN);
      if (!window.jspdf?.jsPDF) {
        throw new Error('jsPDF no disponible');
      }
      return window.jspdf.jsPDF;
    })().catch((err) => {
      pdfLibsPromise = null;
      throw err;
    });
  }
  return pdfLibsPromise;
}

function getWeeklyCutoffInfo() {
  const now = new Date();
  const isoDate = now.toISOString().slice(0, 10);
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  return {
    isoDate,
    cutoffLabel: formatDateShort(isoDate),
    weekRangeLabel: `${formatDateShort(monday.toISOString().slice(0, 10))} — ${formatDateShort(sunday.toISOString().slice(0, 10))}`,
  };
}

function buildCampaignSummary(programas) {
  let totalPiezas = 0;
  let listasPiezas = 0;
  const rows = programas.map((p) => {
    const pieces = [p.Pub_Historia || 'Pendiente', p.Pub_Feed || 'Pendiente', p.Pub_Video_Promo || 'Pendiente'];
    pieces.forEach((status) => {
      totalPiezas += 1;
      if (status === 'Publicado') listasPiezas += 1;
    });
    return {
      programa: p.Nombre_Programa || p.ID_Programa,
      estatus: p.Estatus || '—',
      historia: pieces[0],
      feed: pieces[1],
      video: pieces[2],
    };
  });
  const completionPct = totalPiezas > 0 ? Math.round((listasPiezas / totalPiezas) * 100) : 0;
  return { rows, completionPct, listasPiezas, totalPiezas };
}

function buildTalentsByCareer(talentos) {
  const counts = new Map();
  talentos.forEach((t) => {
    const key = (t.Carrera || '').trim() || `${t.Tipo_Talento || 'Otro'} (Sin carrera)`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([carrera, total]) => ({ carrera, total }))
    .sort((a, b) => b.total - a.total || a.carrera.localeCompare(b.carrera, 'es'));
}

export function buildWeeklyReportData(state) {
  const programas = selectProgramasEnriquecidos(state);
  const talentos = selectTalentosEnriquecidos(state);
  const horarios = selectHorariosConChoques(state);
  const cutoff = getWeeklyCutoffInfo();

  const alAire = programas.filter((p) => p.Estatus === 'Al aire').length;
  const enProcesoPendientes = programas.filter(
    (p) => p.Estatus === 'En proceso' || p.Estatus === 'Pendientes'
  ).length;

  const estatusResumen = ESTATUS_PROGRAMA.map((est) => ({
    estatus: est,
    cantidad: programas.filter((p) => p.Estatus === est).length,
  }));

  const dayIndex = new Map(DIAS_SEMANA.map((d, idx) => [d, idx]));
  const scheduleRows = [...horarios]
    .sort((a, b) => {
      const da = dayIndex.get(a.Dia_Semana) ?? 99;
      const db = dayIndex.get(b.Dia_Semana) ?? 99;
      if (da !== db) return da - db;
      return timeToMinutes(a.Hora_Emision) - timeToMinutes(b.Hora_Emision);
    })
    .map((h) => ({
      dia: h.Dia_Semana || '—',
      horario: h.Hora_Emision || '—',
      programa: h.programa?.Nombre_Programa || h.ID_Programa || '—',
      estatus: h.programa?.Estatus || '—',
      choque: h.hasCollision ? 'Sí' : 'No',
    }));

  const observations = programas
    .filter((p) => (p.Observaciones_Motivo || '').trim() !== '')
    .map((p) => ({
      programa: p.Nombre_Programa || p.ID_Programa,
      estatus: p.Estatus || '—',
      observacion: p.Observaciones_Motivo.trim(),
    }));

  return {
    cutoff,
    kpis: {
      alAire,
      totalTalentos: talentos.length,
      emisionesSemanales: horarios.length,
      enProcesoPendientes,
    },
    estatusResumen,
    campaign: buildCampaignSummary(programas),
    scheduleRows,
    talentsByCareer: buildTalentsByCareer(talentos),
    observations,
  };
}

function drawJsPdfHeaderAndKpis(doc, report) {
  doc.setFillColor(11, 37, 69);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text('UNIMAR RADIO GLOBAL', 14, 12);
  doc.setFontSize(10);
  doc.text('Informe Semanal de Gestión y Programación', 14, 19);
  doc.text(`Corte: ${report.cutoff.cutoffLabel} (${report.cutoff.weekRangeLabel})`, 14, 24.5);

  const cards = [
    { label: 'Programas Al Aire', value: String(report.kpis.alAire) },
    { label: 'Total Talentos', value: String(report.kpis.totalTalentos) },
    { label: 'Emisiones Semanales', value: String(report.kpis.emisionesSemanales) },
    { label: 'En Proceso / Pendientes', value: String(report.kpis.enProcesoPendientes) },
  ];

  const startY = 34;
  const cardW = 43.5;
  cards.forEach((c, idx) => {
    const x = 14 + idx * (cardW + 2.5);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, startY, cardW, 18, 2, 2, 'FD');
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(7.5);
    doc.text(c.label, x + 3, startY + 6.5);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(13);
    doc.text(c.value, x + 3, startY + 14);
  });
  return startY + 24;
}

function renderWithJsPdf(JsPDF, report) {
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let nextY = drawJsPdfHeaderAndKpis(doc, report);

  const section = (title, head, body) => {
    if (nextY > 255) {
      doc.addPage();
      nextY = 16;
    }
    doc.setTextColor(11, 37, 69);
    doc.setFontSize(11);
    doc.text(title, 14, nextY);
    doc.autoTable({
      startY: nextY + 2,
      head: [head],
      body: body.length ? body : [['Sin registros', '', '', ''].slice(0, head.length)],
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [15, 76, 129], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
    nextY = doc.lastAutoTable.finalY + 8;
  };

  section(
    '1. Resumen de Estatus de Programas',
    ['Estatus', 'Cantidad'],
    report.estatusResumen.map((r) => [r.estatus, String(r.cantidad)])
  );

  section(
    `2. Avance de Campaña Publicitaria (${report.campaign.completionPct}% completado)`,
    ['Programa', 'Estatus', 'Historia', 'Feed', 'Video Promo'],
    report.campaign.rows.map((r) => [r.programa, r.estatus, r.historia, r.feed, r.video])
  );

  section(
    '3. Parrilla Semanal',
    ['Día', 'Horario', 'Programa', 'Estatus', 'Choque'],
    report.scheduleRows.map((r) => [r.dia, r.horario, r.programa, r.estatus, r.choque])
  );

  section(
    '4. Talentos por Carrera / Tipo',
    ['Carrera / Clasificación', 'Talentos'],
    report.talentsByCareer.map((r) => [r.carrera, String(r.total)])
  );

  section(
    '5. Observaciones y Motivos',
    ['Programa', 'Estatus', 'Observación'],
    report.observations.map((r) => [r.programa, r.estatus, r.observacion])
  );

  doc.save(`Unimar-Radio-Informe-Semanal-${report.cutoff.isoDate}.pdf`);
}

function buildTableHtml(headers, rows) {
  const ths = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const trs = rows.length
    ? rows
        .map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
        .join('')
    : `<tr><td colspan="${headers.length}" class="empty">Sin registros</td></tr>`;
  return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

function buildPrintableHtml(report) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Informe Semanal - Unimar Radio Global (${escapeHtml(report.cutoff.isoDate)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
    .header { background: #0b2545; color: #fff; padding: 16px 20px; border-radius: 8px; margin-bottom: 16px; }
    .header h1 { margin: 0 0 4px; font-size: 18px; }
    .header p { margin: 0; font-size: 12px; opacity: 0.9; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 10px 12px; }
    .kpi span { display: block; font-size: 11px; color: #475569; }
    .kpi strong { font-size: 18px; color: #0f172a; }
    h2 { font-size: 14px; color: #0b2545; margin: 16px 0 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #0f4c81; color: #fff; font-weight: 600; }
    tr:nth-child(even) td { background: #f8fafc; }
    .empty { text-align: center; color: #64748b; }
    .actions { margin-bottom: 14px; display: flex; gap: 8px; }
    .btn { padding: 8px 14px; background: #0f4c81; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; }
    @media print {
      .actions { display: none; }
      body { margin: 10mm; }
      .header { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Imprimir / Guardar como PDF</button>
  </div>
  <div class="header">
    <h1>UNIMAR RADIO GLOBAL — Informe Semanal de Gestión</h1>
    <p>Fecha de corte: ${escapeHtml(report.cutoff.cutoffLabel)} · Semana: ${escapeHtml(report.cutoff.weekRangeLabel)}</p>
  </div>
  <div class="kpis">
    <div class="kpi"><span>Programas Al Aire</span><strong>${report.kpis.alAire}</strong></div>
    <div class="kpi"><span>Total Talentos</span><strong>${report.kpis.totalTalentos}</strong></div>
    <div class="kpi"><span>Emisiones Semanales</span><strong>${report.kpis.emisionesSemanales}</strong></div>
    <div class="kpi"><span>En Proceso / Pendientes</span><strong>${report.kpis.enProcesoPendientes}</strong></div>
  </div>
  <h2>1. Resumen de Estatus de Programas</h2>
  ${buildTableHtml(['Estatus', 'Cantidad'], report.estatusResumen.map((r) => [r.estatus, String(r.cantidad)]))}
  <h2>2. Avance de Campaña Publicitaria (${report.campaign.completionPct}% completado)</h2>
  ${buildTableHtml(['Programa', 'Estatus', 'Historia', 'Feed', 'Video Promo'], report.campaign.rows.map((r) => [r.programa, r.estatus, r.historia, r.feed, r.video]))}
  <h2>3. Parrilla Semanal</h2>
  ${buildTableHtml(['Día', 'Horario', 'Programa', 'Estatus', 'Choque'], report.scheduleRows.map((r) => [r.dia, r.horario, r.programa, r.estatus, r.choque]))}
  <h2>4. Talentos por Carrera / Tipo</h2>
  ${buildTableHtml(['Carrera / Clasificación', 'Talentos'], report.talentsByCareer.map((r) => [r.carrera, String(r.total)]))}
  <h2>5. Observaciones y Motivos</h2>
  ${buildTableHtml(['Programa', 'Estatus', 'Observación'], report.observations.map((r) => [r.programa, r.estatus, r.observacion]))}
</body>
</html>`;
}

function openPrintableFallback(report) {
  const printWin = window.open('', '_blank', 'width=980,height=740');
  if (!printWin) {
    showToast({
      message: 'El navegador bloqueó la ventana de impresión. Habilita pop-ups para imprimir el informe.',
      type: 'error',
    });
    return false;
  }
  printWin.document.open();
  printWin.document.write(buildPrintableHtml(report));
  printWin.document.close();
  printWin.focus();
  setTimeout(() => {
    try {
      printWin.print();
    } catch {
      // Usuario puede usar el botón Imprimir manualmente
    }
  }, 250);
  return true;
}

export async function generateWeeklyPdfReport() {
  const state = getState();
  if (!state.connected) {
    showToast({ message: 'Conecta tu fuente de datos antes de generar el informe PDF.', type: 'warning' });
    return { ok: false };
  }

  const report = buildWeeklyReportData(state);
  try {
    const JsPDF = await loadJsPdfLibraries();
    renderWithJsPdf(JsPDF, report);
    showToast({ message: 'Informe Semanal PDF generado y descargado.', type: 'success' });
    return { ok: true, mode: 'jspdf' };
  } catch {
    const opened = openPrintableFallback(report);
    if (opened) {
      showToast({
        message: 'Sin CDN disponible: se abrió la vista de impresión para guardar como PDF.',
        type: 'info',
      });
    }
    return { ok: opened, mode: 'print-fallback' };
  }
}
