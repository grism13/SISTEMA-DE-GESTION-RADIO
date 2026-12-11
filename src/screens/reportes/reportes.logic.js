import { saveRecord } from '../../core/api.js';
import {
  escapeHtml,
  formatDateShort,
  generateNextId,
  getProgramVisualMeta,
  normalizeTextKey,
} from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { openModal } from '../../components/modal/modal.view.js';
import { exportVisualWeeklyPdf } from '../../components/pdf-report/pdf-report.service.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderReportesView } from './reportes.view.js';

const REP_DRAFT_STORAGE_KEY = 'unimar_radio_report_draft_v1';

const REP_BECARIO_ROLES = ['Becario', 'Pasante', 'Colaborador', 'Servicio Comunitario'];

const REP_FORM_FIELDS = [
  {
    id: 'avances',
    label: 'Avances significativos de la semana',
    type: 'textarea',
    rows: 4,
    placeholder: 'Resume los principales logros, estrenos, alianzas o hitos de la semana...',
  },
];

const REP_PALETTE = [
  '#1D4E89',
  '#F39200',
  '#0EA5E9',
  '#16A34A',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#E11D48',
  '#64748B',
];

function repToIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function repGetDefaultWeekDates() {
  const now = new Date();
  const jsDay = now.getDay();
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return {
    fechaInicio: repToIsoDate(monday),
    fechaFin: repToIsoDate(sunday),
  };
}

function repCreateEmptyDraft() {
  const defaults = repGetDefaultWeekDates();
  const draft = {
    fechaInicio: defaults.fechaInicio,
    fechaFin: defaults.fechaFin,
    becariosActividades: [],
  };
  for (const f of REP_FORM_FIELDS) {
    draft[f.id] = '';
  }
  return draft;
}

