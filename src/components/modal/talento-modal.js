import { saveRecord } from '../../core/api.js';
import { escapeHtml, generateNextId, normalizeTextKey, TIPOS_TALENTO } from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { validateTalento } from '../../core/validators.js';
import { openModal } from './modal.view.js';
import { showToast } from '../toast/toast.view.js';

function talModCleanLocalPhoneDigits(rawValue) {
  let digits = String(rawValue || '').replace(/\D/g, '');
  if (digits.startsWith('0058') && digits.length > 4) {
    digits = digits.slice(4);
  } else if (digits.startsWith('58') && digits.length > 10) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, 10);
}

function talModFormatLocalPhone(rawValue) {
  const digits = talModCleanLocalPhoneDigits(rawValue);
  if (!digits) return '';
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)}-${digits.slice(3)}`;
}

function talModShowErrorPopup(message) {
  const existing = document.getElementById('tal-mod-error-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'tal-mod-error-overlay';
  overlay.className = 'tal-mod-error-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="tal-mod-error-card">
      <span class="material-icons" aria-hidden="true">error_outline</span>
      <p class="tal-mod-error-msg">${escapeHtml(message || 'Verifica los datos ingresados.')}</p>
      <span class="tal-mod-error-hint">Toca en cualquier lugar para cerrar</span>
    </div>
  `;

  const closePopup = () => {
    overlay.remove();
    document.removeEventListener('keydown', onEsc, true);
  };
  const onEsc = (e) => {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      closePopup();
    }
  };

  overlay.addEventListener('click', closePopup);
  document.addEventListener('keydown', onEsc, true);
  document.body.appendChild(overlay);
}

