let lastFocusedElement = null;
let keydownHandler = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';

  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler);
    keydownHandler = null;
  }

  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md', stacked = false, onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  const prevFocused = document.activeElement;
  if (!stacked) lastFocusedElement = prevFocused;
  const sizeClass = size === 'lg' ? 'modal-panel--lg' : '';

  const html = `
    <div class="modal-backdrop modal-backdrop--enter" data-modal-backdrop${stacked ? ' style="z-index: calc(var(--z-modal, 50) + 10);"' : ''}>
      <div class="modal-panel modal-panel--enter ${sizeClass}" role="dialog" aria-modal="true" aria-labelledby="modal-title-text">
        <div class="modal-header">
          <h2 id="modal-title-text" class="modal-title">${title}</h2>
          <button type="button" class="modal-close" data-modal-close aria-label="Cerrar ventana">✕</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;

  if (stacked) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const backdropEl = wrapper.firstElementChild;
    root.appendChild(backdropEl);

    const panel = backdropEl.querySelector('.modal-panel');
    const closeBtn = backdropEl.querySelector('[data-modal-close]');
    closeBtn?.focus();

    let stackedEscHandler = null;
    const closeStacked = () => {
      backdropEl.remove();
      if (stackedEscHandler) {
        document.removeEventListener('keydown', stackedEscHandler);
        stackedEscHandler = null;
      }
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };

    backdropEl.addEventListener('click', (e) => {
      if (e.target === backdropEl) closeStacked();
    });
    closeBtn?.addEventListener('click', closeStacked);
    stackedEscHandler = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        closeStacked();
      }
    };
    document.addEventListener('keydown', stackedEscHandler);

    if (typeof onMount === 'function') {
      onMount(panel, closeStacked);
    }
    return;
  }

  root.innerHTML = html;

  const panel = root.querySelector('.modal-panel');
  const closeBtn = root.querySelector('[data-modal-close]');
  closeBtn?.focus();

  root.querySelector('[data-modal-backdrop]')?.addEventListener('click', (e) => {
    if (e.target.hasAttribute('data-modal-backdrop')) closeModal();
  });
  closeBtn?.addEventListener('click', closeModal);

  keydownHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', keydownHandler);

  if (typeof onMount === 'function') {
    onMount(panel, closeModal);
  }
}
