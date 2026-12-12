import { brandGetAsset } from '../../core/brand-assets.js';
import {
  DIAS_SEMANA,
  ESTATUS_PROGRAMA,
  escapeHtml,
  getProgramVisualMeta,
  normalizeTextKey,
  normalizeTime12h,
  resolveCoverUrl,
  timeToMinutes,
} from '../../core/formatters.js';

export const FALLBACK_COVER_URI = resolveCoverUrl('');

export function progGetPlaceholderUri() {
  return brandGetAsset('placeholderPrograma') || FALLBACK_COVER_URI;
}

const PROGRAMAS_DAY_ORDER_MAP = new Map(
  DIAS_SEMANA.map((dia, index) => [normalizeTextKey(dia), index])
);

function renderTipoChip(prog, tiposPrograma) {
  const meta = getProgramVisualMeta(prog, tiposPrograma);
  if (!meta.tipo) return '';
  return `<span class="badge programa-type-chip" style="--type-color:${escapeHtml(meta.color)};"><span class="badge-dot" style="background:${escapeHtml(meta.color)};"></span>${escapeHtml(meta.tipo)}</span>`;
}

function getValidCategoriaName(prog, categoriasPrograma = []) {
  const raw = normalizeTextKey(prog?.Categoria);
  if (!raw) return '';
  const match = (categoriasPrograma || []).find(
    (c) => normalizeTextKey(c?.Nombre_Categoria) === raw
  );
  return match ? String(match.Nombre_Categoria || '').trim() : '';
}

function renderCategoriaChip(prog, categoriasPrograma) {
  const nombre = getValidCategoriaName(prog, categoriasPrograma);
  if (!nombre) return '';
  return `<span class="badge badge--info" style="font-weight:500;">${escapeHtml(nombre)}</span>`;
}

function formatRotativoVigencia(prog, tiposPrograma = [], includeList = false) {
  const meta = getProgramVisualMeta(prog, tiposPrograma);
  if (!normalizeTextKey(meta.tipo).includes('rotativo')) return '';

  const fInicio = String(prog?.Fecha_Inicio || '').trim();
  const fLimite = String(prog?.Fecha_Limite || '').trim();
  const fechas = String(prog?.Fechas_Especificas || '')
    .split(',')
    .map((d) => d.trim())
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));

  const parts = [];
  if (fInicio && fLimite) {
    parts.push(`Del ${formatDateShort(fInicio)} al ${formatDateShort(fLimite)}`);
  } else if (fInicio) {
    parts.push(`Desde ${formatDateShort(fInicio)}`);
  } else if (fLimite) {
    parts.push(`Hasta ${formatDateShort(fLimite)}`);
  }

  if (fechas.length > 0) {
    const label = fechas.length === 1 ? '1 fecha específica' : `${fechas.length} fechas específicas`;
    parts.push(includeList ? `${label} (${fechas.map(formatDateShort).join(', ')})` : label);
  }

  return parts.join(' · ');
}

function buildCoverImgAttrs(prog) {
  const resolvedSrc = resolveCoverUrl(prog);
  const placeholderSrc = progGetPlaceholderUri();
  const isPlaceholder = resolvedSrc === FALLBACK_COVER_URI;
  const coverSrc = isPlaceholder ? placeholderSrc : resolvedSrc;
  const fileId = String(prog?.Imagen_Portada_FileId || '').trim();
  const rawImg = String(prog?.Imagen_Portada || '').trim();
  const coverPath = rawImg && !/^(https?:\/\/|data:image\/)/i.test(rawImg) ? rawImg : '';
  const needsFallback =
    isPlaceholder && Boolean(fileId || coverPath)
      ? ' data-cover-needs-fallback="1"'
      : '';
  return `src="${escapeHtml(coverSrc)}" data-cover-file-id="${escapeHtml(fileId)}" data-cover-path="${escapeHtml(coverPath)}"${needsFallback}`;
}

function progGetStatusPillMeta(estatus) {
  const key = normalizeTextKey(estatus);
  if (key === 'al aire') return { bg: '#219955', dot: '#5EC289', label: 'AL AIRE' };
  if (key === 'en proceso') return { bg: '#E6B941', dot: '#FFDE59', label: 'EN PROCESO' };
  if (key === 'pendientes' || key === 'pendiente') {
    return { bg: '#FF9102', dot: '#FFB85B', label: 'PENDIENTE' };
  }
  if (key === 'salio del aire') return { bg: '#D62F32', dot: '#FF3131', label: 'SALIÓ DEL AIRE' };
  return {
    bg: '#0E4891',
    dot: '#93C5FD',
    label: String(estatus || 'SIN ESTATUS').trim().toUpperCase(),
  };
}

