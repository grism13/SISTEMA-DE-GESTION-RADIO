import {
  CATEGORIAS_PROGRAMA,
  DIAS_SEMANA,
  ESTADOS_CAMPANA,
  ESTATUS_PROGRAMA,
  TIPOS_TALENTO,
  normalizeTextKey,
  normalizeTime12h,
  timeToMinutes,
} from './formatters.js';

export const ESTADOS_PIEZA_REDES = Object.freeze([
  'Sin empezar',
  'Listo',
  'PUBLICAR',
  'Publicado',
]);

export const ESTADOS_HISTORIA_REDES = Object.freeze([
  'Sin empezar',
  'Falta horario',
  'Listo',
  'PUBLICAR',
  'Publicado',
]);

export const ESTADOS_GENERAL_REDES = Object.freeze([
  'Sin empezar',
  'En proceso',
  'Por publicar',
  'Completo',
]);

export function normalizePhoneVE(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+58')) {
    const local = digits.slice(3).replace(/\D/g, '');
    return local.length === 10 ? `+58 ${local.slice(0, 3)}-${local.slice(3)}` : digits;
  }
  if (digits.startsWith('58') && digits.length === 12) {
    const local = digits.slice(2);
    return `+58 ${local.slice(0, 3)}-${local.slice(3)}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    const local = digits.slice(1);
    return `+58 ${local.slice(0, 3)}-${local.slice(3)}`;
  }
  return String(raw || '').trim();
}

export function isValidPhoneVE(raw) {
  const normalized = normalizePhoneVE(raw);
  return /^\+58\s\d{3}-\d{7}$/.test(normalized);
}

export function isValidEmail(raw) {
  const text = String(raw || '').trim();
  if (!text) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
}

export function sanitizeTalentoByTipo(record) {
  const tipo = String(record?.Tipo_Talento || '').trim();
  const base = {
    ...record,
    Nombre_Completo: String(record?.Nombre_Completo || '').trim(),
    Tipo_Talento: tipo,
    Correo_Electronico: String(record?.Correo_Electronico || '').trim(),
    Telefono: normalizePhoneVE(record?.Telefono),
  };

  if (tipo === 'Estudiante') {
    return { ...base, Area_Grado: '' };
  }
  if (tipo === 'Invitado') {
    return { ...base, Decanato: '', Carrera: '', Area_Grado: '' };
  }
  return {
    ...base,
    Decanato: String(record?.Decanato || '').trim(),
    Carrera: String(record?.Carrera || '').trim(),
    Area_Grado: String(record?.Area_Grado || '').trim(),
  };
}

export function validateTalento(record) {
  const clean = sanitizeTalentoByTipo(record);
  const errors = {};

  if (!clean.Nombre_Completo) errors.Nombre_Completo = 'El nombre completo es obligatorio.';
  if (!TIPOS_TALENTO.includes(clean.Tipo_Talento)) {
    errors.Tipo_Talento = 'Selecciona un tipo de talento válido.';
  }
  if (!isValidPhoneVE(clean.Telefono)) {
    errors.Telefono = 'Ingresa un teléfono válido con código +58 (ej. +58 412-1234567).';
  }
  if (!isValidEmail(clean.Correo_Electronico)) {
    errors.Correo_Electronico = 'El correo electrónico no tiene un formato válido.';
  }

  if (clean.Tipo_Talento === 'Estudiante' || clean.Tipo_Talento === 'Profesor') {
    if (!clean.Decanato) errors.Decanato = 'El decanato es obligatorio.';
    if (!clean.Carrera) errors.Carrera = 'La carrera es obligatoria.';
  }
  if (clean.Tipo_Talento === 'Profesor' && !clean.Area_Grado) {
    errors.Area_Grado = 'El área o grado académico es obligatorio para profesores.';
  }

  return { valid: Object.keys(errors).length === 0, errors, sanitized: clean };
}

function isCategoriaActiva(cat) {
  const raw = cat?.Activa;
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  const norm = normalizeTextKey(raw === undefined || raw === '' ? 'true' : raw);
  return norm === 'true' || norm === 'si' || norm === '1';
}

export function validatePrograma(record, configCategoriasPrograma = []) {
  const errors = {};
  const estatus = String(record?.Estatus || '').trim();
  const categoria = String(record?.Categoria || '').trim();
  const categoriaNorm = normalizeTextKey(categoria);

  if (!String(record?.Nombre_Programa || '').trim()) {
    errors.Nombre_Programa = 'El nombre del programa es obligatorio.';
  }
  if (!ESTATUS_PROGRAMA.includes(estatus)) {
    errors.Estatus = 'Selecciona un estatus válido.';
  }
  if (categoria) {
    const activeNames = (configCategoriasPrograma || [])
      .filter(isCategoriaActiva)
      .map((c) => normalizeTextKey(c?.Nombre_Categoria))
      .filter(Boolean);
    if (!activeNames.includes(categoriaNorm)) {
      errors.Categoria = 'Selecciona una categoría válida.';
    }
  }

  if (record?.Fecha_Inicio && record?.Fecha_Limite && record.Fecha_Limite < record.Fecha_Inicio) {
    errors.Fecha_Limite = 'La fecha límite debe ser igual o posterior a la fecha de inicio.';
  }

  for (const field of ['Pub_Historia', 'Pub_Feed', 'Pub_Video_Promo']) {
    const val = String(record?.[field] || 'Pendiente').trim();
    if (!ESTADOS_CAMPANA.includes(val)) {
      errors[field] = 'Estado de campaña inválido.';
    }
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateHorario(record, existingHorarios = []) {
  const errors = {};
  const dia = String(record?.Dia_Semana || '').trim();
  const diaNorm = normalizeTextKey(dia);
  const hora = normalizeTime12h(record?.Hora_Emision);
  const mins = timeToMinutes(hora);

  if (!String(record?.ID_Programa || '').trim()) {
    errors.ID_Programa = 'Selecciona un programa.';
  }
  if (!DIAS_SEMANA.includes(dia)) {
    errors.Dia_Semana = 'Selecciona un día válido.';
  }
  if (!hora) {
    errors.Hora_Emision = 'Formato de hora inválido (usa hh:mm AM/PM).';
  }

  const collision =
    diaNorm && mins !== null
      ? existingHorarios.find(
          (item) =>
            item.ID_Horario !== record?.ID_Horario &&
            normalizeTextKey(item.Dia_Semana) === diaNorm &&
            timeToMinutes(item.Hora_Emision) === mins
        )
      : null;

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    collision: collision || null,
    normalizedHora: hora,
  };
}

export function findScheduleCollisions(horarios = [], programas = null) {
  let activeProgramIds = null;
  if (Array.isArray(programas)) {
    activeProgramIds = new Set(
      programas
        .filter((p) => normalizeTextKey(p?.Estatus) === 'al aire')
        .map((p) => String(p?.ID_Programa || '').trim())
        .filter(Boolean)
    );
  }

  const buckets = new Map();
  for (const row of horarios) {
    if (activeProgramIds && !activeProgramIds.has(String(row?.ID_Programa || '').trim())) {
      continue;
    }
    const diaNorm = normalizeTextKey(row?.Dia_Semana);
    const mins = timeToMinutes(row?.Hora_Emision);
    if (!diaNorm || mins === null) continue;
    const key = `${diaNorm}|${mins}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row.ID_Horario);
  }

  const collidedIds = new Set();
  for (const ids of buckets.values()) {
    if (ids.length >= 2) {
      ids.forEach((id) => collidedIds.add(id));
    }
  }
  return collidedIds;
}

