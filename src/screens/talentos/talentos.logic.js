import { deleteRecord } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import { dispatch, selectTalentosEnriquecidos } from '../../core/state.js';
import { openTalentoFormModal } from '../../components/modal/talento-modal.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderTalentosView } from './talentos.view.js';

const talentosUiState = {
  search: '',
  selectedId: null,
};

function filterTalentos(allTalentos) {
  const term = talentosUiState.search.trim().toLowerCase();
  if (!term) return allTalentos;
  return allTalentos.filter((t) =>
    [t.Nombre_Completo, t.Tipo_Talento, t.Carrera, t.Decanato, t.ID_Talento]
      .join(' ')
      .toLowerCase()
      .includes(term)
  );
}

async function handleDeleteTalento(talento) {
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
    dispatch({ type: 'DELETE_RECORD', entity: 'TALENTOS', id: talento.ID_Talento, idField: 'ID_Talento' });
    talentosUiState.selectedId = null;
    showToast({ message: 'Talento eliminado.', type: 'success' });
  } catch (err) {
    showToast({ message: err.message || 'No se pudo eliminar el talento.', type: 'error' });
  }
}

function stepSelection(filtered, currentId, delta) {
  if (filtered.length < 2) return;
  const idx = filtered.findIndex((t) => t.ID_Talento === currentId);
  const nextIdx = (idx + delta + filtered.length) % filtered.length;
  talentosUiState.selectedId = filtered[nextIdx].ID_Talento;
}

export function mountTalentosScreen(container, state, options = {}) {
  if (options.selectedId) {
    talentosUiState.selectedId = options.selectedId;
  } else if (state.selectedId) {
    talentosUiState.selectedId = state.selectedId;
  }

  const paint = () => {
    const filtered = filterTalentos(selectTalentosEnriquecidos());
    const selected = renderTalentosView(container, filtered, talentosUiState);
    if (selected) talentosUiState.selectedId = selected.ID_Talento;

    const searchInput = container.querySelector('#talentos-search');
    searchInput?.addEventListener('input', (e) => {
      talentosUiState.search = e.target.value;
      const pos = e.target.selectionStart;
      paint();
      const nextInput = container.querySelector('#talentos-search');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll('[data-select-talento]').forEach((btn) => {
      btn.addEventListener('click', () => {
        talentosUiState.selectedId = btn.dataset.selectTalento;
        paint();
      });
    });

    container.querySelectorAll('[data-goto-prog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate('programas', { selectedId: btn.dataset.gotoProg, focusContainer: true });
      });
    });

    container.querySelector('#btn-new-talento')?.addEventListener('click', () => {
      openTalentoFormModal({
        onSaved: (created) => {
          talentosUiState.selectedId = created.ID_Talento;
          paint();
        },
      });
    });

    if (selected) {
      container.querySelector('#btn-edit-talento')?.addEventListener('click', () => {
        openTalentoFormModal({ talento: selected, onSaved: paint });
      });
      container.querySelector('#btn-delete-talento')?.addEventListener('click', () => handleDeleteTalento(selected));
      container.querySelector('#btn-tal-prev')?.addEventListener('click', () => {
        stepSelection(filtered, selected.ID_Talento, -1);
        paint();
      });
      container.querySelector('#btn-tal-next')?.addEventListener('click', () => {
        stepSelection(filtered, selected.ID_Talento, 1);
        paint();
      });
    }
  };

  paint();
  return null;
}
