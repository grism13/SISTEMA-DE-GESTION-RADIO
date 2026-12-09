import { deleteRecord, saveRecord, uploadCover } from '../../core/api.js';
import {
  CATEGORIAS_PROGRAMA,
  DIAS_SEMANA,
  ESTADOS_CAMPANA,
  ESTATUS_PROGRAMA,
  escapeHtml,
  generateNextId,
  joinEnumList,
  normalizeTime12h,
  parseEnumList,
  TIPOS_TALENTO,
} from '../../core/formatters.js';
import { navigate } from '../../core/router.js';
import { dispatch, getState, selectProgramasEnriquecidos } from '../../core/state.js';
import { validateHorario, validatePrograma, validateTalento } from '../../core/validators.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import { FALLBACK_COVER_URI, renderProgramaDetailView, renderProgramasGridView } from './programas.view.js';

const programasUiState = {
  search: '',
  statusFilter: '',
  catFilter: '',
  selectedId: null,
};

function filterProgramas(list) {
  const term = programasUiState.search.trim().toLowerCase();
  return list.filter((p) => {
    if (programasUiState.statusFilter && p.Estatus !== programasUiState.statusFilter) return false;
    if (programasUiState.catFilter && p.Categoria !== programasUiState.catFilter) return false;
    if (!term) return true;
    const locNames = p.locutores.map((l) => l.Nombre_Completo).join(' ');
    return [p.Nombre_Programa, p.Descripcion, p.ID_Programa, locNames].join(' ').toLowerCase().includes(term);
  });
}

function renderLocutoresCheckboxes(talentos, selectedIds, searchTerm = '') {
  const term = searchTerm.trim().toLowerCase();
  const filtered = term
    ? talentos.filter((t) => `${t.Nombre_Completo} ${t.Tipo_Talento}`.toLowerCase().includes(term))
    : talentos;

  if (filtered.length === 0) {
    return '<p class="form-hint" style="grid-column:1/-1;">Sin talentos encontrados.</p>';
  }
  return filtered
    .map((t) => {
      const checked = selectedIds.has(t.ID_Talento) ? 'checked' : '';
      return `
        <label class="locutor-check-item">
          <input type="checkbox" value="${escapeHtml(t.ID_Talento)}" ${checked} />
          <span>${escapeHtml(t.Nombre_Completo)}</span>
        </label>
      `;
    })
    .join('');
}

function renderScheduleDraftRows(horariosDraft) {
  if (horariosDraft.length === 0) {
    return '<tr><td colspan="3" class="form-hint">Sin bloques horarios definidos aún.</td></tr>';
  }
  return horariosDraft
    .map(
      (h, idx) => `
      <tr>
        <td>${escapeHtml(h.Dia_Semana)}</td>
        <td>${escapeHtml(h.Hora_Emision)}</td>
        <td><button type="button" class="btn btn-ghost btn-sm" data-rm-hor="${idx}">Quitar</button></td>
      </tr>
    `
    )
    .join('');
}

