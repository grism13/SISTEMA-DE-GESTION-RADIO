import { ensureRedesFolder, saveRecord, syncRedesFiles } from '../../core/api.js';
import {
  DIAS_SEMANA,
  escapeHtml,
  generateNextId,
  getProgramVisualMeta,
  normalizeTextKey,
  timeToMinutes,
} from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderRedesView } from './redes.view.js';

const REDES_DAY_ORDER_MAP = new Map(
  DIAS_SEMANA.map((dia, index) => [normalizeTextKey(dia), index])
);

const redesUiState = {
  mode: 'all',
  search: '',
  estadoFilter: '',
  estatusFilter: '',
  includeListoInQueue: false,
};

function redesNormalizePieceStatus(raw, isFoto = false) {
  const norm = normalizeTextKey(raw);
  if (!norm || norm === 'sin empezar') return 'Sin empezar';
  if (norm === 'listo') return 'Listo';
  if (isFoto) return 'Sin empezar';
  if (norm === 'publicar' || norm === 'por publicar') return 'Por publicar';
  if (norm === 'publicado') return 'Publicado';
  return 'Sin empezar';
}

function redesComputeEstadoGeneral(pieces) {
  const foto = redesNormalizePieceStatus(pieces.Foto, true);
  const historia = redesNormalizePieceStatus(pieces.Historia_Horario);
  const post = redesNormalizePieceStatus(pieces.Post);
  const video = redesNormalizePieceStatus(pieces.Video_Promocional);

  if (
    foto === 'Sin empezar' &&
    historia === 'Sin empezar' &&
    post === 'Sin empezar' &&
    video === 'Sin empezar'
  ) {
    return 'Sin empezar';
  }
  if (
    foto === 'Listo' &&
    historia === 'Publicado' &&
    post === 'Publicado' &&
    video === 'Publicado'
  ) {
    return 'Completo';
  }
  if (
    historia === 'Por publicar' ||
    post === 'Por publicar' ||
    video === 'Por publicar'
  ) {
    return 'Por publicar';
  }
  return 'En proceso';
}

function redesGetHorarioSortRank(h) {
  const dayIdx = REDES_DAY_ORDER_MAP.get(normalizeTextKey(h?.Dia_Semana)) ?? 99;
  const mins = timeToMinutes(h?.Hora_Emision) ?? 9999;
  return dayIdx * 1440 + mins;
}

function redesBuildItems(state) {
  const data = state?.data || {};
  const programas = data.PROGRAMAS || [];
  const controlRedes = data.controlRedes || data.CONTROL_REDES || [];
  const horarios = data.HORARIOS || [];
  const tiposPrograma = data.CONFIG_TIPOS_PROGRAMA || data.tiposPrograma || [];

  const controlByProg = new Map();
  for (const row of controlRedes) {
    const idProg = String(row?.ID_Programa || '').trim();
    if (idProg && !controlByProg.has(idProg)) {
      controlByProg.set(idProg, row);
    }
  }

  const horariosByProg = new Map();
  for (const h of horarios) {
    const idProg = String(h?.ID_Programa || '').trim();
    if (!idProg) continue;
    if (!horariosByProg.has(idProg)) horariosByProg.set(idProg, []);
    horariosByProg.get(idProg).push(h);
  }

  return programas.map((prog) => {
    const existing = controlByProg.get(prog.ID_Programa) || null;
    const Foto = redesNormalizePieceStatus(existing?.Foto, true);
    const Historia_Horario = redesNormalizePieceStatus(existing?.Historia_Horario);
    const Post = redesNormalizePieceStatus(existing?.Post);
    const Video_Promocional = redesNormalizePieceStatus(existing?.Video_Promocional);
    const Estado_General = redesComputeEstadoGeneral({
      Foto,
      Historia_Horario,
      Post,
      Video_Promocional,
    });

    const progHorarios = [...(horariosByProg.get(prog.ID_Programa) || [])].sort(
      (a, b) => redesGetHorarioSortRank(a) - redesGetHorarioSortRank(b)
    );
    const primarySchedule = progHorarios[0] || null;
    const visualMeta = getProgramVisualMeta(prog, tiposPrograma);

    return {
      ID_Control: existing?.ID_Control || '',
      ID_Programa: prog.ID_Programa,
      programa: prog,
      tipo: visualMeta.tipo,
      color: visualMeta.color,
      Foto,
      Historia_Horario,
      Post,
      Video_Promocional,
      Estado_General,
      Notas_Pendientes: String(existing?.Notas_Pendientes || ''),
      Carpeta_Drive_Id: String(existing?.Carpeta_Drive_Id || '').trim(),
      Carpeta_Drive_Url: String(existing?.Carpeta_Drive_Url || '').trim(),
      Video_Drive_Url: String(existing?.Video_Drive_Url || '').trim(),
      primarySchedule,
      scheduleRank: primarySchedule ? redesGetHorarioSortRank(primarySchedule) : Number.MAX_SAFE_INTEGER,
      horariosCount: progHorarios.length,
    };
  });
}