function renderProgramaCard(prog, tiposPrograma = [], categoriasPrograma = []) {
  const locutores = Array.isArray(prog.locutores) ? prog.locutores : [];
  const locutoresText = locutores.length
    ? locutores.map((l) => l.Nombre_Completo).filter(Boolean).join(', ')
    : 'Por asignar';

  const statusMeta = progGetStatusPillMeta(prog.Estatus);
  const tipoMeta = getProgramVisualMeta(prog, tiposPrograma);
  const tipoColor =
    tipoMeta.color && tipoMeta.color !== '#64748B' ? tipoMeta.color : '#E6B941';
  const tipoLabel = tipoMeta.tipo || 'PROGRAMA';
  const validCat = getValidCategoriaName(prog, categoriasPrograma);
  const catLabel = validCat || 'SIN CATEGORÍA';
  const catBg = validCat ? '#0E4891' : '#64748B';

  return `
    <article class="prog-card" data-open-prog="${escapeHtml(prog.ID_Programa)}">
      <div class="prog-card-cover">
        <img ${buildCoverImgAttrs(prog)} alt="Portada de ${escapeHtml(prog.Nombre_Programa)}" loading="lazy" />
        <span class="prog-status-pill" style="background-color:${escapeHtml(statusMeta.bg)};">
          <span class="prog-status-dot" style="background-color:${escapeHtml(statusMeta.dot)};"></span>
          <span>${escapeHtml(statusMeta.label)}</span>
        </span>
      </div>
      <div class="prog-card-body">
        <div class="prog-card-pills">
          <span class="prog-meta-pill" style="background-color:${escapeHtml(tipoColor)};">${escapeHtml(tipoLabel)}</span>
          <span class="prog-meta-pill" style="background-color:${escapeHtml(catBg)};">${escapeHtml(catLabel)}</span>
        </div>
        <h3 class="prog-card-title">${escapeHtml(prog.Nombre_Programa)}</h3>
        <p class="prog-card-locutores"><strong>Locutores:</strong> ${escapeHtml(locutoresText)}</p>
        <div class="prog-card-actions" data-no-open>
          <button type="button" class="prog-btn-edit" data-edit-prog="${escapeHtml(prog.ID_Programa)}">
            <span class="material-icons" aria-hidden="true">edit</span>
            <span>EDITAR</span>
          </button>
          <button type="button" class="prog-btn-delete" data-del-prog="${escapeHtml(prog.ID_Programa)}" title="Eliminar programa" aria-label="Eliminar programa">
            <span class="material-icons" aria-hidden="true">delete</span>
          </button>
        </div>
      </div>
    </article>
  `;
}

export function renderProgramasGridCards(programas, tiposPrograma = [], categoriasPrograma = []) {
  return programas.length > 0
    ? `<div class="programas-grid">${programas.map((p) => renderProgramaCard(p, tiposPrograma, categoriasPrograma)).join('')}</div>`
    : `<section class="empty-state">
        <h3 class="empty-state-title">Sin programas para mostrar</h3>
        <p class="empty-state-desc">Ajusta los filtros o crea un nuevo programa radial.</p>
      </section>`;
}

