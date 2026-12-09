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

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md', onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  lastFocusedElement = document.activeElement;
  const sizeClass = size === 'lg' ? 'modal-panel--lg' : '';

  root.innerHTML = `
    <div class="modal-backdrop modal-backdrop--enter" data-modal-backdrop>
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
