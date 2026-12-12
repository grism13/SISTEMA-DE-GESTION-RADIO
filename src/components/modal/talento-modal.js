import { saveRecord } from '../../core/api.js';
import { escapeHtml, generateNextId, TIPOS_TALENTO } from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { validateTalento } from '../../core/validators.js';
import { openModal, closeModal } from './modal.view.js';
import { showToast } from '../toast/toast.view.js';

function getUniqueDecanatos(catalogo, currentVal) {
  const set = new Set(catalogo.map((c) => String(c.Decanato || '').trim()).filter(Boolean));
  if (currentVal) set.add(currentVal);
  return Array.from(set).sort();
}

function getCarrerasForDecanato(catalogo, decanato, currentVal) {
  const set = new Set(
    catalogo
      .filter((c) => String(c.Decanato || '').trim() === String(decanato || '').trim())
      .map((c) => String(c.Carrera || '').trim())
      .filter(Boolean)
  );
  if (currentVal && decanato) set.add(currentVal);
  return Array.from(set).sort();
}

function renderOptions(items, selected, placeholder) {
  const opts = [`<option value="">${escapeHtml(placeholder)}</option>`];
  items.forEach((item) => {
    const sel = item === selected ? 'selected' : '';
    opts.push(`<option value="${escapeHtml(item)}" ${sel}>${escapeHtml(item)}</option>`);
  });
  return opts.join('');
}

export function openTalentoFormModal({ talento = null, onSaved, stacked = false } = {}) {
  const state = getState();
  const catalogo = state.data.CATALOGO_ACADEMICO || [];
  const isEdit = Boolean(talento?.ID_Talento);
  const initialTipo = talento?.Tipo_Talento || 'Estudiante';
  const initialDecanato = talento?.Decanato || '';
  const initialCarrera = talento?.Carrera || '';
  const decanatos = getUniqueDecanatos(catalogo, initialDecanato);
  const carreras = getCarrerasForDecanato(catalogo, initialDecanato, initialCarrera);

  const bodyHtml = `
    <form id="talento-crud-form" class="form-grid" novalidate>
      <div class="form-field">
        <label class="form-label" for="tal-nombre">Nombre Completo *</label>
        <input id="tal-nombre" class="input" type="text" required value="${escapeHtml(talento?.Nombre_Completo || '')}" />
      </div>

      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));">
        <div class="form-field">
          <label class="form-label" for="tal-tipo">Tipo de Talento *</label>
          <select id="tal-tipo" class="select">
            ${TIPOS_TALENTO.map((t) => `<option value="${t}" ${t === initialTipo ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="tal-telefono">Teléfono (+58) *</label>
          <input id="tal-telefono" class="input" type="tel" placeholder="+58 412-1234567" value="${escapeHtml(talento?.Telefono || '')}" />
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="tal-correo">Correo Electrónico</label>
        <input id="tal-correo" class="input" type="email" placeholder="nombre@unimar.edu.ve" value="${escapeHtml(talento?.Correo_Electronico || '')}" />
      </div>

      <div id="tal-acad-block" class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));">
        <div class="form-field">
          <label class="form-label" for="tal-decanato">Decanato *</label>
          <select id="tal-decanato" class="select">
            ${renderOptions(decanatos, initialDecanato, 'Selecciona decanato...')}
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="tal-carrera">Carrera *</label>
          <select id="tal-carrera" class="select">
            ${renderOptions(carreras, initialCarrera, 'Selecciona carrera...')}
          </select>
        </div>
      </div>

      <div id="tal-grado-block" class="form-field">
        <label class="form-label" for="tal-area-grado">Área / Grado Académico *</label>
        <input id="tal-area-grado" class="input" type="text" placeholder="Ej. Magíster en Comunicación" value="${escapeHtml(talento?.Area_Grado || '')}" />
      </div>

      <p id="tal-form-error" class="form-error" role="alert" hidden></p>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
    <button type="submit" form="talento-crud-form" class="btn btn-primary" id="btn-save-talento">
      ${isEdit ? 'Guardar Cambios' : 'Registrar Talento'}
    </button>
  `;

  openModal({
    title: isEdit ? `Editar Talento (${talento.ID_Talento})` : 'Nuevo Talento',
    stacked,
    bodyHtml,
    footerHtml,
    onMount: (panel, close) => {
      const form = panel.querySelector('#talento-crud-form');
      const tipoSel = panel.querySelector('#tal-tipo');
      const decSel = panel.querySelector('#tal-decanato');
      const carSel = panel.querySelector('#tal-carrera');
      const acadBlock = panel.querySelector('#tal-acad-block');
      const gradoBlock = panel.querySelector('#tal-grado-block');
      const errEl = panel.querySelector('#tal-form-error');
      const saveBtn = panel.querySelector('#btn-save-talento');

      const syncConditionalFields = () => {
        const tipo = tipoSel.value;
        acadBlock.style.display = tipo === 'Invitado' ? 'none' : 'grid';
        gradoBlock.style.display = tipo === 'Profesor' ? 'flex' : 'none';
      };

      decSel.addEventListener('change', () => {
        const nextCarreras = getCarrerasForDecanato(catalogo, decSel.value, '');
        carSel.innerHTML = renderOptions(nextCarreras, '', 'Selecciona carrera...');
      });

      tipoSel.addEventListener('change', syncConditionalFields);
      syncConditionalFields();
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errEl.hidden = true;

        const draft = {
          ID_Talento: talento?.ID_Talento || '',
          Nombre_Completo: panel.querySelector('#tal-nombre').value,
          Tipo_Talento: tipoSel.value,
          Decanato: decSel.value,
          Carrera: carSel.value,
          Area_Grado: panel.querySelector('#tal-area-grado').value,
          Correo_Electronico: panel.querySelector('#tal-correo').value,
          Telefono: panel.querySelector('#tal-telefono').value,
        };

        const check = validateTalento(draft);
        if (!check.valid) {
          errEl.textContent = Object.values(check.errors)[0];
          errEl.hidden = false;
          return;
        }

        const record = { ...check.sanitized };
        if (!record.ID_Talento) {
          record.ID_Talento = generateNextId('TAL', getState().data.TALENTOS, 'ID_Talento');
        }

        saveBtn.disabled = true;
        try {
          const saved = await saveRecord('TALENTOS', record);
          const finalRecord = saved?.ID_Talento ? saved : record;
          dispatch({ type: 'UPSERT_RECORD', entity: 'TALENTOS', record: finalRecord, idField: 'ID_Talento' });
          showToast({ message: isEdit ? 'Talento actualizado.' : 'Talento registrado.', type: 'success' });
          close();
          if (typeof onSaved === 'function') onSaved(finalRecord);
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar el talento.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      });
    },
  });
}