export function renderProgramasGridView(
  container,
  programas,
  uiState,
  tiposPrograma = [],
  categoriasPrograma = []
) {
  const statusOptions = ESTATUS_PROGRAMA.map(
    (st) => `<option value="${escapeHtml(st)}" ${uiState.statusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
  ).join('');

  const tipoMap = new Map();
  for (const t of tiposPrograma || []) {
    const nombre = String(t?.Nombre_Tipo || '').trim();
    if (nombre) tipoMap.set(normalizeTextKey(nombre), nombre);
  }
  for (const p of programas || []) {
    const meta = getProgramVisualMeta(p, tiposPrograma);
    if (meta.tipo && !tipoMap.has(normalizeTextKey(meta.tipo))) {
      tipoMap.set(normalizeTextKey(meta.tipo), meta.tipo);
    }
  }
  const tipoOptions = Array.from(tipoMap.values())
    .map(
      (tipo) =>
        `<option value="${escapeHtml(tipo)}" ${normalizeTextKey(uiState.tipoFilter) === normalizeTextKey(tipo) ? 'selected' : ''}>${escapeHtml(tipo)}</option>`
    )
    .join('');

  const categoriaOptions = (categoriasPrograma || [])
    .map((c) => String(c?.Nombre_Categoria || '').trim())
    .filter(Boolean)
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${normalizeTextKey(uiState.categoriaFilter) === normalizeTextKey(cat) ? 'selected' : ''}>${escapeHtml(cat)}</option>`
    )
    .join('');

  const isSearchOpen = Boolean(String(uiState.search || '').trim());
  const isFiltersOpen = Boolean(uiState.filtersOpen);

  container.innerHTML = `
    <div class="programas-toolbar">
      <div class="prog-toolbar-left">
        <div class="prog-search-box ${isSearchOpen ? 'is-open' : ''}" id="prog-search-box">
          <span class="material-icons prog-search-icon" id="prog-search-icon" aria-hidden="true">search</span>
          <input
            id="prog-search"
            type="text"
            class="prog-search-input"
            placeholder="Buscar un programa o locutor..."
            value="${escapeHtml(uiState.search || '')}"
            aria-label="Buscar programas"
            autocomplete="off"
          />
          <button type="button" class="prog-search-clear" id="prog-search-clear" title="Limpiar búsqueda" aria-label="Limpiar búsqueda">
            <span class="material-icons" aria-hidden="true">close</span>
          </button>
        </div>

        <button
          type="button"
          class="prog-filter-toggle ${isFiltersOpen ? 'is-active' : ''}"
          id="prog-filter-toggle"
          title="${isFiltersOpen ? 'Cerrar y restablecer filtros' : 'Mostrar filtros'}"
          aria-label="Filtros"
          aria-expanded="${isFiltersOpen ? 'true' : 'false'}"
        >
          <span class="material-icons" aria-hidden="true">filter_list</span>
        </button>

        <div class="prog-filters-drawer ${isFiltersOpen ? 'is-open' : ''}" id="prog-filters-drawer">
          <div class="prog-filter-pill">
            <select id="prog-status-filter" class="prog-filter-select" aria-label="Filtrar por estatus">
              <option value="">Todos los estatus</option>
              ${statusOptions}
            </select>
            <span class="material-icons prog-filter-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
          <div class="prog-filter-pill">
            <select id="prog-tipo-filter" class="prog-filter-select" aria-label="Filtrar por tipo de programa">
              <option value="">Todos los tipos</option>
              ${tipoOptions}
            </select>
            <span class="material-icons prog-filter-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
          <div class="prog-filter-pill">
            <select id="prog-categoria-filter" class="prog-filter-select" aria-label="Filtrar por categoría">
              <option value="">Todas las categorías</option>
              ${categoriaOptions}
              <option value="__SIN_CATEGORIA__" ${uiState.categoriaFilter === '__SIN_CATEGORIA__' ? 'selected' : ''}>Sin categoría</option>
            </select>
            <span class="material-icons prog-filter-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="btn-new-programa">
        <span class="material-icons" aria-hidden="true">add</span>
        <span>NUEVO PROGRAMA</span>
      </button>
    </div>

    <div id="prog-grid-region">
      ${renderProgramasGridCards(programas, tiposPrograma, categoriasPrograma)}
    </div>
  `;
}

function progDetGroupHorariosByDay(horarios = []) {
  const byDay = new Map(DIAS_SEMANA.map((d) => [normalizeTextKey(d), []]));
  const seenPerDay = new Map(DIAS_SEMANA.map((d) => [normalizeTextKey(d), new Set()]));

  for (const h of horarios || []) {
    const dayKey = normalizeTextKey(h?.Dia_Semana);
    if (!byDay.has(dayKey)) continue;
    const normHora = normalizeTime12h(h?.Hora_Emision);
    const mins = timeToMinutes(normHora);
    if (!normHora || mins === null) continue;
    const upperHora = normHora.toUpperCase();
    const seen = seenPerDay.get(dayKey);
    if (seen.has(upperHora)) continue;
    seen.add(upperHora);
    byDay.get(dayKey).push({ hora: upperHora, mins });
  }

  for (const list of byDay.values()) {
    list.sort((a, b) => a.mins - b.mins);
  }

  return byDay;
}

