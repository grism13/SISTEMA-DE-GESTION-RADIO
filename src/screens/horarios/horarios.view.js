import { DIAS_SEMANA, escapeHtml, getStatusBadgeClass, timeToMinutes } from '../../core/formatters.js';

function groupAndSortByDay(horarios) {
  const byDay = new Map(DIAS_SEMANA.map((d) => [d, []]));
  for (const h of horarios) {
    if (byDay.has(h.Dia_Semana)) {
      byDay.get(h.Dia_Semana).push(h);
    }
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => timeToMinutes(a.Hora_Emision) - timeToMinutes(b.Hora_Emision));
  }
  return byDay;
}

function renderSlotCard(h) {
  const progName = h.programa?.Nombre_Programa || h.ID_Programa;
  const estatus = h.programa?.Estatus || 'Pendientes';
  return `
    <article class="horario-slot ${h.hasCollision ? 'is-collision' : ''}">
      <div class="horario-slot-time">${escapeHtml(h.Hora_Emision)} ${h.hasCollision ? '· ⚠ Choque' : ''}</div>
      <div class="horario-slot-prog">${escapeHtml(progName)}</div>
      <div class="horario-slot-actions">
        <span class="badge ${getStatusBadgeClass(estatus)}" style="font-size:0.65rem; padding:0.1rem 0.45rem;">${escapeHtml(estatus)}</span>
        <div style="display:flex; gap:0.25rem;">
          <button type="button" class="btn btn-ghost btn-sm" data-edit-hor="${escapeHtml(h.ID_Horario)}" title="Editar">✎</button>
          <button type="button" class="btn btn-ghost btn-sm" data-del-hor="${escapeHtml(h.ID_Horario)}" title="Eliminar">✕</button>
        </div>
      </div>
    </article>
  `;
}

function renderGridMode(byDay) {
  const cols = DIAS_SEMANA.map((dia) => {
    const items = byDay.get(dia) || [];
    return `
      <section class="parrilla-col">
        <header class="parrilla-col-header">
          <span>${escapeHtml(dia)}</span>
          <span class="badge badge--info">${items.length}</span>
        </header>
        ${items.length ? items.map(renderSlotCard).join('') : '<p class="form-hint">Sin emisiones</p>'}
      </section>
    `;
  }).join('');

  return `<div class="parrilla-grid">${cols}</div>`;
}

function renderListMode(byDay) {
  const sections = DIAS_SEMANA.map((dia) => {
    const items = byDay.get(dia) || [];
    if (items.length === 0) return '';
    const rows = items
      .map(
        (h) => `
        <tr style="${h.hasCollision ? 'background:var(--color-status-pendiente-bg);' : ''}">
          <td><strong>${escapeHtml(h.Hora_Emision)}</strong></td>
          <td>${escapeHtml(h.programa?.Nombre_Programa || h.ID_Programa)}</td>
          <td>${h.hasCollision ? '<span class="badge badge--pendiente">Choque horario</span>' : '<span class="badge badge--aire">OK</span>'}</td>
          <td style="text-align:right;">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-hor="${escapeHtml(h.ID_Horario)}">Editar</button>
            <button type="button" class="btn btn-danger btn-sm" data-del-hor="${escapeHtml(h.ID_Horario)}">Eliminar</button>
          </td>
        </tr>
      `
      )
      .join('');

    return `
      <section class="card" style="margin-bottom:var(--space-4);">
        <div class="card-header">
          <h3 class="card-title">${escapeHtml(dia)} (${items.length})</h3>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Hora</th><th>Programa</th><th>Estado</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>
    `;
  }).join('');

  return sections || `<section class="empty-state"><h3 class="empty-state-title">Sin horarios</h3><p class="empty-state-desc">No hay bloques registrados con el filtro actual.</p></section>`;
}

export function renderHorariosView(container, horarios, programas, uiState, totalCollisions) {
  const byDay = groupAndSortByDay(horarios);
  const progOptions = programas
    .map((p) => `<option value="${escapeHtml(p.ID_Programa)}" ${uiState.progFilter === p.ID_Programa ? 'selected' : ''}>${escapeHtml(p.Nombre_Programa)}</option>`)
    .join('');

  container.innerHTML = `
    <div class="horarios-toolbar">
      <div class="horarios-controls">
        <select id="hor-prog-filter" class="select" aria-label="Filtrar por programa">
          <option value="">Todos los programas</option>
          ${progOptions}
        </select>
        <label class="locutor-check-item" style="cursor:pointer;">
          <input id="hor-only-collisions" type="checkbox" ${uiState.onlyCollisions ? 'checked' : ''} />
          <span>Solo choques</span>
        </label>
        <div class="segmented-group" style="display:inline-flex;">
          <button type="button" class="segmented-btn ${uiState.viewMode === 'grid' ? 'is-selected' : ''}" data-view-mode="grid">Parrilla</button>
          <button type="button" class="segmented-btn ${uiState.viewMode === 'list' ? 'is-selected' : ''}" data-view-mode="list">Lista por día</button>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="btn-quick-horarios">+ Carga Rápida</button>
    </div>

    ${
      totalCollisions > 0
        ? `<div class="horarios-collision-banner" role="alert">
            <span>Se detectaron <strong>${totalCollisions}</strong> bloque(s) con choque de horario (mismo día y hora).</span>
          </div>`
        : ''
    }

    ${uiState.viewMode === 'grid' ? renderGridMode(byDay) : renderListMode(byDay)}
  `;
}
