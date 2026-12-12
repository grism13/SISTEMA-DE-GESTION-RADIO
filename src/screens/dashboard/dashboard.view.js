import { escapeHtml, formatDateShort, getStatusBadgeClass } from '../../core/formatters.js';

function dashRenderPendientesPanel(alerts) {
  const sections = [];

  if (alerts.weekCollisions > 0) {
    sections.push(`
      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Choques de horario (Al aire)</span>
          <span class="dash-task-count is-urgent">${alerts.weekCollisions}</span>
        </div>
        <ul class="dash-list">
          <li>
            <button type="button" class="dash-list-item-clickable" data-dash-nav="horarios">
              <div>
                <span class="dash-item-title">⚠ ${alerts.weekCollisions} choque(s) esta semana</span>
                <span class="dash-item-sub">Emisiones Al aire superpuestas · Clic para resolver</span>
              </div>
            </button>
          </li>
        </ul>
      </section>
    `);
  }

  if (alerts.redesPorPublicarTotal > 0 || alerts.redesEnProcesoCount > 0) {
    const redesList = alerts.redesPorPublicar
      .map(
        (r) => `
        <li>
          <button type="button" class="dash-list-item-clickable" data-dash-nav="redes">
            <div>
              <span class="dash-item-title">${escapeHtml(r.nombre)}</span>
              <span class="dash-item-sub">Por publicar: ${escapeHtml(r.piezasPendientes.join(', ') || 'Revisar estado')}</span>
            </div>
            <span class="badge badge--proceso">Publicar</span>
          </button>
        </li>`
      )
      .join('');

    const enProcesoRow =
      alerts.redesEnProcesoCount > 0
        ? `
        <li>
          <button type="button" class="dash-list-item-clickable" data-dash-nav="redes">
            <div>
              <span class="dash-item-title">${alerts.redesEnProcesoCount} programa(s) en proceso</span>
              <span class="dash-item-sub">Material en preparación en Gestión de Contenido</span>
            </div>
          </button>
        </li>`
        : '';

    sections.push(`
      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Gestión de Contenido</span>
          <span class="dash-task-count ${alerts.redesPorPublicarTotal > 0 ? 'is-urgent' : ''}">${alerts.redesPorPublicarTotal + alerts.redesEnProcesoCount}</span>
        </div>
        <ul class="dash-list">${redesList}${enProcesoRow}</ul>
      </section>
    `);
  }

  if (alerts.pendingProgramsTotal > 0) {
    const progsList = alerts.pendingPrograms
      .map(
        (p) => `
        <li>
          <button type="button" class="dash-list-item-clickable" data-dash-program-id="${escapeHtml(p.ID_Programa)}">
            <div>
              <span class="dash-item-title">${escapeHtml(p.Nombre_Programa)}</span>
              <span class="dash-item-sub">${escapeHtml(p.Tipo_Programa || 'Sin tipo')}</span>
            </div>
            <span class="badge ${getStatusBadgeClass(p.Estatus)}">${escapeHtml(p.Estatus)}</span>
          </button>
        </li>`
      )
      .join('');

    sections.push(`
      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Programas por activar</span>
          <span class="dash-task-count">${alerts.pendingProgramsTotal}</span>
        </div>
        <ul class="dash-list">${progsList}</ul>
      </section>
    `);
  }

  const hygieneRows = [];
  if (alerts.sinPortadaCount > 0) {
    hygieneRows.push(`
      <li>
        <button type="button" class="dash-list-item-clickable" data-dash-nav="programas">
          <div>
            <span class="dash-item-title">${alerts.sinPortadaCount} Al aire sin portada</span>
            <span class="dash-item-sub">Sube imagen o URL en Programas</span>
          </div>
        </button>
      </li>
    `);
  }
  if (alerts.sinCategoriaCount > 0) {
    hygieneRows.push(`
      <li>
        <button type="button" class="dash-list-item-clickable" data-dash-nav="programas">
          <div>
            <span class="dash-item-title">${alerts.sinCategoriaCount} Al aire sin categoría</span>
            <span class="dash-item-sub">Asigna categoría en Programas</span>
          </div>
        </button>
      </li>
    `);
  }
  for (const rot of alerts.rotativosPorVencer) {
    hygieneRows.push(`
      <li>
        <button type="button" class="dash-list-item-clickable" data-dash-program-id="${escapeHtml(rot.ID_Programa)}">
          <div>
            <span class="dash-item-title">${escapeHtml(rot.Nombre_Programa)}</span>
            <span class="dash-item-sub">Rotativo · Vence ${escapeHtml(formatDateShort(rot.Fecha_Limite))}</span>
          </div>
          <span class="badge ${rot.daysLeft <= 2 ? 'badge--pendiente' : 'badge--proceso'}">${escapeHtml(rot.badgeText)}</span>
        </button>
      </li>
    `);
  }

  if (hygieneRows.length > 0) {
    sections.push(`
      <section class="dash-task-section">
        <div class="dash-task-heading">
          <span>Catálogo y Rotativos</span>
          <span class="dash-task-count">${hygieneRows.length}</span>
        </div>
        <ul class="dash-list">${hygieneRows.join('')}</ul>
      </section>
    `);
  }

  const bodyHtml = sections.length
    ? sections.join('')
    : `
      <div class="dash-all-clear">
        <span class="material-icons" style="font-size:32px; color:#15803d;" aria-hidden="true">check_circle</span>
        <span>Todo al día</span>
        <span class="form-hint">No hay choques, pendientes ni alertas activas.</span>
      </div>
    `;

  return `
    <article class="dash-pendientes-card">
      <div class="dash-pendientes-pill">PENDIENTES</div>
      <div class="dash-pendientes-scroll">
        ${bodyHtml}
      </div>
    </article>
  `;
}

