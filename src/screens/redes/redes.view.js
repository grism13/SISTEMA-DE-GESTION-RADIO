import { ESTATUS_PROGRAMA, escapeHtml, getStatusBadgeClass, normalizeTextKey } from '../../core/formatters.js';

const REDES_FOTO_OPTIONS = ['Sin empezar', 'Listo'];
const REDES_PIECE_OPTIONS = ['Sin empezar', 'Listo', 'Por publicar', 'Publicado'];
const REDES_ESTADOS_GENERALES = ['Sin empezar', 'En proceso', 'Por publicar', 'Completo'];

function redesGetPieceSelectClass(value) {
  const norm = normalizeTextKey(value);
  if (norm === 'publicado') return 'is-publicado';
  if (norm === 'por publicar') return 'is-por-publicar';
  if (norm === 'listo') return 'is-listo';
  return '';
}

function redesGetEstadoGeneralBadgeClass(estado) {
  const norm = normalizeTextKey(estado);
  if (norm === 'completo') return 'badge--aire';
  if (norm === 'por publicar') return 'badge--proceso';
  if (norm === 'en proceso') return 'badge--info';
  return 'badge--fuera';
}

function redesRenderPieceSelect(idPrograma, field, currentVal, options) {
  const optsHtml = options
    .map(
      (opt) =>
        `<option value="${escapeHtml(opt)}" ${normalizeTextKey(currentVal) === normalizeTextKey(opt) ? 'selected' : ''}>${escapeHtml(opt)}</option>`
    )
    .join('');

  return `
    <select
      class="select redes-piece-select ${redesGetPieceSelectClass(currentVal)}"
      data-piece-prog="${escapeHtml(idPrograma)}"
      data-piece-field="${escapeHtml(field)}"
      aria-label="${escapeHtml(field)}"
    >
      ${optsHtml}
    </select>
  `;
}

function redesRenderDriveActions(item, compact = false) {
  const hasVideo = Boolean(item.Video_Drive_Url);
  const folderLabel = compact ? '📁 Carpeta' : '📁 Carpeta Drive';
  const syncLabel = compact ? '🔄 Sincronizar' : '🔄 Sincronizar / Archivos';

  return `
    <div class="redes-drive-actions">
      <button
        type="button"
        class="btn btn-sm ${hasVideo ? 'btn-primary' : 'btn-secondary'}"
        data-open-video="${escapeHtml(item.ID_Programa)}"
        ${hasVideo ? '' : 'disabled title="Sube un video a la carpeta y pulsa Sincronizar Drive, o pega un enlace"'}
      >▶ Abrir video</button>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        data-open-folder="${escapeHtml(item.ID_Programa)}"
        title="${item.Carpeta_Drive_Url ? 'Abrir subcarpeta en Drive' : 'Crear o ubicar subcarpeta en Drive'}"
      >${folderLabel}</button>
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        data-sync-files="${escapeHtml(item.ID_Programa)}"
      >${syncLabel}</button>
    </div>
  `;
}

