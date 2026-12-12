import { escapeHtml } from './formatters.js';
import { dispatch, getState } from './state.js';

export const ROUTES = Object.freeze({
  dashboard: { id: 'dashboard', label: 'Resumen' },
  programas: { id: 'programas', label: 'Programas' },
  talentos: { id: 'talentos', label: 'Talentos' },
  horarios: { id: 'horarios', label: 'Programación' },
  redes: { id: 'redes', label: 'Gestión de Contenido' },
  reportes: { id: 'reportes', label: 'Informe Semanal' },
  configuracion: { id: 'configuracion', label: 'Configuración' },
});

const screenHandlers = new Map();
let activeCleanup = null;

export function registerScreen(routeId, handler) {
  screenHandlers.set(routeId, handler);
}

export function navigate(routeId, options = {}) {
  const target = ROUTES[routeId] ? routeId : 'dashboard';
  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch (cleanupErr) {
      console.error('Error al limpiar pantalla anterior:', cleanupErr);
    }
    activeCleanup = null;
  }

  const focusId = options.selectedId || options.programId || options.talentId || null;
  dispatch({ type: 'SET_ROUTE', route: target, selectedId: focusId });
  if (typeof window !== 'undefined' && window.location.hash !== `#/${target}`) {
    window.history.replaceState(null, '', `#/${target}`);
  }
  renderActiveRoute(options);
}

export function initRouter(onRouteRendered) {
  const handleHash = () => {
    const hash = String(window.location.hash || '').replace(/^#\/?/, '').split('/')[0];
    const target = ROUTES[hash] ? hash : 'dashboard';
    navigate(target);
    if (typeof onRouteRendered === 'function') onRouteRendered(target);
  };

  window.addEventListener('hashchange', handleHash);
  handleHash();
  return () => window.removeEventListener('hashchange', handleHash);
}

export function renderActiveRoute(options = {}) {
  const container = document.getElementById('screen-root');
  if (!container) return;

  const state = getState();
  const handler = screenHandlers.get(state.route);

  container.innerHTML = '';
  container.classList.remove('view-enter');
  void container.offsetWidth;
  container.classList.add('view-enter');

  if (typeof handler === 'function') {
    try {
      activeCleanup = handler(container, state, options) || null;
    } catch (err) {
      console.error(`Error al renderizar la ruta "${state.route}":`, err);
      activeCleanup = null;
      container.innerHTML = `
        <section class="empty-state" role="alert">
          <h2 class="empty-state-title">No se pudo mostrar la vista de ${escapeHtml(ROUTES[state.route]?.label || state.route)}</h2>
          <p class="empty-state-desc">${escapeHtml(err?.message || String(err))}</p>
        </section>
      `;
    }
  }
  if (options.focusContainer) {
    container.focus({ preventScroll: true });
  }
}
