import { escapeHtml, normalizeTextKey } from '../../core/formatters.js';
import { renderProgramaCard } from '../programas/programas.view.js';

const TAL_GROUP_ORDER = ['Estudiante', 'Profesor', 'Invitado'];

const TAL_WHATSAPP_SVG =
  '<svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.03 2a9.93 9.93 0 0 0-8.57 14.95L2 22l5.2-1.36A9.93 9.93 0 1 0 12.03 2Zm5.78 14.07c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.22-4.96-4.42-.15-.2-1.18-1.57-1.18-3 0-1.43.75-2.13 1.02-2.42.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.59.82 2 .89 2.15.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.36 1.46.3.15.47.13.64-.08.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.5.22.57.34.07.13.07.73-.17 1.41Z"/></svg>';

export function normalizeWhatsAppDigits(telefono) {
  const digits = String(telefono || '').replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits) || digits.length < 10) return '';
  if (digits.length === 11 && digits.startsWith('0')) {
    return `58${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('4')) {
    return `58${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(telefono, nombre = '') {
  const digits = normalizeWhatsAppDigits(telefono);
  if (!digits) return '';
  const cleanName = String(nombre || '').trim();
  const message = `Hola ${cleanName}, te escribimos desde el equipo de Unimar Radio Global.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildGmailComposeUrl(correo) {
  const clean = String(correo || '').trim();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return '';
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(clean)}&su=${encodeURIComponent('Unimar Radio Global')}`;
}

export function buildTelHref(telefono) {
  const digits = normalizeWhatsAppDigits(telefono);
  if (!digits) return '';
  return `tel:+${digits}`;
}

export function talGetOrderedFirstId(talentos = []) {
  for (const tipo of TAL_GROUP_ORDER) {
    const match = talentos.find(
      (t) => normalizeTextKey(t?.Tipo_Talento) === normalizeTextKey(tipo)
    );
    if (match) return match.ID_Talento;
  }
  return talentos[0]?.ID_Talento || null;
}

function talRenderGroupItems(items, selectedId) {
  return items
    .map((tal) => {
      const isActive = tal.ID_Talento === selectedId;
      const isInvitado = normalizeTextKey(tal.Tipo_Talento) === 'invitado';
      const carrera = String(tal.Carrera || '').trim();
      const showCarrera = !isInvitado && Boolean(carrera);

      return `
        <li>
          <button
            type="button"
            class="tal-item-btn ${isActive ? 'is-active' : ''}"
            data-select-talento="${escapeHtml(tal.ID_Talento)}"
          >
            <span class="material-icons" aria-hidden="true">record_voice_over</span>
            <span class="tal-item-text">
              <span class="tal-item-name">${escapeHtml(tal.Nombre_Completo)}</span>
              ${showCarrera ? `<span class="tal-item-carrera">${escapeHtml(carrera)}</span>` : ''}
            </span>
          </button>
        </li>
      `;
    })
    .join('');
}

export function talRenderListGroups(talentos = [], selectedId = null) {
  const groups = [...TAL_GROUP_ORDER, 'Otros'];
  const html = groups
    .map((tipo) => {
      const items =
        tipo === 'Otros'
          ? talentos.filter(
              (t) =>
                !TAL_GROUP_ORDER.some(
                  (g) => normalizeTextKey(g) === normalizeTextKey(t?.Tipo_Talento)
                )
            )
          : talentos.filter(
              (t) => normalizeTextKey(t?.Tipo_Talento) === normalizeTextKey(tipo)
            );
      if (items.length === 0) return '';
      return `
        <section>
          <div class="tal-group-header">
            <span class="tal-group-pill">${escapeHtml(tipo.toUpperCase())}</span>
            <span class="tal-group-count">${items.length}</span>
          </div>
          <ul class="tal-group-list">${talRenderGroupItems(items, selectedId)}</ul>
        </section>
      `;
    })
    .join('');

  return html || '<p class="form-hint" style="text-align:center;">No hay talentos que coincidan con el filtro.</p>';
}

function talRenderMasterPanel(talentos, uiState, decanatosList, carrerasList) {
  const isSearchOpen = Boolean(String(uiState.search || '').trim());
  const isFiltersOpen = Boolean(uiState.filtersOpen);
  const headerClasses = [
    'tal-master-header',
    isSearchOpen ? 'is-search-open' : '',
    isFiltersOpen ? 'is-filters-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const decOpts = [
    '<option value="">Todos los decanatos</option>',
    ...decanatosList.map(
      (d) =>
        `<option value="${escapeHtml(d)}" ${uiState.decanatoFilter === d ? 'selected' : ''}>${escapeHtml(d)}</option>`
    ),
  ].join('');

  const carOpts = [
    '<option value="">Todas las carreras</option>',
    ...carrerasList.map(
      (c) =>
        `<option value="${escapeHtml(c)}" ${uiState.carreraFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
    ),
  ].join('');

  return `
    <aside class="tal-master-card">
      <div class="${headerClasses}" id="tal-master-header">
        <h2 class="tal-master-title">TALENTOS</h2>
        <div class="tal-master-tools">
          <div class="tal-search-box ${isSearchOpen ? 'is-open' : ''}" id="tal-search-box">
            <span class="material-icons tal-search-icon" id="tal-search-icon" aria-hidden="true">search</span>
            <input
              id="talentos-search"
              type="text"
              class="tal-search-input"
              placeholder="Buscar talento..."
              value="${escapeHtml(uiState.search || '')}"
              aria-label="Buscar talentos"
              autocomplete="off"
            />
            <button type="button" class="tal-search-clear" id="tal-search-clear" aria-label="Limpiar búsqueda">
              <span class="material-icons" aria-hidden="true">close</span>
            </button>
          </div>

          <button
            type="button"
            class="tal-tool-circle ${isFiltersOpen ? 'is-active' : ''}"
            id="tal-filter-toggle"
            title="${isFiltersOpen ? 'Ocultar y limpiar filtros' : 'Filtrar por decanato o carrera'}"
            aria-label="Filtrar talentos"
          >
            <span class="material-icons" aria-hidden="true">filter_list</span>
          </button>

          <button
            type="button"
            class="tal-tool-circle tal-tool-circle--orange"
            id="btn-new-talento"
            title="Nuevo talento"
            aria-label="Nuevo talento"
          >
            <span class="material-icons" aria-hidden="true">add</span>
          </button>
        </div>
      </div>

      <div class="tal-filters-drawer ${isFiltersOpen ? 'is-open' : ''}" id="tal-filters-drawer">
        <div class="tal-filter-pill">
          <select id="tal-decanato-filter" class="tal-filter-select" aria-label="Filtrar por decanato">
            ${decOpts}
          </select>
          <span class="material-icons tal-filter-arrow" aria-hidden="true">expand_circle_down</span>
        </div>
        <div class="tal-filter-pill">
          <select id="tal-carrera-filter" class="tal-filter-select" aria-label="Filtrar por carrera">
            ${carOpts}
          </select>
          <span class="material-icons tal-filter-arrow" aria-hidden="true">expand_circle_down</span>
        </div>
      </div>

      <div class="tal-list-scroll" id="tal-list-scroll">
        ${talRenderListGroups(talentos, uiState.selectedId)}
      </div>
    </aside>
  `;
}

function talRenderProfilePanel(talento, tiposPrograma = [], categoriasPrograma = [], enrichedProgsMap = new Map()) {
  if (!talento) {
    return `
      <section class="empty-state">
        <h3 class="empty-state-title">Selecciona un talento</h3>
        <p class="empty-state-desc">Elige un registro del directorio izquierdo para ver su perfil, contacto y participación.</p>
      </section>
    `;
  }

  const tipoLabel = String(talento.Tipo_Talento || 'Talento').trim().toUpperCase();
  const isInvitado = normalizeTextKey(talento.Tipo_Talento) === 'invitado';

  const telText = String(talento.Telefono || '').trim();
  const emailText = String(talento.Correo_Electronico || '').trim();
  const areaGrado = String(talento.Area_Grado || '').trim();
  const decanato = String(talento.Decanato || '').trim();
  const carrera = String(talento.Carrera || '').trim();

  const waUrl = buildWhatsAppUrl(telText, talento.Nombre_Completo);
  const telHref = buildTelHref(telText);
  const mailHref = emailText ? `mailto:${emailText}` : '';

  const contactBtns = [];
  if (waUrl) {
    contactBtns.push(`
      <a class="tal-contact-circle tal-contact-circle--wa" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" title="Enviar WhatsApp" aria-label="Enviar WhatsApp">
        ${TAL_WHATSAPP_SVG}
      </a>
    `);
  }
  if (mailHref) {
    contactBtns.push(`
      <a class="tal-contact-circle tal-contact-circle--mail" href="${escapeHtml(mailHref)}" title="Enviar correo" aria-label="Enviar correo">
        <span class="material-icons" aria-hidden="true">mail</span>
      </a>
    `);
  }
  if (telHref) {
    contactBtns.push(`
      <a class="tal-contact-circle tal-contact-circle--call" href="${escapeHtml(telHref)}" title="Llamar" aria-label="Llamar">
        <span class="material-icons" aria-hidden="true">call</span>
      </a>
    `);
  }

  const infoBlocks = [];
  if (telText) {
    infoBlocks.push(`
      <div class="tal-info-item">
        <span class="tal-info-label">TELÉFONO</span>
        <button type="button" class="tal-info-pill tal-info-pill--copy" data-copy-value="${escapeHtml(telText)}" title="Clic para copiar teléfono">
          <span class="material-icons" aria-hidden="true">call</span>
          <span class="tal-copy-text">${escapeHtml(telText)}</span>
        </button>
      </div>
    `);
  }
  if (emailText) {
    infoBlocks.push(`
      <div class="tal-info-item">
        <span class="tal-info-label">CORREO</span>
        <button type="button" class="tal-info-pill tal-info-pill--copy" data-copy-value="${escapeHtml(emailText)}" title="Clic para copiar correo">
          <span class="material-icons" aria-hidden="true">mail</span>
          <span class="tal-copy-text">${escapeHtml(emailText)}</span>
        </button>
      </div>
    `);
  }
  if (areaGrado) {
    infoBlocks.push(`
      <div class="tal-info-item">
        <span class="tal-info-label">ÁREA / GRADO</span>
        <div class="tal-info-pill">
          <span class="material-icons" aria-hidden="true">workspace_premium</span>
          <span>${escapeHtml(areaGrado)}</span>
        </div>
      </div>
    `);
  }
  if (!isInvitado && decanato) {
    infoBlocks.push(`
      <div class="tal-info-item">
        <span class="tal-info-label">DECANATO</span>
        <div class="tal-info-pill">
          <span class="material-icons" aria-hidden="true">account_balance</span>
          <span>${escapeHtml(decanato)}</span>
        </div>
      </div>
    `);
  }
  if (!isInvitado && carrera) {
    infoBlocks.push(`
      <div class="tal-info-item">
        <span class="tal-info-label">CARRERA</span>
        <div class="tal-info-pill">
          <span class="material-icons" aria-hidden="true">school</span>
          <span>${escapeHtml(carrera)}</span>
        </div>
      </div>
    `);
  }

  const assignedProgs = (talento.programasAsignados || []).map(
    (p) => enrichedProgsMap.get(p.ID_Programa) || p
  );

  const participationHtml =
    assignedProgs.length > 0
      ? `<div class="tal-part-grid">${assignedProgs
          .map((p) => renderProgramaCard(p, tiposPrograma, categoriasPrograma))
          .join('')}</div>`
      : '<p class="form-hint">Este talento aún no tiene programas asignados.</p>';

  return `
    <section class="tal-profile-wrap">
      <div class="tal-profile-topbar">
        <span class="tal-profile-type-pill">${escapeHtml(tipoLabel)}</span>
        <div class="tal-profile-actions">
          <button type="button" class="tal-profile-circle tal-profile-circle--blue" id="btn-edit-talento" title="Editar talento" aria-label="Editar talento">
            <span class="material-icons" aria-hidden="true">edit</span>
          </button>
          <button type="button" class="tal-profile-circle tal-profile-circle--red" id="btn-delete-talento" title="Eliminar talento" aria-label="Eliminar talento">
            <span class="material-icons" aria-hidden="true">delete</span>
          </button>
        </div>
      </div>

      <h2 class="tal-profile-name">${escapeHtml(talento.Nombre_Completo)}</h2>
      <div class="tal-divider"></div>

      ${contactBtns.length > 0 ? `<div class="tal-contact-row">${contactBtns.join('')}</div>` : ''}

      ${infoBlocks.length > 0 ? `<div class="tal-info-flow">${infoBlocks.join('')}</div>` : ''}

      <div class="tal-divider"></div>

      <div>
        <h3 class="tal-part-title">PARTICIPACIÓN</h3>
        ${participationHtml}
      </div>
    </section>
  `;
}

export function renderTalentosView(
  container,
  {
    filteredTalentos,
    selectedTalento,
    uiState,
    decanatosList,
    carrerasList,
    tiposPrograma,
    categoriasPrograma,
    enrichedProgsMap,
  }
) {
  container.innerHTML = `
    <div class="talentos-layout">
      ${talRenderMasterPanel(filteredTalentos, uiState, decanatosList, carrerasList)}
      <div id="tal-profile-region">
        ${talRenderProfilePanel(selectedTalento, tiposPrograma, categoriasPrograma, enrichedProgsMap)}
      </div>
    </div>
  `;
}
