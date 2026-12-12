import { deleteRecord, getConnectionConfig, getInitialData, saveRecord } from '../../core/api.js';
import { escapeHtml, generateNextId } from '../../core/formatters.js';
import { dispatch, getState } from '../../core/state.js';
import { validateTipoPrograma } from '../../core/validators.js';
import { openConnectionModal } from '../../components/modal/connection-modal.js';
import { openModal } from '../../components/modal/modal.view.js';
import { showToast } from '../../components/toast/toast.view.js';
import { renderConfiguracionView } from './configuracion.view.js';

function openTipoModal(existing = null, onDone) {
  const isEdit = Boolean(existing?.ID_Tipo);
  const currentActivo = existing ? String(existing.Activo || 'SI').toUpperCase() !== 'NO' : true;
  const rawColor = String(existing?.Color || '').trim();
  const initialColor = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor.toUpperCase() : '#208CE0';

  openModal({
    title: isEdit ? `Editar Tipo (${existing.ID_Tipo})` : 'Nuevo Tipo de Programa',
    bodyHtml: `
      <form id="tipo-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="tipo-nombre">Nombre del Tipo *</label>
          <input id="tipo-nombre" class="input" type="text" required placeholder="Ej. Informativo, Cultural, Deportivo" value="${escapeHtml(existing?.Nombre_Tipo || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="tipo-color-hex">Color del Tipo *</label>
          <div class="tipo-color-input-row">
            <input id="tipo-color-picker" type="color" class="tipo-color-picker" value="${escapeHtml(initialColor)}" aria-label="Selector de color" />
            <input id="tipo-color-hex" class="input" type="text" maxlength="7" placeholder="#208CE0" value="${escapeHtml(initialColor)}" />
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="tipo-activo">Estado</label>
          <select id="tipo-activo" class="select">
            <option value="SI" ${currentActivo ? 'selected' : ''}>Activo (SI)</option>
            <option value="NO" ${!currentActivo ? 'selected' : ''}>Inactivo (NO)</option>
          </select>
        </div>
        <p id="tipo-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="tipo-form" class="btn btn-primary" id="btn-save-tipo">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#tipo-form');
      const errEl = panel.querySelector('#tipo-err');
      const pickerEl = panel.querySelector('#tipo-color-picker');
      const hexEl = panel.querySelector('#tipo-color-hex');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      pickerEl?.addEventListener('input', () => {
        hexEl.value = pickerEl.value.toUpperCase();
      });
      hexEl?.addEventListener('input', () => {
        const val = hexEl.value.trim();
        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
          pickerEl.value = val;
        }
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const nombre = panel.querySelector('#tipo-nombre').value.trim();
        const color = hexEl.value.trim().toUpperCase();
        const record = {
          ID_Tipo: existing?.ID_Tipo || generateNextId('TIPO', getState().data.CONFIG_TIPOS_PROGRAMA, 'ID_Tipo'),
          Nombre_Tipo: nombre,
          Color: color,
          Activo: panel.querySelector('#tipo-activo').value,
        };
        const check = validateTipoPrograma(record);
        if (!check.valid) {
          errEl.textContent = Object.values(check.errors)[0];
          errEl.hidden = false;
          return;
        }
        try {
          const saved = await saveRecord('CONFIG_TIPOS_PROGRAMA', record);
          const finalRec = saved?.ID_Tipo ? { ...record, ...saved } : record;
          dispatch({ type: 'UPSERT_RECORD', entity: 'CONFIG_TIPOS_PROGRAMA', record: finalRec, idField: 'ID_Tipo' });
          showToast({ message: 'Tipo de programa guardado.', type: 'success' });
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar.';
          errEl.hidden = false;
        }
      });
    },
  });
}

function openCategoriaModal(existing = null, onDone) {
  const isEdit = Boolean(existing?.ID_Categoria);
  const rawActiva = String(existing?.Activa ?? 'TRUE').trim().toLowerCase();
  const currentActiva = rawActiva !== 'false' && rawActiva !== 'no' && rawActiva !== '0';

  openModal({
    title: isEdit ? `Editar Categoría (${existing.ID_Categoria})` : 'Nueva Categoría de Programa',
    bodyHtml: `
      <form id="categoria-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="categoria-nombre">Nombre de la Categoría *</label>
          <input id="categoria-nombre" class="input" type="text" required placeholder="Ej. Ambiental, Deportivo, Cultural" value="${escapeHtml(existing?.Nombre_Categoria || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="categoria-activa">Estado</label>
          <select id="categoria-activa" class="select">
            <option value="TRUE" ${currentActiva ? 'selected' : ''}>Activa</option>
            <option value="FALSE" ${!currentActiva ? 'selected' : ''}>Inactiva</option>
          </select>
        </div>
        <p id="categoria-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="categoria-form" class="btn btn-primary" id="btn-save-categoria">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#categoria-form');
      const errEl = panel.querySelector('#categoria-err');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const nombre = panel.querySelector('#categoria-nombre').value.trim();
        if (!nombre) {
          errEl.textContent = 'El nombre de la categoría es obligatorio.';
          errEl.hidden = false;
          return;
        }
        const list = getState().data.CONFIG_CATEGORIAS_PROGRAMA || getState().data.configCategoriasPrograma || [];
        const record = {
          ID_Categoria: existing?.ID_Categoria || generateNextId('CAT', list, 'ID_Categoria'),
          Nombre_Categoria: nombre,
          Activa: panel.querySelector('#categoria-activa').value,
        };
        try {
          const saved = await saveRecord('CONFIG_CATEGORIAS_PROGRAMA', record);
          const finalRec = saved?.ID_Categoria ? { ...record, ...saved } : record;
          dispatch({
            type: 'UPSERT_RECORD',
            entity: 'CONFIG_CATEGORIAS_PROGRAMA',
            record: finalRec,
            idField: 'ID_Categoria',
          });
          showToast({ message: 'Categoría de programa guardada.', type: 'success' });
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar.';
          errEl.hidden = false;
        }
      });
    },
  });
}

