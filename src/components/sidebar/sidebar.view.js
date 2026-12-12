import { brandGetAsset } from '../../core/brand-assets.js';
import { escapeHtml } from '../../core/formatters.js';

const NAV_PRIMARY_ITEMS = [
  { id: 'dashboard', label: 'RESUMEN', icon: 'home' },
  { id: 'programas', label: 'PROGRAMAS', icon: 'mic' },
  { id: 'talentos', label: 'TALENTOS', icon: 'record_voice_over' },
  { id: 'horarios', label: 'PROGRAMACIÓN', icon: 'calendar_month' },
];

const NAV_SECONDARY_ITEMS = [
  { id: 'reportes', label: 'INFORME SEMANAL', icon: 'assignment' },
  { id: 'redes', label: 'GESTIÓN DE CONTENIDO', icon: 'campaign' },
];

function navRenderItems(items, activeRoute) {
  return items
    .map((item) => {
      const isActive = activeRoute === item.id;
      return `
        <button
          type="button"
          class="sidebar-nav-btn ${isActive ? 'is-active' : ''}"
          data-nav="${escapeHtml(item.id)}"
          title="${escapeHtml(item.label)}"
          aria-label="${escapeHtml(item.label)}"
          ${isActive ? 'aria-current="page"' : ''}
        >
          <span class="material-icons sidebar-nav-icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
          <span class="sidebar-nav-label">${escapeHtml(item.label)}</span>
        </button>
      `;
    })
    .join('');
}

export function renderSidebar(container, state, handlers) {
  if (!container) return;

  const isoUrl = brandGetAsset('isotipoNaranja');
  const fullLogoUrl = brandGetAsset('logoFondoAzul');
  const configActive = state.route === 'configuracion' ? 'is-active' : '';

  container.innerHTML = `
    <div class="sidebar-brand" title="Unimar Radio Global">
      <img class="sidebar-logo-mini" src="${escapeHtml(isoUrl)}" alt="Unimar Radio Global" />
      <img class="sidebar-logo-full" src="${escapeHtml(fullLogoUrl)}" alt="Unimar Radio Global" />
    </div>

    <nav class="sidebar-nav sidebar-nav-primary" aria-label="Navegación principal">
      ${navRenderItems(NAV_PRIMARY_ITEMS, state.route)}
    </nav>

    <div class="sidebar-spacer" aria-hidden="true"></div>

    <nav class="sidebar-nav sidebar-nav-secondary" aria-label="Gestión">
      ${navRenderItems(NAV_SECONDARY_ITEMS, state.route)}
    </nav>

    <div class="sidebar-bottom">
      <div class="sidebar-utils">
        <button
          type="button"
          class="sidebar-util-btn"
          data-action="sync"
          title="Sincronizar datos"
          aria-label="Sincronizar datos"
          ${state.loading ? 'disabled' : ''}
        >
          <span class="material-icons ${state.loading ? 'is-spinning' : ''}" aria-hidden="true">restart_alt</span>
        </button>
        <button
          type="button"
          class="sidebar-util-btn ${configActive}"
          data-nav="configuracion"
          title="Configuración"
          aria-label="Configuración"
          ${configActive ? 'aria-current="page"' : ''}
        >
          <span class="material-icons" aria-hidden="true">settings</span>
        </button>
      </div>
      <div class="sidebar-footer-brand">Unimar Radio Global</div>
    </div>
  `;

  container.onclick = (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.dataset.nav) handlers.onNavigate(btn.dataset.nav);
    else if (btn.dataset.action === 'sync') handlers.onSync();
  };

  if (container.dataset.navSyncBound !== '1') {
    container.dataset.navSyncBound = '1';
    const setExpanded = (expanded) => {
      document.body.classList.toggle('is-sidebar-expanded', Boolean(expanded));
    };
    container.addEventListener('mouseenter', () => setExpanded(true));
    container.addEventListener('mouseleave', () => setExpanded(false));
    container.addEventListener('focusin', () => setExpanded(true));
    container.addEventListener('focusout', (e) => {
      if (!container.contains(e.relatedTarget)) setExpanded(false);
    });
  }
}
