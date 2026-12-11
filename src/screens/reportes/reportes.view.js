import { escapeHtml, normalizeTextKey } from '../../core/formatters.js';

function repIsBecarioActivo(b) {
  const raw = b?.Activo;
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  const norm = normalizeTextKey(raw === undefined || raw === '' ? 'true' : raw);
  return norm === 'true' || norm === 'si' || norm === '1';
}

function repFormatBecarioOptionLabel(b) {
  const nombre = String(b?.Nombre_Completo || b?.ID_Becario || '').trim();
  const area = String(b?.Area || '').trim();
  const rol = String(b?.Rol || '').trim();
  if (area && rol) return `${nombre} — ${area} (${rol})`;
  if (area) return `${nombre} — ${area}`;
  if (rol) return `${nombre} (${rol})`;
  return nombre;
}

function repRenderFormFields(fields, draft) {
  return fields
    .map((field) => {
      const value = draft[field.id] || '';
      return `
        <div class="form-field">
          <label class="form-label" for="rep-field-${escapeHtml(field.id)}">${escapeHtml(field.label)}</label>
          <textarea
            id="rep-field-${escapeHtml(field.id)}"
            class="textarea"
            rows="${field.rows || 4}"
            data-rep-field="${escapeHtml(field.id)}"
            placeholder="${escapeHtml(field.placeholder || '')}"
          >${escapeHtml(value)}</textarea>
        </div>
      `;
    })
    .join('');
}

function repRenderBecariosBlock(becarios, actividades) {
  const activeBecarios = (becarios || []).filter(repIsBecarioActivo);

  const emptyCatalogNotice =
    (becarios || []).length === 0
      ? '<p class="form-hint">Aún no hay becarios o pasantes registrados. Pulsa <strong>+ Nuevo becario</strong> para agregar el primero.</p>'
      : '';

  const rowsHtml = (actividades || []).length
    ? actividades
        .map((act, idx) => {
          const selectedId = String(act?.becarioId || '').trim();
          const optionsList = [...activeBecarios];
          if (selectedId && !optionsList.some((b) => b.ID_Becario === selectedId)) {
            const inactiveMatch = (becarios || []).find((b) => b.ID_Becario === selectedId);
            if (inactiveMatch) optionsList.push(inactiveMatch);
          }

          const optionsHtml = optionsList
            .map(
              (b) =>
                `<option value="${escapeHtml(b.ID_Becario)}" ${b.ID_Becario === selectedId ? 'selected' : ''}>${escapeHtml(repFormatBecarioOptionLabel(b))}</option>`
            )
            .join('');

          return `
            <div class="rep-bec-row">
              <div class="rep-bec-row-top">
                <select class="select" data-rep-bec-select="${idx}" aria-label="Seleccionar becario o pasante">
                  <option value="">Selecciona un becario / pasante...</option>
                  ${optionsHtml}
                </select>
                <button type="button" class="btn btn-ghost btn-sm" data-rep-bec-rm="${idx}" title="Quitar actividad" aria-label="Quitar actividad">×</button>
              </div>
              <textarea
                class="textarea"
                rows="2"
                data-rep-bec-tarea="${idx}"
                placeholder="Describe la tarea o actividad realizada esta semana..."
              >${escapeHtml(act?.tarea || '')}</textarea>
            </div>
          `;
        })
        .join('')
    : '<p class="form-hint">Sin actividades semanales agregadas. Pulsa <strong>+ Agregar actividad</strong> si deseas incluir este bloque.</p>';

  return `
    <div class="form-field">
      <div class="rep-bec-header">
        <span class="form-label" style="margin:0;">Tareas y trabajos de los becarios / pasantes</span>
        <div class="rep-bec-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="rep-btn-add-bec-act">+ Agregar actividad</button>
          <button type="button" class="btn btn-ghost btn-sm" id="rep-btn-new-becario">+ Nuevo becario</button>
        </div>
      </div>
      ${emptyCatalogNotice}
      <div class="rep-bec-list" id="rep-bec-list">
        ${rowsHtml}
      </div>
    </div>
  `;
}

