import {
  clearConnectionConfig,
  getConnectionConfig,
  resetLocalOverlay,
  saveConnectionConfig,
} from '../../core/api.js';
import { escapeHtml } from '../../core/formatters.js';
import { validateConnectionConfig } from '../../core/validators.js';
import { openModal, closeModal } from './modal.view.js';
import { showToast } from '../toast/toast.view.js';

const CSV_FIELDS = [
  { key: 'PROGRAMAS', label: 'Pestaña PROGRAMAS (output=csv)' },
  { key: 'TALENTOS', label: 'Pestaña TALENTOS (output=csv)' },
  { key: 'HORARIOS', label: 'Pestaña HORARIOS (output=csv)' },
  { key: 'CATALOGO_ACADEMICO', label: 'Pestaña CATALOGO_ACADEMICO (output=csv)' },
  { key: 'CONFIG_TIPOS_PROGRAMA', label: 'Pestaña CONFIG_TIPOS_PROGRAMA (output=csv)' },
];

function renderCsvInputs(csvUrls) {
  return CSV_FIELDS.map(
    (field) => `
      <div class="form-field">
        <label class="form-label" for="csv-${field.key}">${field.label}</label>
        <input id="csv-${field.key}" name="csv_${field.key}" type="url" class="input"
          placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv"
          value="${escapeHtml(csvUrls?.[field.key] || '')}" />
      </div>
    `
  ).join('');
}

function detectModeFromUrl(url, csvUrls) {
  const clean = String(url || '').trim();
  if (/\/exec(\?|$)/i.test(clean)) return 'gas-bridge';
  if (/output=csv/i.test(clean)) return 'csv';
  if (Object.values(csvUrls || {}).some((u) => /output=csv/i.test(String(u || '')))) return 'csv';
  return 'unknown';
}

function getDetectionHint(mode) {
  if (mode === 'gas-bridge') {
    return 'Detectado: <strong>API Puente GAS (/exec)</strong> — lectura y escritura real en todas las pestañas de Google Sheets.';
  }
  if (mode === 'csv') {
    return 'Detectado: <strong>CSV publicado (output=csv)</strong> — autodetección por encabezados en modo lectura + edición local temporal. La escritura real en Sheets se activa al pegar la URL <code>/exec</code>.';
  }
  return 'Pega la URL de tu Web App de Apps Script (<code>.../exec</code>) para lectura/escritura real, o un enlace CSV publicado (<code>output=csv</code>) para pruebas locales.';
}

export function openConnectionModal({ onSaved }) {
  const current = getConnectionConfig();
  if (current.mode === 'gas-native') {
    openModal({
      title: 'Conexión de Datos',
      bodyHtml: `
        <p class="form-hint">La aplicación corre dentro de <strong>Google Apps Script (HtmlService)</strong>.</p>
        <p class="form-hint" style="margin-top:0.75rem;">Modo activo: <strong>Producción GAS Nativo</strong>.</p>
      `,
      footerHtml: `<button type="button" class="btn btn-primary" data-modal-close>Entendido</button>`,
      onMount: (panel, close) => {
        panel.querySelector('[data-modal-close]')?.addEventListener('click', close);
      },
    });
    return;
  }

  const initialPrimary = current.primaryUrl || current.bridgeUrl || '';
  const initialDetected = detectModeFromUrl(initialPrimary, current.csvUrls);

  const bodyHtml = `
    <form id="connection-form" class="form-grid" novalidate>
      <div class="form-field">
        <label class="form-label" for="conn-primary-url">URL de conexión (Apps Script <code>/exec</code> o CSV <code>output=csv</code>)</label>
        <input id="conn-primary-url" name="primaryUrl" type="url" class="input"
          placeholder="https://script.google.com/macros/s/.../exec"
          value="${escapeHtml(initialPrimary)}" />
        <p id="conn-detect-hint" class="form-hint">${getDetectionHint(initialDetected)}</p>
      </div>

      <details class="card" style="padding: var(--space-3) var(--space-4); background: var(--color-bg-subtle);">
        <summary style="cursor:pointer; font-size: var(--text-sm); font-weight: 600;">
          Opciones avanzadas (CSV por pestaña / Token puente)
        </summary>
        <div class="form-grid" style="margin-top: var(--space-3);">
          <div class="form-field">
            <label class="form-label" for="conn-bridge-token">Token opcional del puente GAS (si configuraste <code>BRIDGE_TOKEN</code>)</label>
            <input id="conn-bridge-token" type="password" class="input" autocomplete="off"
              placeholder="Opcional" value="${escapeHtml(current.bridgeToken || '')}" />
          </div>
          ${renderCsvInputs(current.csvUrls)}
        </div>
      </details>

      <p id="conn-error" class="form-error" role="alert" hidden></p>
    </form>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-ghost" id="btn-conn-clear">Desconectar</button>
    ${current.mode === 'csv' ? '<button type="button" class="btn btn-secondary" id="btn-conn-reset-overlay">Recargar CSV limpio</button>' : ''}
    <button type="submit" form="connection-form" class="btn btn-primary">Guardar y Conectar</button>
  `;

  openModal({
    title: 'Conexión de Datos',
    bodyHtml,
    footerHtml,
    onMount: (panel) => {
      const form = panel.querySelector('#connection-form');
      const primaryInput = panel.querySelector('#conn-primary-url');
      const hintEl = panel.querySelector('#conn-detect-hint');
      const errorEl = panel.querySelector('#conn-error');

      primaryInput?.addEventListener('input', () => {
        hintEl.innerHTML = getDetectionHint(detectModeFromUrl(primaryInput.value, current.csvUrls));
        errorEl.hidden = true;
      });

      panel.querySelector('#btn-conn-clear')?.addEventListener('click', async () => {
        clearConnectionConfig();
        closeModal();
        showToast({ message: 'Conexión eliminada de este navegador.', type: 'info' });
        await onSaved();
      });

      panel.querySelector('#btn-conn-reset-overlay')?.addEventListener('click', async () => {
        resetLocalOverlay();
        closeModal();
        showToast({ message: 'Capa local restablecida. Recargando CSV original...', type: 'info' });
        await onSaved();
      });

      form?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const primaryUrl = primaryInput?.value?.trim() || '';
        const csvUrls = {};
        CSV_FIELDS.forEach((f) => {
          const val = panel.querySelector(`#csv-${f.key}`)?.value?.trim() || '';
          if (val) csvUrls[f.key] = val;
        });

        const detected = detectModeFromUrl(primaryUrl, csvUrls);
        const mode = detected === 'unknown' ? 'gas-bridge' : detected;
        const nextConfig = {
          mode,
          primaryUrl,
          bridgeUrl: mode === 'gas-bridge' ? primaryUrl : '',
          bridgeToken: panel.querySelector('#conn-bridge-token')?.value?.trim() || '',
          csvUrls,
        };

        const check = validateConnectionConfig(nextConfig);
        if (!check.valid) {
          errorEl.textContent = Object.values(check.errors)[0];
          errorEl.hidden = false;
          return;
        }

        saveConnectionConfig(nextConfig);
        closeModal();
        await onSaved();
      });
    },
  });
}