function redesComputeKpis(items) {
  const counts = {
    Completo: 0,
    'Por publicar': 0,
    'En proceso': 0,
    'Sin empezar': 0,
  };
  for (const item of items) {
    if (counts[item.Estado_General] !== undefined) {
      counts[item.Estado_General] += 1;
    }
  }
  return counts;
}

function redesFilterItems(items) {
  const term = normalizeTextKey(redesUiState.search);
  const filtered = items.filter((item) => {
    if (term && !normalizeTextKey(item.programa?.Nombre_Programa).includes(term)) {
      return false;
    }
    if (redesUiState.estadoFilter && item.Estado_General !== redesUiState.estadoFilter) {
      return false;
    }
    if (redesUiState.estatusFilter && item.programa?.Estatus !== redesUiState.estatusFilter) {
      return false;
    }

    if (redesUiState.mode === 'queue') {
      const hasPorPublicar =
        item.Estado_General === 'Por publicar' ||
        item.Historia_Horario === 'Por publicar' ||
        item.Post === 'Por publicar' ||
        item.Video_Promocional === 'Por publicar';
      const hasListo =
        item.Foto === 'Listo' ||
        item.Historia_Horario === 'Listo' ||
        item.Post === 'Listo' ||
        item.Video_Promocional === 'Listo';
      if (redesUiState.includeListoInQueue) {
        return hasPorPublicar || hasListo;
      }
      return hasPorPublicar;
    }

    return true;
  });

  if (redesUiState.mode === 'queue') {
    filtered.sort(
      (a, b) =>
        a.scheduleRank - b.scheduleRank ||
        String(a.programa?.Nombre_Programa || '').localeCompare(
          String(b.programa?.Nombre_Programa || '')
        )
    );
  }
  return filtered;
}

async function redesPersistUpdate(item, patch, onDone) {
  const state = getState();
  const list = state.data.controlRedes || state.data.CONTROL_REDES || [];
  const nextPieces = {
    Foto: patch.Foto !== undefined ? redesNormalizePieceStatus(patch.Foto, true) : item.Foto,
    Historia_Horario:
      patch.Historia_Horario !== undefined
        ? redesNormalizePieceStatus(patch.Historia_Horario)
        : item.Historia_Horario,
    Post: patch.Post !== undefined ? redesNormalizePieceStatus(patch.Post) : item.Post,
    Video_Promocional:
      patch.Video_Promocional !== undefined
        ? redesNormalizePieceStatus(patch.Video_Promocional)
        : item.Video_Promocional,
  };

  const record = {
    ID_Control: item.ID_Control || generateNextId('RED', list, 'ID_Control'),
    ID_Programa: item.ID_Programa,
    ...nextPieces,
    Estado_General: redesComputeEstadoGeneral(nextPieces),
    Notas_Pendientes:
      patch.Notas_Pendientes !== undefined ? patch.Notas_Pendientes : item.Notas_Pendientes,
    Carpeta_Drive_Id:
      patch.Carpeta_Drive_Id !== undefined ? patch.Carpeta_Drive_Id : item.Carpeta_Drive_Id,
    Carpeta_Drive_Url:
      patch.Carpeta_Drive_Url !== undefined ? patch.Carpeta_Drive_Url : item.Carpeta_Drive_Url,
    Video_Drive_Url:
      patch.Video_Drive_Url !== undefined ? patch.Video_Drive_Url : item.Video_Drive_Url,
  };

  try {
    const saved = await saveRecord('CONTROL_REDES', record);
    const finalRec = saved?.ID_Control ? { ...record, ...saved } : record;
    dispatch({
      type: 'UPSERT_RECORD',
      entity: 'CONTROL_REDES',
      record: finalRec,
      idField: 'ID_Control',
    });
    showToast({
      message: `Control de Redes actualizado (${item.programa?.Nombre_Programa || item.ID_Programa}).`,
      type: 'success',
    });
    onDone();
  } catch (err) {
    showToast({ message: err.message || 'Error al guardar Control de Redes.', type: 'error' });
    onDone();
  }
}

