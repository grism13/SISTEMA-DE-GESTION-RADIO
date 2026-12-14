import { deleteRecord, getCoverBase64 } from '../../core/api.js';
import { normalizeTextKey } from '../../core/formatters.js';
import { navigate } from '../../core/router.js';
import {
  dispatch,
  getState,
  selectProgramasEnriquecidos,
  selectTalentosEnriquecidos,
} from '../../core/state.js';
import { openTalentoFormModal } from '../../components/modal/talento-modal.js';
import { showToast } from '../../components/toast/toast.view.js';
import { progGetPlaceholderUri } from '../programas/programas.view.js';
import { handleDeletePrograma, openProgramaFormModal } from '../programas/programas.logic.js';
import {
  renderTalentosView,
  talGetOrderedFirstId,
  talRenderListGroups,
} from './talentos.view.js';

const TAL_UI_STATE = {
  search: '',
  filtersOpen: false,
  decanatoFilter: '',
  carreraFilter: '',
  selectedId: null,
};

function talBuildAcademicMaps(catalogo = [], talentos = []) {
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

function talFilterList(allTalentos) {
  const term = normalizeTextKey(TAL_UI_STATE.search);
  const decNorm = normalizeTextKey(TAL_UI_STATE.decanatoFilter);
  const carNorm = normalizeTextKey(TAL_UI_STATE.carreraFilter);

  return allTalentos.filter((t) => {
    if (decNorm && normalizeTextKey(t.Decanato) !== decNorm) return false;
    if (carNorm && normalizeTextKey(t.Carrera) !== carNorm) return false;
    if (!term) return true;
    const hay = normalizeTextKey(
      `${t.Nombre_Completo} ${t.Tipo_Talento} ${t.Carrera} ${t.Decanato} ${t.ID_Talento}`
    );
    return hay.includes(term);
  });
}

async function talCopyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

function talAttachCoverFallbacks(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const fallbackSrc = progGetPlaceholderUri();
  root
    .querySelectorAll('img[data-cover-file-id], img[data-cover-path], img[data-cover-needs-fallback="1"]')
    .forEach((img) => {
      const handleFallback = async () => {
        if (img.dataset.coverTriedBase64 === '1') {
          if (img.getAttribute('src') !== fallbackSrc) img.src = fallbackSrc;
          return;
        }
        img.dataset.coverTriedBase64 = '1';
        const fileId = img.dataset.coverFileId || '';
        const path = img.dataset.coverPath || '';
        if (!fileId && !path) {
          if (img.getAttribute('src') !== fallbackSrc) img.src = fallbackSrc;
          return;
        }
        try {
          const res = await getCoverBase64({ fileId, path });
          img.src = res?.dataUrl || fallbackSrc;
        } catch {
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

async function talHandleDelete(talento, onDeleted) {
  if (talento.programasAsignados.length > 0) {
    const names = talento.programasAsignados.map((p) => p.Nombre_Programa).join(', ');
    showToast({
      message: `No se puede eliminar: está asignado a ${names}.`,
      type: 'warning',
      duration: 5000,
    });
    return;
  }

  if (!window.confirm(`¿Eliminar al talento "${talento.Nombre_Completo}"?`)) return;

  try {
    await deleteRecord('TALENTOS', talento.ID_Talento);
    dispatch({
      type: 'DELETE_RECORD',
      entity: 'TALENTOS',
      id: talento.ID_Talento,
      idField: 'ID_Talento',
    });
    TAL_UI_STATE.selectedId = null;
    showToast({ message: 'Talento eliminado.', type: 'success' });
    if (typeof onDeleted === 'function') onDeleted();
  } catch (err) {
    showToast({
      message: err.message || 'No se pudo eliminar el talento.',
      type: 'error',
      duration: 5000,
    });
  }
}

export function mountTalentosScreen(container, state, options = {}) {
  const focusId = options.talentId ?? options.selectedId ?? state?.selectedId;
  if (focusId) {
    TAL_UI_STATE.selectedId = focusId;
  }

  const paint = () => {
    const currentState = getState();
    const tiposPrograma =
      currentState?.data?.CONFIG_TIPOS_PROGRAMA || currentState?.data?.tiposPrograma || [];
    const categoriasPrograma =
      currentState?.data?.configCategoriasPrograma ||
      currentState?.data?.CONFIG_CATEGORIAS_PROGRAMA ||
      [];
    const allTalentos = selectTalentosEnriquecidos(currentState);
    const enrichedProgs = selectProgramasEnriquecidos(currentState);
    const enrichedProgsMap = new Map(enrichedProgs.map((p) => [p.ID_Programa, p]));

    const maps = talBuildAcademicMaps(currentState?.data?.CATALOGO_ACADEMICO, allTalentos);
    const carrerasList =
      TAL_UI_STATE.decanatoFilter && maps.carrerasByDec.has(TAL_UI_STATE.decanatoFilter)
        ? Array.from(maps.carrerasByDec.get(TAL_UI_STATE.decanatoFilter)).sort((a, b) =>
            a.localeCompare(b, 'es')
          )
        : maps.allCarreras;

    if (TAL_UI_STATE.carreraFilter && !carrerasList.includes(TAL_UI_STATE.carreraFilter)) {
      TAL_UI_STATE.carreraFilter = '';
    }

    const filteredTalentos = talFilterList(allTalentos);
    let selectedTalento =
      allTalentos.find((t) => t.ID_Talento === TAL_UI_STATE.selectedId) || null;

    if (!selectedTalento) {
      const firstId = talGetOrderedFirstId(
        filteredTalentos.length > 0 ? filteredTalentos : allTalentos
      );
      TAL_UI_STATE.selectedId = firstId;
      selectedTalento = allTalentos.find((t) => t.ID_Talento === firstId) || null;
    }

    renderTalentosView(container, {
      filteredTalentos,
      selectedTalento,
      uiState: TAL_UI_STATE,
      decanatosList: maps.allDecanatos,
      carrerasList,
      tiposPrograma,
      categoriasPrograma,
      enrichedProgsMap,
    });

    const listScrollEl = container.querySelector('#tal-list-scroll');
    const headerEl = container.querySelector('#tal-master-header');
    const searchBox = container.querySelector('#tal-search-box');
    const searchInput = container.querySelector('#talentos-search');
    const searchIcon = container.querySelector('#tal-search-icon');
    const searchClear = container.querySelector('#tal-search-clear');

    const bindListButtons = (scope) => {
      scope?.querySelectorAll('[data-select-talento]').forEach((btn) => {
        btn.addEventListener('click', () => {
          TAL_UI_STATE.selectedId = btn.dataset.selectTalento;
          paint();
        });
      });
    };
    bindListButtons(listScrollEl);

    const updateListOnly = () => {
      if (!listScrollEl) return;
      const nextFiltered = talFilterList(allTalentos);
      listScrollEl.innerHTML = talRenderListGroups(nextFiltered, TAL_UI_STATE.selectedId);
      bindListButtons(listScrollEl);
    };

    searchIcon?.addEventListener('click', () => {
      searchInput?.focus();
    });

    searchInput?.addEventListener('input', (e) => {
      TAL_UI_STATE.search = e.target.value;
      const hasText = Boolean(TAL_UI_STATE.search.trim());
      searchBox?.classList.toggle('is-open', hasText);
      headerEl?.classList.toggle('is-search-open', hasText);
      updateListOnly();
    });

    searchClear?.addEventListener('click', (e) => {
      e.stopPropagation();
      TAL_UI_STATE.search = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.blur();
      }
      searchBox?.classList.remove('is-open');
      headerEl?.classList.remove('is-search-open');
      updateListOnly();
    });

    container.querySelector('#tal-filter-toggle')?.addEventListener('click', () => {
      if (TAL_UI_STATE.filtersOpen) {
        TAL_UI_STATE.filtersOpen = false;
        TAL_UI_STATE.decanatoFilter = '';
        TAL_UI_STATE.carreraFilter = '';
      } else {
        TAL_UI_STATE.filtersOpen = true;
      }
      paint();
    });

    container.querySelector('#tal-decanato-filter')?.addEventListener('change', (e) => {
      TAL_UI_STATE.decanatoFilter = e.target.value;
      TAL_UI_STATE.carreraFilter = '';
      paint();
    });

    container.querySelector('#tal-carrera-filter')?.addEventListener('change', (e) => {
      const chosenCar = e.target.value;
      TAL_UI_STATE.carreraFilter = chosenCar;
      if (chosenCar) {
        const parentDec = maps.decByCarrera.get(normalizeTextKey(chosenCar));
        if (parentDec) TAL_UI_STATE.decanatoFilter = parentDec;
      }
      paint();
    });

    container.querySelector('#btn-new-talento')?.addEventListener('click', () => {
      openTalentoFormModal({
        onSaved: (savedTal) => {
          TAL_UI_STATE.selectedId = savedTal.ID_Talento;
          paint();
        },
      });
    });

    container.querySelector('#btn-edit-talento')?.addEventListener('click', () => {
      if (selectedTalento) {
        openTalentoFormModal({
          talento: selectedTalento,
          onSaved: (savedTal) => {
            TAL_UI_STATE.selectedId = savedTal.ID_Talento;
            paint();
          },
        });
      }
    });

    container.querySelector('#btn-delete-talento')?.addEventListener('click', () => {
      if (selectedTalento) talHandleDelete(selectedTalento, paint);
    });

    // Copy to clipboard pills
    container.querySelectorAll('[data-copy-value]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const val = btn.dataset.copyValue || '';
        if (!val) return;
        try {
          await talCopyToClipboard(val);
          const iconEl = btn.querySelector('.material-icons');
          const textEl = btn.querySelector('.tal-copy-text');
          const origIcon = iconEl ? iconEl.textContent : '';
          const origText = textEl ? textEl.textContent : '';
          btn.classList.add('is-copied');
          if (iconEl) iconEl.textContent = 'check';
          if (textEl) textEl.textContent = '¡Copiado!';
          setTimeout(() => {
            btn.classList.remove('is-copied');
            if (iconEl) iconEl.textContent = origIcon;
            if (textEl) textEl.textContent = origText;
          }, 1600);
        } catch {
          showToast({ message: 'No se pudo copiar al portapapeles.', type: 'warning' });
        }
      });
    });

    // Program cards inside PARTICIPACIÓN
    const profileRegion = container.querySelector('#tal-profile-region');
    talAttachCoverFallbacks(profileRegion);

    profileRegion?.querySelectorAll('[data-open-prog]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-no-open]')) return;
        const id = card.dataset.openProg;
        navigate('programas', { programId: id, selectedId: id, focusContainer: true });
      });
    });

    profileRegion?.querySelectorAll('[data-edit-prog]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = enrichedProgsMap.get(btn.dataset.editProg);
        if (target) openProgramaFormModal(target, paint);
      });
    });

    profileRegion?.querySelectorAll('[data-del-prog]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = enrichedProgsMap.get(btn.dataset.delProg);
        if (target) handleDeletePrograma(target, paint);
      });
    });
  };

  paint();
  return null;
}