function repLoadDraft() {
  const base = repCreateEmptyDraft();
  try {
    const raw = localStorage.getItem(REP_DRAFT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    const actividades = Array.isArray(parsed.becariosActividades)
      ? parsed.becariosActividades.map((item) => ({
          becarioId: String(item?.becarioId || ''),
          tarea: String(item?.tarea || ''),
        }))
      : [];
    return {
      ...base,
      ...parsed,
      fechaInicio: parsed.fechaInicio || base.fechaInicio,
      fechaFin: parsed.fechaFin || base.fechaFin,
      becariosActividades: actividades,
    };
  } catch {
    return base;
  }
}

function repSaveDraft(draft) {
  try {
    localStorage.setItem(REP_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignorar errores de almacenamiento privado
  }
}

function repIsOnAir(prog) {
  return normalizeTextKey(prog?.Estatus) === 'al aire';
}

function repGetValidCategoriaName(prog, categoriasPrograma = []) {
  const raw = normalizeTextKey(prog?.Categoria);
  if (!raw) return '';
  const match = (categoriasPrograma || []).find(
    (c) => normalizeTextKey(c?.Nombre_Categoria) === raw
  );
  return match ? String(match.Nombre_Categoria || '').trim() : '';
}

function repCountSorted(items, getLabel) {
  const counts = new Map();
  for (const item of items) {
    const label = getLabel(item);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'es'));
}

function repBuildStats(state) {
  const data = state?.data || {};
  const programas = data.PROGRAMAS || [];
  const talentos = data.TALENTOS || [];
  const horarios = data.HORARIOS || [];
  const tiposPrograma = data.CONFIG_TIPOS_PROGRAMA || data.tiposPrograma || [];
  const categoriasPrograma =
    data.configCategoriasPrograma || data.CONFIG_CATEGORIAS_PROGRAMA || [];

  const onAirProgramas = programas.filter(repIsOnAir);
  const onAirIds = new Set(onAirProgramas.map((p) => p.ID_Programa));
  const emisionesSemanales = horarios.filter((h) => onAirIds.has(h.ID_Programa)).length;

  // 1. Programas Al Aire por Tipo (dona con colores de CONFIG_TIPOS_PROGRAMA)
  const tipoMap = new Map();
  for (const p of onAirProgramas) {
    const meta = getProgramVisualMeta(p, tiposPrograma);
    const label = meta.tipo || 'Sin definir';
    const prev = tipoMap.get(label) || { label, count: 0, color: meta.color };
    prev.count += 1;
    tipoMap.set(label, prev);
  }
  const progByTipo = Array.from(tipoMap.values()).sort((a, b) => b.count - a.count);

  // 2. Programas Al Aire por Categoría (barras horizontales usando CONFIG_CATEGORIAS_PROGRAMA)
  const progByCategoria = repCountSorted(
    onAirProgramas,
    (p) => repGetValidCategoriaName(p, categoriasPrograma) || 'Sin categoría'
  ).map((item, idx) => ({
    ...item,
    color: item.label === 'Sin categoría' ? '#94A3B8' : REP_PALETTE[idx % REP_PALETTE.length],
  }));

  // 3. Talentos por Tipo (dona)
  const talByTipo = repCountSorted(
    talentos,
    (t) => String(t?.Tipo_Talento || '').trim() || 'Sin especificar'
  ).map((item, idx) => ({
    ...item,
    color: item.label === 'Sin especificar' ? '#94A3B8' : REP_PALETTE[idx % REP_PALETTE.length],
  }));

  // 4. Talentos por Decanato (barras horizontales)
  const talByDecanato = repCountSorted(
    talentos,
    (t) => String(t?.Decanato || '').trim() || 'Sin especificar'
  ).map((item, idx) => ({
    ...item,
    color: item.label === 'Sin especificar' ? '#94A3B8' : REP_PALETTE[idx % REP_PALETTE.length],
  }));

  // 5. Talentos por Carrera (barras horizontales)
  const talByCarrera = repCountSorted(
    talentos,
    (t) => String(t?.Carrera || '').trim() || 'Sin especificar'
  ).map((item, idx) => ({
    ...item,
    color: item.label === 'Sin especificar' ? '#94A3B8' : REP_PALETTE[idx % REP_PALETTE.length],
  }));

  return {
    kpis: {
      alAire: onAirProgramas.length,
      totalTalentos: talentos.length,
      emisionesSemanales,
    },
    charts: {
      progByTipo,
      progByCategoria,
      talByTipo,
      talByDecanato,
      talByCarrera,
    },
  };
}

function repTruncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function repDrawDonutChart(canvas, items, centerLabel) {
  if (!canvas) return;
  const width = 560;
  const rowHeight = 26;
  const legendHeight = Math.max(1, items.length) * rowHeight + 24;
  const height = Math.max(250, legendHeight);
  const scale = 2;

  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const total = items.reduce((sum, i) => sum + i.count, 0);
  const cx = 115;
  const cy = height / 2;
  const outerR = 78;
  const innerR = 44;

  if (total === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  } else {
    let angle = -Math.PI / 2;
    for (const item of items) {
      if (item.count <= 0) continue;
      const slice = (item.count / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, angle, angle + slice);
      ctx.arc(cx, cy, innerR, angle + slice, angle, true);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();
      angle += slice;
    }
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(total), cx, cy - 8);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(centerLabel, cx, cy + 12);

  // Legend on the right
  const legendX = 225;
  const startY = Math.max(22, (height - items.length * rowHeight) / 2 + 8);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  if (items.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('Sin registros disponibles', legendX, cy);
    return;
  }

  items.forEach((item, idx) => {
    const y = startY + idx * rowHeight;
    const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;

    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(legendX, y, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const labelStr = repTruncateText(ctx, item.label, 200);
    ctx.fillText(labelStr, legendX + 14, y);

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${item.count} (${pct}%)`, width - 16, y);
    ctx.textAlign = 'left';
  });
}

function repDrawHorizontalBarsChart(canvas, items, isWide = false) {
  if (!canvas) return;
  const width = isWide ? 780 : 560;
  const rowH = 30;
  const topPad = 14;
  const bottomPad = 14;
  const height = Math.max(220, topPad + Math.max(1, items.length) * rowH + bottomPad);
  const scale = 2;

  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  const total = items.reduce((sum, i) => sum + i.count, 0);
  if (items.length === 0 || total === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin registros disponibles', width / 2, height / 2);
    return;
  }

  const maxCount = Math.max(1, ...items.map((i) => i.count));
  const labelW = isWide ? 235 : 165;
  const valueW = 86;
  const barAreaW = width - labelW - valueW - 24;

  items.forEach((item, idx) => {
    const y = topPad + idx * rowH + rowH / 2;
    const pct = Math.round((item.count / total) * 100);
    const barW = Math.max(4, (item.count / maxCount) * barAreaW);

    ctx.fillStyle = '#1e293b';
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(repTruncateText(ctx, item.label, labelW - 10), 12, y);

    // Track
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(labelW, y - 8, barAreaW, 16);

    // Bar
    ctx.fillStyle = item.color;
    ctx.fillRect(labelW, y - 8, barW, 16);

    // Count + %
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${item.count} (${pct}%)`, width - 12, y);
  });
}

function repRenderAllCanvases(container, stats) {
  repDrawDonutChart(
    container.querySelector('#rep-canvas-prog-tipo'),
    stats.charts.progByTipo,
    'Programas'
  );
  repDrawHorizontalBarsChart(
    container.querySelector('#rep-canvas-prog-cat'),
    stats.charts.progByCategoria,
    false
  );
  repDrawDonutChart(
    container.querySelector('#rep-canvas-tal-tipo'),
    stats.charts.talByTipo,
    'Talentos'
  );
  repDrawHorizontalBarsChart(
    container.querySelector('#rep-canvas-tal-decanato'),
    stats.charts.talByDecanato,
    false
  );
  repDrawHorizontalBarsChart(
    container.querySelector('#rep-canvas-tal-carrera'),
    stats.charts.talByCarrera,
    true
  );
}

function repBuildGroupedBecariosSections(draft, becariosList) {
  const becariosMap = new Map(
    (becariosList || []).map((b) => [String(b?.ID_Becario || '').trim(), b])
  );
  const grouped = new Map();

  for (const act of draft?.becariosActividades || []) {
    const id = String(act?.becarioId || '').trim();
    const tarea = String(act?.tarea || '').trim();
    if (!id || !tarea) continue;

    if (!grouped.has(id)) {
      const person = becariosMap.get(id);
      const nombre = String(person?.Nombre_Completo || id).trim();
      const area = String(person?.Area || '').trim();
      const rol = String(person?.Rol || '').trim();
      let meta = '';
      if (area && rol) meta = `${area} — ${rol}`;
      else if (area) meta = area;
      else if (rol) meta = rol;
      grouped.set(id, { id, nombre, meta, tareas: [] });
    }
    grouped.get(id).tareas.push(tarea);
  }

  return Array.from(grouped.values());
}

function repCollectExportPayload(container, draft, stats, becariosList) {
  const periodLabel =
    draft.fechaInicio && draft.fechaFin
      ? `${formatDateShort(draft.fechaInicio)} — ${formatDateShort(draft.fechaFin)}`
      : formatDateShort(repToIsoDate(new Date()));

  const fileDate = draft.fechaFin || repToIsoDate(new Date());

  const narrativeSections = REP_FORM_FIELDS.map((f) => ({
    id: f.id,
    label: f.label,
    value: String(draft[f.id] || '').trim(),
  })).filter((s) => s.value !== '');

  const becariosGroups = repBuildGroupedBecariosSections(draft, becariosList);

  const chartDefs = [
    { id: '#rep-canvas-prog-tipo', title: 'Programas Al Aire por Tipo', layout: 'half' },
    { id: '#rep-canvas-prog-cat', title: 'Programas Al Aire por Categoría', layout: 'half' },
    { id: '#rep-canvas-tal-tipo', title: 'Talentos por Tipo', layout: 'half' },
    { id: '#rep-canvas-tal-decanato', title: 'Talentos por Decanato', layout: 'half' },
    { id: '#rep-canvas-tal-carrera', title: 'Talentos por Carrera', layout: 'wide' },
  ];

  const charts = chartDefs.map((def) => {
    const canvas = container.querySelector(def.id);
    return {
      title: def.title,
      layout: def.layout,
      width: canvas?.width || 1120,
      height: canvas?.height || 500,
      dataUrl: canvas ? canvas.toDataURL('image/png') : '',
    };
  });

  return {
    fileDate,
    periodLabel,
    kpis: stats.kpis,
    narrativeSections,
    becariosGroups,
    charts,
  };
}

function repDownloadEditableDoc(payload) {
  const { fileDate, periodLabel, kpis, narrativeSections, becariosGroups = [], charts } = payload;

  const narrativeHtml = narrativeSections
    .map(
      (sec) => `
      <h2 style="font-size:13pt; color:#0B2545; border-bottom:1px solid #CBD5E1; padding-bottom:4px; margin-top:16px; margin-bottom:6px;">
        ${escapeHtml(sec.label)}
      </h2>
      <p style="font-size:10.5pt; line-height:1.5; color:#1E293B; margin-top:0; margin-bottom:12px;">
        ${escapeHtml(sec.value).replace(/\n/g, '<br />')}
      </p>`
    )
    .join('');

  const becariosHtml = becariosGroups.length
    ? `
      <h2 style="font-size:13pt; color:#0B2545; border-bottom:1px solid #CBD5E1; padding-bottom:4px; margin-top:16px; margin-bottom:8px;">
        Tareas y trabajos de los becarios / pasantes
      </h2>
      ${becariosGroups
        .map(
          (g) => `
          <div style="margin-bottom:10px;">
            <div style="font-size:10.5pt; color:#0F172A; margin-bottom:3px;">
              <strong>${escapeHtml(g.nombre)}</strong>${g.meta ? ` <span style="color:#475569;">(${escapeHtml(g.meta)})</span>` : ''}
            </div>
            <ul style="margin:0 0 6px 20px; padding:0; font-size:10.5pt; line-height:1.45; color:#1E293B;">
              ${g.tareas.map((t) => `<li style="margin-bottom:2px;">${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>`
        )
        .join('')}`
    : '';

  const chartsHtml = charts
    .filter((c) => c.dataUrl)
    .map(
      (c) => `
      <div style="margin-top:14px; margin-bottom:14px; page-break-inside:avoid;">
        <h3 style="font-size:11.5pt; color:#0B2545; margin-bottom:6px;">${escapeHtml(c.title)}</h3>
        <img src="${c.dataUrl}" alt="${escapeHtml(c.title)}" width="620" style="max-width:100%; height:auto; border:1px solid #E2E8F0;" />
      </div>`
    )
    .join('');

  const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" lang="es">
<head>
  <meta charset="UTF-8" />
  <title>UNIMAR RADIO GLOBAL — Informe Semanal de Gestión</title>
</head>
<body style="font-family:Calibri, Arial, sans-serif; color:#0F172A; margin:24px;">
  <div style="background-color:#0B2545; color:#FFFFFF; padding:16px 20px; margin-bottom:16px;">
    <h1 style="margin:0 0 4px 0; font-size:16pt; color:#FFFFFF;">UNIMAR RADIO GLOBAL — Informe Semanal de Gestión</h1>
    <p style="margin:0; font-size:10.5pt; color:#E2E8F0;">Periodo: ${escapeHtml(periodLabel)}</p>
  </div>

  <table width="100%" cellspacing="8" cellpadding="10" style="border-collapse:separate; margin-bottom:16px;">
    <tr>
      <td width="33%" style="background-color:#F8FAFC; border:1px solid #CBD5E1; text-align:center;">
        <div style="font-size:9pt; color:#475569; text-transform:uppercase;">Programas Al Aire</div>
        <div style="font-size:18pt; font-weight:bold; color:#0B2545;">${escapeHtml(String(kpis.alAire))}</div>
      </td>
      <td width="33%" style="background-color:#F8FAFC; border:1px solid #CBD5E1; text-align:center;">
        <div style="font-size:9pt; color:#475569; text-transform:uppercase;">Total Talentos</div>
        <div style="font-size:18pt; font-weight:bold; color:#0B2545;">${escapeHtml(String(kpis.totalTalentos))}</div>
      </td>
      <td width="33%" style="background-color:#F8FAFC; border:1px solid #CBD5E1; text-align:center;">
        <div style="font-size:9pt; color:#475569; text-transform:uppercase;">Emisiones Semanales</div>
        <div style="font-size:18pt; font-weight:bold; color:#0B2545;">${escapeHtml(String(kpis.emisionesSemanales))}</div>
      </td>
    </tr>
  </table>

  ${narrativeHtml}
  ${becariosHtml}

  <h2 style="font-size:13pt; color:#0B2545; border-bottom:1px solid #CBD5E1; padding-bottom:4px; margin-top:18px;">
    Estadísticas de Programación y Talentos
  </h2>
  ${chartsHtml}
</body>
</html>`;

  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Unimar-Radio-Informe-Semanal-${fileDate}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast({ message: 'Documento editable (.doc) descargado.', type: 'success' });
}

function repOpenQuickBecarioModal(onCreated) {
  openModal({
    title: 'Nuevo Becario / Pasante',
    bodyHtml: `
      <form id="rep-quick-bec-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="rep-qbec-nombre">Nombre completo *</label>
          <input id="rep-qbec-nombre" class="input" type="text" required placeholder="Ej. María Pérez" />
        </div>
        <div class="form-field">
          <label class="form-label" for="rep-qbec-area">Área</label>
          <input id="rep-qbec-area" class="input" type="text" placeholder="Ej. Comunicación Social, Diseño Gráfico, Producción" />
        </div>
        <div class="form-field">
          <label class="form-label" for="rep-qbec-rol-sel">Rol</label>
          <select id="rep-qbec-rol-sel" class="select">
            ${REP_BECARIO_ROLES.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
            <option value="Otro">Otro</option>
          </select>
          <input id="rep-qbec-rol-custom" class="input" type="text" placeholder="Especifica el rol personalizado..." style="margin-top:var(--space-2); display:none;" />
        </div>
        <p id="rep-qbec-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="rep-quick-bec-form" class="btn btn-primary" id="btn-save-rep-qbec">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#rep-quick-bec-form');
      const errEl = panel.querySelector('#rep-qbec-err');
      const rolSelEl = panel.querySelector('#rep-qbec-rol-sel');
      const rolCustomEl = panel.querySelector('#rep-qbec-rol-custom');
      const saveBtn = panel.querySelector('#btn-save-rep-qbec');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      rolSelEl?.addEventListener('change', () => {
        const showCustom = rolSelEl.value === 'Otro';
        rolCustomEl.style.display = showCustom ? 'block' : 'none';
        if (showCustom) rolCustomEl.focus();
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errEl.hidden = true;
        const nombre = panel.querySelector('#rep-qbec-nombre').value.trim();
        if (!nombre) {
          errEl.textContent = 'El nombre completo es obligatorio.';
          errEl.hidden = false;
          return;
        }
        const rolSel = rolSelEl.value;
        const rolCustom = rolCustomEl.value.trim();
        if (rolSel === 'Otro' && !rolCustom) {
          errEl.textContent = 'Especifica el rol personalizado.';
          errEl.hidden = false;
          return;
        }

        const list = getState().data.CONFIG_BECARIOS || getState().data.configBecarios || [];
        const record = {
          ID_Becario: generateNextId('BEC', list, 'ID_Becario'),
          Nombre_Completo: nombre,
          Area: panel.querySelector('#rep-qbec-area').value.trim(),
          Rol: rolSel === 'Otro' ? rolCustom : rolSel,
          Activo: 'TRUE',
        };

        saveBtn.disabled = true;
        try {
          const saved = await saveRecord('CONFIG_BECARIOS', record);
          const finalRec = saved?.ID_Becario ? { ...record, ...saved } : record;
          dispatch({
            type: 'UPSERT_RECORD',
            entity: 'CONFIG_BECARIOS',
            record: finalRec,
            idField: 'ID_Becario',
          });
          showToast({ message: `Becario "${finalRec.Nombre_Completo}" agregado.`, type: 'success' });
          close();
          onCreated(finalRec);
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar el becario.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      });
    },
  });
}

export function mountReportesScreen(container) {
  let draft = repLoadDraft();

  const paint = () => {
    const state = getState();
    const becarios = state?.data?.configBecarios || state?.data?.CONFIG_BECARIOS || [];
    const stats = repBuildStats(state);

    renderReportesView(container, {
      fields: REP_FORM_FIELDS,
      draft,
      becarios,
      kpis: stats.kpis,
    });

    repRenderAllCanvases(container, stats);

    container.querySelector('#rep-fecha-inicio')?.addEventListener('change', (e) => {
      draft.fechaInicio = e.target.value;
      repSaveDraft(draft);
    });
    container.querySelector('#rep-fecha-fin')?.addEventListener('change', (e) => {
      draft.fechaFin = e.target.value;
      repSaveDraft(draft);
    });

    container.querySelectorAll('[data-rep-field]').forEach((el) => {
      el.addEventListener('input', () => {
        draft[el.dataset.repField] = el.value;
        repSaveDraft(draft);
      });
    });

    container.querySelector('#rep-btn-add-bec-act')?.addEventListener('click', () => {
      draft.becariosActividades.push({ becarioId: '', tarea: '' });
      repSaveDraft(draft);
      paint();
    });

    container.querySelector('#rep-btn-new-becario')?.addEventListener('click', () => {
      repOpenQuickBecarioModal((created) => {
        const emptyRow = draft.becariosActividades.find((r) => !r.becarioId);
        if (emptyRow && created?.ID_Becario) {
          emptyRow.becarioId = created.ID_Becario;
          repSaveDraft(draft);
        }
        paint();
      });
    });

    container.querySelectorAll('[data-rep-bec-select]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.repBecSelect);
        if (draft.becariosActividades[idx]) {
          draft.becariosActividades[idx].becarioId = sel.value;
          repSaveDraft(draft);
        }
      });
    });

    container.querySelectorAll('[data-rep-bec-tarea]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const idx = Number(ta.dataset.repBecTarea);
        if (draft.becariosActividades[idx]) {
          draft.becariosActividades[idx].tarea = ta.value;
          repSaveDraft(draft);
        }
      });
    });

    container.querySelectorAll('[data-rep-bec-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.repBecRm);
        draft.becariosActividades.splice(idx, 1);
        repSaveDraft(draft);
        paint();
      });
    });

    container.querySelector('#rep-btn-clear-draft')?.addEventListener('click', () => {
      draft = repCreateEmptyDraft();
      localStorage.removeItem(REP_DRAFT_STORAGE_KEY);
      showToast({ message: 'Borrador del informe limpiado.', type: 'info' });
      paint();
    });

    container.querySelector('#rep-btn-pdf')?.addEventListener('click', async () => {
      const currentBecarios =
        getState()?.data?.configBecarios || getState()?.data?.CONFIG_BECARIOS || [];
      const payload = repCollectExportPayload(container, draft, stats, currentBecarios);
      await exportVisualWeeklyPdf(payload);
    });

    container.querySelector('#rep-btn-doc')?.addEventListener('click', () => {
      const currentBecarios =
        getState()?.data?.configBecarios || getState()?.data?.CONFIG_BECARIOS || [];
      const payload = repCollectExportPayload(container, draft, stats, currentBecarios);
      repDownloadEditableDoc(payload);
    });
  };

  paint();
  return null;
}