const CFG_BEC_ROLES = ['Becario', 'Pasante', 'Colaborador', 'Servicio Comunitario'];

function cfgBecOpenModal(existing = null, onDone) {
  const isEdit = Boolean(existing?.ID_Becario);
  const rawActivo = String(existing?.Activo ?? 'TRUE').trim().toLowerCase();
  const currentActivo = rawActivo !== 'false' && rawActivo !== 'no' && rawActivo !== '0';
  const existingRol = String(existing?.Rol || 'Becario').trim() || 'Becario';
  const isCustomRol = !CFG_BEC_ROLES.includes(existingRol);
  const selectedRolOption = isCustomRol ? 'Otro' : existingRol;

  openModal({
    title: isEdit ? `Editar Becario (${existing.ID_Becario})` : 'Nuevo Becario / Pasante',
    bodyHtml: `
      <form id="cfg-bec-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="cfg-bec-nombre">Nombre completo *</label>
          <input id="cfg-bec-nombre" class="input" type="text" required placeholder="Ej. María Pérez" value="${escapeHtml(existing?.Nombre_Completo || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="cfg-bec-area">Área</label>
          <input id="cfg-bec-area" class="input" type="text" placeholder="Ej. Comunicación Social, Diseño Gráfico, Producción" value="${escapeHtml(existing?.Area || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="cfg-bec-rol-sel">Rol</label>
          <select id="cfg-bec-rol-sel" class="select">
            ${CFG_BEC_ROLES.map(
              (r) => `<option value="${escapeHtml(r)}" ${selectedRolOption === r ? 'selected' : ''}>${escapeHtml(r)}</option>`
            ).join('')}
            <option value="Otro" ${selectedRolOption === 'Otro' ? 'selected' : ''}>Otro</option>
          </select>
          <input
            id="cfg-bec-rol-custom"
            class="input"
            type="text"
            placeholder="Especifica el rol personalizado..."
            value="${isCustomRol ? escapeHtml(existingRol) : ''}"
            style="margin-top:var(--space-2); display:${isCustomRol ? 'block' : 'none'};"
          />
        </div>
        <div class="form-field">
          <label class="form-label" for="cfg-bec-activo">Estado</label>
          <select id="cfg-bec-activo" class="select">
            <option value="TRUE" ${currentActivo ? 'selected' : ''}>Activo</option>
            <option value="FALSE" ${!currentActivo ? 'selected' : ''}>Inactivo</option>
          </select>
        </div>
        <p id="cfg-bec-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="cfg-bec-form" class="btn btn-primary" id="btn-save-cfg-bec">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#cfg-bec-form');
      const errEl = panel.querySelector('#cfg-bec-err');
      const rolSelEl = panel.querySelector('#cfg-bec-rol-sel');
      const rolCustomEl = panel.querySelector('#cfg-bec-rol-custom');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      rolSelEl?.addEventListener('change', () => {
        const showCustom = rolSelEl.value === 'Otro';
        rolCustomEl.style.display = showCustom ? 'block' : 'none';
        if (showCustom) rolCustomEl.focus();
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const nombre = panel.querySelector('#cfg-bec-nombre').value.trim();
        if (!nombre) {
          errEl.textContent = 'El nombre completo del becario es obligatorio.';
          errEl.hidden = false;
          return;
        }
        const rolSel = rolSelEl.value;
        const rolCustom = rolCustomEl.value.trim();
        if (rolSel === 'Otro' && !rolCustom) {
          errEl.textContent = 'Especifica el rol personalizado.';
          errEl.hidden = false;
          return;
        }
        const finalRol = rolSel === 'Otro' ? rolCustom : rolSel;

        const list = getState().data.CONFIG_BECARIOS || getState().data.configBecarios || [];
        const record = {
          ID_Becario: existing?.ID_Becario || generateNextId('BEC', list, 'ID_Becario'),
          Nombre_Completo: nombre,
          Area: panel.querySelector('#cfg-bec-area').value.trim(),
          Rol: finalRol,
          Activo: panel.querySelector('#cfg-bec-activo').value,
        };
        try {
          const saved = await saveRecord('CONFIG_BECARIOS', record);
          const finalRec = saved?.ID_Becario ? { ...record, ...saved } : record;
          dispatch({
            type: 'UPSERT_RECORD',
            entity: 'CONFIG_BECARIOS',
            record: finalRec,
            idField: 'ID_Becario',
          });
          showToast({ message: 'Becario / pasante guardado.', type: 'success' });
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar.';
          errEl.hidden = false;
        }
      });
    },
  });
}

function openCatalogoModal(existing = null, onDone) {
  const isEdit = Boolean(existing);
  openModal({
    title: isEdit ? 'Editar Carrera Académica' : 'Nueva Carrera en Catálogo',
    bodyHtml: `
      <form id="cat-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="cat-decanato">Decanato *</label>
          <input id="cat-decanato" class="input" type="text" required placeholder="Ej. Ingeniería y Tecnología" value="${escapeHtml(existing?.Decanato || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="cat-carrera">Carrera *</label>
          <input id="cat-carrera" class="input" type="text" required placeholder="Ej. Ingeniería de Sistemas" value="${escapeHtml(existing?.Carrera || '')}" />
        </div>
        <p id="cat-err" class="form-error" role="alert" hidden></p>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Cancelar</button>
      <button type="submit" form="cat-form" class="btn btn-primary">Guardar</button>
    `,
    onMount: (panel, close) => {
      const form = panel.querySelector('#cat-form');
      const errEl = panel.querySelector('#cat-err');
      panel.querySelector('[data-modal-close]')?.addEventListener('click', close);

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const decanato = panel.querySelector('#cat-decanato').value.trim();
        const carrera = panel.querySelector('#cat-carrera').value.trim();
        if (!decanato || !carrera) {
          errEl.textContent = 'Decanato y Carrera son obligatorios.';
          errEl.hidden = false;
          return;
        }

        const record = {
          Decanato: decanato,
          Carrera: carrera,
          _origDecanato: existing?.Decanato || decanato,
          _origCarrera: existing?.Carrera || carrera,
          _rowKey: `${decanato}||${carrera}`,
        };

        try {
          await saveRecord('CATALOGO_ACADEMICO', record);
          const current = getState().data.CATALOGO_ACADEMICO.filter(
            (c) => !(c.Decanato === record._origDecanato && c.Carrera === record._origCarrera)
          );
          current.push({ Decanato: decanato, Carrera: carrera, _rowKey: record._rowKey });
          const st = getState();
          dispatch({
            type: 'SET_DATASET',
            connected: st.connected,
            mode: st.mode,
            isLocalOverlay: st.isLocalOverlay,
            data: { ...st.data, CATALOGO_ACADEMICO: current },
          });
          showToast({ message: 'Catálogo académico actualizado.', type: 'success' });
          close();
          onDone();
        } catch (err) {
          errEl.textContent = err.message || 'No se pudo guardar.';
          errEl.hidden = false;
        }
      });
    },
  });
}

function cfgAdvMaskUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (clean.length <= 44) return clean;
  return `${clean.slice(0, 28)}…${clean.slice(-12)}`;
}

function cfgAdvBuildConnectionInfo(state) {
  const cfg = getConnectionConfig();
  if (!state?.connected || cfg.mode === 'unconfigured') {
    return { statusLabel: 'Sin conexión', badgeClass: 'badge--pendiente', maskedUrl: '' };
  }
  if (cfg.mode === 'gas-native') {
    return { statusLabel: 'Producción GAS (Nativo)', badgeClass: 'badge--aire', maskedUrl: 'Google Apps Script nativo' };
  }
  if (cfg.mode === 'gas-bridge') {
    return {
      statusLabel: 'Puente GAS conectado',
      badgeClass: 'badge--aire',
      maskedUrl: cfgAdvMaskUrl(cfg.bridgeUrl),
    };
  }
  const csvCount = Object.values(cfg.csvUrls || {}).filter((u) => String(u || '').trim()).length;
  return {
    statusLabel: 'Modo CSV',
    badgeClass: 'badge--proceso',
    maskedUrl: cfg.primaryUrl ? cfgAdvMaskUrl(cfg.primaryUrl) : `${csvCount} hoja(s) CSV`,
  };
}

export function mountConfiguracionScreen(container) {
  const paint = () => {
    const state = getState();
    const tipos = state.data.CONFIG_TIPOS_PROGRAMA || [];
    const categorias = state.data.configCategoriasPrograma || state.data.CONFIG_CATEGORIAS_PROGRAMA || [];
    const becarios = state.data.configBecarios || state.data.CONFIG_BECARIOS || [];
    const catalogo = (state.data.CATALOGO_ACADEMICO || []).map((c) => ({
      ...c,
      _rowKey: c._rowKey || `${c.Decanato}||${c.Carrera}`,
    }));
    const advInfo = cfgAdvBuildConnectionInfo(state);

    renderConfiguracionView(container, tipos, categorias, becarios, catalogo, advInfo);

    container.querySelector('#cfg-adv-btn-conn')?.addEventListener('click', () => {
      openConnectionModal({
        onSaved: async () => {
          dispatch({ type: 'SET_LOADING', loading: true });
          try {
            const res = await getInitialData();
            dispatch({ type: 'SET_DATASET', ...res });
            showToast({ message: 'Conexión actualizada y datos sincronizados.', type: 'success' });
          } catch (err) {
            dispatch({ type: 'SET_ERROR', error: err.message });
            showToast({ message: err.message || 'Error al sincronizar.', type: 'error' });
          }
        },
      });
    });

    container.querySelector('#btn-new-tipo')?.addEventListener('click', () => openTipoModal(null, paint));
    container.querySelectorAll('[data-edit-tipo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = tipos.find((t) => t.ID_Tipo === btn.dataset.editTipo);
        if (target) openTipoModal(target, paint);
      });
    });
    container.querySelectorAll('[data-del-tipo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delTipo;
        if (!window.confirm(`¿Eliminar tipo de programa ${id}?`)) return;
        try {
          await deleteRecord('CONFIG_TIPOS_PROGRAMA', id);
          dispatch({ type: 'DELETE_RECORD', entity: 'CONFIG_TIPOS_PROGRAMA', id, idField: 'ID_Tipo' });
          showToast({ message: 'Tipo eliminado.', type: 'success' });
          paint();
        } catch (err) {
          showToast({ message: err.message, type: 'error' });
        }
      });
    });

    container.querySelector('#btn-new-categoria')?.addEventListener('click', () => openCategoriaModal(null, paint));
    container.querySelectorAll('[data-edit-categoria]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = categorias.find((c) => c.ID_Categoria === btn.dataset.editCategoria);
        if (target) openCategoriaModal(target, paint);
      });
    });
    container.querySelectorAll('[data-del-categoria]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delCategoria;
        if (!window.confirm(`¿Eliminar categoría de programa ${id}?`)) return;
        try {
          await deleteRecord('CONFIG_CATEGORIAS_PROGRAMA', id);
          dispatch({ type: 'DELETE_RECORD', entity: 'CONFIG_CATEGORIAS_PROGRAMA', id, idField: 'ID_Categoria' });
          showToast({ message: 'Categoría eliminada.', type: 'success' });
          paint();
        } catch (err) {
          showToast({ message: err.message, type: 'error' });
        }
      });
    });

    container.querySelector('#btn-new-becario')?.addEventListener('click', () => cfgBecOpenModal(null, paint));
    container.querySelectorAll('[data-edit-becario]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = becarios.find((b) => b.ID_Becario === btn.dataset.editBecario);
        if (target) cfgBecOpenModal(target, paint);
      });
    });
    container.querySelectorAll('[data-del-becario]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.delBecario;
        if (!window.confirm(`¿Eliminar becario ${id}?`)) return;
        try {
          await deleteRecord('CONFIG_BECARIOS', id);
          dispatch({ type: 'DELETE_RECORD', entity: 'CONFIG_BECARIOS', id, idField: 'ID_Becario' });
          showToast({ message: 'Becario eliminado.', type: 'success' });
          paint();
        } catch (err) {
          showToast({ message: err.message, type: 'error' });
        }
      });
    });

    container.querySelector('#btn-new-cat')?.addEventListener('click', () => openCatalogoModal(null, paint));
    container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = catalogo[Number(btn.dataset.editCat)];
        if (target) openCatalogoModal(target, paint);
      });
    });
    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.delCat;
        if (!window.confirm('¿Eliminar esta carrera del catálogo académico?')) return;
        try {
          await deleteRecord('CATALOGO_ACADEMICO', key);
          const [dec, car] = key.split('||');
          const st = getState();
          const nextCatalogo = st.data.CATALOGO_ACADEMICO.filter(
            (c) => !(c.Decanato === dec && c.Carrera === car)
          );
          dispatch({
            type: 'SET_DATASET',
            connected: st.connected,
            mode: st.mode,
            isLocalOverlay: st.isLocalOverlay,
            data: { ...st.data, CATALOGO_ACADEMICO: nextCatalogo },
          });
          showToast({ message: 'Carrera eliminada del catálogo.', type: 'success' });
          paint();
        } catch (err) {
          showToast({ message: err.message, type: 'error' });
        }
      });
    });
  };

  paint();
  return null;
}
