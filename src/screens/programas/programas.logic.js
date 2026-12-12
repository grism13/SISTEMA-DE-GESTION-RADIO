import { deleteRecord, getCoverBase64, saveRecord, uploadCover } from '../../core/api.js';
import {
  DIAS_SEMANA,
  ESTADOS_CAMPANA,
  ESTATUS_PROGRAMA,
  escapeHtml,
  generateNextId,
  getProgramTypeColor,
  getProgramVisualMeta,
  isSpecialProgramType,
  joinEnumList,
  normalizeTextKey,
  normalizeTime12h,
  parseEnumList,
  resolveCoverUrl,
  TIPOS_TALENTO,
} from '../../core/formatters.js';
import { navigate } from '../../core/router.js';
import { dispatch, getState, selectProgramasEnriquecidos } from '../../core/state.js';
import { validateHorario, validatePrograma, validateTalento } from '../../core/validators.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import {
  FALLBACK_COVER_URI,
  progGetPlaceholderUri,
  renderProgramaDetailView,
  renderProgramasGridCards,
  renderProgramasGridView,
} from './programas.view.js';

function attachCoverFallbackListeners(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const fallbackSrc = progGetPlaceholderUri();
  root.querySelectorAll('img[data-cover-file-id], img[data-cover-path], img[data-cover-needs-fallback="1"]').forEach((img) => {
    const handleFallback = async () => {
      if (img.dataset.coverTriedBase64 === '1') {
        if (img.getAttribute('src') !== fallbackSrc) {
          img.src = fallbackSrc;
        }
        return;
      }
      img.dataset.coverTriedBase64 = '1';
      const fileId = img.dataset.coverFileId || '';
      const path = img.dataset.coverPath || '';
      if (!fileId && !path) {
        if (img.getAttribute('src') !== fallbackSrc) {
          img.src = fallbackSrc;
        }
        return;
      }
      try {
        const res = await getCoverBase64({ fileId, path });
        img.src = res?.dataUrl || fallbackSrc;
      } catch (err) {
        console.warn('[CoverFallback]', err);
        img.src = fallbackSrc;
      }
    };

    img.addEventListener('error', handleFallback);
    if (
      img.dataset.coverNeedsFallback === '1' ||
      (img.complete && img.naturalWidth === 0)
    ) {
      handleFallback();
    }
  });
}

const programasUiState = {
  search: '',
  filtersOpen: false,
  statusFilter: '',
  tipoFilter: '',
  categoriaFilter: '',
  selectedId: null,
};

function getTiposProgramaList(state = getState()) {
  return state?.data?.CONFIG_TIPOS_PROGRAMA || state?.data?.tiposPrograma || [];
}

function getCategoriasProgramaList(state = getState()) {
  return state?.data?.configCategoriasPrograma || state?.data?.CONFIG_CATEGORIAS_PROGRAMA || [];
}

function isRotativoProgramType(tipoNombre) {
  return normalizeTextKey(tipoNombre).includes('rotativo');
}

function parseFechasEspecificas(raw) {
  const unique = new Set();
  for (const part of String(raw || '').split(',')) {
    const clean = part.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
      unique.add(clean);
    }
  }
  return Array.from(unique).sort();
}

function renderRotativoFechasChips(fechas) {
  if (!fechas.length) {
    return '<span class="form-hint">Sin fechas específicas agregadas.</span>';
  }
  return fechas
    .map(
      (f) => `
      <span class="rotativo-date-chip">
        <span>${escapeHtml(f)}</span>
        <button type="button" class="rotativo-date-chip-rm" data-rm-rot-fecha="${escapeHtml(f)}" aria-label="Quitar fecha ${escapeHtml(f)}">×</button>
      </span>
    `
    )
    .join('');
}

