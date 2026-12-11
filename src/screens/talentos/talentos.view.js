import {
  escapeHtml,
  getProgramVisualMeta,
  getStatusBadgeClass,
  resolveCoverUrl,
  TIPOS_TALENTO,
} from '../../core/formatters.js';

const TALENTOS_FALLBACK_COVER_URI = resolveCoverUrl('');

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

function renderGroupItems(talentos, selectedId) {
  return talentos
    .map((tal) => {
      const selected = tal.ID_Talento === selectedId ? 'is-selected' : '';
      const hasEmail = Boolean(String(tal.Correo_Electronico || '').trim());
      const mailIcon = hasEmail
        ? '<span title="Tiene correo registrado" aria-label="Con correo" style="font-size:0.8rem;">✉</span>'
        : '';
      const sub = tal.Carrera || tal.Tipo_Talento || 'Sin clasificar';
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
  const groups = [...TIPOS_TALENTO, 'Sin clasificar'];
  const groupsHtml = groups
    .map((tipo) => {
      const items =
        tipo === 'Sin clasificar'
          ? talentos.filter((t) => !TIPOS_TALENTO.includes(String(t.Tipo_Talento || '').trim()))
          : talentos.filter((t) => String(t.Tipo_Talento || '').trim() === tipo);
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
    })
    .join('');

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

function renderMetaField(label, valueHtml) {
  return `
    <div>
      <span class="talento-meta-label">${escapeHtml(label)}</span>
      <span class="talento-meta-value">${valueHtml}</span>
    </div>
  `;
}

function renderRoleSpecificFields(talento) {
  const tipo = String(talento.Tipo_Talento || '').trim();
  const fields = [];
  const decanato = String(talento.Decanato || '').trim();
  const carrera = String(talento.Carrera || '').trim();
  const areaGrado = String(talento.Area_Grado || '').trim();

  if (tipo === 'Estudiante') {
    if (decanato) fields.push(renderMetaField('Decanato', escapeHtml(decanato)));
    if (carrera) fields.push(renderMetaField('Carrera', escapeHtml(carrera)));
  } else if (tipo === 'Profesor') {
    if (decanato) fields.push(renderMetaField('Decanato', escapeHtml(decanato)));
    if (carrera) fields.push(renderMetaField('Carrera', escapeHtml(carrera)));
    if (areaGrado) fields.push(renderMetaField('Área / Grado', escapeHtml(areaGrado)));
  } else if (tipo === 'Invitado') {
    if (areaGrado) fields.push(renderMetaField('Área / Grado', escapeHtml(areaGrado)));
  } else {
    if (decanato) fields.push(renderMetaField('Decanato', escapeHtml(decanato)));
    if (carrera) fields.push(renderMetaField('Carrera', escapeHtml(carrera)));
    if (areaGrado) fields.push(renderMetaField('Área / Grado', escapeHtml(areaGrado)));
  }
  return fields.join('');
}

function renderContactActions(talento) {
  const waUrl = buildWhatsAppUrl(talento.Telefono, talento.Nombre_Completo);
  const gmailUrl = buildGmailComposeUrl(talento.Correo_Electronico);
  const telHref = buildTelHref(talento.Telefono);

  const buttons = [];
  if (waUrl) {
    buttons.push(
      `<a class="btn btn-sm talento-btn-whatsapp" href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>`
    );
  }
  if (gmailUrl) {
    buttons.push(
      `<a class="btn btn-sm talento-btn-gmail" href="${escapeHtml(gmailUrl)}" target="_blank" rel="noopener noreferrer">Gmail</a>`
    );
  }
  if (telHref) {
    buttons.push(
      `<a class="btn btn-secondary btn-sm" href="${escapeHtml(telHref)}">Llamar</a>`
    );
  }

  return buttons.length > 0
    ? `<div class="talento-contact-actions">${buttons.join('')}</div>`
    : '';
}

function renderDetailPanel(talento, totalCount, tiposPrograma = []) {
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
            .map((prog) => {
              const coverSrc = resolveCoverUrl(prog);
              const meta = getProgramVisualMeta(prog, tiposPrograma);
              return `
                <button type="button" class="talento-prog-card hover-lift" data-goto-prog="${escapeHtml(prog.ID_Programa)}">
                  <div class="talento-prog-thumb">
                    <img src="${escapeHtml(coverSrc)}" alt="Portada de ${escapeHtml(prog.Nombre_Programa)}" loading="lazy" onerror="this.onerror=null;this.src='${TALENTOS_FALLBACK_COVER_URI}'" />
                  </div>
                  <div class="talento-prog-info">
                    <strong style="font-size:var(--text-sm);">${escapeHtml(prog.Nombre_Programa)}</strong>
                    <div class="talento-prog-badges">
                      <span class="badge ${getStatusBadgeClass(prog.Estatus)}"><span class="badge-dot"></span>${escapeHtml(prog.Estatus)}</span>
                      ${
                        meta.tipo
                          ? `<span class="badge talento-type-dot-badge" style="--type-color:${escapeHtml(meta.color)};"><span class="badge-dot" style="background:${escapeHtml(meta.color)};"></span>${escapeHtml(meta.tipo)}</span>`
                          : ''
                      }
                    </div>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>`
      : '<p class="form-hint" style="margin-top:0.5rem;">Sin programas asignados actualmente.</p>';

  const telText = String(talento.Telefono || '').trim();
  const telHref = buildTelHref(telText);
  const emailText = String(talento.Correo_Electronico || '').trim();
  const tipoLabel = String(talento.Tipo_Talento || '').trim() || 'Sin clasificar';

  const metaItems = [];
  if (telText) {
    metaItems.push(
      renderMetaField(
        'Teléfono',
        telHref ? `<a href="${escapeHtml(telHref)}">${escapeHtml(telText)}</a>` : escapeHtml(telText)
      )
    );
  }
  if (emailText) {
    metaItems.push(
      renderMetaField(
        'Correo Electrónico',
        `<a href="mailto:${escapeHtml(emailText)}">${escapeHtml(emailText)}</a>`
      )
    );
  }
  const roleHtml = renderRoleSpecificFields(talento);
  if (roleHtml) metaItems.push(roleHtml);

  return `
    <section class="card">
      <div class="talento-detail-header">
        <div>
          <span class="badge badge--info">${escapeHtml(tipoLabel)} · ${escapeHtml(talento.ID_Talento)}</span>
          <h2 style="font-size:var(--text-xl); margin-top:var(--space-2);">${escapeHtml(talento.Nombre_Completo)}</h2>
        </div>
        <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tal-prev" ${totalCount < 2 ? 'disabled' : ''} aria-label="Talento anterior">&lt;</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-tal-next" ${totalCount < 2 ? 'disabled' : ''} aria-label="Talento siguiente">&gt;</button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-talento">Editar</button>
          <button type="button" class="btn btn-danger btn-sm" id="btn-delete-talento">Eliminar</button>
        </div>
      </div>

      ${renderContactActions(talento)}

      ${metaItems.length > 0 ? `<div class="talento-meta-grid">${metaItems.join('')}</div>` : ''}

      <div style="padding-top:var(--space-4); border-top:1px solid var(--color-border-default);">
        <h3 style="font-size:var(--text-sm); font-weight:700;">Programas Asignados (${talento.programasAsignados.length})</h3>
        ${progsHtml}
      </div>
    </section>
  `;
}

export function renderTalentosView(container, talentos, uiState, tiposPrograma = []) {
  const selected = talentos.find((t) => t.ID_Talento === uiState.selectedId) || talentos[0] || null;
  container.innerHTML = `
    <div class="talentos-layout">
      ${renderMasterList(talentos, { ...uiState, selectedId: selected?.ID_Talento || null })}
      <div>${renderDetailPanel(selected, talentos.length, tiposPrograma)}</div>
    </div>
  `;
  return selected;
}
