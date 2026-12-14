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
import { openTalentoFormModal } from '../../components/modal/talento-modal.js';
import { showToast } from '../../components/toast/toast.view.js';
import {
  FALLBACK_COVER_URI,
  progGetPlaceholderUri,
  progModBuildFormBodyHtml,
  progModRenderCoverPreviewHtml,
  progModRenderHorariosDaysGrid,
  progModRenderLocutoresOptions,
  progModRenderSelectedLocutoresChips,
  progModRenderVigenciaChips,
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

function progModAutoGrow(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(54, el.scrollHeight)}px`;
}

function progModShowErrorPopup(message) {
  const existing = document.getElementById('prog-mod-error-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'prog-mod-error-overlay';
  overlay.className = 'prog-mod-error-overlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="prog-mod-error-card">
      <span class="material-icons" aria-hidden="true">error_outline</span>
      <p class="prog-mod-error-msg">${escapeHtml(message || 'Verifica los datos ingresados.')}</p>
      <span class="prog-mod-error-hint">Toca en cualquier lugar para cerrar</span>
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

function progModBuildAcademicMaps(catalogo = [], talentos = []) {
  const decSet = new Set();
  const carrerasByDec = new Map();
  const decByCarrera = new Map();

  const addPair = (rawDec, rawCar) => {
    const dec = String(rawDec || '').trim();
    const car = String(rawCar || '').trim();
    if (dec) {
      decSet.add(dec);
      if (!carrerasByDec.has(dec)) carrerasByDec.set(dec, new Set());
      if (car) carrerasByDec.get(dec).add(car);
    }
    if (car && dec && !decByCarrera.has(normalizeTextKey(car))) {
      decByCarrera.set(normalizeTextKey(car), dec);
    }
  };

  for (const row of catalogo || []) addPair(row?.Decanato, row?.Carrera);
  for (const t of talentos || []) addPair(t?.Decanato, t?.Carrera);

  const allDecanatos = Array.from(decSet).sort((a, b) => a.localeCompare(b, 'es'));
  const allCarrerasSet = new Set();
  for (const set of carrerasByDec.values()) {
    for (const c of set) allCarrerasSet.add(c);
  }
  for (const t of talentos || []) {
    const car = String(t?.Carrera || '').trim();
    if (car) allCarrerasSet.add(car);
  }

  return {
    allDecanatos,
    allCarreras: Array.from(allCarrerasSet).sort((a, b) => a.localeCompare(b, 'es')),
    carrerasByDec,
    decByCarrera,
  };
}

function progModFindHorarioCollisions(horariosDraft, currentProgId, state) {
  const programas = state?.data?.PROGRAMAS || [];
  const horarios = state?.data?.HORARIOS || [];
  const onAirProgs = new Map(
    programas
      .filter((p) => normalizeTextKey(p?.Estatus) === 'al aire' && p.ID_Programa !== currentProgId)
      .map((p) => [p.ID_Programa, p.Nombre_Programa || p.ID_Programa])
  );

  const collisions = [];
  for (const draft of horariosDraft || []) {
    const dDay = normalizeTextKey(draft?.Dia_Semana);
    const dTime = normalizeTime12h(draft?.Hora_Emision);
    if (!dDay || !dTime) continue;

    for (const h of horarios) {
      if (!onAirProgs.has(h.ID_Programa)) continue;
      if (normalizeTextKey(h.Dia_Semana) === dDay && normalizeTime12h(h.Hora_Emision) === dTime) {
        collisions.push({
          dia: draft.Dia_Semana,
          hora: dTime,
          programa: onAirProgs.get(h.ID_Programa),
        });
      }
    }
  }
  return collisions;
}

export function openProgramaFormModal(prog = null, onCompleted) {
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
  let coverCleared = false;
  let activePopoverDay = '';
  const locFilterState = {
    open: false,
    filtersOpen: false,
    search: '',
    decanato: '',
    carrera: '',
  };

  const initialColor = getProgramTypeColor(initialTipo, allTipos);
  const bodyHtml = progModBuildFormBodyHtml({
    prog,
    tipoOptionsList,
    initialTipo,
    initialColor,
    categoriaOptionsList,
    selectedCategoria,
    selectedStatus,
    fechasEspecificas,
    talentos: state.data.TALENTOS || [],
    selectedLocutores,
    horariosDraft,
    pendingCoverFile,
    coverCleared,
  });

  const footerHtml = `
    <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
    <button type="submit" form="programa-crud-form" class="btn btn-primary" id="btn-save-programa">
      ${isEdit ? 'Guardar Programa' : 'Crear Programa'}
    </button>
  `;

  openModal({
    title: isEdit ? 'EDITAR PROGRAMA' : 'NUEVO PROGRAMA',
    size: 'lg',
    bodyHtml,
    footerHtml,
    onMount: (panel, close) => {
      const form = panel.querySelector('#programa-crud-form');
      const tipoSel = panel.querySelector('#prog-tipo');
      const tipoDot = panel.querySelector('#prog-tipo-color-dot');
      const vigenciaCard = panel.querySelector('#prog-vigencia-card');
      const rotFechasChipsEl = panel.querySelector('#prog-rot-fechas-chips');
      const rotFechaInputEl = panel.querySelector('#prog-rot-fecha-input');
      const descEl = panel.querySelector('#prog-desc');
      const obsEl = panel.querySelector('#prog-obs');

      const locToggleBtn = panel.querySelector('#prog-loc-toggle');
      const locPanelEl = panel.querySelector('#prog-loc-panel');
      const locSearchBox = panel.querySelector('#loc-search-box');
      const locSearchEl = panel.querySelector('#loc-search');
      const locSearchIcon = panel.querySelector('#loc-search-icon');
      const locSearchClear = panel.querySelector('#loc-search-clear');
      const locFilterToggle = panel.querySelector('#loc-filter-toggle');
      const locFiltersDrawer = panel.querySelector('#loc-filters-drawer');
      const locDecSel = panel.querySelector('#loc-decanato-filter');
      const locCarSel = panel.querySelector('#loc-carrera-filter');
      const locListEl = panel.querySelector('#loc-checkboxes');
      const selectedChipsEl = panel.querySelector('#prog-selected-locutores-chips');

      const horariosBox = panel.querySelector('#prog-horarios-box');
      const horGridEl = panel.querySelector('#prog-hor-days-grid');
      const horCollisionEl = panel.querySelector('#prog-hor-collision-notice');

      const coverFileInput = panel.querySelector('#prog-cover-file');
      const coverDropzone = panel.querySelector('#prog-cover-dropzone');

      // Auto-grow textareas on load and input
      [descEl, obsEl].forEach((ta) => {
        progModAutoGrow(ta);
        ta?.addEventListener('input', () => progModAutoGrow(ta));
      });

      const syncConditionals = () => {
        const currentTipos = getTiposProgramaList(getState());
        const tipoVal = tipoSel.value;
        tipoDot.style.backgroundColor = getProgramTypeColor(tipoVal, currentTipos);
        const showVigencia = isRotativoProgramType(tipoVal) || isSpecialProgramType(tipoVal);
        vigenciaCard.style.display = showVigencia ? 'flex' : 'none';
        horariosBox.style.display = selectedStatus === 'Al aire' ? 'flex' : 'none';
      };

      // Status POP pills
      panel.querySelectorAll('#prog-status-group [data-status-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedStatus = btn.dataset.statusVal;
          panel.querySelectorAll('#prog-status-group [data-status-val]').forEach((b) => {
            b.classList.toggle('is-selected', b === btn);
          });
          syncConditionals();
        });
      });

      tipoSel.addEventListener('change', syncConditionals);
      syncConditionals();

      // Vigencia specific dates
      const refreshRotativoFechas = () => {
        if (!rotFechasChipsEl) return;
        rotFechasChipsEl.innerHTML = progModRenderVigenciaChips(fechasEspecificas);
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

      // Locutores collapsible + bidirectional Decanato <-> Carrera + stacked Nuevo Talento
      const refreshSelectedChips = () => {
        const talentos = getState().data.TALENTOS || [];
        selectedChipsEl.innerHTML = progModRenderSelectedLocutoresChips(talentos, selectedLocutores);
        selectedChipsEl.querySelectorAll('[data-rm-locutor]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedLocutores.delete(btn.dataset.rmLocutor);
            refreshSelectedChips();
            refreshLocutoresList();
          });
        });
      };

      const refreshLocutoresSelects = () => {
        const st = getState();
        const maps = progModBuildAcademicMaps(st.data.CATALOGO_ACADEMICO, st.data.TALENTOS);
        locDecSel.innerHTML = [
          '<option value="">Todos los decanatos</option>',
          ...maps.allDecanatos.map(
            (d) => `<option value="${escapeHtml(d)}" ${locFilterState.decanato === d ? 'selected' : ''}>${escapeHtml(d)}</option>`
          ),
        ].join('');

        const availableCarreras =
          locFilterState.decanato && maps.carrerasByDec.has(locFilterState.decanato)
            ? Array.from(maps.carrerasByDec.get(locFilterState.decanato)).sort((a, b) =>
                a.localeCompare(b, 'es')
              )
            : maps.allCarreras;

        if (locFilterState.carrera && !availableCarreras.includes(locFilterState.carrera)) {
          locFilterState.carrera = '';
        }

        locCarSel.innerHTML = [
          '<option value="">Todas las carreras</option>',
          ...availableCarreras.map(
            (c) => `<option value="${escapeHtml(c)}" ${locFilterState.carrera === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
          ),
        ].join('');
      };

      const refreshLocutoresList = () => {
        const talentos = getState().data.TALENTOS || [];
        locListEl.innerHTML = progModRenderLocutoresOptions(talentos, selectedLocutores, locFilterState);
        locListEl.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
          chk.addEventListener('change', () => {
            if (chk.checked) selectedLocutores.add(chk.value);
            else selectedLocutores.delete(chk.value);
            refreshSelectedChips();
          });
        });
      };

      refreshSelectedChips();
      refreshLocutoresSelects();
      refreshLocutoresList();

      locToggleBtn?.addEventListener('click', () => {
        locFilterState.open = !locFilterState.open;
        locToggleBtn.classList.toggle('is-open', locFilterState.open);
        locToggleBtn.setAttribute('aria-expanded', locFilterState.open ? 'true' : 'false');
        locPanelEl.style.display = locFilterState.open ? 'flex' : 'none';
      });

      locSearchIcon?.addEventListener('click', () => locSearchEl?.focus());
      locSearchEl?.addEventListener('input', (e) => {
        locFilterState.search = e.target.value;
        locSearchBox?.classList.toggle('is-open', Boolean(locFilterState.search.trim()));
        refreshLocutoresList();
      });
      locSearchClear?.addEventListener('click', (e) => {
        e.stopPropagation();
        locFilterState.search = '';
        if (locSearchEl) {
          locSearchEl.value = '';
          locSearchEl.blur();
        }
        locSearchBox?.classList.remove('is-open');
        refreshLocutoresList();
      });

      locFilterToggle?.addEventListener('click', () => {
        locFilterState.filtersOpen = !locFilterState.filtersOpen;
        if (!locFilterState.filtersOpen) {
          locFilterState.decanato = '';
          locFilterState.carrera = '';
          refreshLocutoresSelects();
          refreshLocutoresList();
        }
        locFilterToggle.classList.toggle('is-active', locFilterState.filtersOpen);
        locFiltersDrawer.classList.toggle('is-open', locFilterState.filtersOpen);
      });

      locDecSel?.addEventListener('change', (e) => {
        locFilterState.decanato = e.target.value;
        locFilterState.carrera = '';
        refreshLocutoresSelects();
        refreshLocutoresList();
      });

      locCarSel?.addEventListener('change', (e) => {
        const chosenCar = e.target.value;
        locFilterState.carrera = chosenCar;
        if (chosenCar) {
          const st = getState();
          const maps = progModBuildAcademicMaps(st.data.CATALOGO_ACADEMICO, st.data.TALENTOS);
          const parentDec = maps.decByCarrera.get(normalizeTextKey(chosenCar));
          if (parentDec) locFilterState.decanato = parentDec;
        }
        refreshLocutoresSelects();
        refreshLocutoresList();
      });

      panel.querySelector('#btn-open-new-talento')?.addEventListener('click', () => {
        openTalentoFormModal({
          stacked: true,
          onSaved: (newTal) => {
            if (newTal?.ID_Talento) {
              selectedLocutores.add(newTal.ID_Talento);
            }
            refreshLocutoresSelects();
            refreshLocutoresList();
            refreshSelectedChips();
          },
        });
      });

      // Interactive 7-day Horarios grid + 3-select time popover + collision notice
      const refreshHorariosGrid = () => {
        horGridEl.innerHTML = progModRenderHorariosDaysGrid(horariosDraft, activePopoverDay);

        const collisions = progModFindHorarioCollisions(
          horariosDraft,
          prog?.ID_Programa || '',
          getState()
        );
        if (collisions.length > 0) {
          const first = collisions[0];
          const extra = collisions.length > 1 ? ` (+${collisions.length - 1} más)` : '';
          horCollisionEl.textContent = `Aviso: choque detectado el ${first.dia} a las ${first.hora} con "${first.programa}"${extra}. Puedes guardar igual si corresponde.`;
          horCollisionEl.hidden = false;
        } else {
          horCollisionEl.hidden = true;
        }

        horGridEl.querySelectorAll('[data-add-day-hor]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activePopoverDay = btn.dataset.addDayHor;
            refreshHorariosGrid();
          });
        });

        horGridEl.querySelectorAll('[data-rm-hor]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const removed = horariosDraft.splice(Number(btn.dataset.rmHor), 1)[0];
            if (removed?.ID_Horario) removedHorarioIds.push(removed.ID_Horario);
            refreshHorariosGrid();
          });
        });

        horGridEl.querySelectorAll('[data-tp-cancel]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activePopoverDay = '';
            refreshHorariosGrid();
          });
        });

        horGridEl.querySelectorAll('[data-tp-ok]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const dia = btn.dataset.tpOk;
            const pop = horGridEl.querySelector(`[data-time-popover="${dia}"]`);
            if (!pop) return;
            const h = pop.querySelector('[data-tp-hour]').value;
            const m = pop.querySelector('[data-tp-min]').value;
            const ampm = pop.querySelector('[data-tp-ampm]').value;
            const horaNorm = normalizeTime12h(`${h}:${m} ${ampm}`);
            if (!horaNorm) return;

            const isDuplicate = horariosDraft.some(
              (item) =>
                normalizeTextKey(item.Dia_Semana) === normalizeTextKey(dia) &&
                normalizeTime12h(item.Hora_Emision) === horaNorm
            );
            if (isDuplicate) {
              progModShowErrorPopup(`Ya existe el horario ${horaNorm} el día ${dia}.`);
              return;
            }

            horariosDraft.push({ Dia_Semana: dia, Hora_Emision: horaNorm });
            activePopoverDay = '';
            refreshHorariosGrid();
          });
        });
      };
      refreshHorariosGrid();

      // Portada Programa dropzone
      const refreshCoverDropzone = () => {
        coverDropzone.innerHTML = progModRenderCoverPreviewHtml(prog, pendingCoverFile, coverCleared);
        attachCoverFallbackListeners(coverDropzone);
        coverDropzone.querySelector('#prog-cover-clear')?.addEventListener('click', (e) => {
          e.stopPropagation();
          pendingCoverFile = null;
          coverCleared = true;
          if (coverFileInput) coverFileInput.value = '';
          refreshCoverDropzone();
        });
      };
      refreshCoverDropzone();

      const handleCoverFile = (file) => {
        if (!file || !file.type?.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = () => {
          pendingCoverFile = { fileName: file.name, mimeType: file.type, dataUrl: reader.result };
          coverCleared = false;
          refreshCoverDropzone();
        };
        reader.readAsDataURL(file);
      };

      coverDropzone?.addEventListener('click', (e) => {
        if (e.target.closest('#prog-cover-clear')) return;
        coverFileInput?.click();
      });
      coverDropzone?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          coverFileInput?.click();
        }
      });
      coverDropzone?.addEventListener('dragover', (e) => {
        e.preventDefault();
        coverDropzone.classList.add('is-dragover');
      });
      coverDropzone?.addEventListener('dragleave', () => {
        coverDropzone.classList.remove('is-dragover');
      });
      coverDropzone?.addEventListener('drop', (e) => {
        e.preventDefault();
        coverDropzone.classList.remove('is-dragover');
        const file = e.dataTransfer?.files?.[0];
        if (file) handleCoverFile(file);
      });
      coverFileInput?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleCoverFile(file);
      });

      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const saveBtn = panel.querySelector('#btn-save-programa');
        const tipoVal = tipoSel.value;
        const isSpecial = isSpecialProgramType(tipoVal);
        const isRotativo = isRotativoProgramType(tipoVal);
        const showVigencia = isRotativo || isSpecial;
        const rawCoverUrl = coverCleared ? '' : String(prog?.Imagen_Portada || '').trim();

        const fechaInicio = showVigencia ? panel.querySelector('#prog-rot-f-inicio').value : '';
        const fechaLimite = showVigencia ? panel.querySelector('#prog-rot-f-limite').value : '';

        if (showVigencia && fechaInicio && fechaLimite && fechaLimite < fechaInicio) {
          progModShowErrorPopup('La fecha límite no puede ser anterior a la fecha de inicio.');
          return;
        }

        const draft = {
          ID_Programa: prog?.ID_Programa || '',
          Nombre_Programa: panel.querySelector('#prog-nombre').value.trim(),
          Descripcion: descEl.value.trim(),
          Locutores: joinEnumList(Array.from(selectedLocutores)),
          Estatus: selectedStatus,
          Imagen_Portada: rawCoverUrl,
          Observaciones_Motivo: obsEl.value.trim(),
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
          progModShowErrorPopup(Object.values(check.errors)[0]);
          return;
        }

        saveBtn.disabled = true;
        try {
          if (!draft.ID_Programa) {
            draft.ID_Programa = generateNextId('PROG', getState().data.PROGRAMAS, 'ID_Programa');
          }

          let resolvedPreviewUrl =
            !coverCleared && rawCoverUrl === prog?.Imagen_Portada ? prog?.Imagen_Portada_Url || '' : '';
          let resolvedFileId =
            !coverCleared && rawCoverUrl === prog?.Imagen_Portada ? prog?.Imagen_Portada_FileId || '' : '';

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
          } else if (!coverCleared && /^(https?:\/\/|data:image\/)/i.test(rawCoverUrl)) {
            resolvedPreviewUrl = rawCoverUrl;
          }

          const savedProg = await saveRecord('PROGRAMAS', draft);
          const finalProg = {
            ...(savedProg?.ID_Programa ? savedProg : draft),
            ...(coverCleared && !pendingCoverFile
              ? { Imagen_Portada_Url: '', Imagen_Portada_FileId: '' }
              : {
                  ...(resolvedPreviewUrl ? { Imagen_Portada_Url: resolvedPreviewUrl } : {}),
                  ...(resolvedFileId ? { Imagen_Portada_FileId: resolvedFileId } : {}),
                }),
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
          progModShowErrorPopup(err.message || 'No se pudo guardar el programa.');
          saveBtn.disabled = false;
        }
      });
    },
  });
}

export async function handleDeletePrograma(prog, onDone) {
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
