export const DIAS_SEMANA = Object.freeze([
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
]);

export const ESTATUS_PROGRAMA = Object.freeze([
  'Al aire',
  'En proceso',
  'Pendientes',
  'Salió del aire',
]);

export const CATEGORIAS_PROGRAMA = Object.freeze([
  'Diario / Rotativo',
  'Programación Especial',
]);

export const ESTADOS_CAMPANA = Object.freeze([
  'Pendiente',
  'En proceso',
  'Publicado',
]);

export const TIPOS_TALENTO = Object.freeze([
  'Estudiante',
  'Profesor',
  'Invitado',
]);

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function parseEnumList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function joinEnumList(items) {
  const unique = [];
  const seen = new Set();
  for (const item of items || []) {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }
  return unique.join(', ');
}

export function normalizeTime12h(raw) {
  const text = String(raw || '').trim().toUpperCase();
  if (!text) return '';

  const match12 = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (match12) {
    const hour = Number(match12[1]);
    const min = Number(match12[2]);
    if (hour < 1 || hour > 12 || min < 0 || min > 59) return '';
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')} ${match12[3]}`;
  }

  const match24 = text.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hour24 = Number(match24[1]);
    const min = Number(match24[2]);
    if (hour24 < 0 || hour24 > 23 || min < 0 || min > 59) return '';
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(hour12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  return '';
}

export function timeToMinutes(timeStr) {
  const normalized = normalizeTime12h(timeStr);
  if (!normalized) return Number.MAX_SAFE_INTEGER;
  const match = normalized.match(/^(\d{2}):(\d{2})\s(AM|PM)$/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  let hour = Number(match[1]);
  const min = Number(match[2]);
  const period = match[3];
  if (period === 'AM' && hour === 12) hour = 0;
  if (period === 'PM' && hour !== 12) hour += 12;
  return hour * 60 + min;
}

export function generateNextId(prefix, rows, idField) {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const row of rows || []) {
    const match = String(row?.[idField] || '').trim().match(regex);
    if (match) {
      const num = Number(match[1]);
      if (num > maxNum) maxNum = num;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function formatDateShort(value) {
  if (!value) return '—';
  const match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  return String(value);
}

export function getTodayDayName() {
  const jsDay = new Date().getDay();
  const map = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return map[jsDay] || 'Lunes';
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Al aire':
      return 'badge--aire';
    case 'En proceso':
      return 'badge--proceso';
    case 'Pendientes':
      return 'badge--pendiente';
    case 'Salió del aire':
      return 'badge--fuera';
    default:
      return 'badge--info';
  }
}
