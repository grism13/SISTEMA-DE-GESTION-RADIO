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

const COVER_PLACEHOLDER_SVG =
  "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='600' viewBox='0 0 600 600'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%231e293b'/%3E%3Cstop offset='100%25' stop-color='%230f172a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='600' fill='url(%23g)'/%3E%3Ccircle cx='300' cy='270' r='78' fill='none' stroke='%2364748b' stroke-width='10'/%3E%3Ccircle cx='300' cy='270' r='22' fill='%2394a3b8'/%3E%3Cpath d='M210 385h180' stroke='%23475569' stroke-width='10' stroke-linecap='round'/%3E%3C/svg%3E";

export function normalizeTextKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeTime12h(raw) {
  if (raw === null || raw === undefined || raw === '') return '';

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '';
    const hour24 = raw.getHours();
    const min = raw.getMinutes();
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(hour12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  const text = String(raw).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  if (!text) return '';

  const match12 = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/i);
  if (match12) {
    const hour = Number(match12[1]);
    const min = Number(match12[2]);
    const sec = match12[3] !== undefined ? Number(match12[3]) : 0;
    if (hour < 1 || hour > 12 || min < 0 || min > 59 || sec < 0 || sec > 59) return '';
    const period = /^p/i.test(match12[4]) ? 'PM' : 'AM';
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  const match24 = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match24) {
    const hour24 = Number(match24[1]);
    const min = Number(match24[2]);
    const sec = match24[3] !== undefined ? Number(match24[3]) : 0;
    if (hour24 < 0 || hour24 > 23 || min < 0 || min > 59 || sec < 0 || sec > 59) return '';
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(hour12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) {
      const hour24 = parsed.getHours();
      const min = parsed.getMinutes();
      const period = hour24 >= 12 ? 'PM' : 'AM';
      const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return `${String(hour12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${period}`;
    }
  }

  return '';
}

export function timeToMinutes(timeStr) {
  const normalized = normalizeTime12h(timeStr);
  if (!normalized) return null;
  const match = normalized.match(/^(\d{2}):(\d{2})\s(AM|PM)$/);
  if (!match) return null;
  let hour = Number(match[1]);
  const min = Number(match[2]);
  const period = match[3];
  if (period === 'AM' && hour === 12) hour = 0;
  if (period === 'PM' && hour !== 12) hour += 12;
  return hour * 60 + min;
}

export function resolveCoverUrl(programOrValue) {
  if (programOrValue && typeof programOrValue === 'object') {
    const directUrl = String(programOrValue.Imagen_Portada_Url || '').trim();
    if (directUrl) {
      if (/^(https?:\/\/|data:image\/)/i.test(directUrl)) return directUrl;
      if (/^[a-zA-Z0-9_-]{20,}$/.test(directUrl)) {
        return `https://drive.google.com/thumbnail?id=${directUrl}&sz=w800`;
      }
    }
    const fileId = String(programOrValue.Imagen_Portada_FileId || '').trim();
    if (/^[a-zA-Z0-9_-]{20,}$/.test(fileId)) {
      return `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`;
    }
  }

  const raw =
    programOrValue && typeof programOrValue === 'object'
      ? String(programOrValue.Imagen_Portada || '').trim()
      : String(programOrValue || '').trim();

  if (!raw) return COVER_PLACEHOLDER_SVG;
  if (/^(https?:\/\/|data:image\/)/i.test(raw)) return raw;
  if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) {
    return `https://drive.google.com/thumbnail?id=${raw}&sz=w800`;
  }
  return COVER_PLACEHOLDER_SVG;
}

export function getProgramTypeColor(tipoNombre, tiposPrograma = []) {
  const rawTipo =
    tipoNombre && typeof tipoNombre === 'object'
      ? String(tipoNombre.Tipo_Programa || '').trim() ||
        (String(tipoNombre.Estatus || '').trim() === 'Al aire' ? 'Programación Fija' : '')
      : String(tipoNombre || '').trim();

  const targetNorm = normalizeTextKey(rawTipo);
  if (!targetNorm) return '#64748B';

  const match = (tiposPrograma || []).find(
    (item) => normalizeTextKey(item?.Nombre_Tipo) === targetNorm
  );
  const color = String(match?.Color || '').trim();
  return /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#64748B';
}

export function isSpecialProgramType(tipoNombre) {
  return normalizeTextKey(tipoNombre).includes('especial');
}

export function getProgramVisualMeta(programa, tiposPrograma = []) {
  const rawTipo = String(programa?.Tipo_Programa || '').trim();
  const estatus = String(programa?.Estatus || '').trim();
  const tipo = rawTipo || (estatus === 'Al aire' ? 'Programación Fija' : '');
  const color = getProgramTypeColor(tipo, tiposPrograma);
  const esEspecial = isSpecialProgramType(tipo);
  return { tipo, color, esEspecial };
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