function openProgramaFormModal(prog = null, onCompleted) {
  const state = getState();
  const isEdit = Boolean(prog?.ID_Programa);
  const activeTipos = (state.data.CONFIG_TIPOS_PROGRAMA || []).filter(
    (t) => String(t.Activo || 'SI').toUpperCase() !== 'NO' && String(t.Activo).toLowerCase() !== 'false'
  );

  let selectedStatus = prog?.Estatus || 'En proceso';
  const selectedLocutores = new Set(parseEnumList(prog?.Locutores));
  const horariosDraft = (prog?.horarios || []).map((h) => ({ ...h }));
  const removedHorarioIds = [];
  let pendingCoverFile = null;

  const bodyHtml = `
    <form id="programa-crud-form" class="form-grid" novalidate>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));">
        <div class="form-field">
          <label class="form-label" for="prog-nombre">Nombre del Programa *</label>
          <input id="prog-nombre" class="input" type="text" required value="${escapeHtml(prog?.Nombre_Programa || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prog-tipo">Tipo de Programa</label>
          <select id="prog-tipo" class="select">
            <option value="">Sin especificar</option>
            ${activeTipos
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.Nombre_Tipo)}" ${prog?.Tipo_Programa === t.Nombre_Tipo ? 'selected' : ''}>${escapeHtml(t.Nombre_Tipo)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="prog-desc">Descripción</label>
        <textarea id="prog-desc" class="textarea" rows="2">${escapeHtml(prog?.Descripcion || '')}</textarea>
      </div>

      <div class="form-field">
        <span class="form-label">Estatus *</span>
        <div class="segmented-group" id="prog-status-group">
          ${ESTATUS_PROGRAMA.map(
            (st) => `<button type="button" class="segmented-btn ${selectedStatus === st ? 'is-selected' : ''}" data-status-val="${st}">${st}</button>`
          ).join('')}
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="prog-obs">Observaciones / Motivo</label>
        <input id="prog-obs" class="input" type="text" placeholder="Motivo del estatus o notas de producción..." value="${escapeHtml(prog?.Observaciones_Motivo || '')}" />
      </div>

      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));">
        <div class="form-field">
          <label class="form-label" for="prog-categoria">Categoría</label>
          <select id="prog-categoria" class="select">
            ${CATEGORIAS_PROGRAMA.map((c) => `<option value="${c}" ${(prog?.Categoria || 'Diario / Rotativo') === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-field" id="prog-fechas-wrap" style="display:none; grid-template-columns: 1fr 1fr; gap: var(--space-2);">
          <div>
            <label class="form-label" for="prog-f-inicio">Fecha Inicio *</label>
            <input id="prog-f-inicio" class="input" type="date" value="${escapeHtml(prog?.Fecha_Inicio || '')}" />
          </div>
          <div>
            <label class="form-label" for="prog-f-limite">Fecha Límite *</label>
            <input id="prog-f-limite" class="input" type="date" value="${escapeHtml(prog?.Fecha_Limite || '')}" />
          </div>
        </div>
      </div>

      <div class="form-field">
        <span class="form-label">Campaña Publicitaria</span>
        <div class="form-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
          ${[
            { id: 'pub-historia', label: 'Historia', val: prog?.Pub_Historia || 'Pendiente' },
            { id: 'pub-feed', label: 'Feed', val: prog?.Pub_Feed || 'Pendiente' },
            { id: 'pub-video', label: 'Video Promo', val: prog?.Pub_Video_Promo || 'Pendiente' },
          ]
            .map(
              (c) => `
              <div>
                <label class="form-hint" for="${c.id}">${c.label}</label>
                <select id="${c.id}" class="select">
                  ${ESTADOS_CAMPANA.map((e) => `<option value="${e}" ${c.val === e ? 'selected' : ''}>${e}</option>`).join('')}
                </select>
              </div>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="form-field">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="form-label">Locutores</span>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-inline-tal">+ Nuevo Talento</button>
        </div>
        <div class="locutores-picker">
          <input id="loc-search" type="search" class="input" placeholder="Filtrar locutores..." />
          <div id="loc-checkboxes" class="locutores-picker-list">
            ${renderLocutoresCheckboxes(state.data.TALENTOS, selectedLocutores)}
          </div>
        </div>
        <div id="inline-talento-box" class="card" hidden style="margin-top:var(--space-2); padding:var(--space-3); background:var(--color-bg-subtle);">
          <strong style="font-size:var(--text-xs);">Registro rápido de talento</strong>
          <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); margin-top:var(--space-2);">
            <input id="inl-tal-nombre" class="input" type="text" placeholder="Nombre completo *" />
            <select id="inl-tal-tipo" class="select">${TIPOS_TALENTO.map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
            <input id="inl-tal-tel" class="input" type="tel" placeholder="+58 412-1234567 *" />
            <input id="inl-tal-dec" class="input" type="text" placeholder="Decanato (si aplica)" />
            <input id="inl-tal-car" class="input" type="text" placeholder="Carrera (si aplica)" />
            <input id="inl-tal-grado" class="input" type="text" placeholder="Área/Grado (Profesor)" />
          </div>
          <div style="display:flex; justify-content:flex-end; gap:var(--space-2); margin-top:var(--space-2);">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-cancel-inline-tal">Cerrar</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-save-inline-tal">Agregar y Seleccionar</button>
          </div>
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="prog-cover-file">Portada (imagen o URL)</label>
        <div style="display:flex; gap:var(--space-3); align-items:center; flex-wrap:wrap;">
          <img id="prog-cover-preview" src="${escapeHtml(prog?.Imagen_Portada || FALLBACK_COVER_URI)}" alt="Vista previa" style="width:5.5rem; height:3.1rem; object-fit:cover; border-radius:var(--radius-sm); border:1px solid var(--color-border-default);" />
          <input id="prog-cover-file" type="file" accept="image/*" class="input" style="max-width:16rem;" />
          <input id="prog-cover-url" type="url" class="input" placeholder="o pega URL de portada" value="${escapeHtml(prog?.Imagen_Portada || '')}" style="flex:1;" />
        </div>
      </div>

      <div id="prog-horarios-box" class="form-field" style="display:none;">
        <span class="form-label">Definir Horario (activo solo "Al aire")</span>
        <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
          <select id="new-hor-dia" class="select" style="width:auto;">
            ${DIAS_SEMANA.map((d) => `<option value="${d}">${d}</option>`).join('')}
          </select>
          <input id="new-hor-hora" class="input" type="text" placeholder="08:00 AM" style="max-width:9rem;" />
          <button type="button" class="btn btn-secondary btn-sm" id="btn-add-hor-draft">+ Agregar bloque</button>
        </div>
        <div class="table-wrap" style="margin-top:var(--space-2);">
          <table class="table">
            <thead><tr><th>Día</th><th>Hora</th><th></th></tr></thead>
            <tbody id="hor-draft-body">${renderScheduleDraftRows(horariosDraft)}</tbody>
          </table>
        </div>
      </div>

      <p id="prog-form-error" class="form-error" role="alert" hidden></p>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
    <button type="submit" form="programa-crud-form" class="btn btn-primary" id="btn-save-programa">
      ${isEdit ? 'Guardar Programa' : 'Crear Programa'}
    </button>
  `;

  openModal({
    title: isEdit ? `Editar Programa (${prog.ID_Programa})` : 'Nuevo Programa',
    size: 'lg',
    bodyHtml,
    footerHtml,
    onMount: (panel, close) => {
      const form = panel.querySelector('#programa-crud-form');
      const errEl = panel.querySelector('#prog-form-error');
      const catSel = panel.querySelector('#prog-categoria');
      const fechasWrap = panel.querySelector('#prog-fechas-wrap');
      const horariosBox = panel.querySelector('#prog-horarios-box');
      const locListEl = panel.querySelector('#loc-checkboxes');
      const locSearchEl = panel.querySelector('#loc-search');
      const inlineBox = panel.querySelector('#inline-talento-box');

      const syncConditionals = () => {
        fechasWrap.style.display = catSel.value === 'Programación Especial' ? 'grid' : 'none';
        horariosBox.style.display = selectedStatus === 'Al aire' ? 'flex' : 'none';
      };

      panel.querySelectorAll('#prog-status-group [data-status-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedStatus = btn.dataset.statusVal;
          panel.querySelectorAll('#prog-status-group .segmented-btn').forEach((b) => b.classList.toggle('is-selected', b === btn));
          syncConditionals();
        });
      });

      catSel.addEventListener('change', syncConditionals);
      syncConditionals();

      const bindLocutorCheckboxes = () => {
        locListEl.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
          chk.addEventListener('change', () => {
            if (chk.checked) selectedLocutores.add(chk.value);
            else selectedLocutores.delete(chk.value);
          });
        });
      };
      bindLocutorCheckboxes();

      locSearchEl.addEventListener('input', () => {
        locListEl.innerHTML = renderLocutoresCheckboxes(getState().data.TALENTOS, selectedLocutores, locSearchEl.value);
        bindLocutorCheckboxes();
      });

      panel.querySelector('#btn-toggle-inline-tal').addEventListener('click', () => {
        inlineBox.hidden = !inlineBox.hidden;
      });
      panel.querySelector('#btn-cancel-inline-tal').addEventListener('click', () => {
        inlineBox.hidden = true;
      });

      panel.querySelector('#btn-save-inline-tal').addEventListener('click', async () => {
        const draftTal = {
          ID_Talento: generateNextId('TAL', getState().data.TALENTOS, 'ID_Talento'),
          Nombre_Completo: panel.querySelector('#inl-tal-nombre').value,
          Tipo_Talento: panel.querySelector('#inl-tal-tipo').value,
          Telefono: panel.querySelector('#inl-tal-tel').value,
          Decanato: panel.querySelector('#inl-tal-dec').value,
          Carrera: panel.querySelector('#inl-tal-car').value,
          Area_Grado: panel.querySelector('#inl-tal-grado').value,
          Correo_Electronico: '',
        };
        const check = validateTalento(draftTal);
        if (!check.valid) {
          errEl.textContent = Object.values(check.errors)[0];
          errEl.hidden = false;
          return;
        }
        try {
          const saved = await saveRecord('TALENTOS', { ...check.sanitized, ID_Talento: draftTal.ID_Talento });
          const finalTal = saved?.ID_Talento ? saved : { ...check.sanitized, ID_Talento: draftTal.ID_Talento };
          dispatch({ type: 'UPSERT_RECORD', entity: 'TALENTOS', record: finalTal, idField: 'ID_Talento' });
          selectedLocutores.add(finalTal.ID_Talento);
          locListEl.innerHTML = renderLocutoresCheckboxes(getState().data.TALENTOS, selectedLocutores, locSearchEl.value);
          bindLocutorCheckboxes();
          inlineBox.hidden = true;
          errEl.hidden = true;
          showToast({ message: `Talento "${finalTal.Nombre_Completo}" agregado.`, type: 'success' });
        } catch (err) {
          errEl.textContent = err.message;
          errEl.hidden = false;
        }
      });

      panel.querySelector('#prog-cover-file').addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          pendingCoverFile = { fileName: file.name, mimeType: file.type, dataUrl: reader.result };
          panel.querySelector('#prog-cover-preview').src = reader.result;
        };
        reader.readAsDataURL(file);
      });

      const refreshDraftHorarios = () => {
        const tbody = panel.querySelector('#hor-draft-body');
        tbody.innerHTML = renderScheduleDraftRows(horariosDraft);
        tbody.querySelectorAll('[data-rm-hor]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const removed = horariosDraft.splice(Number(btn.dataset.rmHor), 1)[0];
            if (removed?.ID_Horario) removedHorarioIds.push(removed.ID_Horario);
            refreshDraftHorarios();
          });
        });
      };
      refreshDraftHorarios();

      panel.querySelector('#btn-add-hor-draft').addEventListener('click', () => {
        const dia = panel.querySelector('#new-hor-dia').value;
        const horaRaw = panel.querySelector('#new-hor-hora').value;
        const check = validateHorario(
          { ID_Programa: prog?.ID_Programa || 'TEMP', Dia_Semana: dia, Hora_Emision: horaRaw },
          getState().data.HORARIOS
        );
        if (check.errors.Hora_Emision) {
          errEl.textContent = check.errors.Hora_Emision;
          errEl.hidden = false;
          return;
        }
        if (check.collision) {
          showToast({ message: `Aviso: choque detectado el ${dia} a las ${check.normalizedHora}.`, type: 'warning' });
        }
        horariosDraft.push({ Dia_Semana: dia, Hora_Emision: normalizeTime12h(horaRaw) });
        panel.querySelector('#new-hor-hora').value = '';
        errEl.hidden = true;
        refreshDraftHorarios();
      });

      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        errEl.hidden = true;
        const saveBtn = panel.querySelector('#btn-save-programa');

        const draft = {
          ID_Programa: prog?.ID_Programa || '',
          Nombre_Programa: panel.querySelector('#prog-nombre').value.trim(),
          Descripcion: panel.querySelector('#prog-desc').value.trim(),
          Locutores: joinEnumList(Array.from(selectedLocutores)),
          Estatus: selectedStatus,
          Imagen_Portada: panel.querySelector('#prog-cover-url').value.trim(),
          Observaciones_Motivo: panel.querySelector('#prog-obs').value.trim(),
          Tipo_Programa: panel.querySelector('#prog-tipo').value,
          Categoria: catSel.value,
          Fecha_Inicio: catSel.value === 'Programación Especial' ? panel.querySelector('#prog-f-inicio').value : '',
          Fecha_Limite: catSel.value === 'Programación Especial' ? panel.querySelector('#prog-f-limite').value : '',
          Pub_Historia: panel.querySelector('#pub-historia').value,
          Pub_Feed: panel.querySelector('#pub-feed').value,
          Pub_Video_Promo: panel.querySelector('#pub-video').value,
        };

        const check = validatePrograma(draft);
        if (!check.valid) {
          errEl.textContent = Object.values(check.errors)[0];
          errEl.hidden = false;
          return;
        }

        saveBtn.disabled = true;
        try {
          if (pendingCoverFile) {
            const uploaded = await uploadCover(pendingCoverFile);
            if (uploaded?.url) draft.Imagen_Portada = uploaded.url;
          }
          if (!draft.ID_Programa) {
            draft.ID_Programa = generateNextId('PROG', getState().data.PROGRAMAS, 'ID_Programa');
          }
          const savedProg = await saveRecord('PROGRAMAS', draft);
          const finalProg = savedProg?.ID_Programa ? savedProg : draft;
          dispatch({ type: 'UPSERT_RECORD', entity: 'PROGRAMAS', record: finalProg, idField: 'ID_Programa' });

          for (const remId of removedHorarioIds) {
            await deleteRecord('HORARIOS', remId);
            dispatch({ type: 'DELETE_RECORD', entity: 'HORARIOS', id: remId, idField: 'ID_Horario' });
          }

          if (finalProg.Estatus === 'Al aire') {
            for (const h of horariosDraft) {
              if (!h.ID_Horario) {
                const newHor = {
                  ID_Horario: generateNextId('HOR', getState().data.HORARIOS, 'ID_Horario'),
                  ID_Programa: finalProg.ID_Programa,
                  Dia_Semana: h.Dia_Semana,
                  Hora_Emision: h.Hora_Emision,
                };
                const savedHor = await saveRecord('HORARIOS', newHor);
                dispatch({ type: 'UPSERT_RECORD', entity: 'HORARIOS', record: savedHor?.ID_Horario ? savedHor : newHor, idField: 'ID_Horario' });
              }
            }
          }

          showToast({ message: isEdit ? 'Programa actualizado.' : 'Programa creado.', type: 'success' });
          close();
          onCompleted(finalProg.ID_Programa);
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar el programa.';
          errEl.hidden = false;
          saveBtn.disabled = false;
        }
      });
    },
  });
}

