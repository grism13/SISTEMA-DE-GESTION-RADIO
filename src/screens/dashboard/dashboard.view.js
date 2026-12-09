import { escapeHtml, formatDateShort, getStatusBadgeClass } from '../../core/formatters.js';

function renderTasksPanel(tasks) {
  const pendingHtml = tasks.pendingPrograms.length
    ? tasks.pendingPrograms
        .map(
          (p) => `
          <li>
            <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-program-id="${escapeHtml(p.ID_Programa)}">
              <div>
                <span class="dash-item-title">${escapeHtml(p.Nombre_Programa)}</span>
                <span class="dash-item-sub">${escapeHtml(p.Tipo_Programa || 'Sin tipo')}</span>
              </div>
              <span class="badge ${getStatusBadgeClass(p.Estatus)}">${escapeHtml(p.Estatus)}</span>
            </button>
          </li>`
        )
        .join('')
    : '<p class="dash-empty-note">Sin programas en proceso o pendientes.</p>';

  const missingAdsHtml = tasks.missingAds.length
    ? tasks.missingAds
        .map(
          (item) => `
          <li>
            <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-program-id="${escapeHtml(item.id)}">
              <div>
                <span class="dash-item-title">${escapeHtml(item.nombre)}</span>
                <span class="dash-item-sub">Falta: ${escapeHtml(item.faltantes.join(', '))}</span>
              </div>
              <span class="badge badge--proceso">${item.faltantes.length}/3</span>
            </button>
          </li>`
        )
        .join('')
    : '<p class="dash-empty-note">Todas las campañas están listas.</p>';

  const obsHtml = tasks.observations.length
    ? tasks.observations
        .map(
          (o) => `
          <li class="dash-list-item">
            <div>
              <span class="dash-item-title">${escapeHtml(o.Nombre_Programa)}</span>
              <span class="dash-item-sub">${escapeHtml(o.Observaciones_Motivo)}</span>
            </div>
          </li>`
        )
        .join('')
    : '<p class="dash-empty-note">Sin observaciones recientes.</p>';

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <h2 class="dash-card-title">Tareas / Pendientes</h2>
        <span class="dash-card-subtitle">${tasks.pendingPrograms.length + tasks.missingAds.length} ítems</span>
      </div>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Programas por activar</span>
          <span>${tasks.pendingPrograms.length}</span>
        </div>
        <ul class="dash-list">${pendingHtml}</ul>
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Piezas publicitarias faltantes</span>
          <span>${tasks.missingAds.length}</span>
        </div>
        <ul class="dash-list">${missingAdsHtml}</ul>
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Observaciones recientes</span>
          <span>${tasks.observations.length}</span>
        </div>
        <ul class="dash-list">${obsHtml}</ul>
      </section>
    </article>
  `;
}

function renderStatsSvgChart(stats) {
  const rows = stats.byCareer.slice(0, 6);
  const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.talentos, r.programas)));
  const width = 520;
  const height = 210;
  const padLeft = 32;
  const padBottom = 42;
  const plotH = height - padBottom - 16;
  const groupW = rows.length ? (width - padLeft - 16) / rows.length : 80;
  const barW = Math.min(20, Math.max(10, groupW * 0.28));

  const barsSvg = rows.length
    ? rows
        .map((r, idx) => {
          const xBase = padLeft + idx * groupW + groupW * 0.2;
          const hTal = (r.talentos / maxVal) * plotH;
          const hProg = (r.programas / maxVal) * plotH;
          const yTal = 16 + (plotH - hTal);
          const yProg = 16 + (plotH - hProg);
          const shortLabel = r.carrera.length > 12 ? `${r.carrera.slice(0, 11)}…` : r.carrera;
          return `
            <g>
              <rect x="${xBase}" y="${yProg}" width="${barW}" height="${hProg}" rx="3" fill="var(--color-brand-primary)">
                <title>${escapeHtml(r.carrera)}: ${r.programas} programas</title>
              </rect>
              <rect x="${xBase + barW + 4}" y="${yTal}" width="${barW}" height="${hTal}" rx="3" fill="var(--color-brand-accent)">
                <title>${escapeHtml(r.carrera)}: ${r.talentos} talentos</title>
              </rect>
              <text x="${xBase + barW}" y="${height - 22}" text-anchor="middle" font-size="10" fill="var(--color-text-secondary)">
                ${escapeHtml(shortLabel)}
              </text>
              <text x="${xBase + barW}" y="${height - 8}" text-anchor="middle" font-size="9" fill="var(--color-text-muted)">
                ${r.programas}P / ${r.talentos}T
              </text>
            </g>`;
        })
        .join('')
    : `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-size="12" fill="var(--color-text-muted)">Sin datos de carreras registrados</text>`;

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <div>
          <h2 class="dash-card-title">Estadísticas</h2>
          <span class="dash-card-subtitle">${stats.totalProgramas} programas · ${stats.totalTalentos} talentos por carrera</span>
        </div>
        <div class="dash-legend">
          <span class="dash-legend-item"><span class="dash-legend-dot" style="background: var(--color-brand-primary);"></span>Programas</span>
          <span class="dash-legend-item"><span class="dash-legend-dot" style="background: var(--color-brand-accent);"></span>Talentos</span>
        </div>
      </div>
      <div class="dash-svg-wrap">
        <svg class="dash-bar-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Estadísticas de programas y talentos por carrera">
          <line x1="${padLeft}" y1="${16 + plotH}" x2="${width - 12}" y2="${16 + plotH}" stroke="var(--color-border-strong)" stroke-width="1" />
          <line x1="${padLeft}" y1="16" x2="${padLeft}" y2="${16 + plotH}" stroke="var(--color-border-default)" stroke-width="1" />
          <text x="${padLeft - 6}" y="22" text-anchor="end" font-size="10" fill="var(--color-text-muted)">${maxVal}</text>
          <text x="${padLeft - 6}" y="${16 + plotH}" text-anchor="end" font-size="10" fill="var(--color-text-muted)">0</text>
          ${barsSvg}
        </svg>
      </div>
    </article>
  `;
}