export function renderProgramaDetailView(
  container,
  prog,
  totalCount,
  tiposPrograma = [],
  categoriasPrograma = []
) {
  const statusMeta = progGetStatusPillMeta(prog.Estatus);
  const tipoMeta = getProgramVisualMeta(prog, tiposPrograma);
  const tipoColor =
    tipoMeta.color && tipoMeta.color !== '#64748B' ? tipoMeta.color : '#E6B941';
  const tipoLabel = tipoMeta.tipo || 'PROGRAMA';
  const validCat = getValidCategoriaName(prog, categoriasPrograma);
  const catLabel = validCat || 'SIN CATEGORÍA';
  const catBg = validCat ? '#0E4891' : '#64748B';

  const locutores = Array.isArray(prog.locutores) ? prog.locutores : [];
  const locutoresHtml = locutores.length
    ? locutores
        .map(
          (l) => `
          <button type="button" class="prog-det-locutor-pill" data-goto-talento="${escapeHtml(l.ID_Talento)}">
            <span class="material-icons" aria-hidden="true">record_voice_over</span>
            <span class="prog-det-locutor-text">
              <span class="prog-det-locutor-name">${escapeHtml(l.Nombre_Completo)}</span>
              ${l.Tipo_Talento ? `<span class="prog-det-locutor-type">${escapeHtml(l.Tipo_Talento)}</span>` : ''}
            </span>
          </button>
        `
        )
        .join('')
    : `
        <div class="prog-det-locutor-pill is-empty">
          <span class="material-icons" aria-hidden="true">record_voice_over</span>
          <span class="prog-det-locutor-text">
            <span class="prog-det-locutor-name">SIN LOCUTORES ASIGNADOS</span>
          </span>
        </div>
      `;

  const byDay = progDetGroupHorariosByDay(prog.horarios);
  const daysCardsHtml = DIAS_SEMANA.map((dia, idx) => {
    const slots = byDay.get(normalizeTextKey(dia)) || [];
    const hasHours = slots.length > 0;
    const bodyHtml = hasHours
      ? `<div class="prog-det-hours-list">${slots
          .map((s) => `<div class="prog-det-hour-pill">${escapeHtml(s.hora)}</div>`)
          .join('')}</div>`
      : '<div class="prog-det-empty-pill">SIN HORAS ASIGNADAS</div>';

    return `
      <article class="prog-det-day-card ${hasHours ? 'prog-det-day-card--has-hours' : 'prog-det-day-card--empty'}" data-day-index="${idx}">
        <h3 class="prog-det-day-title">${escapeHtml(dia.toUpperCase())}</h3>
        ${bodyHtml}
      </article>
    `;
  }).join('');

  container.innerHTML = `
    <div class="prog-det-topbar">
      <button type="button" class="prog-det-circle-btn" id="btn-back-grid" title="Volver al catálogo" aria-label="Volver al catálogo">
        <span class="material-icons" aria-hidden="true">chevron_left</span>
      </button>
      <div class="prog-det-actions">
        <button type="button" class="prog-det-circle-btn" data-edit-prog="${escapeHtml(prog.ID_Programa)}" title="Editar programa" aria-label="Editar programa">
          <span class="material-icons" aria-hidden="true">edit</span>
        </button>
        <button type="button" class="prog-det-circle-btn prog-det-circle-btn--danger" data-del-prog="${escapeHtml(prog.ID_Programa)}" title="Eliminar programa" aria-label="Eliminar programa">
          <span class="material-icons" aria-hidden="true">delete</span>
        </button>
      </div>
    </div>

    <section class="prog-det-hero">
      <div class="prog-det-cover">
        <img ${buildCoverImgAttrs(prog)} alt="Portada de ${escapeHtml(prog.Nombre_Programa)}" />
      </div>
      <div class="prog-det-info">
        <div class="prog-det-pills">
          <span class="prog-status-pill" style="background-color:${escapeHtml(statusMeta.bg)};">
            <span class="prog-status-dot" style="background-color:${escapeHtml(statusMeta.dot)};"></span>
            <span>${escapeHtml(statusMeta.label)}</span>
          </span>
          <span class="prog-meta-pill" style="background-color:${escapeHtml(tipoColor)};">${escapeHtml(tipoLabel)}</span>
          <span class="prog-meta-pill" style="background-color:${escapeHtml(catBg)};">${escapeHtml(catLabel)}</span>
        </div>
        <h2 class="prog-det-title">${escapeHtml(prog.Nombre_Programa)}</h2>
        <p class="prog-det-desc">${escapeHtml(prog.Descripcion || 'Sin descripción registrada.')}</p>
        <h3 class="prog-det-locutores-label">PERFILES DE LOCUTORES</h3>
        <div class="prog-det-locutores-grid">${locutoresHtml}</div>
      </div>
    </section>

    <div class="prog-det-schedule-banner">HORARIO DE PROGRAMACIÓN</div>

    <section class="prog-det-days-grid" aria-label="Horario semanal del programa">
      ${daysCardsHtml}
    </section>
  `;
}
