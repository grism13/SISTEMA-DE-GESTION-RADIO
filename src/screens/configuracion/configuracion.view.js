import { escapeHtml } from '../../core/formatters.js';

function renderTiposCard(tipos) {
  const rows = tipos.length
    ? tipos
        .map((t) => {
          const isActive = String(t.Activo || 'SI').toUpperCase() !== 'NO' && String(t.Activo).toLowerCase() !== 'false';
          const rawColor = String(t.Color || '').trim();
          const color = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor : '#64748B';
          return `
            <tr>
              <td><code>${escapeHtml(t.ID_Tipo)}</code></td>
              <td><strong>${escapeHtml(t.Nombre_Tipo)}</strong></td>
              <td>
                <span class="tipo-color-pill" style="--pill-color:${escapeHtml(color)};">
                  <span class="tipo-color-dot" style="background-color:${escapeHtml(color)};"></span>
                  <code>${escapeHtml(color.toUpperCase())}</code>
                </span>
              </td>
              <td>
                <span class="badge ${isActive ? 'badge--aire' : 'badge--fuera'}">${isActive ? 'Activo' : 'Inactivo'}</span>
              </td>
              <td class="config-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-tipo="${escapeHtml(t.ID_Tipo)}">Editar</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-tipo="${escapeHtml(t.ID_Tipo)}">Eliminar</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="5" class="form-hint">No hay tipos de programa configurados.</td></tr>';

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Tipos de Programa</h2>
          <p class="form-hint">Catálogo dinámico para <code>CONFIG_TIPOS_PROGRAMA</code></p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-tipo">+ Nuevo Tipo</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>ID</th><th>Nombre</th><th>Color</th><th>Estado</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function isCategoriaActiva(val) {
  const norm = String(val ?? 'TRUE').trim().toLowerCase();
  return norm !== 'false' && norm !== 'no' && norm !== '0';
}

function renderCategoriasCard(categorias) {
  const rows = categorias.length
    ? categorias
        .map((c) => {
          const activa = isCategoriaActiva(c.Activa);
          return `
            <tr>
              <td><code>${escapeHtml(c.ID_Categoria)}</code></td>
              <td><strong>${escapeHtml(c.Nombre_Categoria)}</strong></td>
              <td>
                <span class="badge ${activa ? 'badge--aire' : 'badge--fuera'}">${activa ? 'Activa' : 'Inactiva'}</span>
              </td>
              <td class="config-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-categoria="${escapeHtml(c.ID_Categoria)}">Editar</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-categoria="${escapeHtml(c.ID_Categoria)}">Eliminar</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="4" class="form-hint">No hay categorías de programa configuradas.</td></tr>';

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Categorías de Programas</h2>
          <p class="form-hint">Catálogo dinámico para <code>CONFIG_CATEGORIAS_PROGRAMA</code></p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-categoria">+ Nueva Categoría</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>ID</th><th>Nombre</th><th>Estado</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function cfgBecIsActivo(val) {
  const norm = String(val ?? 'TRUE').trim().toLowerCase();
  return norm !== 'false' && norm !== 'no' && norm !== '0';
}

function cfgBecRenderCard(becarios) {
  const rows = becarios.length
    ? becarios
        .map((b) => {
          const activo = cfgBecIsActivo(b.Activo);
          return `
            <tr>
              <td><code>${escapeHtml(b.ID_Becario)}</code></td>
              <td><strong>${escapeHtml(b.Nombre_Completo)}</strong></td>
              <td>${escapeHtml(b.Area || '—')}</td>
              <td>${escapeHtml(b.Rol || 'Becario')}</td>
              <td>
                <span class="badge ${activo ? 'badge--aire' : 'badge--fuera'}">${activo ? 'Activo' : 'Inactivo'}</span>
              </td>
              <td class="config-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-becario="${escapeHtml(b.ID_Becario)}">Editar</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-becario="${escapeHtml(b.ID_Becario)}">Eliminar</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="6" class="form-hint">No hay becarios o pasantes registrados.</td></tr>';

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Becarios / Pasantes</h2>
          <p class="form-hint">Catálogo dinámico para <code>CONFIG_BECARIOS</code></p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-becario">+ Nuevo Becario</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>ID</th><th>Nombre</th><th>Área</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderCatalogoCard(catalogo) {
  const rows = catalogo.length
    ? catalogo
        .map((c, idx) => {
          const key = `${c.Decanato}||${c.Carrera}`;
          return `
            <tr>
              <td>${escapeHtml(c.Decanato)}</td>
              <td><strong>${escapeHtml(c.Carrera)}</strong></td>
              <td class="config-row-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-edit-cat="${idx}">Editar</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-cat="${escapeHtml(key)}">Eliminar</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="3" class="form-hint">No hay carreras registradas en el catálogo académico.</td></tr>';

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Catálogo Académico</h2>
          <p class="form-hint">Decanatos y carreras para cascada de Talentos (<code>CATALOGO_ACADEMICO</code>)</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-cat">+ Nueva Carrera</button>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Decanato</th><th>Carrera</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

function cfgAdvRenderSection(advInfo) {
  return `
    <details class="cfg-adv-panel">
      <summary class="cfg-adv-summary">
        <div>
          <span class="cfg-adv-title">Configuraciones Avanzadas</span>
          <span class="cfg-adv-subtitle">Conexión técnica de datos · Uso exclusivo de administración</span>
        </div>
        <span class="material-icons" aria-hidden="true" style="color:var(--text-secondary);">expand_more</span>
      </summary>
      <div class="cfg-adv-body">
        <div style="display:flex; flex-direction:column; gap:0.25rem;">
          <span class="badge ${advInfo.badgeClass}" style="align-self:flex-start;">${escapeHtml(advInfo.statusLabel)}</span>
          ${
            advInfo.maskedUrl
              ? `<span class="form-hint">Origen: <code>${escapeHtml(advInfo.maskedUrl)}</code></span>`
              : '<span class="form-hint">Sin URL externa configurada.</span>'
          }
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="cfg-adv-btn-conn">
          Configurar Conexión de Datos
        </button>
      </div>
    </details>
  `;
}

export function renderConfiguracionView(container, tipos, categorias, becarios, catalogo, advInfo) {
  container.innerHTML = `
    <div class="config-grid">
      ${renderTiposCard(tipos)}
      ${renderCategoriasCard(categorias)}
      ${cfgBecRenderCard(becarios)}
      ${renderCatalogoCard(catalogo)}
    </div>
    ${cfgAdvRenderSection(advInfo)}
  `;
}
