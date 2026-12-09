import { dispatch, getState } from './state.js';

export const ROUTES = Object.freeze({
  dashboard: { id: 'dashboard', label: 'Dashboard' },
  programas: { id: 'programas', label: 'Programas' },
  talentos: { id: 'talentos', label: 'Talentos' },
  horarios: { id: 'horarios', label: 'Horarios' },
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
    activeCleanup();
    activeCleanup = null;
  }

  dispatch({ type: 'SET_ROUTE', route: target, selectedId: options.selectedId || null });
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

  container.classList.remove('view-enter');
  void container.offsetWidth;
  container.classList.add('view-enter');

  if (typeof handler === 'function') {
    activeCleanup = handler(container, state, options) || null;
  }
  if (options.focusContainer) {
    container.focus({ preventScroll: true });
  }
}
