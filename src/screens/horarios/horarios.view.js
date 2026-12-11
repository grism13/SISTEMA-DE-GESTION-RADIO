import { escapeHtml, formatDateShort } from '../../core/formatters.js';

const HOUR_HEIGHT_PX = 56;

function formatHourAxisLabel(hour24) {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${String(h12).padStart(2, '0')}:00 ${period}`;
}

function renderLegend(tiposPrograma) {
  const activeTipos = (tiposPrograma || []).filter((t) => {
    const act = String(t?.Activo ?? 'SI').trim().toUpperCase();
    return act !== 'NO' && act !== 'FALSE';
  });
  if (!activeTipos.length) return '';
  return `
    <div class="horarios-legend" aria-label="Leyenda de tipos de programa">
      ${activeTipos
        .map((t) => {
          const rawColor = String(t?.Color || '').trim();
          const color = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor : '#64748B';
          return `
            <span class="horarios-legend-item">
              <span class="horarios-legend-dot" style="background-color:${escapeHtml(color)};"></span>
              <span>${escapeHtml(t.Nombre_Tipo)}</span>
            </span>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderWeekView(model) {
  const { weekDays, startHour, endHour, nowMinutes, todayIso } = model.weekData;
  const totalHours = endHour - startHour + 1;
  const totalHeight = totalHours * HOUR_HEIGHT_PX;

  const headerHtml = `
    <div class="gcal-week-header">
      <div class="gcal-time-corner"></div>
      ${weekDays
        .map(
          (d) => `
          <div class="gcal-day-header ${d.isToday ? 'is-today' : ''}">
            <span class="gcal-day-name">${escapeHtml(d.shortName)}</span>
            <span class="gcal-day-num">${d.dayNumber}</span>
          </div>
        `
        )
        .join('')}
    </div>
  `;

  const timeLabelsHtml = Array.from({ length: totalHours }, (_, i) => {
    const hour24 = startHour + i;
    const topPx = i * HOUR_HEIGHT_PX;
    return `<div class="gcal-time-label" style="top:${topPx}px;">${escapeHtml(formatHourAxisLabel(hour24))}</div>`;
  }).join('');

  const dayColumnsHtml = weekDays
    .map((d) => {
      const hourSlots = Array.from({ length: totalHours }, (_, i) => {
        const hour24 = startHour + i;
        const topPx = i * HOUR_HEIGHT_PX;
        return `<div class="gcal-hour-slot" style="top:${topPx}px; height:${HOUR_HEIGHT_PX}px;" data-quick-day="${escapeHtml(d.dayName)}" data-quick-time="${escapeHtml(formatHourAxisLabel(hour24))}" title="Agregar horario el ${escapeHtml(d.dayName)} a las ${escapeHtml(formatHourAxisLabel(hour24))}"></div>`;
      }).join('');

      const showNowLine =
        d.dateIso === todayIso &&
        nowMinutes >= startHour * 60 &&
        nowMinutes <= (endHour + 1) * 60;
      const nowTopPx = showNowLine ? ((nowMinutes - startHour * 60) / 60) * HOUR_HEIGHT_PX : 0;

      const eventsHtml = d.events
        .map((ev) => {
          const topPx = ((ev.startMin - startHour * 60) / 60) * HOUR_HEIGHT_PX;
          const heightPx = Math.max((45 / 60) * HOUR_HEIGHT_PX, 36);
          const colWidth = 100 / ev.totalCols;
          const leftPct = ev.colIndex * colWidth;
          const rotTag = ev.isUnconfiguredRotativo ? ' · Rotativo' : '';
          return `
            <button
              type="button"
              class="gcal-event ${ev.hasCollision ? 'is-collision' : ''}"
              style="--event-color:${escapeHtml(ev.color)}; top:${topPx}px; height:${heightPx}px; left:calc(${leftPct}% + 2px); width:calc(${colWidth}% - 4px);"
              data-open-event="${escapeHtml(ev.eventKey)}"
              title="${escapeHtml(ev.hora)} — ${escapeHtml(ev.programName)}"
            >
              <span class="gcal-event-time">
                <span>${escapeHtml(ev.hora)}${escapeHtml(rotTag)}</span>
                ${ev.hasCollision ? '<span class="gcal-event-conflict">⚠ Choque</span>' : ''}
              </span>
              <span class="gcal-event-title">${escapeHtml(ev.programName)}</span>
              ${ev.mainLocutor ? `<span class="gcal-event-sub">${escapeHtml(ev.mainLocutor)}</span>` : ''}
            </button>
          `;
        })
        .join('');

      return `
        <div class="gcal-day-col ${d.isToday ? 'is-today' : ''}" style="height:${totalHeight}px;">
          ${hourSlots}
          ${showNowLine ? `<div class="gcal-now-line" style="top:${nowTopPx}px;"></div>` : ''}
          ${eventsHtml}
        </div>
      `;
    })
    .join('');

  return `
    <div class="gcal-week-wrap">
      <div class="gcal-week-scroll">
        <div class="gcal-week-inner">
          ${headerHtml}
          <div class="gcal-week-body">
            <div class="gcal-time-axis" style="height:${totalHeight}px;">
              ${timeLabelsHtml}
            </div>
            ${dayColumnsHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderMonthView(model) {
  const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const maxVisible = 3;

  const cellsHtml = model.monthData.cells
    .map((cell) => {
      const visible = cell.events.slice(0, maxVisible);
      const hiddenCount = cell.events.length - visible.length;
      const pillsHtml = visible
        .map(
          (ev) => `
          <button
            type="button"
            class="gcal-month-pill ${ev.hasCollision ? 'is-collision' : ''}"
            style="--event-color:${escapeHtml(ev.color)};"
            data-open-event="${escapeHtml(ev.eventKey)}"
            title="${escapeHtml(ev.hora)} — ${escapeHtml(ev.programName)}"
          >
            <span class="gcal-month-pill-time">${escapeHtml(ev.hora.replace(/\s+(AM|PM)$/, '$1'))}</span>
            <span class="gcal-month-pill-name">${escapeHtml(ev.programName)}</span>
          </button>
        `
        )
        .join('');

      return `
        <div
          class="gcal-month-cell ${cell.isOutside ? 'is-outside' : ''} ${cell.isToday ? 'is-today' : ''}"
          data-quick-day="${escapeHtml(cell.dayName)}"
          data-cell-date="${escapeHtml(cell.dateIso)}"
        >
          <div class="gcal-month-cell-top">
            <button
              type="button"
              class="gcal-month-day-btn"
              data-jump-week="${escapeHtml(cell.dateIso)}"
              title="Ver semana del ${escapeHtml(formatDateShort(cell.dateIso))}"
            >${cell.dayNumber}</button>
            ${cell.hasCollision ? '<span style="font-size:0.68rem; color:#b91c1c; font-weight:700;" title="Choque de horario">⚠</span>' : ''}
          </div>
          ${pillsHtml}
          ${
            hiddenCount > 0
              ? `<button type="button" class="gcal-month-more" data-open-day="${escapeHtml(cell.dateIso)}">+${hiddenCount} más</button>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <div class="gcal-month-wrap">
      <div class="gcal-month-weekdays">
        ${weekdays.map((w) => `<div class="gcal-month-weekday">${w}</div>`).join('')}
      </div>
      <div class="gcal-month-grid">
        ${cellsHtml}
      </div>
    </div>
  `;
}

function renderYearView(model) {
  const shortWeekdays = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  return `
    <div class="gcal-year-grid">
      ${model.yearData.months
        .map(
          (m) => `
          <section class="gcal-mini-month">
            <button type="button" class="gcal-mini-month-title" data-jump-month="${m.monthIndex}">
              ${escapeHtml(m.monthName)}
            </button>
            <div class="gcal-mini-grid">
              ${shortWeekdays.map((w) => `<span class="gcal-mini-wd">${w}</span>`).join('')}
              ${m.cells
                .map((c) => {
                  if (!c) return '<span></span>';
                  const classes = [
                    'gcal-mini-day',
                    c.isToday ? 'is-today' : '',
                    c.hasRotativoOrSpecial ? 'is-rotativo' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return `
                    <button
                      type="button"
                      class="${classes}"
                      data-jump-week="${escapeHtml(c.dateIso)}"
                      title="${escapeHtml(formatDateShort(c.dateIso))}${c.eventCount ? ` · ${c.eventCount} emisión(es)` : ''}"
                    >
                      <span>${c.dayNumber}</span>
                      ${c.eventCount > 0 ? '<span class="gcal-mini-day-dot"></span>' : ''}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </section>
        `
        )
        .join('')}
    </div>
  `;
}

export function renderHorariosView(container, model) {
  const {
    uiState,
    rangeTitle,
    onAirProgramas,
    tiposPrograma,
    categoriasPrograma,
    weekCollisions,
  } = model;

  const progOptions = onAirProgramas
    .map(
      (p) =>
        `<option value="${escapeHtml(p.ID_Programa)}" ${uiState.progFilter === p.ID_Programa ? 'selected' : ''}>${escapeHtml(p.Nombre_Programa)}</option>`
    )
    .join('');

  const tipoOptions = (tiposPrograma || [])
    .map((t) => String(t?.Nombre_Tipo || '').trim())
    .filter(Boolean)
    .map(
      (tipo) =>
        `<option value="${escapeHtml(tipo)}" ${uiState.tipoFilter === tipo ? 'selected' : ''}>${escapeHtml(tipo)}</option>`
    )
    .join('');

  const categoriaOptions = (categoriasPrograma || [])
    .map((c) => String(c?.Nombre_Categoria || '').trim())
    .filter(Boolean)
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${uiState.categoriaFilter === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`
    )
    .join('');

  const bodyHtml =
    uiState.viewMode === 'month'
      ? renderMonthView(model)
      : uiState.viewMode === 'year'
        ? renderYearView(model)
        : renderWeekView(model);

  container.innerHTML = `
    <div class="horarios-calendar-shell">
      <div class="horarios-toolbar">
        <div class="horarios-nav-group">
          <button type="button" class="btn btn-secondary btn-sm" id="cal-btn-today">Hoy</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cal-btn-prev" aria-label="Anterior">&lt;</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cal-btn-next" aria-label="Siguiente">&gt;</button>
          <h2 class="horarios-range-title">${escapeHtml(rangeTitle)}</h2>
        </div>

        <div class="horarios-controls">
          <div class="segmented-group" style="display:inline-flex;">
            <button type="button" class="segmented-btn ${uiState.viewMode === 'week' ? 'is-selected' : ''}" data-cal-view="week">Semana</button>
            <button type="button" class="segmented-btn ${uiState.viewMode === 'month' ? 'is-selected' : ''}" data-cal-view="month">Mes</button>
            <button type="button" class="segmented-btn ${uiState.viewMode === 'year' ? 'is-selected' : ''}" data-cal-view="year">Año</button>
          </div>
          <button type="button" class="btn btn-primary" id="btn-new-horario">+ Nuevo Horario</button>
        </div>
      </div>

      <div class="horarios-filters-bar">
        <div class="horarios-filters-inputs">
          <select id="hor-prog-filter" class="select" aria-label="Filtrar por programa">
            <option value="">Todos los programas (Al aire)</option>
            ${progOptions}
          </select>
          <select id="hor-tipo-filter" class="select" aria-label="Filtrar por tipo de programa">
            <option value="">Todos los tipos</option>
            ${tipoOptions}
          </select>
          <select id="hor-categoria-filter" class="select" aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>
            ${categoriaOptions}
          </select>
        </div>

        <div style="display:flex; align-items:center; gap:var(--space-3); flex-wrap:wrap;">
          ${
            uiState.viewMode === 'week' && weekCollisions > 0
              ? `<span class="horarios-collision-pill" role="status">⚠ ${weekCollisions} choque(s) esta semana</span>`
              : ''
          }
          ${renderLegend(tiposPrograma)}
        </div>
      </div>

      ${bodyHtml}
    </div>
  `;
}
