import { escapeHtml, getStatusBadgeClass, TIPOS_TALENTO } from '../../core/formatters.js';

function renderGroupItems(talentos, selectedId) {
  return talentos
    .map((tal) => {
      const selected = tal.ID_Talento === selectedId ? 'is-selected' : '';
      const mailIcon = tal.Correo_Electronico
        ? '<span title="Tiene correo registrado" aria-label="Con correo" style="font-size:0.8rem;">✉</span>'
        : '';
      const sub = tal.Carrera || tal.Tipo_Talento;
      return `
        <li>
          <button type="button" class="talento-list-item ${selected}" data-select-talento="${escapeHtml(tal.ID_Talento)}">
            <div>
              <div class="talento-item-name">${escapeHtml(tal.Nombre_Completo)}</div>
              <div class="talento-item-sub">${escapeHtml(sub)} · ${tal.programasAsignados.length} prog.</div>
            </div>
            ${mailIcon}
          </button>
        </li>
      `;
    })
    .join('');
}

function renderMasterList(talentos, uiState) {
  const groupsHtml = TIPOS_TALENTO.map((tipo) => {
    const items = talentos.filter((t) => t.Tipo_Talento === tipo);
    if (items.length === 0) return '';
    return `
      <section>
        <div class="talento-group-header">
          <span>${escapeHtml(tipo)}</span>
          <span class="badge badge--info">${items.length}</span>
        </div>
        <ul>${renderGroupItems(items, uiState.selectedId)}</ul>
      </section>
    `;
  }).join('');

  return `
    <aside class="card talentos-master">
      <div class="card-header" style="margin-bottom:0;">
        <h2 class="card-title">Talentos (${talentos.length})</h2>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-talento">+ Nuevo</button>
      </div>
      <input id="talentos-search" type="search" class="input" placeholder="Buscar por nombre o carrera..." value="${escapeHtml(uiState.search)}" aria-label="Buscar talentos" />
      <div class="talentos-list-scroll">
        ${groupsHtml || '<p class="form-hint">No hay talentos que coincidan con la búsqueda.</p>'}
      </div>
    </aside>
  `;
}

function renderAcademicDetails(talento) {
  if (talento.Tipo_Talento === 'Invitado') {
    return `
      <div>
        <span class="talento-meta-label">Perfil</span>
        <span class="talento-meta-value">Invitado externo (sin adscripción académica)</span>
      </div>
    `;
  }
  return `
    <div>
      <span class="talento-meta-label">Decanato</span>
      <span class="talento-meta-value">${escapeHtml(talento.Decanato || '—')}</span>
    </div>
    <div>
      <span class="talento-meta-label">Carrera</span>
      <span class="talento-meta-value">${escapeHtml(talento.Carrera || '—')}</span>
    </div>
    ${
      talento.Tipo_Talento === 'Profesor'
        ? `<div>
            <span class="talento-meta-label">Área / Grado</span>
            <span class="talento-meta-value">${escapeHtml(talento.Area_Grado || '—')}</span>
          </div>`
        : ''
    }
  `;
}

function renderDetailPanel(talento, totalCount) {
  if (!talento) {
    return `
      <section class="empty-state">
        <h3 class="empty-state-title">Selecciona un talento</h3>
        <p class="empty-state-desc">Elige un registro de la lista izquierda para ver su perfil, contacto y programas asignados.</p>
      </section>
    `;
  }

  const progsHtml =
    talento.programasAsignados.length > 0
      ? `<div class="talento-prog-grid">
          ${talento.programasAsignados
            .map(
              (prog) => `
              <button type="button" class="talento-prog-card hover-lift" data-goto-prog="${escapeHtml(prog.ID_Programa)}">
                <strong style="font-size:var(--text-sm);">${escapeHtml(prog.Nombre_Programa)}</strong>
                <span class="badge ${getStatusBadgeClass(prog.Estatus)}"><span class="badge-dot"></span>${escapeHtml(prog.Estatus)}</span>
              </button>
            `
            )
            .join('')}
        </div>`
      : '<p class="form-hint" style="margin-top:0.5rem;">Sin programas asignados actualmente.</p>';

  return `
    <section class="card">
      <div class="talento-detail-header">
        <div>
          <span class="badge badge--info">${escapeHtml(talento.Tipo_Talento)} · ${escapeHtml(talento.ID_Talento)}</span>
          <h2 style="font-size:var(--text-xl); margin-top:var(--space-2);">${escapeHtml(talento.Nombre_Completo)}</h2>
        </div>
        <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tal-prev" ${totalCount < 2 ? 'disabled' : ''} aria-label="Talento anterior">&lt;</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tal-next" ${totalCount < 2 ? 'disabled' : ''} aria-label="Talento siguiente">&gt;</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-talento">Editar</button>
          <button type="button" class="btn btn-danger btn-sm" id="btn-delete-talento">Eliminar</button>
        </div>
      </div>

      <div class="talento-meta-grid">
        <div>
          <span class="talento-meta-label">Teléfono</span>
          <span class="talento-meta-value">
            ${talento.Telefono ? `<a href="tel:${escapeHtml(talento.Telefono)}">${escapeHtml(talento.Telefono)}</a>` : '—'}
          </span>
        </div>
        <div>
          <span class="talento-meta-label">Correo Electrónico</span>
          <span class="talento-meta-value">
            ${talento.Correo_Electronico ? `<a href="mailto:${escapeHtml(talento.Correo_Electronico)}">${escapeHtml(talento.Correo_Electronico)}</a>` : '—'}
          </span>
        </div>
        ${renderAcademicDetails(talento)}
      </div>

      <div style="padding-top:var(--space-4); border-top:1px solid var(--color-border-default);">
        <h3 style="font-size:var(--text-sm); font-weight:700;">Programas Asignados (${talento.programasAsignados.length})</h3>
        ${progsHtml}
      </div>
    </section>
  `;
}

export function renderTalentosView(container, talentos, uiState) {
  const selected = talentos.find((t) => t.ID_Talento === uiState.selectedId) || talentos[0] || null;
  container.innerHTML = `
    <div class="talentos-layout">
      ${renderMasterList(talentos, { ...uiState, selectedId: selected?.ID_Talento || null })}
      <div>${renderDetailPanel(selected, talentos.length)}</div>
    </div>
  `;
  return selected;
}