export function renderReportesView(container, model) {
  const { fields, draft, becarios, kpis } = model;

  container.innerHTML = `
    <div class="rep-shell">
      <div class="rep-header">
        <div>
          <h2 style="font-size:var(--text-xl); font-weight:800; color:var(--color-text-primary);">Reportes Semanales</h2>
          <p class="form-hint">Redacta el resumen de gestión y exporta las estadísticas en vivo sin tablas innecesarias.</p>
        </div>
        <div class="rep-header-actions">
          <button type="button" class="btn btn-primary" id="rep-btn-pdf">Descargar PDF</button>
          <button type="button" class="btn btn-secondary" id="rep-btn-doc">Descargar Documento Editable (.doc)</button>
        </div>
      </div>

      <div class="rep-layout">
        <section class="card rep-form-card">
          <div class="card-header">
            <h3 class="card-title">Formulario Semanal</h3>
            <button type="button" class="btn btn-ghost btn-sm" id="rep-btn-clear-draft">Limpiar borrador</button>
          </div>

          <div class="form-field">
            <span class="form-label">Periodo / Semana del informe</span>
            <div class="rep-dates-row">
              <div>
                <label class="form-hint" for="rep-fecha-inicio">Desde</label>
                <input id="rep-fecha-inicio" type="date" class="input" value="${escapeHtml(draft.fechaInicio || '')}" />
              </div>
              <div>
                <label class="form-hint" for="rep-fecha-fin">Hasta</label>
                <input id="rep-fecha-fin" type="date" class="input" value="${escapeHtml(draft.fechaFin || '')}" />
              </div>
            </div>
          </div>

          ${repRenderFormFields(fields, draft)}
          ${repRenderBecariosBlock(becarios, draft.becariosActividades)}

          <p class="form-hint">El borrador se guarda automáticamente en este navegador. Los campos vacíos se omiten al exportar.</p>
        </section>

        <section class="rep-preview-col" aria-label="Vista previa de estadísticas en vivo">
          <div class="rep-kpis">
            <article class="rep-kpi-card">
              <span class="rep-kpi-label">Programas Al Aire</span>
              <strong class="rep-kpi-value">${kpis.alAire}</strong>
            </article>
            <article class="rep-kpi-card">
              <span class="rep-kpi-label">Total Talentos</span>
              <strong class="rep-kpi-value">${kpis.totalTalentos}</strong>
            </article>
            <article class="rep-kpi-card">
              <span class="rep-kpi-label">Emisiones Semanales</span>
              <strong class="rep-kpi-value">${kpis.emisionesSemanales}</strong>
            </article>
          </div>

          <div>
            <h3 class="rep-charts-section-title">Bloque Programas (solo Al aire)</h3>
            <div class="rep-charts-grid">
              <article class="rep-chart-card">
                <h4 class="rep-chart-title">Programas Al Aire por Tipo</h4>
                <div class="rep-canvas-wrap">
                  <canvas id="rep-canvas-prog-tipo" class="rep-canvas"></canvas>
                </div>
              </article>
              <article class="rep-chart-card">
                <h4 class="rep-chart-title">Programas Al Aire por Categoría</h4>
                <div class="rep-canvas-wrap">
                  <canvas id="rep-canvas-prog-cat" class="rep-canvas"></canvas>
                </div>
              </article>
            </div>
          </div>

          <div>
            <h3 class="rep-charts-section-title">Bloque Talentos</h3>
            <div class="rep-charts-grid">
              <article class="rep-chart-card">
                <h4 class="rep-chart-title">Talentos por Tipo</h4>
                <div class="rep-canvas-wrap">
                  <canvas id="rep-canvas-tal-tipo" class="rep-canvas"></canvas>
                </div>
              </article>
              <article class="rep-chart-card">
                <h4 class="rep-chart-title">Talentos por Decanato</h4>
                <div class="rep-canvas-wrap">
                  <canvas id="rep-canvas-tal-decanato" class="rep-canvas"></canvas>
                </div>
              </article>
              <article class="rep-chart-card is-wide">
                <h4 class="rep-chart-title">Talentos por Carrera</h4>
                <div class="rep-canvas-wrap">
                  <canvas id="rep-canvas-tal-carrera" class="rep-canvas"></canvas>
                </div>
              </article>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;
}