function dashRenderKpiRow(kpis) {
  return `
    <section class="dash-kpis-row" aria-label="Indicadores clave">
      <button type="button" class="dash-kpi-btn dash-kpi-btn--orange" data-dash-nav="programas">
        <span class="dash-kpi-label">Programas Al Aire</span>
        <strong class="dash-kpi-value">${kpis.alAire}</strong>
      </button>
      <button type="button" class="dash-kpi-btn dash-kpi-btn--orange" data-dash-nav="horarios">
        <span class="dash-kpi-label">Emisiones Semanales Activas</span>
        <strong class="dash-kpi-value">${kpis.emisionesSemanales}</strong>
      </button>
      <button type="button" class="dash-kpi-btn dash-kpi-btn--orange" data-dash-nav="talentos">
        <span class="dash-kpi-label">Talentos Registrados</span>
        <strong class="dash-kpi-value">${kpis.totalTalentos}</strong>
      </button>
      <button type="button" class="dash-kpi-btn dash-kpi-btn--blue" data-dash-nav="redes">
        <span class="dash-kpi-label">Avance en Redes</span>
        <strong class="dash-kpi-value">${kpis.redesCompletos}/${kpis.totalProgramas}</strong>
      </button>
    </section>
  `;
}

function dashRenderProgramsStatsBlock(donut) {
  const total = donut.items.reduce((acc, item) => acc + item.count, 0);
  const cx = 105;
  const cy = 105;
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const nonZero = donut.items.filter((i) => i.count > 0);
  const segments = total
    ? nonZero
        .map((item) => {
          const dash = (item.count / total) * circumference;
          const midAngle = ((offset + dash / 2) / circumference) * Math.PI * 2 - Math.PI / 2;
          const pct = Math.round((item.count / total) * 100);
          const lx = cx + Math.cos(midAngle) * 90;
          const ly = cy + Math.sin(midAngle) * 90;
          const seg = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent" stroke="${escapeHtml(item.color)}" stroke-width="26" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" />`;
          const pctLabel =
            pct >= 6
              ? `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="10.5" font-weight="700" fill="#0F1E36">${pct}%</text>`
              : '';
          offset += dash;
          return seg + pctLabel;
        })
        .join('')
    : `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="transparent" stroke="#EEF3FA" stroke-width="26" />`;

  const legendHtml = donut.items.length
    ? donut.items
        .map((item) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
          return `
            <div class="dash-donut-row">
              <span class="dash-legend-item">
                <span class="dash-legend-dot" style="background-color:${escapeHtml(item.color)};"></span>
                <span>${escapeHtml(item.label)}</span>
              </span>
              <strong>${item.count} (${pct}%)</strong>
            </div>`;
        })
        .join('')
    : '<p class="dash-empty-note">Sin programas registrados.</p>';

  return `
    <section class="dash-section-block">
      <h2 class="dash-section-title">ESTADÍSTICAS DE PROGRAMAS</h2>
      <div class="dash-white-card">
        <div class="dash-donut-wrap">
          <svg class="dash-donut-svg" viewBox="0 0 210 210" role="img" aria-label="Estadísticas de programas">
            ${segments}
            <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="26" font-weight="700" fill="#0E4891">${total}</text>
            <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="10" font-weight="700" fill="#4D6280">PROGRAMAS</text>
          </svg>
          <div class="dash-donut-list">${legendHtml}</div>
        </div>
      </div>
      <div class="dash-pills-center" role="group" aria-label="Modo de estadísticas de programas">
        <button type="button" class="btn-selectable ${donut.mode === 'estatus' ? 'is-active' : ''}" data-dash-donut-mode="estatus">POR ESTADO</button>
        <button type="button" class="btn-selectable ${donut.mode === 'tipo' ? 'is-active' : ''}" data-dash-donut-mode="tipo">POR TIPO</button>
        <button type="button" class="btn-selectable ${donut.mode === 'categoria' ? 'is-active' : ''}" data-dash-donut-mode="categoria">POR CATEGORÍA</button>
      </div>
    </section>
  `;
}

function dashRenderParticipationChartSvg(bars) {
  if (!bars.length) {
    return '<p class="dash-empty-note">No hay talentos registrados en esta categoría.</p>';
  }

  const maxVal = Math.max(1, ...bars.map((b) => b.count));
  const width = 620;
  const rowH = 34;
  const topPad = 14;
  const bottomPad = 46;
  const leftPad = 210;
  const rightPad = 48;
  const plotW = width - leftPad - rightPad;
  const height = topPad + bars.length * rowH + bottomPad;

  const tickCount = Math.min(5, maxVal);
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const val = Math.round((maxVal * i) / tickCount);
    const x = leftPad + (val / maxVal) * plotW;
    return `
      <line x1="${x}" y1="${topPad}" x2="${x}" y2="${topPad + bars.length * rowH}" stroke="#E6EEF8" stroke-width="1" />
      <text x="${x}" y="${topPad + bars.length * rowH + 16}" text-anchor="middle" font-size="10.5" fill="#4D6280">${val}</text>
    `;
  }).join('');

  const barsSvg = bars
    .map((b, idx) => {
      const y = topPad + idx * rowH + 7;
      const barW = Math.max(4, (b.count / maxVal) * plotW);
      const shortLabel = b.label.length > 26 ? `${b.label.slice(0, 25)}…` : b.label;
      return `
        <g>
          <title>${escapeHtml(b.label)}: ${b.count} talento(s) · ${b.programasCount} programa(s)</title>
          <text x="${leftPad - 10}" y="${y + 13}" text-anchor="end" font-size="11.5" font-weight="700" fill="#0F1E36">${escapeHtml(shortLabel)}</text>
          <rect x="${leftPad}" y="${y}" width="${barW}" height="19" rx="5" fill="${escapeHtml(b.color)}" />
          <text x="${leftPad + barW + 8}" y="${y + 13.5}" font-size="11.5" font-weight="700" fill="#0F1E36">${b.count}</text>
        </g>
      `;
    })
    .join('');

  return `
    <div class="dash-part-svg-wrap">
      <svg class="dash-part-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Participación por decanato">
        ${ticks}
        <line x1="${leftPad}" y1="${topPad}" x2="${leftPad}" y2="${topPad + bars.length * rowH}" stroke="#BFCFE3" stroke-width="1.5" />
        <line x1="${leftPad}" y1="${topPad + bars.length * rowH}" x2="${width - rightPad}" y2="${topPad + bars.length * rowH}" stroke="#BFCFE3" stroke-width="1.5" />
        ${barsSvg}
        <text x="14" y="${topPad + (bars.length * rowH) / 2}" transform="rotate(-90 14 ${topPad + (bars.length * rowH) / 2})" text-anchor="middle" font-size="10" font-weight="700" fill="#0E4891" letter-spacing="1">DECANATOS</text>
        <text x="${leftPad + plotW / 2}" y="${height - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="#0E4891" letter-spacing="1">PARTICIPACIÓN</text>
      </svg>
    </div>
  `;
}

function dashRenderParticipationBlock(part) {
  const innerContent =
    part.mode === 'invitado'
      ? `
        <div class="dash-invitados-grid">
          <div class="dash-inv-card dash-inv-card--orange">
            <span class="dash-kpi-label">Talentos Invitados</span>
            <strong class="dash-kpi-value">${part.invitados.totalTalentos}</strong>
          </div>
          <div class="dash-inv-card dash-inv-card--blue">
            <span class="dash-kpi-label">Programas con Invitados</span>
            <strong class="dash-kpi-value">${part.invitados.totalProgramas}</strong>
            <span class="dash-inv-sub">${part.invitados.alAireProgramas} Al aire</span>
          </div>
        </div>
      `
      : dashRenderParticipationChartSvg(part.bars);

  return `
    <section class="dash-section-block">
      <h2 class="dash-section-title">ESTADÍSTICAS DE PARTICIPACIÓN</h2>
      <div class="dash-white-card">
        ${innerContent}
      </div>
      <div class="dash-pills-center" role="group" aria-label="Tipo de talento en participación">
        <button type="button" class="btn-selectable ${part.mode === 'estudiante' ? 'is-active' : ''}" data-dash-part-mode="estudiante">ESTUDIANTES</button>
        <button type="button" class="btn-selectable ${part.mode === 'profesor' ? 'is-active' : ''}" data-dash-part-mode="profesor">PROFESOR</button>
        <button type="button" class="btn-selectable ${part.mode === 'invitado' ? 'is-active' : ''}" data-dash-part-mode="invitado">INVITADOS</button>
      </div>
    </section>
  `;
}

function dashRenderTodayBanner(todayDayUpper) {
  return `
    <section class="dash-today-banner" aria-label="Programación de hoy">
      <div class="dash-today-text">
        <span class="dash-today-line1">PROGRAMACIÓN DE</span>
        <span class="dash-today-line2">HOY<span class="dash-today-day">${escapeHtml(todayDayUpper)}</span></span>
      </div>
      <button
        type="button"
        class="dash-today-cal-btn"
        data-dash-nav="horarios"
        title="Ver programación semanal"
        aria-label="Ir a Programación"
      >
        <span class="material-icons" aria-hidden="true">calendar_month</span>
      </button>
    </section>
  `;
}

export function renderDashboardView(vm) {
  return `
    <div class="dashboard-layout">
      <aside class="dashboard-left-col">
        ${dashRenderPendientesPanel(vm.alerts)}
      </aside>
      <section class="dashboard-main-col">
        ${dashRenderKpiRow(vm.kpis)}
        ${dashRenderProgramsStatsBlock(vm.donut)}
        ${dashRenderParticipationBlock(vm.participation)}
        ${dashRenderTodayBanner(vm.todayDayUpper)}
      </section>
    </div>
  `;
}
