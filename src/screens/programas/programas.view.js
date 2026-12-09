import {
  CATEGORIAS_PROGRAMA,
  ESTATUS_PROGRAMA,
  escapeHtml,
  formatDateShort,
  getStatusBadgeClass,
} from '../../core/formatters.js';

export const FALLBACK_COVER_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" fill="none"><rect width="320" height="180" fill="#E2E8F0"/><circle cx="160" cy="78" r="24" fill="#CBD5E1"/><circle cx="160" cy="78" r="4" fill="#64748B"/><text x="160" y="128" text-anchor="middle" fill="#64748B" font-family="sans-serif" font-size="13" font-weight="600">Sin portada</text></svg>'
  );

function getCampaignBadgeClass(val) {
  if (val === 'Publicado') return 'badge--aire';
  if (val === 'En proceso') return 'badge--proceso';
  return 'badge--pendiente';
}

function renderCard(prog) {
  const coverSrc = prog.Imagen_Portada || FALLBACK_COVER_URI;
  const locutoresText = prog.locutores.length
    ? prog.locutores.map((l) => l.Nombre_Completo).join(', ')
    : 'Sin locutores asignados';

  return `
    <article class="card programa-card hover-lift" data-open-prog="${escapeHtml(prog.ID_Programa)}">
      <div class="programa-cover">
        <img src="${escapeHtml(coverSrc)}" alt="Portada de ${escapeHtml(prog.Nombre_Programa)}" loading="lazy" onerror="this.src='${FALLBACK_COVER_URI}'" />
        <span class="badge ${getStatusBadgeClass(prog.Estatus)} programa-cover-badge">
          <span class="badge-dot"></span>${escapeHtml(prog.Estatus)}
        </span>
      </div>
      <div class="programa-card-body">
        <div class="programa-chips">
          ${prog.Categoria ? `<span class="badge badge--info">${escapeHtml(prog.Categoria)}</span>` : ''}
          ${prog.Tipo_Programa ? `<span class="badge badge--fuera">${escapeHtml(prog.Tipo_Programa)}</span>` : ''}
        </div>
        <h3 class="programa-card-title">${escapeHtml(prog.Nombre_Programa)}</h3>
        <p class="programa-card-desc">${escapeHtml(prog.Descripcion || 'Sin descripción registrada.')}</p>
        <p class="form-hint" style="margin-top:auto;"><strong>Locutores:</strong> ${escapeHtml(locutoresText)}</p>
        <div class="programa-chips">
          <span class="badge ${getCampaignBadgeClass(prog.Pub_Historia)}">Hist: ${escapeHtml(prog.Pub_Historia || 'Pendiente')}</span>
          <span class="badge ${getCampaignBadgeClass(prog.Pub_Feed)}">Feed: ${escapeHtml(prog.Pub_Feed || 'Pendiente')}</span>
          <span class="badge ${getCampaignBadgeClass(prog.Pub_Video_Promo)}">Video: ${escapeHtml(prog.Pub_Video_Promo || 'Pendiente')}</span>
        </div>
      </div>
      <div class="programa-card-footer" data-no-open>
        <span class="form-hint">${prog.horarios.length} horario(s)</span>
        <div style="display:flex; gap:var(--space-2);">
          <button type="button" class="btn btn-secondary btn-sm" data-edit-prog="${escapeHtml(prog.ID_Programa)}">Editar</button>
          <button type="button" class="btn btn-danger btn-sm" data-del-prog="${escapeHtml(prog.ID_Programa)}">Eliminar</button>
        </div>
      </div>
    </article>
  `;
}

export function renderProgramasGridView(container, programas, uiState) {
  const statusOptions = ESTATUS_PROGRAMA.map(
    (st) => `<option value="${st}" ${uiState.statusFilter === st ? 'selected' : ''}>${st}</option>`
  ).join('');
  const catOptions = CATEGORIAS_PROGRAMA.map(
    (cat) => `<option value="${cat}" ${uiState.catFilter === cat ? 'selected' : ''}>${cat}</option>`
  ).join('');

  container.innerHTML = `
    <div class="programas-toolbar">
      <div class="programas-filters">
        <input id="prog-search" type="search" class="input" placeholder="Buscar programa o locutor..." value="${escapeHtml(uiState.search)}" aria-label="Buscar programas" />
        <select id="prog-status-filter" class="select" aria-label="Filtrar por estatus">
          <option value="">Todos los estatus</option>
          ${statusOptions}
        </select>
        <select id="prog-cat-filter" class="select" aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          ${catOptions}
        </select>
      </div>
      <button type="button" class="btn btn-primary" id="btn-new-programa">+ Nuevo Programa</button>
    </div>

    ${
      programas.length > 0
        ? `<div class="programas-grid">${programas.map(renderCard).join('')}</div>`
        : `<section class="empty-state">
            <h3 class="empty-state-title">Sin programas para mostrar</h3>
            <p class="empty-state-desc">Ajusta los filtros o crea un nuevo programa radial.</p>
          </section>`
    }
  `;
}

