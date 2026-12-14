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

export function renderProgramaCard(prog, tiposPrograma = [], categoriasPrograma = []) {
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

/* --- Modal Crear / Editar Programa (UI-2.2C) --- */

const PROG_MOD_STATUS_LIST = [
  { value: 'Al aire', bg: '#219955', dot: '#5EC289', label: 'AL AIRE' },
  { value: 'En proceso', bg: '#E6B941', dot: '#FFDE59', label: 'EN PROCESO' },
  { value: 'Pendientes', bg: '#FF9102', dot: '#FFB85B', label: 'PENDIENTE' },
  { value: 'Salió del aire', bg: '#D62F32', dot: '#FF3131', label: 'SALIÓ DEL AIRE' },
];

export function progModRenderVigenciaChips(fechas = []) {
  if (!fechas.length) {
    return '<span class="form-hint">Sin fechas específicas agregadas.</span>';
  }
  return fechas
    .map(
      (f) => `
      <span class="prog-mod-date-chip">
        <span>${escapeHtml(f)}</span>
        <button type="button" class="prog-mod-date-chip-rm" data-rm-rot-fecha="${escapeHtml(f)}" aria-label="Quitar fecha ${escapeHtml(f)}">×</button>
      </span>
    `
    )
    .join('');
}

export function progModRenderLocutoresOptions(talentos = [], selectedLocutores = new Set(), filter = {}) {
  const term = normalizeTextKey(filter.search || '');
  const decNorm = normalizeTextKey(filter.decanato || '');
  const carNorm = normalizeTextKey(filter.carrera || '');

  const filtered = (talentos || []).filter((t) => {
    if (decNorm && normalizeTextKey(t.Decanato) !== decNorm) return false;
    if (carNorm && normalizeTextKey(t.Carrera) !== carNorm) return false;
    if (term) {
      const hay = normalizeTextKey(`${t.Nombre_Completo} ${t.Tipo_Talento} ${t.Decanato} ${t.Carrera}`);
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return '<span class="form-hint">Sin talentos que coincidan con el filtro.</span>';
  }

  return filtered
    .map((t) => {
      const checked = selectedLocutores.has(t.ID_Talento) ? 'checked' : '';
      return `
        <label class="prog-mod-loc-option">
          <input type="checkbox" value="${escapeHtml(t.ID_Talento)}" ${checked} />
          <span>${escapeHtml(t.Nombre_Completo)}</span>
        </label>
      `;
    })
    .join('');
}

export function progModRenderSelectedLocutoresChips(talentos = [], selectedLocutores = new Set()) {
  const map = new Map((talentos || []).map((t) => [t.ID_Talento, t]));
  const items = Array.from(selectedLocutores)
    .map((id) => map.get(id))
    .filter(Boolean);

  if (items.length === 0) {
    return '<span class="form-hint">Ningún locutor seleccionado aún.</span>';
  }

  return items
    .map(
      (l) => `
      <span class="prog-det-locutor-pill" style="cursor:default;">
        <span class="material-icons" aria-hidden="true">record_voice_over</span>
        <span class="prog-det-locutor-text">
          <span class="prog-det-locutor-name">${escapeHtml(l.Nombre_Completo)}</span>
          ${l.Tipo_Talento ? `<span class="prog-det-locutor-type">${escapeHtml(l.Tipo_Talento)}</span>` : ''}
        </span>
        <button type="button" class="prog-mod-chip-rm" data-rm-locutor="${escapeHtml(l.ID_Talento)}" aria-label="Quitar a ${escapeHtml(l.Nombre_Completo)}">
          <span class="material-icons" aria-hidden="true">close</span>
        </button>
      </span>
    `
    )
    .join('');
}

function progModRenderTimePopoverHtml(dia) {
  const hoursOpts = Array.from({ length: 12 }, (_, i) => i + 1)
    .map((h) => `<option value="${h}" ${h === 8 ? 'selected' : ''}>${h}</option>`)
    .join('');
  const minsOpts = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
    .map((m) => `<option value="${m}" ${m === '00' ? 'selected' : ''}>${m}</option>`)
    .join('');

  return `
    <div class="prog-mod-time-popover" data-time-popover="${escapeHtml(dia)}">
      <div class="prog-mod-time-selects">
        <select class="prog-mod-time-sel" data-tp-hour aria-label="Hora">${hoursOpts}</select>
        <select class="prog-mod-time-sel" data-tp-min aria-label="Minutos">${minsOpts}</select>
        <select class="prog-mod-time-sel" data-tp-ampm aria-label="AM o PM">
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
      <div class="prog-mod-time-actions">
        <button type="button" class="prog-mod-time-act-btn prog-mod-time-act-btn--cancel" data-tp-cancel aria-label="Cancelar hora">
          <span class="material-icons" aria-hidden="true">close</span>
        </button>
        <button type="button" class="prog-mod-time-act-btn prog-mod-time-act-btn--ok" data-tp-ok="${escapeHtml(dia)}" aria-label="Confirmar hora">
          <span class="material-icons" aria-hidden="true">check</span>
        </button>
      </div>
    </div>
  `;
}

export function progModRenderHorariosDaysGrid(horariosDraft = [], activePopoverDay = '') {
  const byDay = new Map(DIAS_SEMANA.map((d) => [normalizeTextKey(d), []]));

  horariosDraft.forEach((h, idx) => {
    const key = normalizeTextKey(h?.Dia_Semana);
    if (!byDay.has(key)) return;
    const norm = normalizeTime12h(h?.Hora_Emision);
    const mins = timeToMinutes(norm) ?? Number.MAX_SAFE_INTEGER;
    byDay.get(key).push({ idx, hora: (norm || h.Hora_Emision).toUpperCase(), mins });
  });

  for (const list of byDay.values()) {
    list.sort((a, b) => a.mins - b.mins);
  }

  return DIAS_SEMANA.map((dia, dayIdx) => {
    const items = byDay.get(normalizeTextKey(dia)) || [];
    const hasHours = items.length > 0;
    const isPopoverOpen = normalizeTextKey(activePopoverDay) === normalizeTextKey(dia);

    const pillsHtml = items
      .map(
        (item) => `
        <div class="prog-mod-hour-pill">
          <span>${escapeHtml(item.hora)}</span>
          <button type="button" class="prog-mod-hour-rm" data-rm-hor="${item.idx}" aria-label="Eliminar ${escapeHtml(item.hora)}">×</button>
        </div>
      `
      )
      .join('');

    const addOrPopoverHtml = isPopoverOpen
      ? progModRenderTimePopoverHtml(dia)
      : `<button type="button" class="prog-mod-add-hour-btn" data-add-day-hor="${escapeHtml(dia)}" title="Agregar hora el ${escapeHtml(dia)}" aria-label="Agregar hora el ${escapeHtml(dia)}">+</button>`;

    return `
      <article class="prog-det-day-card ${hasHours ? 'prog-det-day-card--has-hours' : 'prog-det-day-card--empty'}" data-day-index="${dayIdx}">
        <h4 class="prog-det-day-title">${escapeHtml(dia.toUpperCase())}</h4>
        <div class="prog-mod-hours-list" style="display:flex; flex-direction:column; gap:8px; width:100%; ${hasHours ? '' : 'margin:auto 0;'}">
          ${pillsHtml}
          ${addOrPopoverHtml}
        </div>
      </article>
    `;
  }).join('');
}

export function progModRenderCoverPreviewHtml(prog, pendingCoverFile, coverCleared) {
  if (!coverCleared && pendingCoverFile?.dataUrl) {
    return `
      <img id="prog-cover-preview" class="prog-mod-cover-preview" src="${escapeHtml(pendingCoverFile.dataUrl)}" alt="Vista previa de portada" />
      <button type="button" class="prog-mod-cover-clear" id="prog-cover-clear" title="Quitar portada" aria-label="Quitar portada">
        <span class="material-icons" aria-hidden="true">close</span>
      </button>
    `;
  }

  const hasSavedCover =
    !coverCleared &&
    Boolean(
      String(prog?.Imagen_Portada_Url || '').trim() ||
        String(prog?.Imagen_Portada_FileId || '').trim() ||
        String(prog?.Imagen_Portada || '').trim()
    );

  if (hasSavedCover) {
    return `
      <img id="prog-cover-preview" class="prog-mod-cover-preview" ${buildCoverImgAttrs(prog)} alt="Vista previa de portada" />
      <button type="button" class="prog-mod-cover-clear" id="prog-cover-clear" title="Quitar portada" aria-label="Quitar portada">
        <span class="material-icons" aria-hidden="true">close</span>
      </button>
    `;
  }

  return `<span class="material-icons prog-mod-cover-cam" aria-hidden="true">photo_camera</span>`;
}

export function progModBuildFormBodyHtml({
  prog,
  tipoOptionsList,
  initialTipo,
  initialColor,
  categoriaOptionsList,
  selectedCategoria,
  selectedStatus,
  fechasEspecificas,
  talentos,
  selectedLocutores,
  horariosDraft,
  pendingCoverFile,
  coverCleared,
}) {
  const statusPillsHtml = PROG_MOD_STATUS_LIST.map((st) => {
    const isSel = normalizeTextKey(selectedStatus) === normalizeTextKey(st.value);
    return `
      <button
        type="button"
        class="prog-mod-status-pill ${isSel ? 'is-selected' : ''}"
        style="background-color:${escapeHtml(st.bg)};"
        data-status-val="${escapeHtml(st.value)}"
      >
        <span class="prog-status-dot" style="background-color:${escapeHtml(st.dot)};"></span>
        <span>${escapeHtml(st.label)}</span>
      </button>
    `;
  }).join('');

  return `
    <form id="programa-crud-form" class="prog-mod-form" novalidate>
      <div class="prog-mod-row-3">
        <div>
          <label class="prog-mod-field-label" for="prog-nombre">Nombre del Programa *</label>
          <input id="prog-nombre" class="prog-mod-pill-input" type="text" required placeholder="Nombre del programa..." value="${escapeHtml(prog?.Nombre_Programa || '')}" />
        </div>
        <div>
          <label class="prog-mod-field-label" for="prog-tipo">Tipo de Programa</label>
          <div class="prog-mod-pill-select-wrap">
            <span id="prog-tipo-color-dot" class="prog-mod-tipo-dot" style="background-color:${escapeHtml(initialColor)};" title="Color del tipo"></span>
            <select id="prog-tipo" class="prog-mod-pill-select">
              ${tipoOptionsList
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.Nombre_Tipo)}" ${normalizeTextKey(initialTipo) === normalizeTextKey(t.Nombre_Tipo) ? 'selected' : ''}>${escapeHtml(t.Nombre_Tipo)}</option>`
                )
                .join('')}
            </select>
            <span class="material-icons prog-mod-select-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>
        <div>
          <label class="prog-mod-field-label" for="prog-categoria">Categoría</label>
          <div class="prog-mod-pill-select-wrap">
            <select id="prog-categoria" class="prog-mod-pill-select" style="padding-left:4px;">
              <option value="" ${!selectedCategoria ? 'selected' : ''}>Sin categoría</option>
              ${categoriaOptionsList
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.Nombre_Categoria)}" ${normalizeTextKey(selectedCategoria) === normalizeTextKey(c.Nombre_Categoria) ? 'selected' : ''}>${escapeHtml(c.Nombre_Categoria)}</option>`
                )
                .join('')}
            </select>
            <span class="material-icons prog-mod-select-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>
      </div>

      <div>
        <label class="prog-mod-field-label" for="prog-desc">Descripción</label>
        <textarea id="prog-desc" class="prog-mod-textarea" rows="2" placeholder="Describe el enfoque y contenido del programa...">${escapeHtml(prog?.Descripcion || '')}</textarea>
      </div>

      <div>
        <span class="prog-mod-field-label">Estatus *</span>
        <div class="prog-mod-status-row" id="prog-status-group">
          ${statusPillsHtml}
        </div>
      </div>

      <div>
        <label class="prog-mod-field-label" for="prog-obs">Observaciones / Motivo</label>
        <textarea id="prog-obs" class="prog-mod-textarea" rows="2" placeholder="Motivo del estatus o notas de producción...">${escapeHtml(prog?.Observaciones_Motivo || '')}</textarea>
      </div>

      <div id="prog-vigencia-card" class="prog-mod-vigencia-card" style="display:none;">
        <h3 class="prog-mod-vigencia-title">VIGENCIA DEL PROGRAMA ROTATIVO</h3>
        <div class="prog-mod-vigencia-dates">
          <div>
            <label class="prog-mod-field-label" for="prog-rot-f-inicio">Por periodo — Fecha Inicio</label>
            <input id="prog-rot-f-inicio" class="prog-mod-date-input" type="date" value="${escapeHtml(prog?.Fecha_Inicio || '')}" />
          </div>
          <div>
            <label class="prog-mod-field-label" for="prog-rot-f-limite">Por periodo — Fecha Límite</label>
            <input id="prog-rot-f-limite" class="prog-mod-date-input" type="date" value="${escapeHtml(prog?.Fecha_Limite || '')}" />
          </div>
        </div>
        <div>
          <label class="prog-mod-field-label" for="prog-rot-fecha-input">Por fechas específicas</label>
          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <input id="prog-rot-fecha-input" class="prog-mod-date-input" type="date" style="max-width:12rem;" />
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-rot-fecha">+ Agregar fecha</button>
          </div>
          <div id="prog-rot-fechas-chips" class="rotativo-date-chips" style="margin-top:10px;">
            ${progModRenderVigenciaChips(fechasEspecificas)}
          </div>
        </div>
      </div>

      <div>
        <button type="button" class="prog-mod-section-bar prog-mod-section-bar--toggle" id="prog-loc-toggle" aria-expanded="false">
          <span>LOCUTORES</span>
          <span class="material-icons" aria-hidden="true">expand_circle_down</span>
        </button>

        <div id="prog-loc-panel" class="prog-mod-loc-panel" style="display:none; margin-top:10px;">
          <div class="prog-mod-loc-toolbar">
            <div class="prog-mod-loc-toolbar-left">
              <div class="prog-search-box" id="loc-search-box">
                <span class="material-icons prog-search-icon" id="loc-search-icon" aria-hidden="true">search</span>
                <input id="loc-search" type="text" class="prog-search-input" placeholder="Buscar talento..." autocomplete="off" />
                <button type="button" class="prog-search-clear" id="loc-search-clear" aria-label="Limpiar búsqueda de talentos">
                  <span class="material-icons" aria-hidden="true">close</span>
                </button>
              </div>
              <button type="button" class="prog-filter-toggle" id="loc-filter-toggle" title="Filtrar por decanato o carrera" aria-label="Filtrar talentos">
                <span class="material-icons" aria-hidden="true">filter_list</span>
              </button>
              <div class="prog-filters-drawer" id="loc-filters-drawer">
                <div class="prog-filter-pill">
                  <select id="loc-decanato-filter" class="prog-filter-select" aria-label="Filtrar por decanato"></select>
                  <span class="material-icons prog-filter-arrow" aria-hidden="true">expand_circle_down</span>
                </div>
                <div class="prog-filter-pill">
                  <select id="loc-carrera-filter" class="prog-filter-select" aria-label="Filtrar por carrera"></select>
                  <span class="material-icons prog-filter-arrow" aria-hidden="true">expand_circle_down</span>
                </div>
              </div>
            </div>

            <button type="button" class="btn btn-primary btn-sm" id="btn-open-new-talento">
              <span class="material-icons" aria-hidden="true">add</span>
              <span>NUEVO TALENTO</span>
            </button>
          </div>

          <div id="loc-checkboxes" class="prog-mod-loc-list">
            ${progModRenderLocutoresOptions(talentos, selectedLocutores, {})}
          </div>
        </div>

        <div id="prog-selected-locutores-chips" class="prog-mod-selected-chips" style="margin-top:12px;">
          ${progModRenderSelectedLocutoresChips(talentos, selectedLocutores)}
        </div>
      </div>

      <div id="prog-horarios-box" style="display:none; flex-direction:column; gap:14px;">
        <div class="prog-mod-section-bar">
          <span>HORARIOS DE PROGRAMACIÓN</span>
        </div>
        <div id="prog-hor-days-grid" class="prog-det-days-grid" style="margin:0; max-width:none;">
          ${progModRenderHorariosDaysGrid(horariosDraft, '')}
        </div>
        <div id="prog-hor-collision-notice" class="prog-mod-collision-warn" hidden></div>
      </div>

      <div>
        <div class="prog-mod-section-bar" style="margin-bottom:10px;">
          <span>PORTADA PROGRAMA</span>
        </div>
        <input id="prog-cover-file" type="file" accept="image/*" hidden />
        <div id="prog-cover-dropzone" class="prog-mod-cover-drop" role="button" tabindex="0" aria-label="Seleccionar o arrastrar portada del programa">
          ${progModRenderCoverPreviewHtml(prog, pendingCoverFile, coverCleared)}
        </div>
      </div>
    </form>
  `;
}
