import { escapeHtml, formatDateShort, getStatusBadgeClass } from '../../core/formatters.js';

function dashRenderKpiRow(kpis) {
  return `
    <section class="dash-kpis-row" aria-label="Indicadores clave">
      <article class="dash-kpi-card dash-kpi-aire">
        <span class="dash-kpi-label">Programas Al aire</span>
        <strong class="dash-kpi-value">${kpis.alAire}</strong>
        <span class="dash-kpi-meta">${kpis.enProcesoPendientes} En proceso / Pendientes${kpis.tipoSummary ? ` · ${escapeHtml(kpis.tipoSummary)}` : ''}</span>
      </article>
      <article class="dash-kpi-card dash-kpi-emisiones">
        <span class="dash-kpi-label">Emisiones semanales activas</span>
        <strong class="dash-kpi-value">${kpis.emisionesSemanales}</strong>
        <span class="dash-kpi-meta">Solo programas Al aire</span>
      </article>
      <article class="dash-kpi-card dash-kpi-talentos">
        <span class="dash-kpi-label">Talentos registrados</span>
        <strong class="dash-kpi-value">${kpis.totalTalentos}</strong>
        <span class="dash-kpi-meta">${escapeHtml(kpis.talentosBreakdown)}</span>
      </article>
      <button type="button" class="dash-kpi-card dash-kpi-redes dash-kpi-clickable" data-dash-nav="redes" title="Ir a Control de Redes">
        <span class="dash-kpi-label">Avance de Redes</span>
        <strong class="dash-kpi-value">${kpis.redesCompletos} / ${kpis.totalProgramas}</strong>
        <span class="dash-kpi-meta">${kpis.redesCompletos} completos · ${kpis.redesPorPublicar} por publicar</span>
      </button>
    </section>
  `;
}

function dashRenderQuickBar() {
  return `
    <section class="dash-quick-bar" aria-label="Accesos rápidos">
      <span class="dash-card-subtitle" style="font-weight:700; text-transform:uppercase; letter-spacing:0.04em;">Accesos rápidos</span>
      <div class="dash-quick-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="programas">Ir a Programas</button>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="horarios">Ir a Horarios</button>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="redes">Ir a Control de Redes</button>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="talentos">Ir a Talentos</button>
      </div>
    </section>
  `;
}

