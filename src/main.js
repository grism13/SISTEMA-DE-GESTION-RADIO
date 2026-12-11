import { getInitialData } from './core/api.js';
import { escapeHtml } from './core/formatters.js';
import { initRouter, navigate, registerScreen, renderActiveRoute, ROUTES } from './core/router.js';
import { dispatch, getState, subscribe } from './core/state.js';
import { renderSidebar } from './components/sidebar/sidebar.view.js';
import { openConnectionModal } from './components/modal/connection-modal.js';
import { showToast } from './components/toast/toast.view.js';
import { generateWeeklyPdfReport } from './components/pdf-report/pdf-report.service.js';
import { mountDashboardScreen } from './screens/dashboard/dashboard.logic.js';
import { mountTalentosScreen } from './screens/talentos/talentos.logic.js';
import { mountProgramasScreen } from './screens/programas/programas.logic.js';
import { mountHorariosScreen } from './screens/horarios/horarios.logic.js';
import { mountRedesScreen } from './screens/redes/redes.logic.js';
import { mountReportesScreen } from './screens/reportes/reportes.logic.js';
import { mountConfiguracionScreen } from './screens/configuracion/configuracion.logic.js';

function getModeStatusLabel(state) {
  if (!state.connected) return { text: 'Sin conexión', cls: 'mode-pill--disconnected' };
  if (state.mode === 'gas-native') return { text: 'Producción GAS', cls: 'mode-pill--connected' };
  if (state.mode === 'gas-bridge') return { text: 'Puente GAS', cls: 'mode-pill--connected' };
  return { text: 'CSV (Cambios locales)', cls: 'mode-pill--local' };
}

function renderTopbar(state) {
  const topbar = document.getElementById('topbar-root');
  if (!topbar) return;

  const routeTitle = ROUTES[state.route]?.label || 'Unimar Radio Global';
  const status = getModeStatusLabel(state);

  topbar.innerHTML = `
    <div class="topbar-title-group">
      <h1 class="topbar-title">${escapeHtml(routeTitle)}</h1>
    </div>
    <div class="topbar-meta">
      <button type="button" class="mode-pill ${status.cls}" id="btn-topbar-conn" title="Configurar conexión de datos">
        <span class="mode-pill-dot" aria-hidden="true"></span>
        <span>${escapeHtml(status.text)}</span>
      </button>
    </div>
  `;

  topbar.querySelector('#btn-topbar-conn')?.addEventListener('click', handleOpenConnection);
}

function renderEmptyUnconnectedState(container) {
  container.innerHTML = `
    <section class="empty-state">
      <div class="empty-state-icon" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
        </svg>
      </div>
      <h2 class="empty-state-title">Conecta una fuente de datos para comenzar</h2>
      <p class="empty-state-desc">
        No hay datos precargados ni URLs fijas. Conecta tu Web App de Google Apps Script (<code>/exec</code>)
        o pega las URLs CSV publicadas de <strong>PARRILLA DE PROGRAMACION DATA</strong> para cargar tus registros reales.
      </p>
      <button type="button" class="btn btn-primary" id="btn-empty-connect">Configurar Conexión de Datos</button>
    </section>
  `;
  container.querySelector('#btn-empty-connect')?.addEventListener('click', handleOpenConnection);
}

function renderLoadingSkeleton(container) {
  container.innerHTML = `
    <div class="form-grid">
      <div class="skeleton skeleton-line" style="width: 35%"></div>
      <div class="skeleton skeleton-card"></div>
      <div class="skeleton skeleton-card"></div>
    </div>
  `;
}

function renderPlaceholderScreen(container, state) {
  if (state.loading) {
    renderLoadingSkeleton(container);
    return;
  }
  if (!state.connected) {
    renderEmptyUnconnectedState(container);
    return;
  }

  const d = state.data;
  const routeLabel = ROUTES[state.route]?.label || state.route;
  container.innerHTML = `
    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${escapeHtml(routeLabel)} — Base conectada</h2>
        <span class="badge badge--aire"><span class="badge-dot"></span>Datos cargados</span>
      </div>
      <p class="form-hint" style="margin-bottom: 1rem;">
        Conexión activa en modo <strong>${escapeHtml(state.mode)}</strong>${state.isLocalOverlay ? ' (los cambios de prueba se guardan localmente en tu navegador)' : ''}.
        Módulo visual completo disponible en el siguiente lote.
      </p>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Pestaña</th>
              <th>Registros cargados</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>PROGRAMAS</td><td>${d.PROGRAMAS.length}</td></tr>
            <tr><td>TALENTOS</td><td>${d.TALENTOS.length}</td></tr>
            <tr><td>HORARIOS</td><td>${d.HORARIOS.length}</td></tr>
            <tr><td>CATALOGO_ACADEMICO</td><td>${d.CATALOGO_ACADEMICO.length}</td></tr>
            <tr><td>CONFIG_TIPOS_PROGRAMA</td><td>${d.CONFIG_TIPOS_PROGRAMA.length}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function withConnectionGuard(screenMount) {
  return (container, state, options) => {
    if (state.loading) {
      renderLoadingSkeleton(container);
      return null;
    }
    if (!state.connected) {
      renderEmptyUnconnectedState(container);
      return null;
    }
    return screenMount(container, state, options);
  };
}

async function syncData() {
  dispatch({ type: 'SET_LOADING', loading: true });
  try {
    const result = await getInitialData();
    dispatch({ type: 'SET_DATASET', ...result });
    if (result.connected) {
      showToast({ message: 'Datos sincronizados correctamente.', type: 'success' });
    }
  } catch (err) {
    dispatch({ type: 'SET_ERROR', error: err.message });
    showToast({ message: err.message || 'Error al sincronizar.', type: 'error', duration: 5000 });
  }
}

function handleOpenConnection() {
  openConnectionModal({ onSaved: syncData });
}

function renderShell(state) {
  renderSidebar(document.getElementById('sidebar-root'), state, {
    onNavigate: (route) => navigate(route, { focusContainer: true }),
    onPdf: () => {
      generateWeeklyPdfReport();
    },
    onSync: syncData,
    onOpenConnection: handleOpenConnection,
  });
  renderTopbar(state);
}

function bootstrap() {
  Object.keys(ROUTES).forEach((routeId) => {
    registerScreen(routeId, renderPlaceholderScreen);
  });
  registerScreen('dashboard', withConnectionGuard(mountDashboardScreen));
  registerScreen('talentos', withConnectionGuard(mountTalentosScreen));
  registerScreen('programas', withConnectionGuard(mountProgramasScreen));
  registerScreen('horarios', withConnectionGuard(mountHorariosScreen));
  registerScreen('redes', withConnectionGuard(mountRedesScreen));
  registerScreen('reportes', withConnectionGuard(mountReportesScreen));
  registerScreen('configuracion', withConnectionGuard(mountConfiguracionScreen));

  subscribe((state) => {
    renderShell(state);
    renderActiveRoute();
  });

  renderShell(getState());
  initRouter();
  syncData();
}

document.addEventListener('DOMContentLoaded', bootstrap);