function redesOpenNotesModal(item, onDone) {
  openModal({
    title: `Notas — ${item.programa?.Nombre_Programa || item.ID_Programa}`,
    bodyHtml: `
      <form id="redes-notes-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="redes-notes-input">Notas pendientes</label>
          <textarea id="redes-notes-input" class="textarea" rows="4" placeholder="Indicaciones para fotografía, diseño o publicación...">${escapeHtml(item.Notas_Pendientes)}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="redes-notes-form" class="btn btn-primary" id="btn-save-redes-notes">Guardar notas</button>
    `,
    onMount: (panel, close) => {
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
      panel.querySelector('#redes-notes-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = panel.querySelector('#btn-save-redes-notes');
        saveBtn.disabled = true;
        const notes = panel.querySelector('#redes-notes-input').value.trim();
        await redesPersistUpdate(item, { Notas_Pendientes: notes }, () => {
          close();
          onDone();
        });
      });
    },
  });
}

function redesFormatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!num) return '—';
  if (num < 1024) return `${num} B`;
  if (num < 1048576) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / 1048576).toFixed(1)} MB`;
}

function redesFormatIsoShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function redesOpenDriveFilesModal(item, syncResult, onDone) {
  const files = Array.isArray(syncResult?.files) ? syncResult.files : [];
  const folderUrl = syncResult?.folderUrl || item.Carpeta_Drive_Url;
  const currentVideoUrl = syncResult?.videoUrl || item.Video_Drive_Url;

  const filesHtml = files.length
    ? files
        .map(
          (f) => `
          <div class="redes-file-row">
            <div style="min-width:0;">
              <div style="display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap;">
                <strong style="font-size:var(--text-xs); word-break:break-word;">${escapeHtml(f.name)}</strong>
                ${f.isVideo ? '<span class="badge badge--aire">Video</span>' : ''}
              </div>
              <span class="form-hint">${escapeHtml(redesFormatFileSize(f.size))} · ${escapeHtml(redesFormatIsoShort(f.lastUpdated))}</span>
            </div>
            <a href="${escapeHtml(f.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Abrir</a>
          </div>
        `
        )
        .join('')
    : '<p class="form-hint">No se encontraron archivos dentro de la subcarpeta de Drive.</p>';

  openModal({
    title: `Archivos en Drive — ${item.programa?.Nombre_Programa || item.ID_Programa}`,
    size: 'lg',
    bodyHtml: `
      <div class="form-grid">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:var(--space-2);">
          <span class="form-hint">${files.length} archivo(s) detectado(s)</span>
          ${
            folderUrl
              ? `<a href="${escapeHtml(folderUrl)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">📁 Abrir carpeta en Drive</a>`
              : ''
          }
        </div>
        <div class="redes-files-list">${filesHtml}</div>
        <form id="redes-manual-video-form" class="form-field" style="padding-top:var(--space-2); border-top:1px solid var(--color-border-default);">
          <label class="form-label" for="redes-manual-video-url">Enlace de video en Drive (opcional / manual)</label>
          <div style="display:flex; gap:var(--space-2); flex-wrap:wrap;">
            <input id="redes-manual-video-url" class="input" type="url" placeholder="https://drive.google.com/file/d/..." value="${escapeHtml(currentVideoUrl)}" style="flex:1;" />
            <button type="submit" class="btn btn-primary btn-sm" id="btn-save-manual-video">Guardar enlace</button>
          </div>
        </form>
      </div>
    `,
    footerHtml: '<button type="button" class="btn btn-secondary" data-modal-close>Cerrar</button>',
    onMount: (panel, close) => {
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
      panel.querySelector('#redes-manual-video-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const url = panel.querySelector('#redes-manual-video-url').value.trim();
        const saveBtn = panel.querySelector('#btn-save-manual-video');
        saveBtn.disabled = true;
        await redesPersistUpdate(
          {
            ...item,
            Carpeta_Drive_Id: syncResult?.folderId || item.Carpeta_Drive_Id,
            Carpeta_Drive_Url: folderUrl || item.Carpeta_Drive_Url,
          },
          { Video_Drive_Url: url },
          () => {
            close();
            onDone();
          }
        );
      });
    },
  });
}

function redesOpenFolderLinkFallbackModal(programName, folderUrl) {
  openModal({
    title: `Carpeta Drive — ${programName}`,
    bodyHtml: `
      <div class="form-grid">
        <p class="form-hint">La subcarpeta en Google Drive está lista. Si tu navegador bloqueó la ventana emergente, ábrela directamente desde aquí:</p>
        <a href="${escapeHtml(folderUrl)}" target="_blank" rel="noopener" class="btn btn-primary" style="justify-self:start;">📁 Abrir carpeta en Google Drive</a>
      </div>
    `,
    footerHtml: '<button type="button" class="btn btn-secondary" data-modal-close>Cerrar</button>',
    onMount: (panel, close) => {
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
    },
  });
}

export function mountRedesScreen(container) {
  const paint = () => {
    const state = getState();
    const allItems = redesBuildItems(state);
    const kpis = redesComputeKpis(allItems);
    const items = redesFilterItems(allItems);

    renderRedesView(container, {
      items,
      kpis,
      uiState: redesUiState,
    });

    container.querySelectorAll('[data-kpi-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.kpiFilter;
        redesUiState.estadoFilter = redesUiState.estadoFilter === key ? '' : key;
        paint();
      });
    });

    container.querySelectorAll('[data-redes-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        redesUiState.mode = btn.dataset.redesMode;
        paint();
      });
    });

    const searchEl = container.querySelector('#redes-search');
    searchEl?.addEventListener('input', (e) => {
      redesUiState.search = e.target.value;
      const pos = e.target.selectionStart;
      paint();
      const next = container.querySelector('#redes-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
    container.querySelector('#redes-estado-filter')?.addEventListener('change', (e) => {
      redesUiState.estadoFilter = e.target.value;
      paint();
    });
    container.querySelector('#redes-estatus-filter')?.addEventListener('change', (e) => {
      redesUiState.estatusFilter = e.target.value;
      paint();
    });
    container.querySelector('#redes-queue-include-ready')?.addEventListener('change', (e) => {
      redesUiState.includeListoInQueue = e.target.checked;
      paint();
    });

    container.querySelectorAll('[data-piece-prog]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const item = allItems.find((i) => i.ID_Programa === sel.dataset.pieceProg);
        if (!item) return;
        sel.disabled = true;
        await redesPersistUpdate(item, { [sel.dataset.pieceField]: sel.value }, paint);
      });
    });

    container.querySelectorAll('[data-quick-publish]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = allItems.find((i) => i.ID_Programa === btn.dataset.quickPublish);
        if (!item) return;
        btn.disabled = true;
        await redesPersistUpdate(item, { [btn.dataset.quickField]: btn.dataset.quickVal }, paint);
      });
    });

    container.querySelectorAll('[data-edit-notes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = allItems.find((i) => i.ID_Programa === btn.dataset.editNotes);
        if (item) redesOpenNotesModal(item, paint);
      });
    });

    container.querySelectorAll('[data-open-video]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = allItems.find((i) => i.ID_Programa === btn.dataset.openVideo);
        if (item?.Video_Drive_Url) {
          window.open(item.Video_Drive_Url, '_blank', 'noopener');
        }
      });
    });

    container.querySelectorAll('[data-open-folder]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = allItems.find((i) => i.ID_Programa === btn.dataset.openFolder);
        if (!item) return;
        if (item.Carpeta_Drive_Url) {
          window.open(item.Carpeta_Drive_Url, '_blank', 'noopener');
          return;
        }
        btn.disabled = true;
        try {
          const res = await ensureRedesFolder({
            idPrograma: item.ID_Programa,
            nombrePrograma: item.programa?.Nombre_Programa || '',
          });
          if (res?.record?.ID_Control) {
            dispatch({
              type: 'UPSERT_RECORD',
              entity: 'CONTROL_REDES',
              record: res.record,
              idField: 'ID_Control',
            });
          }
          if (res?.folderUrl) {
            const opened = window.open(res.folderUrl, '_blank', 'noopener');
            if (!opened) {
              redesOpenFolderLinkFallbackModal(item.programa?.Nombre_Programa || item.ID_Programa, res.folderUrl);
            } else {
              showToast({ message: 'Carpeta de Drive creada/vinculada.', type: 'success' });
            }
          }
          paint();
        } catch (err) {
          showToast({ message: err.message || 'No se pudo acceder a Drive.', type: 'error' });
          btn.disabled = false;
        }
      });
    });

    container.querySelectorAll('[data-sync-files]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = allItems.find((i) => i.ID_Programa === btn.dataset.syncFiles);
        if (!item) return;
        btn.disabled = true;
        const prevText = btn.textContent;
        btn.textContent = 'Sincronizando...';
        try {
          const res = await syncRedesFiles({
            idPrograma: item.ID_Programa,
            nombrePrograma: item.programa?.Nombre_Programa || '',
            folderId: item.Carpeta_Drive_Id,
          });
          if (res?.record?.ID_Control) {
            dispatch({
              type: 'UPSERT_RECORD',
              entity: 'CONTROL_REDES',
              record: res.record,
              idField: 'ID_Control',
            });
          }
          paint();
          redesOpenDriveFilesModal(item, res, paint);
        } catch (err) {
          showToast({ message: err.message || 'No se pudo sincronizar Drive.', type: 'error' });
          btn.disabled = false;
          btn.textContent = prevText;
        }
      });
    });
  };

  paint();
  return null;
}