function redesRenderAllProgramsTable(items) {
  if (items.length === 0) {
    return `
      <section class="empty-state">
        <h3 class="empty-state-title">Sin programas para mostrar</h3>
        <p class="empty-state-desc">Ajusta la búsqueda o los filtros activos.</p>
      </section>
    `;
  }

  const rowsHtml = items
    .map((item) => {
      const prog = item.programa;
      return `
        <tr>
          <td>
            <div class="redes-table-prog">
              <strong>${escapeHtml(prog.Nombre_Programa)}</strong>
              <div class="redes-table-prog-meta">
                <span class="badge ${getStatusBadgeClass(prog.Estatus)}">${escapeHtml(prog.Estatus)}</span>
                ${
                  item.tipo
                    ? `<span class="badge" style="color:${escapeHtml(item.color)}; border:1px solid ${escapeHtml(item.color)}; background:transparent;">${escapeHtml(item.tipo)}</span>`
                    : ''
                }
              </div>
            </div>
          </td>
          <td>${redesRenderPieceSelect(item.ID_Programa, 'Foto', item.Foto, REDES_FOTO_OPTIONS)}</td>
          <td>${redesRenderPieceSelect(item.ID_Programa, 'Historia_Horario', item.Historia_Horario, REDES_PIECE_OPTIONS)}</td>
          <td>${redesRenderPieceSelect(item.ID_Programa, 'Post', item.Post, REDES_PIECE_OPTIONS)}</td>
          <td>${redesRenderPieceSelect(item.ID_Programa, 'Video_Promocional', item.Video_Promocional, REDES_PIECE_OPTIONS)}</td>
          <td>
            <span class="badge ${redesGetEstadoGeneralBadgeClass(item.Estado_General)}">${escapeHtml(item.Estado_General)}</span>
          </td>
          <td>
            <div class="redes-notes-cell">
              ${
                item.Notas_Pendientes
                  ? `<span class="redes-notes-snippet" title="${escapeHtml(item.Notas_Pendientes)}">${escapeHtml(item.Notas_Pendientes)}</span>`
                  : '<span class="form-hint">Sin notas</span>'
              }
              <button type="button" class="btn btn-ghost btn-sm" style="align-self:flex-start; padding:0.1rem 0.35rem;" data-edit-notes="${escapeHtml(item.ID_Programa)}">✎ Notas</button>
            </div>
          </td>
          <td>${redesRenderDriveActions(item)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="card" style="padding:0; overflow:hidden;">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Programa</th>
              <th>Foto</th>
              <th>Historia Horario</th>
              <th>Post</th>
              <th>Video Promo</th>
              <th>Estado General</th>
              <th>Notas</th>
              <th>Drive / Video</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;
}

function redesRenderQueueView(items, uiState) {
  const queueHeader = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--space-2); margin-bottom:var(--space-2);">
      <label class="locutor-check-item" style="cursor:pointer;">
        <input id="redes-queue-include-ready" type="checkbox" ${uiState.includeListoInQueue ? 'checked' : ''} />
        <span>Incluir también piezas en estado Listo</span>
      </label>
      <span class="form-hint">${items.length} programa(s) en cola</span>
    </div>
  `;

  if (items.length === 0) {
    return `
      ${queueHeader}
      <section class="empty-state">
        <h3 class="empty-state-title">Cola por publicar vacía</h3>
        <p class="empty-state-desc">No hay programas con piezas en estado "Por publicar"${uiState.includeListoInQueue ? ' o "Listo"' : ''}.</p>
      </section>
    `;
  }

  const cardsHtml = items
    .map((item) => {
      const prog = item.programa;
      const scheduleLabel = item.primarySchedule
        ? `${item.primarySchedule.Dia_Semana} · ${item.primarySchedule.Hora_Emision} (${item.horariosCount} ${item.horariosCount === 1 ? 'emisión' : 'emisiones'})`
        : 'Sin horario asignado';

      const quickButtons = [];
      const checkTargets = [
        { field: 'Historia_Horario', label: 'Historia Horario', targetValue: 'Publicado' },
        { field: 'Post', label: 'Post', targetValue: 'Publicado' },
        { field: 'Video_Promocional', label: 'Video Promo', targetValue: 'Publicado' },
      ];
      for (const t of checkTargets) {
        const val = item[t.field];
        const norm = normalizeTextKey(val);
        if (norm === 'por publicar' || (uiState.includeListoInQueue && norm === 'listo')) {
          quickButtons.push(`
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-quick-publish="${escapeHtml(item.ID_Programa)}"
              data-quick-field="${escapeHtml(t.field)}"
              data-quick-val="Publicado"
            >✓ Marcar ${escapeHtml(t.label)} como Publicado</button>
          `);
        }
      }
      if (uiState.includeListoInQueue && normalizeTextKey(item.Foto) === 'sin empezar') {
        quickButtons.push(`
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-quick-publish="${escapeHtml(item.ID_Programa)}"
            data-quick-field="Foto"
            data-quick-val="Listo"
          >✓ Marcar Foto como Listo</button>
        `);
      }

      return `
        <article class="card redes-queue-card">
          <div class="redes-queue-header">
            <div style="display:flex; flex-direction:column; gap:0.3rem;">
              <div style="display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap;">
                <strong style="font-size:var(--text-base);">${escapeHtml(prog.Nombre_Programa)}</strong>
                <span class="badge ${getStatusBadgeClass(prog.Estatus)}">${escapeHtml(prog.Estatus)}</span>
                <span class="badge ${redesGetEstadoGeneralBadgeClass(item.Estado_General)}">${escapeHtml(item.Estado_General)}</span>
              </div>
              <div style="display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap;">
                <span class="redes-queue-schedule">🕒 ${escapeHtml(scheduleLabel)}</span>
                ${
                  item.Notas_Pendientes
                    ? `<span class="form-hint"><strong>Nota:</strong> ${escapeHtml(item.Notas_Pendientes)}</span>`
                    : ''
                }
              </div>
            </div>
            ${redesRenderDriveActions(item, true)}
          </div>

          <div class="redes-queue-pieces">
            <span class="form-hint"><strong>Foto:</strong> ${escapeHtml(item.Foto)}</span>
            <span class="form-hint">· <strong>Historia:</strong> ${escapeHtml(item.Historia_Horario)}</span>
            <span class="form-hint">· <strong>Post:</strong> ${escapeHtml(item.Post)}</span>
            <span class="form-hint">· <strong>Video:</strong> ${escapeHtml(item.Video_Promocional)}</span>
          </div>

          ${
            quickButtons.length > 0
              ? `<div class="redes-queue-pieces">${quickButtons.join('')}</div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  return `${queueHeader}<div class="redes-queue-list">${cardsHtml}</div>`;
}

export function renderRedesView(container, model) {
  const { items, kpis, uiState } = model;

  const kpiCards = [
    { key: 'Completo', label: 'Completos', value: kpis.Completo },
    { key: 'Por publicar', label: 'Por publicar', value: kpis['Por publicar'] },
    { key: 'En proceso', label: 'En proceso', value: kpis['En proceso'] },
    { key: 'Sin empezar', label: 'Sin empezar', value: kpis['Sin empezar'] },
  ];

  const estadoOptions = REDES_ESTADOS_GENERALES.map(
    (est) =>
      `<option value="${escapeHtml(est)}" ${uiState.estadoFilter === est ? 'selected' : ''}>${escapeHtml(est)}</option>`
  ).join('');

  const estatusOptions = ESTATUS_PROGRAMA.map(
    (st) =>
      `<option value="${escapeHtml(st)}" ${uiState.estatusFilter === st ? 'selected' : ''}>${escapeHtml(st)}</option>`
  ).join('');

  container.innerHTML = `
    <div class="redes-shell">
      <div class="redes-kpis">
        ${kpiCards
          .map(
            (k) => `
            <button
              type="button"
              class="redes-kpi-card ${uiState.estadoFilter === k.key ? 'is-active' : ''}"
              data-kpi-filter="${escapeHtml(k.key)}"
            >
              <span class="redes-kpi-label">${escapeHtml(k.label)}</span>
              <span class="redes-kpi-value">${k.value}</span>
            </button>
          `
          )
          .join('')}
      </div>

      <div class="redes-toolbar">
        <div class="segmented-group" style="display:inline-flex;">
          <button type="button" class="segmented-btn ${uiState.mode === 'all' ? 'is-selected' : ''}" data-redes-mode="all">Todos los programas</button>
          <button type="button" class="segmented-btn ${uiState.mode === 'queue' ? 'is-selected' : ''}" data-redes-mode="queue">Cola por publicar (por horario)</button>
        </div>

        <div class="redes-filters">
          <input id="redes-search" type="search" class="input" placeholder="Buscar programa..." value="${escapeHtml(uiState.search)}" aria-label="Buscar programa" />
          <select id="redes-estado-filter" class="select" aria-label="Filtrar por estado general">
            <option value="">Todos los estados</option>
            ${estadoOptions}
          </select>
          <select id="redes-estatus-filter" class="select" aria-label="Filtrar por estatus del programa">
            <option value="">Todos los estatus</option>
            ${estatusOptions}
          </select>
        </div>
      </div>

      ${uiState.mode === 'queue' ? redesRenderQueueView(items, uiState) : redesRenderAllProgramsTable(items)}
    </div>
  `;
}