function filterProgramas(list, tiposPrograma, categoriasPrograma = []) {
  const term = programasUiState.search.trim().toLowerCase();
  const tipoFilterNorm = normalizeTextKey(programasUiState.tipoFilter);
  const categoriaFilterNorm = normalizeTextKey(programasUiState.categoriaFilter);
  const validCatNames = new Set(
    (categoriasPrograma || [])
      .map((c) => normalizeTextKey(c?.Nombre_Categoria))
      .filter(Boolean)
  );
  return list.filter((p) => {
    if (programasUiState.statusFilter && p.Estatus !== programasUiState.statusFilter) return false;
    if (tipoFilterNorm) {
      const meta = getProgramVisualMeta(p, tiposPrograma);
      if (normalizeTextKey(meta.tipo) !== tipoFilterNorm) return false;
    }
    if (programasUiState.categoriaFilter === '__SIN_CATEGORIA__') {
      if (validCatNames.has(normalizeTextKey(p.Categoria))) return false;
    } else if (categoriaFilterNorm && normalizeTextKey(p.Categoria) !== categoriaFilterNorm) {
      return false;
    }
    if (!term) return true;
    const locNames = (p.locutores || []).map((l) => l.Nombre_Completo).join(' ');
    return [p.Nombre_Programa, p.Descripcion, p.ID_Programa, p.Tipo_Programa, p.Categoria, locNames]
      .join(' ')
      .toLowerCase()
      .includes(term);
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
  const allTipos = getTiposProgramaList(state);
  const activeTipos = allTipos.filter(
    (t) => String(t.Activo || 'SI').toUpperCase() !== 'NO' && String(t.Activo).toLowerCase() !== 'false'
  );

  const initialTipo =
    String(prog?.Tipo_Programa || '').trim() ||
    activeTipos[0]?.Nombre_Tipo ||
    'Programación Fija';

  const tipoOptionsList = [...activeTipos];
  if (
    initialTipo &&
    !tipoOptionsList.some((t) => normalizeTextKey(t.Nombre_Tipo) === normalizeTextKey(initialTipo))
  ) {
    tipoOptionsList.push({ Nombre_Tipo: initialTipo, Color: getProgramTypeColor(initialTipo, allTipos) });
  }

  const allCategorias = getCategoriasProgramaList(state);
  const activeCategorias = allCategorias.filter((c) => {
    if (c?.Activa === true || c?.Activa === 1) return true;
    if (c?.Activa === false || c?.Activa === 0) return false;
    const norm = normalizeTextKey(c?.Activa === undefined || c?.Activa === '' ? 'true' : c.Activa);
    return norm === 'true' || norm === 'si' || norm === '1';
  });
  const matchedCat = allCategorias.find(
    (c) => normalizeTextKey(c.Nombre_Categoria) === normalizeTextKey(prog?.Categoria)
  );
  const selectedCategoria = matchedCat ? String(matchedCat.Nombre_Categoria || '').trim() : '';
  const categoriaOptionsList = [...activeCategorias];
  if (
    selectedCategoria &&
    !categoriaOptionsList.some(
      (c) => normalizeTextKey(c.Nombre_Categoria) === normalizeTextKey(selectedCategoria)
    )
  ) {
    categoriaOptionsList.push(matchedCat);
  }

  let selectedStatus = prog?.Estatus || 'En proceso';
  const selectedLocutores = new Set(parseEnumList(prog?.Locutores));
  const horariosDraft = (prog?.horarios || []).map((h) => ({ ...h }));
  const removedHorarioIds = [];
  const fechasEspecificas = parseFechasEspecificas(prog?.Fechas_Especificas);
  let pendingCoverFile = null;

  const initialColor = getProgramTypeColor(initialTipo, allTipos);
  const initialCoverPreview = resolveCoverUrl(prog);

  const bodyHtml = `
    <form id="programa-crud-form" class="form-grid" novalidate>
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));">
        <div class="form-field">
          <label class="form-label" for="prog-nombre">Nombre del Programa *</label>
          <input id="prog-nombre" class="input" type="text" required value="${escapeHtml(prog?.Nombre_Programa || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="prog-tipo">Tipo de Programa</label>
          <div class="prog-tipo-select-wrap">
            <span id="prog-tipo-color-dot" class="prog-tipo-color-dot" style="background-color:${escapeHtml(initialColor)};" title="Color del tipo"></span>
            <select id="prog-tipo" class="select">
              ${tipoOptionsList
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.Nombre_Tipo)}" ${normalizeTextKey(initialTipo) === normalizeTextKey(t.Nombre_Tipo) ? 'selected' : ''}>${escapeHtml(t.Nombre_Tipo)}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="prog-categoria">Categoría</label>
          <select id="prog-categoria" class="select">
            <option value="" ${!selectedCategoria ? 'selected' : ''}>Sin categoría</option>
            ${categoriaOptionsList
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.Nombre_Categoria)}" ${normalizeTextKey(selectedCategoria) === normalizeTextKey(c.Nombre_Categoria) ? 'selected' : ''}>${escapeHtml(c.Nombre_Categoria)}</option>`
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
            (st) => `<button type="button" class="segmented-btn ${selectedStatus === st ? 'is-selected' : ''}" data-status-val="${escapeHtml(st)}">${escapeHtml(st)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="prog-obs">Observaciones / Motivo</label>
        <input id="prog-obs" class="input" type="text" placeholder="Motivo del estatus o notas de producción..." value="${escapeHtml(prog?.Observaciones_Motivo || '')}" />
      </div>

      <div class="form-field" id="prog-fechas-wrap" style="display:none; grid-template-columns: 1fr 1fr; gap: var(--space-3);">
        <div>
          <label class="form-label" for="prog-f-inicio">Fecha Inicio *</label>
          <input id="prog-f-inicio" class="input" type="date" value="${escapeHtml(prog?.Fecha_Inicio || '')}" />
        </div>
        <div>
          <label class="form-label" for="prog-f-limite">Fecha Límite *</label>
          <input id="prog-f-limite" class="input" type="date" value="${escapeHtml(prog?.Fecha_Limite || '')}" />
        </div>
      </div>

      <div id="prog-rotativo-vigencia-box" class="rotativo-vigencia-box" style="display:none;">
        <span class="form-label">Vigencia del Programa Rotativo</span>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap: var(--space-3);">
          <div>
            <label class="form-label" for="prog-rot-f-inicio">Por periodo — Fecha Inicio</label>
            <input id="prog-rot-f-inicio" class="input" type="date" value="${escapeHtml(prog?.Fecha_Inicio || '')}" />
          </div>
          <div>
            <label class="form-label" for="prog-rot-f-limite">Por periodo — Fecha Límite</label>
            <input id="prog-rot-f-limite" class="input" type="date" value="${escapeHtml(prog?.Fecha_Limite || '')}" />
          </div>
        </div>
        <div>
          <label class="form-label" for="prog-rot-fecha-input">Por fechas específicas</label>
          <div style="display:flex; gap:var(--space-2); flex-wrap:wrap; align-items:center;">
            <input id="prog-rot-fecha-input" class="input" type="date" style="max-width:12rem;" />
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-rot-fecha">+ Agregar fecha</button>
          </div>
          <div id="prog-rot-fechas-chips" class="rotativo-date-chips">
            ${renderRotativoFechasChips(fechasEspecificas)}
          </div>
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
            <select id="inl-tal-tipo" class="select">${TIPOS_TALENTO.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}</select>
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
          <img id="prog-cover-preview" src="${escapeHtml(initialCoverPreview)}" data-cover-file-id="${escapeHtml(prog?.Imagen_Portada_FileId || '')}" data-cover-path="${escapeHtml(prog?.Imagen_Portada && !/^(https?:\/\/|data:image\/)/i.test(prog.Imagen_Portada) ? prog.Imagen_Portada : '')}"${initialCoverPreview === FALLBACK_COVER_URI && (prog?.Imagen_Portada_FileId || (prog?.Imagen_Portada && !/^(https?:\/\/|data:image\/)/i.test(prog.Imagen_Portada))) ? ' data-cover-needs-fallback="1"' : ''} alt="Vista previa" style="width:5.5rem; height:4.1rem; object-fit:cover; border-radius:var(--radius-sm); border:1px solid var(--color-border-default); background:#0f172a;" />
          <input id="prog-cover-file" type="file" accept="image/*" class="input" style="max-width:16rem;" />
          <input id="prog-cover-url" type="text" class="input" placeholder="o pega URL / ruta de portada" value="${escapeHtml(prog?.Imagen_Portada || '')}" style="flex:1;" />
        </div>
      </div>

      <div id="prog-horarios-box" class="form-field" style="display:none;">
        <span class="form-label">Definir Horario (activo solo "Al aire")</span>
        <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
          <select id="new-hor-dia" class="select" style="width:auto;">
            ${DIAS_SEMANA.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('')}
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
      attachCoverFallbackListeners(panel);
      const form = panel.querySelector('#programa-crud-form');
      const errEl = panel.querySelector('#prog-form-error');
      const tipoSel = panel.querySelector('#prog-tipo');
      const tipoDot = panel.querySelector('#prog-tipo-color-dot');
      const fechasWrap = panel.querySelector('#prog-fechas-wrap');
      const rotativoBox = panel.querySelector('#prog-rotativo-vigencia-box');
      const rotFechasChipsEl = panel.querySelector('#prog-rot-fechas-chips');
      const rotFechaInputEl = panel.querySelector('#prog-rot-fecha-input');
      const horariosBox = panel.querySelector('#prog-horarios-box');
      const locListEl = panel.querySelector('#loc-checkboxes');
      const locSearchEl = panel.querySelector('#loc-search');
      const inlineBox = panel.querySelector('#inline-talento-box');

      const syncConditionals = () => {
        const currentTipos = getTiposProgramaList(getState());
        const tipoVal = tipoSel.value;
        tipoDot.style.backgroundColor = getProgramTypeColor(tipoVal, currentTipos);
        fechasWrap.style.display = isSpecialProgramType(tipoVal) ? 'grid' : 'none';
        rotativoBox.style.display = isRotativoProgramType(tipoVal) ? 'flex' : 'none';
        horariosBox.style.display = selectedStatus === 'Al aire' ? 'flex' : 'none';
      };

      const refreshRotativoFechas = () => {
        if (!rotFechasChipsEl) return;
        rotFechasChipsEl.innerHTML = renderRotativoFechasChips(fechasEspecificas);
        rotFechasChipsEl.querySelectorAll('[data-rm-rot-fecha]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = fechasEspecificas.indexOf(btn.dataset.rmRotFecha);
            if (idx >= 0) {
              fechasEspecificas.splice(idx, 1);
              refreshRotativoFechas();
            }
          });
        });
      };
      refreshRotativoFechas();

      panel.querySelector('#btn-add-rot-fecha')?.addEventListener('click', () => {
        const val = String(rotFechaInputEl?.value || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
        if (!fechasEspecificas.includes(val)) {
          fechasEspecificas.push(val);
          fechasEspecificas.sort();
          refreshRotativoFechas();
        }
        if (rotFechaInputEl) rotFechaInputEl.value = '';
      });

      panel.querySelectorAll('#prog-status-group [data-status-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedStatus = btn.dataset.statusVal;
          panel.querySelectorAll('#prog-status-group .segmented-btn').forEach((b) => b.classList.toggle('is-selected', b === btn));
          syncConditionals();
        });
      });

      tipoSel.addEventListener('change', syncConditionals);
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
        const tipoVal = tipoSel.value;
        const isSpecial = isSpecialProgramType(tipoVal);
        const isRotativo = isRotativoProgramType(tipoVal);
        const rawCoverUrl = panel.querySelector('#prog-cover-url').value.trim();

        const fechaInicio = isRotativo
          ? panel.querySelector('#prog-rot-f-inicio').value
          : isSpecial
            ? panel.querySelector('#prog-f-inicio').value
            : '';
        const fechaLimite = isRotativo
          ? panel.querySelector('#prog-rot-f-limite').value
          : isSpecial
            ? panel.querySelector('#prog-f-limite').value
            : '';

        if (isRotativo && fechaInicio && fechaLimite && fechaLimite < fechaInicio) {
          errEl.textContent = 'La fecha límite no puede ser anterior a la fecha de inicio.';
          errEl.hidden = false;
          return;
        }

        const draft = {
          ID_Programa: prog?.ID_Programa || '',
          Nombre_Programa: panel.querySelector('#prog-nombre').value.trim(),
          Descripcion: panel.querySelector('#prog-desc').value.trim(),
          Locutores: joinEnumList(Array.from(selectedLocutores)),
          Estatus: selectedStatus,
          Imagen_Portada: rawCoverUrl,
          Observaciones_Motivo: panel.querySelector('#prog-obs').value.trim(),
          Tipo_Programa: tipoVal,
          Categoria: String(panel.querySelector('#prog-categoria').value || '').trim(),
          Fecha_Inicio: fechaInicio,
          Fecha_Limite: fechaLimite,
          Fechas_Especificas: isRotativo ? fechasEspecificas.join(',') : '',
          Pub_Historia: prog?.Pub_Historia || '',
          Pub_Feed: prog?.Pub_Feed || '',
          Pub_Video_Promo: prog?.Pub_Video_Promo || '',
        };

        const check = validatePrograma(
          {
            ...draft,
            Pub_Historia: ESTADOS_CAMPANA.includes(draft.Pub_Historia) ? draft.Pub_Historia : 'Pendiente',
            Pub_Feed: ESTADOS_CAMPANA.includes(draft.Pub_Feed) ? draft.Pub_Feed : 'Pendiente',
            Pub_Video_Promo: ESTADOS_CAMPANA.includes(draft.Pub_Video_Promo) ? draft.Pub_Video_Promo : 'Pendiente',
          },
          getCategoriasProgramaList(getState())
        );
        if (!check.valid) {
          errEl.textContent = Object.values(check.errors)[0];
          errEl.hidden = false;
          return;
        }

        saveBtn.disabled = true;
        try {
          if (!draft.ID_Programa) {
            draft.ID_Programa = generateNextId('PROG', getState().data.PROGRAMAS, 'ID_Programa');
          }

          let resolvedPreviewUrl =
            rawCoverUrl === prog?.Imagen_Portada ? prog?.Imagen_Portada_Url || '' : '';
          let resolvedFileId =
            rawCoverUrl === prog?.Imagen_Portada ? prog?.Imagen_Portada_FileId || '' : '';

          if (pendingCoverFile) {
            const uploaded = await uploadCover({
              ...pendingCoverFile,
              programId: draft.ID_Programa,
            });
            if (uploaded?.path) {
              draft.Imagen_Portada = uploaded.path;
            } else if (uploaded?.url) {
              draft.Imagen_Portada = uploaded.url;
            }
            if (uploaded?.url) resolvedPreviewUrl = uploaded.url;
            if (uploaded?.fileId) resolvedFileId = uploaded.fileId;
          } else if (/^(https?:\/\/|data:image\/)/i.test(rawCoverUrl)) {
            resolvedPreviewUrl = rawCoverUrl;
          }

          const savedProg = await saveRecord('PROGRAMAS', draft);
          const finalProg = {
            ...(savedProg?.ID_Programa ? savedProg : draft),
            ...(resolvedPreviewUrl ? { Imagen_Portada_Url: resolvedPreviewUrl } : {}),
            ...(resolvedFileId ? { Imagen_Portada_FileId: resolvedFileId } : {}),
          };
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
  const focusId = options.programId ?? options.selectedId ?? state?.selectedId;
  if (focusId) {
    programasUiState.selectedId = focusId;
  } else if (options.focusContainer || options.selectedId === null) {
    programasUiState.selectedId = null;
  }

  const paint = () => {
    const currentState = getState();
    const tiposPrograma = getTiposProgramaList(currentState);
    const categoriasPrograma = getCategoriasProgramaList(currentState);
    const all = selectProgramasEnriquecidos(currentState);
    const filtered = filterProgramas(all, tiposPrograma, categoriasPrograma);
    const activeProg = programasUiState.selectedId
      ? all.find((p) => p.ID_Programa === programasUiState.selectedId)
      : null;

    const bindActionListeners = (scope) => {
      scope.querySelectorAll('[data-edit-prog]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = all.find((p) => p.ID_Programa === btn.dataset.editProg);
          if (target) openProgramaFormModal(target, paint);
        });
      });

      scope.querySelectorAll('[data-del-prog]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const target = all.find((p) => p.ID_Programa === btn.dataset.delProg);
          if (target) {
            handleDeletePrograma(target, () => {
              programasUiState.selectedId = null;
              paint();
            });
          }
        });
      });
    };

    const bindGridRegion = (gridRegion) => {
      if (!gridRegion) return;
      attachCoverFallbackListeners(gridRegion);
      gridRegion.querySelectorAll('[data-open-prog]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('[data-no-open]')) return;
          programasUiState.selectedId = card.dataset.openProg;
          paint();
        });
      });
      bindActionListeners(gridRegion);
    };

    if (activeProg) {
      renderProgramaDetailView(container, activeProg, all.length, tiposPrograma, categoriasPrograma);
      attachCoverFallbackListeners(container);
      bindActionListeners(container);
      container.querySelector('#btn-back-grid')?.addEventListener('click', () => {
        programasUiState.selectedId = null;
        paint();
      });
      container.querySelector('#btn-prog-prev')?.addEventListener('click', () => {
        const idx = all.findIndex((p) => p.ID_Programa === activeProg.ID_Programa);
        programasUiState.selectedId = all[(idx - 1 + all.length) % all.length].ID_Programa;
        paint();
      });
      container.querySelector('#btn-prog-next')?.addEventListener('click', () => {
        const idx = all.findIndex((p) => p.ID_Programa === activeProg.ID_Programa);
        programasUiState.selectedId = all[(idx + 1) % all.length].ID_Programa;
        paint();
      });
      container.querySelectorAll('[data-goto-talento]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.gotoTalento;
          navigate('talentos', { talentId: id, selectedId: id, focusContainer: true });
        });
      });
    } else {
      renderProgramasGridView(container, filtered, programasUiState, tiposPrograma, categoriasPrograma);
      const gridRegion = container.querySelector('#prog-grid-region');
      bindGridRegion(gridRegion);

      const searchBox = container.querySelector('#prog-search-box');
      const searchEl = container.querySelector('#prog-search');
      const searchIcon = container.querySelector('#prog-search-icon');
      const searchClear = container.querySelector('#prog-search-clear');

      const updateGridOnly = () => {
        if (!gridRegion) return;
        const nextFiltered = filterProgramas(all, tiposPrograma, categoriasPrograma);
        gridRegion.innerHTML = renderProgramasGridCards(
          nextFiltered,
          tiposPrograma,
          categoriasPrograma
        );
        bindGridRegion(gridRegion);
      };

      searchIcon?.addEventListener('click', () => {
        searchEl?.focus();
      });

      searchEl?.addEventListener('input', (e) => {
        programasUiState.search = e.target.value;
        searchBox?.classList.toggle('is-open', Boolean(programasUiState.search.trim()));
        updateGridOnly();
      });

      searchClear?.addEventListener('click', (e) => {
        e.stopPropagation();
        programasUiState.search = '';
        if (searchEl) {
          searchEl.value = '';
          searchEl.blur();
        }
        searchBox?.classList.remove('is-open');
        updateGridOnly();
      });

      container.querySelector('#prog-filter-toggle')?.addEventListener('click', () => {
        if (programasUiState.filtersOpen) {
          programasUiState.filtersOpen = false;
          programasUiState.statusFilter = '';
          programasUiState.tipoFilter = '';
          programasUiState.categoriaFilter = '';
        } else {
          programasUiState.filtersOpen = true;
        }
        paint();
      });

      container.querySelector('#prog-status-filter')?.addEventListener('change', (e) => {
        programasUiState.statusFilter = e.target.value;
        paint();
      });
      container.querySelector('#prog-tipo-filter')?.addEventListener('change', (e) => {
        programasUiState.tipoFilter = e.target.value;
        paint();
      });
      container.querySelector('#prog-categoria-filter')?.addEventListener('change', (e) => {
        programasUiState.categoriaFilter = e.target.value;
        paint();
      });
      container.querySelector('#btn-new-programa')?.addEventListener('click', () => {
        openProgramaFormModal(null, (id) => {
          programasUiState.selectedId = id;
          paint();
        });
      });
    }
  };

  paint();
  return null;
}