function renderDonutSvgChart(donut) {
  const total = donut.items.reduce((acc, item) => acc + item.count, 0);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const segments = total
    ? donut.items
        .filter((i) => i.count > 0)
        .map((item) => {
          const dash = (item.count / total) * circumference;
          const seg = `<circle cx="64" cy="64" r="${radius}" fill="transparent" stroke="${item.color}" stroke-width="18" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 64 64)" />`;
          offset += dash;
          return seg;
        })
        .join('')
    : `<circle cx="64" cy="64" r="${radius}" fill="transparent" stroke="var(--color-bg-muted)" stroke-width="18" />`;

  const legendHtml = donut.items
    .map(
      (item) => `
      <div class="dash-donut-row">
        <span class="dash-legend-item">
          <span class="dash-legend-dot" style="background:${item.color};"></span>
          <span>${escapeHtml(item.label)}</span>
        </span>
        <strong>${item.count}</strong>
      </div>`
    )
    .join('');

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <h2 class="dash-card-title">Distribución</h2>
        <div class="dash-mode-toggle" role="group" aria-label="Modo de gráfica circular">
          <button type="button" class="dash-mode-btn ${donut.mode === 'estatus' ? 'is-active' : ''}" data-dash-donut-mode="estatus">Estatus</button>
          <button type="button" class="dash-mode-btn ${donut.mode === 'categoria' ? 'is-active' : ''}" data-dash-donut-mode="categoria">Categoría</button>
        </div>
      </div>
      <div class="dash-donut-wrap">
        <svg class="dash-donut-svg" viewBox="0 0 128 128" role="img" aria-label="Distribución de programas">
          ${segments}
          <text x="64" y="61" text-anchor="middle" font-size="18" font-weight="800" fill="var(--color-text-primary)">${total}</text>
          <text x="64" y="75" text-anchor="middle" font-size="9" fill="var(--color-text-muted)">Programas</text>
        </svg>
        <div class="dash-donut-list">${legendHtml || '<p class="dash-empty-note">Sin datos.</p>'}</div>
      </div>
    </article>
  `;
}

function renderKpiRow(kpis) {
  return `
    <section class="dash-kpis-row" aria-label="Indicadores clave">
      <article class="dash-kpi-card dash-kpi-aire">
        <span class="dash-kpi-label">Al aire</span>
        <strong class="dash-kpi-value">${kpis.alAire}</strong>
        <span class="dash-kpi-meta">Programas activos en parrilla</span>
      </article>
      <article class="dash-kpi-card dash-kpi-talentos">
        <span class="dash-kpi-label">Total Talentos</span>
        <strong class="dash-kpi-value">${kpis.totalTalentos}</strong>
        <span class="dash-kpi-meta">Locutores e invitados</span>
      </article>
      <article class="dash-kpi-card dash-kpi-emisiones">
        <span class="dash-kpi-label">Emisiones semanales</span>
        <strong class="dash-kpi-value">${kpis.emisionesSemanales}</strong>
        <span class="dash-kpi-meta">Bloques horarios asignados</span>
      </article>
      <article class="dash-kpi-card dash-kpi-pendientes">
        <span class="dash-kpi-label">En proceso / Pendientes</span>
        <strong class="dash-kpi-value">${kpis.enProcesoPendientes}</strong>
        <span class="dash-kpi-meta">Requieren seguimiento</span>
      </article>
    </section>
  `;
}

function renderBreakdownBlock(breakdown) {
  const maxTal = Math.max(1, ...breakdown.careers.map((c) => c.talentos));
  const careersHtml = breakdown.careers.length
    ? breakdown.careers
        .slice(0, 6)
        .map((c) => {
          const pct = Math.round((c.talentos / maxTal) * 100);
          return `
            <div class="dash-bar-row">
              <div class="dash-bar-row-head">
                <span>${escapeHtml(c.carrera)}</span>
                <strong>${c.talentos} tal. · ${c.programas} prog.</strong>
              </div>
              <div class="dash-bar-track">
                <div class="dash-bar-fill" style="width:${pct}%"></div>
              </div>
            </div>`;
        })
        .join('')
    : '<p class="dash-empty-note">Sin carreras registradas.</p>';

  const typesHtml = breakdown.types.length
    ? breakdown.types
        .map(
          (t) =>
            `<span class="dash-type-chip"><strong>${t.count}</strong> · ${escapeHtml(t.tipo)}</span>`
        )
        .join('')
    : '<p class="dash-empty-note">Sin tipos de programa.</p>';

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <h2 class="dash-card-title">Desglose por Carrera y Tipo</h2>
        <span class="dash-card-subtitle">Top carreras</span>
      </div>
      <div class="dash-breakdown-bars">${careersHtml}</div>
      <div class="dash-type-chips">${typesHtml}</div>
      <div class="dash-pdf-cta">
        <button type="button" class="btn btn-primary" data-dash-action="generate-pdf">
          Generar Informe Semanal PDF
        </button>
      </div>
    </article>
  `;
}