function talModBuildAcademicMaps(catalogo = [], initialDec = '', initialCar = '') {
  const decSet = new Set();
  const allCarrerasSet = new Set();
  const carrerasByDec = new Map();
  const decByCarrera = new Map();

  const addPair = (rawDec, rawCar) => {
    const dec = String(rawDec || '').trim();
    const car = String(rawCar || '').trim();
    if (dec) {
      decSet.add(dec);
      if (!carrerasByDec.has(dec)) carrerasByDec.set(dec, new Set());
    }
    if (car) {
      allCarrerasSet.add(car);
    }
    if (dec && car) {
      carrerasByDec.get(dec).add(car);
      if (!decByCarrera.has(normalizeTextKey(car))) {
        decByCarrera.set(normalizeTextKey(car), dec);
      }
    }
  };

  catalogo.forEach((c) => addPair(c.Decanato, c.Carrera));
  addPair(initialDec, initialCar);

  const decanatos = Array.from(decSet).sort((a, b) => a.localeCompare(b, 'es'));
  const allCarreras = Array.from(allCarrerasSet).sort((a, b) => a.localeCompare(b, 'es'));
  return { decanatos, allCarreras, carrerasByDec, decByCarrera };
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
  const initialDecanato = String(talento?.Decanato || '').trim();
  const initialCarrera = String(talento?.Carrera || '').trim();
  const initialLocalPhone = talModFormatLocalPhone(talento?.Telefono || '');

  const acadMaps = talModBuildAcademicMaps(catalogo, initialDecanato, initialCarrera);
  const initialCarreras = initialDecanato
    ? Array.from(acadMaps.carrerasByDec.get(initialDecanato) || []).sort((a, b) => a.localeCompare(b, 'es'))
    : acadMaps.allCarreras;

  const bodyHtml = `
    <form id="talento-crud-form" class="tal-mod-form" novalidate>
      <div>
        <label class="tal-mod-field-label" for="tal-nombre">Nombre Completo *</label>
        <input
          id="tal-nombre"
          class="tal-mod-pill-input"
          type="text"
          required
          placeholder="Nombre y apellido..."
          value="${escapeHtml(talento?.Nombre_Completo || '')}"
        />
      </div>

      <div class="tal-mod-row-2">
        <div>
          <label class="tal-mod-field-label" for="tal-tipo">Tipo de Talento *</label>
          <div class="tal-mod-pill-select-wrap">
            <select id="tal-tipo" class="tal-mod-pill-select">
              ${TIPOS_TALENTO.map((t) => `<option value="${escapeHtml(t)}" ${t === initialTipo ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
            </select>
            <span class="material-icons tal-mod-select-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>

        <div>
          <label class="tal-mod-field-label" for="tal-telefono">Teléfono</label>
          <div class="tal-mod-phone-pill">
            <span class="tal-mod-phone-prefix" aria-hidden="true">+58</span>
            <input
              id="tal-telefono"
              class="tal-mod-phone-input"
              type="tel"
              inputmode="numeric"
              placeholder="412-1234567"
              autocomplete="tel-national"
              value="${escapeHtml(initialLocalPhone)}"
            />
          </div>
        </div>
      </div>

      <div>
        <label class="tal-mod-field-label" for="tal-correo">Correo Electrónico</label>
        <input
          id="tal-correo"
          class="tal-mod-pill-input"
          type="email"
          placeholder="nombre@unimar.edu.ve"
          value="${escapeHtml(talento?.Correo_Electronico || '')}"
        />
      </div>

      <div id="tal-acad-block" class="tal-mod-row-2">
        <div>
          <label class="tal-mod-field-label" for="tal-decanato">Decanato *</label>
          <div class="tal-mod-pill-select-wrap">
            <select id="tal-decanato" class="tal-mod-pill-select">
              ${renderOptions(acadMaps.decanatos, initialDecanato, 'Selecciona decanato...')}
            </select>
            <span class="material-icons tal-mod-select-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>

        <div>
          <label class="tal-mod-field-label" for="tal-carrera">Carrera *</label>
          <div class="tal-mod-pill-select-wrap">
            <select id="tal-carrera" class="tal-mod-pill-select">
              ${renderOptions(initialCarreras, initialCarrera, 'Selecciona carrera...')}
            </select>
            <span class="material-icons tal-mod-select-arrow" aria-hidden="true">expand_circle_down</span>
          </div>
        </div>
      </div>

      <div id="tal-grado-block">
        <label class="tal-mod-field-label" for="tal-area-grado">Área / Grado Académico *</label>
        <input
          id="tal-area-grado"
          class="tal-mod-pill-input"
          type="text"
          placeholder="Ej. Magíster en Comunicación"
          value="${escapeHtml(talento?.Area_Grado || '')}"
        />
      </div>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="tal-mod-btn tal-mod-btn--cancel" data-modal-close>Cancelar</button>
    <button type="submit" form="talento-crud-form" class="tal-mod-btn tal-mod-btn--submit" id="btn-save-talento">
      ${isEdit ? 'Guardar Cambios' : 'Registrar Talento'}
    </button>
  `;

  openModal({
    title: isEdit ? 'Editar Talento' : 'Nuevo Talento',
    stacked,
    bodyHtml,
    footerHtml,
    onMount: (panel, close) => {
      panel.classList.add('tal-mod-panel');

      const form = panel.querySelector('#talento-crud-form');
      const tipoSel = panel.querySelector('#tal-tipo');
      const telInput = panel.querySelector('#tal-telefono');
      const decSel = panel.querySelector('#tal-decanato');
      const carSel = panel.querySelector('#tal-carrera');
      const acadBlock = panel.querySelector('#tal-acad-block');
      const gradoBlock = panel.querySelector('#tal-grado-block');
      const saveBtn = panel.querySelector('#btn-save-talento');

      const syncConditionalFields = () => {
        const tipo = tipoSel.value;
        acadBlock.style.display = tipo === 'Invitado' ? 'none' : 'grid';
        gradoBlock.style.display = tipo === 'Profesor' ? 'block' : 'none';
      };

      const refreshCarrerasForDecanato = (selectedCar = '') => {
        const dec = decSel.value;
        const list = dec
          ? Array.from(acadMaps.carrerasByDec.get(dec) || []).sort((a, b) => a.localeCompare(b, 'es'))
          : acadMaps.allCarreras;
        carSel.innerHTML = renderOptions(list, selectedCar, 'Selecciona carrera...');
      };

      decSel.addEventListener('change', () => {
        refreshCarrerasForDecanato('');
      });

      carSel.addEventListener('change', () => {
        const chosenCar = carSel.value;
        if (chosenCar) {
          const parentDec = acadMaps.decByCarrera.get(normalizeTextKey(chosenCar));
          if (parentDec && decSel.value !== parentDec) {
            decSel.value = parentDec;
            refreshCarrerasForDecanato(chosenCar);
          }
        }
      });

      telInput.addEventListener('paste', (e) => {
        const pasted = e.clipboardData?.getData('text');
        if (typeof pasted !== 'string') return;
        e.preventDefault();
        const start = telInput.selectionStart ?? telInput.value.length;
        const end = telInput.selectionEnd ?? telInput.value.length;
        const combined = telInput.value.slice(0, start) + pasted + telInput.value.slice(end);
        telInput.value = talModFormatLocalPhone(combined);
      });

      telInput.addEventListener('input', () => {
        const formatted = talModFormatLocalPhone(telInput.value);
        if (telInput.value !== formatted) {
          telInput.value = formatted;
        }
      });

      tipoSel.addEventListener('change', syncConditionalFields);
      syncConditionalFields();
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const localPhoneDigits = talModCleanLocalPhoneDigits(telInput.value);
        if (localPhoneDigits.length > 0 && localPhoneDigits.length !== 10) {
          talModShowErrorPopup(
            'El número de teléfono debe tener 10 dígitos después del +58 (ejemplo: 412-1234567).'
          );
          return;
        }

        const formattedPhone =
          localPhoneDigits.length === 10
            ? `+58 ${localPhoneDigits.slice(0, 3)}-${localPhoneDigits.slice(3)}`
            : '';

        const draft = {
          ID_Talento: talento?.ID_Talento || '',
          Nombre_Completo: panel.querySelector('#tal-nombre').value,
          Tipo_Talento: tipoSel.value,
          Decanato: decSel.value,
          Carrera: carSel.value,
          Area_Grado: panel.querySelector('#tal-area-grado').value,
          Correo_Electronico: panel.querySelector('#tal-correo').value,
          Telefono: formattedPhone,
        };

        const check = validateTalento(draft);
        const errors = { ...check.errors };
        if (!localPhoneDigits) {
          delete errors.Telefono;
        }

        if (Object.keys(errors).length > 0) {
          talModShowErrorPopup(Object.values(errors)[0]);
          return;
        }

        const record = {
          ...check.sanitized,
          Telefono: formattedPhone,
        };
        if (!record.ID_Talento) {
          record.ID_Talento = generateNextId('TAL', getState().data.TALENTOS, 'ID_Talento');
        }

        saveBtn.disabled = true;
        try {
          const saved = await saveRecord('TALENTOS', record);
          const finalRecord = saved?.ID_Talento ? saved : record;
          dispatch({
            type: 'UPSERT_RECORD',
            entity: 'TALENTOS',
            record: finalRecord,
            idField: 'ID_Talento',
          });
          showToast({
            message: isEdit ? 'Talento actualizado.' : 'Talento registrado.',
            type: 'success',
          });
          close();
          if (typeof onSaved === 'function') onSaved(finalRecord);
        } catch (err) {
          talModShowErrorPopup(err.message || 'No se pudo guardar el talento.');
          saveBtn.disabled = false;
        }
      });
    },
  });
}