export function renderProgramaDetailView(container, prog, totalCount) {
  const coverSrc = prog.Imagen_Portada || FALLBACK_COVER_URI;
  const locutoresHtml = prog.locutores.length
    ? prog.locutores
        .map(
          (l) => `
          <button type="button" class="locutor-chip" data-goto-talento="${escapeHtml(l.ID_Talento)}">
            <span>${escapeHtml(l.Nombre_Completo)}</span>
            <span class="form-hint">(${escapeHtml(l.Tipo_Talento)})</span>
          </button>
        `
        )
        .join('')
    : '<p class="form-hint">Sin locutores asignados.</p>';

  const horariosRows = prog.horarios.length
    ? prog.horarios
        .map(
          (h) => `
          <tr>
            <td>${escapeHtml(h.ID_Horario)}</td>
            <td>${escapeHtml(h.Dia_Semana)}</td>
            <td>${escapeHtml(h.Hora_Emision)}</td>
          </tr>
        `
        )
        .join('')
    : '<tr><td colspan="3" class="form-hint">Sin horarios asignados.</td></tr>';

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--space-3); margin-bottom:var(--space-4);">
      <button type="button" class="btn btn-secondary btn-sm" id="btn-back-grid">← Volver al catálogo</button>
      <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-prog-prev" ${totalCount < 2 ? 'disabled' : ''}>&lt;</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-prog-next" ${totalCount < 2 ? 'disabled' : ''}>&gt;</button>
        <button type="button" class="btn btn-secondary btn-sm" data-edit-prog="${escapeHtml(prog.ID_Programa)}">Editar</button>
        <button type="button" class="btn btn-danger btn-sm" data-del-prog="${escapeHtml(prog.ID_Programa)}">Eliminar</button>
      </div>
    </div>

    <section class="card form-grid">
      <div class="programa-detail-hero">
        <div class="programa-detail-cover">
          <img src="${escapeHtml(coverSrc)}" alt="Portada de ${escapeHtml(prog.Nombre_Programa)}" onerror="this.src='${FALLBACK_COVER_URI}'" />
        </div>
        <div class="form-grid" style="gap:var(--space-3);">
          <div class="programa-chips">
            <span class="badge ${getStatusBadgeClass(prog.Estatus)}"><span class="badge-dot"></span>${escapeHtml(prog.Estatus)}</span>
            ${prog.Categoria ? `<span class="badge badge--info">${escapeHtml(prog.Categoria)}</span>` : ''}
            ${prog.Tipo_Programa ? `<span class="badge badge--fuera">${escapeHtml(prog.Tipo_Programa)}</span>` : ''}
            <span class="form-hint">${escapeHtml(prog.ID_Programa)}</span>
          </div>
          <h2 style="font-size:var(--text-2xl);">${escapeHtml(prog.Nombre_Programa)}</h2>
          <p style="font-size:var(--text-sm); color:var(--color-text-secondary);">${escapeHtml(prog.Descripcion || 'Sin descripción.')}</p>
          ${
            prog.Observaciones_Motivo
              ? `<p class="form-hint"><strong>Observaciones / Motivo:</strong> ${escapeHtml(prog.Observaciones_Motivo)}</p>`
              : ''
          }
          ${
            prog.Categoria === 'Programación Especial'
              ? `<p class="form-hint"><strong>Vigencia Especial:</strong> ${formatDateShort(prog.Fecha_Inicio)} → ${formatDateShort(prog.Fecha_Limite)}</p>`
              : ''
          }
          <div class="programa-chips">
            <span class="badge ${getCampaignBadgeClass(prog.Pub_Historia)}">Historia: ${escapeHtml(prog.Pub_Historia || 'Pendiente')}</span>
            <span class="badge ${getCampaignBadgeClass(prog.Pub_Feed)}">Feed: ${escapeHtml(prog.Pub_Feed || 'Pendiente')}</span>
            <span class="badge ${getCampaignBadgeClass(prog.Pub_Video_Promo)}">Video Promo: ${escapeHtml(prog.Pub_Video_Promo || 'Pendiente')}</span>
          </div>
        </div>
      </div>

      <div>
        <h3 style="font-size:var(--text-sm); font-weight:700; margin-bottom:var(--space-2);">Perfiles de Locutores</h3>
        <div class="programa-chips">${locutoresHtml}</div>
      </div>

      <div>
        <h3 style="font-size:var(--text-sm); font-weight:700; margin-bottom:var(--space-2);">Horarios de Emisión</h3>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>ID</th><th>Día</th><th>Hora</th></tr></thead>
            <tbody>${horariosRows}</tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}