function renderScheduleSummary(scheduleSummary) {
  const todayHtml = scheduleSummary.todayBlocks.length
    ? scheduleSummary.todayBlocks
        .map(
          (b) => `
          <li>
            <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-program-id="${escapeHtml(b.ID_Programa)}">
              <div>
                <span class="dash-item-title">${escapeHtml(b.programaNombre)}</span>
                <span class="dash-item-sub">${escapeHtml(b.Hora_Emision)}</span>
              </div>
              <span class="badge ${getStatusBadgeClass(b.estatus)}">${escapeHtml(b.estatus)}</span>
            </button>
          </li>`
        )
        .join('')
    : `<p class="dash-empty-note">No hay emisiones pautadas para ${escapeHtml(scheduleSummary.todayName)}.</p>`;

  const alertsHtml = scheduleSummary.specialAlerts.length
    ? scheduleSummary.specialAlerts
        .map(
          (a) => `
          <li>
            <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-program-id="${escapeHtml(a.ID_Programa)}">
              <div>
                <span class="dash-item-title">${escapeHtml(a.Nombre_Programa)}</span>
                <span class="dash-item-sub">Límite: ${escapeHtml(formatDateShort(a.Fecha_Limite))}</span>
              </div>
              <span class="dash-alert-badge ${a.daysLeft <= 3 ? 'dash-alert-urgent' : ''}">
                ${escapeHtml(a.badgeText)}
              </span>
            </button>
          </li>`
        )
        .join('')
    : '<p class="dash-empty-note">Sin alertas próximas en Programación Especial.</p>';

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <h2 class="dash-card-title">Horario Resumen</h2>
        <span class="dash-card-subtitle">Hoy: ${escapeHtml(scheduleSummary.todayName)}</span>
      </div>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Emisiones de hoy</span>
          <span>${scheduleSummary.todayBlocks.length}</span>
        </div>
        <ul class="dash-list">${todayHtml}</ul>
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Alertas Programación Especial</span>
          <span>${scheduleSummary.specialAlerts.length}</span>
        </div>
        <ul class="dash-list">${alertsHtml}</ul>
      </section>
    </article>
  `;
}

export function renderDashboardView(vm) {
  return `
    <section class="dashboard-layout">
      <aside class="dashboard-left-col">
        ${renderTasksPanel(vm.tasks)}
      </aside>
      <div class="dashboard-main-col">
        <div class="dash-charts-row">
          ${renderStatsSvgChart(vm.stats)}
          ${renderDonutSvgChart(vm.donut)}
        </div>
        ${renderKpiRow(vm.kpis)}
        <div class="dash-bottom-row">
          ${renderBreakdownBlock(vm.breakdown)}
          ${renderScheduleSummary(vm.scheduleSummary)}
        </div>
      </div>
    </section>
  `;
}