async function handleDeletePrograma(prog, onDone) {
  if (!window.confirm(`¿Eliminar "${prog.Nombre_Programa}" y sus horarios asociados?`)) return;
  try {
    await deleteRecord('PROGRAMAS', prog.ID_Programa);
    dispatch({ type: 'DELETE_RECORD', entity: 'PROGRAMAS', id: prog.ID_Programa, idField: 'ID_Programa' });
    showToast({ message: 'Programa y horarios asociados eliminados.', type: 'success' });
    onDone();
  } catch (err) {
    showToast({ message: err.message || 'Error al eliminar programa.', type: 'error' });
  }
}

export function mountProgramasScreen(container, state, options = {}) {
  if (options.selectedId !== undefined) uiState.selectedId = options.selectedId;
  else if (state.selectedId) uiState.selectedId = state.selectedId;

  const paint = () => {
    const all = selectProgramasEnriquecidos();
    const filtered = filterProgramas(all);
    const activeProg = uiState.selectedId ? all.find((p) => p.ID_Programa === uiState.selectedId) : null;

    if (activeProg) {
      renderProgramaDetailView(container, activeProg, all.length);
      container.querySelector('#btn-back-grid')?.addEventListener('click', () => {
        uiState.selectedId = null;
        paint();
      });
      container.querySelector('#btn-prog-prev')?.addEventListener('click', () => {
        const idx = all.findIndex((p) => p.ID_Programa === activeProg.ID_Programa);
        uiState.selectedId = all[(idx - 1 + all.length) % all.length].ID_Programa;
        paint();
      });
      container.querySelector('#btn-prog-next')?.addEventListener('click', () => {
        const idx = all.findIndex((p) => p.ID_Programa === activeProg.ID_Programa);
        uiState.selectedId = all[(idx + 1) % all.length].ID_Programa;
        paint();
      });
      container.querySelectorAll('[data-goto-talento]').forEach((btn) => {
        btn.addEventListener('click', () => navigate('talentos', { selectedId: btn.dataset.gotoTalento, focusContainer: true }));
      });
    } else {
      renderProgramasGridView(container, filtered, uiState);

      const searchEl = container.querySelector('#prog-search');
      searchEl?.addEventListener('input', (e) => {
        uiState.search = e.target.value;
        const pos = e.target.selectionStart;
        paint();
        const next = container.querySelector('#prog-search');
        if (next) {
          next.focus();
          next.setSelectionRange(pos, pos);
        }
      });
      container.querySelector('#prog-status-filter')?.addEventListener('change', (e) => {
        uiState.statusFilter = e.target.value;
        paint();
      });
      container.querySelector('#prog-cat-filter')?.addEventListener('change', (e) => {
        uiState.catFilter = e.target.value;
        paint();
      });
      container.querySelector('#btn-new-programa')?.addEventListener('click', () => {
        openProgramaFormModal(null, (id) => {
          uiState.selectedId = id;
          paint();
        });
      });
      container.querySelectorAll('[data-open-prog]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('[data-no-open]')) return;
          uiState.selectedId = card.dataset.openProg;
          paint();
        });
      });
    }

    container.querySelectorAll('[data-edit-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = all.find((p) => p.ID_Programa === btn.dataset.editProg);
        if (target) openProgramaFormModal(target, paint);
      });
    });

    container.querySelectorAll('[data-del-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = all.find((p) => p.ID_Programa === btn.dataset.delProg);
        if (target) {
          handleDeletePrograma(target, () => {
            uiState.selectedId = null;
            paint();
          });
        }
      });
    });
  };

  paint();
  return null;
}
