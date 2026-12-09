import { deleteRecord, saveRecord } from '../../core/api.js';
import { DIAS_SEMANA, escapeHtml, generateNextId } from '../../core/formatters.js';
import { dispatch, getState, selectHorariosConChoques } from '../../core/state.js';
import { validateHorario } from '../../core/validators.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderHorariosView } from './horarios.view.js';

const horariosUiState = {
  viewMode: 'grid',
  progFilter: '',
  onlyCollisions: false,
};

function openQuickHorariosModal(existingHorario = null, onDone) {
  const state = getState();
  const programas = state.data.PROGRAMAS || [];
  const isEdit = Boolean(existingHorario?.ID_Horario);

  if (programas.length === 0) {
    showToast({ message: 'Primero crea al menos un programa para asignar horarios.', type: 'warning' });
    return;
  }

  const progOptions = programas
    .map(
      (p) =>
        `<option value="${escapeHtml(p.ID_Programa)}" ${existingHorario?.ID_Programa === p.ID_Programa ? 'selected' : ''}>${escapeHtml(p.Nombre_Programa)} (${escapeHtml(p.Estatus)})</option>`
    )
    .join('');

  const daysHtml = isEdit
    ? `<select id="hor-single-dia" class="select">${DIAS_SEMANA.map(
        (d) => `<option value="${d}" ${existingHorario.Dia_Semana === d ? 'selected' : ''}>${d}</option>`
      ).join('')}</select>`
    : `<div class="dias-check-grid">${DIAS_SEMANA.map(
        (d) => `<label class="dias-check-item"><input type="checkbox" name="hor-dias" value="${d}" /><span>${d}</span></label>`
      ).join('')}</div>`;

  openModal({
    title: isEdit ? `Editar Horario (${existingHorario.ID_Horario})` : 'Carga Rápida de Horarios',
    bodyHtml: `
      <form id="hor-modal-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="hor-prog-sel">Programa *</label>
          <select id="hor-prog-sel" class="select">${progOptions}</select>
        </div>
        <div class="form-field">
          <span class="form-label">${isEdit ? 'Día *' : 'Días de emisión *'}</span>
          ${daysHtml}
        </div>
        <div class="form-field">
          <label class="form-label" for="hor-hora-inp">Hora de emisión (hh:mm AM/PM) *</label>
          <input id="hor-hora-inp" class="input" type="text" placeholder="08:30 AM" value="${escapeHtml(existingHorario?.Hora_Emision || '')}" />
        </div>
        <p id="hor-form-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="hor-modal-form" class="btn btn-primary" id="btn-save-hor">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#hor-modal-form');
      const errEl = panel.querySelector('#hor-form-err');
      const saveBtn = panel.querySelector('#btn-save-hor');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errEl.hidden = true;
        const idProg = panel.querySelector('#hor-prog-sel').value;
        const horaRaw = panel.querySelector('#hor-hora-inp').value;
        const selectedDays = isEdit
          ? [panel.querySelector('#hor-single-dia').value]
          : Array.from(panel.querySelectorAll('input[name="hor-dias"]:checked')).map((c) => c.value);

        if (selectedDays.length === 0) {
          errEl.textContent = 'Selecciona al menos un día.';
          errEl.hidden = false;
          return;
        }

        const existingAll = getState().data.HORARIOS;
        const recordsToSave = [];
        let collisionCount = 0;

        for (const dia of selectedDays) {
          const draft = {
            ID_Horario: existingHorario?.ID_Horario || '',
            ID_Programa: idProg,
            Dia_Semana: dia,
            Hora_Emision: horaRaw,
          };
          const check = validateHorario(draft, existingAll);
          if (!check.valid) {
            errEl.textContent = Object.values(check.errors)[0];
            errEl.hidden = false;
            return;
          }
          if (check.collision) collisionCount += 1;
          recordsToSave.push({ ...draft, Hora_Emision: check.normalizedHora });
        }

        saveBtn.disabled = true;
        try {
          for (const rec of recordsToSave) {
            if (!rec.ID_Horario) {
              rec.ID_Horario = generateNextId('HOR', getState().data.HORARIOS, 'ID_Horario');
            }
            const saved = await saveRecord('HORARIOS', rec);
            const finalRec = saved?.ID_Horario ? saved : rec;
            dispatch({ type: 'UPSERT_RECORD', entity: 'HORARIOS', record: finalRec, idField: 'ID_Horario' });
          }
          if (collisionCount > 0) {
            showToast({ message: `Guardado con ${collisionCount} choque(s) de horario detectado(s).`, type: 'warning', duration: 5000 });
          } else {
            showToast({ message: 'Horario(s) guardado(s).', type: 'success' });
          }
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar el horario.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      });
    },
  });
}

export function mountHorariosScreen(container) {
  const paint = () => {
    const all = selectHorariosConChoques();
    const totalCollisions = all.filter((h) => h.hasCollision).length;
    const filtered = all.filter((h) => {
      if (horariosUiState.progFilter && h.ID_Programa !== horariosUiState.progFilter) return false;
      if (horariosUiState.onlyCollisions && !h.hasCollision) return false;
      return true;
    });

    renderHorariosView(container, filtered, getState().data.PROGRAMAS, horariosUiState, totalCollisions);

    container.querySelector('#hor-prog-filter')?.addEventListener('change', (e) => {
      horariosUiState.progFilter = e.target.value;
      paint();
    });
    container.querySelector('#hor-only-collisions')?.addEventListener('change', (e) => {
      horariosUiState.onlyCollisions = e.target.checked;
      paint();
    });
    container.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        horariosUiState.viewMode = btn.dataset.viewMode;
        paint();
      });
    });
    container.querySelector('#btn-quick-horarios')?.addEventListener('click', () => {
      openQuickHorariosModal(null, paint);
    });
    container.querySelectorAll('[data-edit-hor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = all.find((h) => h.ID_Horario === btn.dataset.editHor);
        if (target) openQuickHorariosModal(target, paint);
      });
    });
    container.querySelectorAll('[data-del-hor]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delHor;
        if (!window.confirm(`¿Eliminar bloque horario ${id}?`)) return;
        try {
          await deleteRecord('HORARIOS', id);
          dispatch({ type: 'DELETE_RECORD', entity: 'HORARIOS', id, idField: 'ID_Horario' });
          showToast({ message: 'Horario eliminado.', type: 'success' });
          paint();
        } catch (err) {
          showToast({ message: err.message || 'No se pudo eliminar.', type: 'error' });
        }
      });
    });
  };

  paint();
  return null;
}
