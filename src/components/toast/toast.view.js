import { escapeHtml } from '../../core/formatters.js';

export function showToast({ message, type = 'info', duration = 3800 }) {
  const root = document.getElementById('toast-root');
  if (!root || !message) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type} toast--enter`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Descartar notificación">✕</button>
  `;

  const dismiss = () => toast.remove();
  toast.querySelector('.toast-close')?.addEventListener('click', dismiss);
  root.appendChild(toast);

  if (duration > 0) {
    window.setTimeout(dismiss, duration);
  }
}