function dashRenderAlertsPanel(alerts) {
  const collisionHtml = alerts.weekCollisions > 0
    ? `
      <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-nav="horarios">
        <div>
          <span class="dash-item-title">⚠ ${alerts.weekCollisions} choque(s) de horario (Al aire)</span>
          <span class="dash-item-sub">Emisiones activas superpuestas esta semana · Clic para resolver</span>
        </div>
        <span class="dash-alert-badge dash-alert-urgent">Revisar</span>
      </button>`
    : '<p class="dash-empty-note">Sin choques de horario en programas Al aire esta semana.</p>';

  const redesPorPublicarHtml = alerts.redesPorPublicar.length
    ? alerts.redesPorPublicar
        .map(
          (r) => `
          <li>
            <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-nav="redes">
              <div>
                <span class="dash-item-title">${escapeHtml(r.nombre)}</span>
                <span class="dash-item-sub">Por publicar: ${escapeHtml(r.piezasPendientes.join(', ') || 'Revisar estado')}</span>
              </div>
              <span class="badge badge--proceso">Por publicar</span>
            </button>
          </li>`
        )
        .join('')
    : '<p class="dash-empty-note">Sin material pendiente por publicar en redes.</p>';

  const pendingProgsHtml = alerts.pendingPrograms.length
    ? alerts.pendingPrograms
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

  const hygieneItems = [];
  if (alerts.sinPortadaCount > 0) {
    hygieneItems.push(`
      <li>
        <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-nav="programas">
          <div>
            <span class="dash-item-title">${alerts.sinPortadaCount} programa(s) Al aire sin portada</span>
            <span class="dash-item-sub">Sube una imagen o URL en Programas</span>
          </div>
          <span class="dash-alert-badge">Portada</span>
        </button>
      </li>`);
  }
  if (alerts.sinCategoriaCount > 0) {
    hygieneItems.push(`
      <li>
        <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-nav="programas">
          <div>
            <span class="dash-item-title">${alerts.sinCategoriaCount} programa(s) Al aire sin categoría</span>
            <span class="dash-item-sub">Asigna una categoría válida en Programas</span>
          </div>
          <span class="dash-alert-badge">Categoría</span>
        </button>
      </li>`);
  }
  for (const rot of alerts.rotativosPorVencer) {
    hygieneItems.push(`
      <li>
        <button type="button" class="dash-list-item dash-list-item-clickable" data-dash-program-id="${escapeHtml(rot.ID_Programa)}">
          <div>
            <span class="dash-item-title">${escapeHtml(rot.Nombre_Programa)}</span>
            <span class="dash-item-sub">Rotativo · Vence ${escapeHtml(formatDateShort(rot.Fecha_Limite))}</span>
          </div>
          <span class="dash-alert-badge ${rot.daysLeft <= 2 ? 'dash-alert-urgent' : ''}">${escapeHtml(rot.badgeText)}</span>
        </button>
      </li>`);
  }
  const hygieneHtml = hygieneItems.length
    ? hygieneItems.join('')
    : '<p class="dash-empty-note">Catálogo al día y sin rotativos próximos a vencer.</p>';

  const totalAlertsCount =
    (alerts.weekCollisions > 0 ? 1 : 0) +
    alerts.redesPorPublicar.length +
    alerts.pendingPrograms.length +
    hygieneItems.length;

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <h2 class="dash-card-title">Centro de Alertas y Tareas</h2>
        <span class="dash-card-subtitle">${totalAlertsCount} ítems</span>
      </div>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Choques de horario (Al aire)</span>
          <span>${alerts.weekCollisions}</span>
        </div>
        ${collisionHtml}
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Material en Control de Redes</span>
          <span>${alerts.redesPorPublicarTotal} por publicar · ${alerts.redesEnProcesoCount} en proceso</span>
        </div>
        <ul class="dash-list">${redesPorPublicarHtml}</ul>
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Programas por activar</span>
          <span>${alerts.pendingProgramsTotal}</span>
        </div>
        <ul class="dash-list">${pendingProgsHtml}</ul>
      </section>

      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Higiene del catálogo y Rotativos</span>
          <span>${hygieneItems.length}</span>
        </div>
        <ul class="dash-list">${hygieneHtml}</ul>
      </section>
    </article>
  `;
}

function dashRenderStatsSvgChart(stats) {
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

function dashRenderDonutSvgChart(donut) {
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
          <button type="button" class="dash-mode-btn ${donut.mode === 'tipo' ? 'is-active' : ''}" data-dash-donut-mode="tipo">Tipo</button>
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

function dashRenderBreakdownBlock(breakdown) {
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
            `<span class="dash-type-chip" style="border-left:3px solid ${escapeHtml(t.color)};"><strong>${t.count}</strong> · ${escapeHtml(t.tipo)}</span>`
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

function dashRenderTodaySchedule(scheduleSummary) {
  const todayHtml = scheduleSummary.todayBlocks.length
    ? scheduleSummary.todayBlocks
        .map((b) => {
          const stateCls = b.isLiveNow ? 'is-live-now' : b.isNextUp ? 'is-next-up' : '';
          const stateBadge = b.isLiveNow
            ? '<span class="badge badge--aire">En emisión</span>'
            : b.isNextUp
              ? '<span class="badge badge--proceso">Próximo</span>'
              : '';
          return `
            <li>
              <button type="button" class="dash-list-item dash-list-item-clickable ${stateCls}" data-dash-program-id="${escapeHtml(b.ID_Programa)}">
                <div>
                  <span class="dash-item-title">${escapeHtml(b.Hora_Emision)} · ${escapeHtml(b.programaNombre)}</span>
                  <span class="dash-item-sub">${escapeHtml(b.locutorText)}</span>
                </div>
                <div style="display:flex; align-items:center; gap:var(--space-1); flex-wrap:wrap; justify-content:flex-end;">
                  ${stateBadge}
                  ${
                    b.tipo
                      ? `<span class="badge" style="color:${escapeHtml(b.color)}; border:1px solid ${escapeHtml(b.color)}; background:transparent;">${escapeHtml(b.tipo)}</span>`
                      : ''
                  }
                </div>
              </button>
            </li>`;
        })
        .join('')
    : `<p class="dash-empty-note">No hay emisiones Al aire pautadas para ${escapeHtml(scheduleSummary.todayName)}.</p>`;

  return `
    <article class="dash-card">
      <div class="dash-card-header">
        <div>
          <h2 class="dash-card-title">Parrilla de Hoy (${escapeHtml(scheduleSummary.todayName)})</h2>
          <span class="dash-card-subtitle">${scheduleSummary.todayBlocks.length} emisión(es) activas</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-dash-nav="horarios">Ver calendario</button>
      </div>

      <ul class="dash-list">${todayHtml}</ul>
    </article>
  `;
}

export function renderDashboardView(vm) {
  return `
    <div class="dashboard-layout">
      <aside class="dashboard-left-col">
        ${dashRenderAlertsPanel(vm.alerts)}
      </aside>
      <section class="dashboard-main-col">
        ${dashRenderKpiRow(vm.kpis)}
        ${dashRenderQuickBar()}
        <div class="dash-charts-row">
          ${dashRenderStatsSvgChart(vm.stats)}
          ${dashRenderDonutSvgChart(vm.donut)}
        </div>
        <div class="dash-bottom-row">
          ${dashRenderTodaySchedule(vm.scheduleSummary)}
          ${dashRenderBreakdownBlock(vm.breakdown)}
        </div>
      </section>
    </div>
  `;
}
