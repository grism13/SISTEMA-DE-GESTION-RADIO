const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'programas', label: 'Programas', icon: 'programas' },
  { id: 'talentos', label: 'Talentos', icon: 'talentos' },
  { id: 'horarios', label: 'Horarios', icon: 'horarios' },
  { id: 'redes', label: 'Control de Redes', icon: 'redes' },
];

const SVG_ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  programas: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>',
  talentos: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  horarios: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  redes: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 18 15 15"/>',
  configuracion: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  sync: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
};

function iconSvg(name, extraClass = '') {
  const paths = SVG_ICONS[name] || '';
  return `<svg class="${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function getStatusDotClass(state) {
  if (!state.connected) return 'sidebar-status-dot--disconnected';
  if (state.isLocalOverlay || state.mode === 'csv') return 'sidebar-status-dot--local';
  return 'sidebar-status-dot--connected';
}

export function renderSidebar(container, state, handlers) {
  if (!container) return;

  const navButtons = NAV_ITEMS.map((item) => {
    const active = state.route === item.id ? 'is-active' : '';
    return `
      <button type="button" class="sidebar-btn ${active}" data-nav="${item.id}" title="${item.label}" aria-label="${item.label}" ${active ? 'aria-current="page"' : ''}>
        ${iconSvg(item.icon)}
      </button>
    `;
  }).join('');

  const reportesActive = state.route === 'reportes' ? 'is-active' : '';
  const configActive = state.route === 'configuracion' ? 'is-active' : '';
  const dotClass = getStatusDotClass(state);

  container.innerHTML = `
    <div class="sidebar-brand" title="Unimar Radio Global">
      <svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#1D4E89"/>
        <path d="M16 30c-3.3-3.3-3.3-8.7 0-12M32 18c3.3 3.3 3.3 8.7 0 12" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="24" cy="24" r="3.5" fill="#FFFFFF"/>
        <path d="M24 27.5V36" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    </div>

    <nav class="sidebar-nav" aria-label="Pantallas">
      ${navButtons}
    </nav>

    <div class="sidebar-utils">
      <div class="sidebar-divider" aria-hidden="true"></div>
      <button type="button" class="sidebar-btn ${reportesActive}" data-nav="reportes" title="Reportes Semanales" aria-label="Reportes Semanales" ${reportesActive ? 'aria-current="page"' : ''}>
        ${iconSvg('pdf')}
      </button>
      <button type="button" class="sidebar-btn ${configActive}" data-nav="configuracion" title="Configuración" aria-label="Configuración" ${configActive ? 'aria-current="page"' : ''}>
        ${iconSvg('configuracion')}
      </button>
      <button type="button" class="sidebar-btn" data-action="sync" title="Sincronizar datos" aria-label="Sincronizar datos" ${state.loading ? 'disabled' : ''}>
        ${iconSvg('sync', state.loading ? 'is-spinning' : '')}
      </button>
      <button type="button" class="sidebar-btn" data-action="connection" title="Conexión de Datos" aria-label="Conexión de Datos">
        ${iconSvg('link')}
        <span class="sidebar-status-dot ${dotClass}" aria-hidden="true"></span>
      </button>
    </div>
  `;

  container.onclick = (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.dataset.nav) handlers.onNavigate(btn.dataset.nav);
    else if (btn.dataset.action === 'pdf') handlers.onPdf();
    else if (btn.dataset.action === 'sync') handlers.onSync();
    else if (btn.dataset.action === 'connection') handlers.onOpenConnection();
  };
}