export function validateTipoPrograma(record) {
  const errors = {};
  if (!String(record?.Nombre_Tipo || '').trim()) {
    errors.Nombre_Tipo = 'El nombre del tipo de programa es obligatorio.';
  }
  const color = String(record?.Color || '').trim();
  if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
    errors.Color = 'Ingresa un color hexadecimal válido (#RRGGBB).';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateControlRedes(record, programas = []) {
  const errors = {};
  const idPrograma = String(record?.ID_Programa || '').trim();
  const programExists = (programas || []).some(
    (prog) => String(prog?.ID_Programa || '').trim() === idPrograma
  );

  if (!idPrograma || !programExists) {
    errors.ID_Programa = 'Selecciona un programa válido.';
  }

  for (const field of ['Foto', 'Post', 'Video_Promocional']) {
    const val = String(record?.[field] || '').trim();
    if (!ESTADOS_PIEZA_REDES.includes(val)) {
      errors[field] = `Estado inválido para ${field}.`;
    }
  }

  const historia = String(record?.Historia_Horario || '').trim();
  if (!ESTADOS_HISTORIA_REDES.includes(historia)) {
    errors.Historia_Horario = 'Estado inválido para Historia_Horario.';
  }

  const estadoGeneral = String(record?.Estado_General || '').trim();
  if (!ESTADOS_GENERAL_REDES.includes(estadoGeneral)) {
    errors.Estado_General = 'Estado inválido para Estado_General.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateConnectionConfig(cfg) {
  if (!cfg || cfg.mode === 'unconfigured') {
    return { valid: true, errors: {} };
  }
  const errors = {};
  if (cfg.mode === 'gas-bridge') {
    const url = String(cfg.bridgeUrl || '').trim();
    if (!/^https:\/\/script\.google\.com\/.*\/exec/i.test(url)) {
      errors.bridgeUrl = 'Debe ser una URL HTTPS válida de Google Apps Script terminada en /exec.';
    }
  }
  if (cfg.mode === 'csv') {
    const urls = [
      ...(cfg.primaryUrl ? [cfg.primaryUrl] : []),
      ...Object.values(cfg.csvUrls || {}),
    ].filter((u) => String(u || '').trim());

    if (urls.length === 0) {
      errors.csv = 'Pega una URL de Apps Script (/exec) o una URL CSV publicada (output=csv).';
    } else if (urls.some((u) => !/output=csv/i.test(u))) {
      errors.csv = 'Las URLs de prueba deben contener output=csv.';
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
