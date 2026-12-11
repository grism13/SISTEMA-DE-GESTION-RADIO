import { createEmptyDataset } from './api.js';
import { findScheduleCollisions } from './validators.js';
import {
  DIAS_SEMANA,
  getProgramVisualMeta,
  normalizeTextKey,
  parseEnumList,
  timeToMinutes,
} from './formatters.js';

const DAY_ORDER_MAP = new Map(
  DIAS_SEMANA.map((dia, index) => [normalizeTextKey(dia), index])
);

const ENTITY_STORE_MAP = {
  controlRedes: 'CONTROL_REDES',
  tiposPrograma: 'CONFIG_TIPOS_PROGRAMA',
  configCategoriasPrograma: 'CONFIG_CATEGORIAS_PROGRAMA',
  categoriasPrograma: 'CONFIG_CATEGORIAS_PROGRAMA',
  configBecarios: 'CONFIG_BECARIOS',
  becarios: 'CONFIG_BECARIOS',
};

const initialState = {
  route: 'dashboard',
  loading: false,
  error: null,
  connected: false,
  mode: 'unconfigured',
  isLocalOverlay: false,
  lastSyncAt: null,
  selectedId: null,
  data: createEmptyDataset(),
};

let currentState = { ...initialState };
const listeners = new Set();

export function getState() {
  return currentState;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function dispatch(action) {
  currentState = reduce(currentState, action);
  notify();
  return currentState;
}

function normalizeDatasetState(raw) {
  const base = createEmptyDataset();
  const merged = { ...base, ...(raw || {}) };
  const redes = Array.isArray(raw?.controlRedes)
    ? raw.controlRedes
    : Array.isArray(raw?.CONTROL_REDES)
      ? raw.CONTROL_REDES
      : [];
  const categorias = Array.isArray(raw?.configCategoriasPrograma)
    ? raw.configCategoriasPrograma
    : Array.isArray(raw?.CONFIG_CATEGORIAS_PROGRAMA)
      ? raw.CONFIG_CATEGORIAS_PROGRAMA
      : [];
  const becarios = Array.isArray(raw?.configBecarios)
    ? raw.configBecarios
    : Array.isArray(raw?.CONFIG_BECARIOS)
      ? raw.CONFIG_BECARIOS
      : [];
  merged.CONTROL_REDES = redes;
  merged.controlRedes = redes;
  merged.CONFIG_CATEGORIAS_PROGRAMA = categorias;
  merged.configCategoriasPrograma = categorias;
  merged.CONFIG_BECARIOS = becarios;
  merged.configBecarios = becarios;
  return merged;
}

function resolveStoreEntity(entity) {
  return ENTITY_STORE_MAP[entity] || entity;
}

function reduce(state, action) {
  switch (action.type) {
    case 'SET_ROUTE':
      return { ...state, route: action.route, selectedId: action.selectedId || null };
    case 'SET_LOADING':
      return { ...state, loading: Boolean(action.loading), error: null };
    case 'SET_ERROR':
      return { ...state, loading: false, error: action.error || 'Error inesperado.' };
    case 'SET_DATASET':
      return {
        ...state,
        loading: false,
        error: null,
        connected: Boolean(action.connected),
        mode: action.mode || 'unconfigured',
        isLocalOverlay: Boolean(action.isLocalOverlay),
        lastSyncAt: action.connected ? new Date().toISOString() : null,
        data: normalizeDatasetState(action.data),
      };
    case 'UPSERT_RECORD':
      return reduceUpsert(state, action.entity, action.record, action.idField);
    case 'DELETE_RECORD':
      return reduceDelete(state, action.entity, action.id, action.idField);
    default:
      return state;
  }
}

function reduceUpsert(state, entity, record, idField) {
  const targetEntity = resolveStoreEntity(entity);
  const resolvedIdField =
    idField ||
    (targetEntity === 'CONTROL_REDES'
      ? 'ID_Control'
      : targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA'
        ? 'ID_Categoria'
        : targetEntity === 'CONFIG_BECARIOS'
          ? 'ID_Becario'
          : undefined);
  const currentList =
    targetEntity === 'CONTROL_REDES'
      ? state.data.controlRedes || state.data.CONTROL_REDES || []
      : targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA'
        ? state.data.configCategoriasPrograma || state.data.CONFIG_CATEGORIAS_PROGRAMA || []
        : targetEntity === 'CONFIG_BECARIOS'
          ? state.data.configBecarios || state.data.CONFIG_BECARIOS || []
          : state.data[targetEntity] || [];
  const list = [...currentList];
  const idx = resolvedIdField
    ? list.findIndex((item) => item[resolvedIdField] === record[resolvedIdField])
    : -1;
  if (idx >= 0) list[idx] = { ...list[idx], ...record };
  else list.push(record);

  const nextData = { ...state.data, [targetEntity]: list };
  if (targetEntity === 'CONTROL_REDES') {
    nextData.controlRedes = list;
  }
  if (targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA') {
    nextData.configCategoriasPrograma = list;
  }
  if (targetEntity === 'CONFIG_BECARIOS') {
    nextData.configBecarios = list;
  }
  return { ...state, data: nextData };
}

function reduceDelete(state, entity, id, idField) {
  const targetEntity = resolveStoreEntity(entity);
  const resolvedIdField =
    idField ||
    (targetEntity === 'CONTROL_REDES'
      ? 'ID_Control'
      : targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA'
        ? 'ID_Categoria'
        : targetEntity === 'CONFIG_BECARIOS'
          ? 'ID_Becario'
          : undefined);
  const currentList =
    targetEntity === 'CONTROL_REDES'
      ? state.data.controlRedes || state.data.CONTROL_REDES || []
      : targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA'
        ? state.data.configCategoriasPrograma || state.data.CONFIG_CATEGORIAS_PROGRAMA || []
        : targetEntity === 'CONFIG_BECARIOS'
          ? state.data.configBecarios || state.data.CONFIG_BECARIOS || []
          : state.data[targetEntity] || [];
  const filtered = currentList.filter((item) => item[resolvedIdField] !== id);

  const nextData = {
    ...state.data,
    [targetEntity]: filtered,
  };
  if (targetEntity === 'CONTROL_REDES') {
    nextData.controlRedes = filtered;
  }
  if (targetEntity === 'CONFIG_CATEGORIAS_PROGRAMA') {
    nextData.configCategoriasPrograma = filtered;
  }
  if (targetEntity === 'CONFIG_BECARIOS') {
    nextData.configBecarios = filtered;
  }
  if (targetEntity === 'PROGRAMAS') {
    nextData.HORARIOS = (state.data.HORARIOS || []).filter((h) => h.ID_Programa !== id);
    const nextRedes = (state.data.controlRedes || state.data.CONTROL_REDES || []).filter(
      (r) => r.ID_Programa !== id
    );
    nextData.CONTROL_REDES = nextRedes;
    nextData.controlRedes = nextRedes;
  }
  return { ...state, data: nextData };
}

export function selectProgramasEnriquecidos(state = currentState) {
  const talentosMap = new Map(state.data.TALENTOS.map((t) => [t.ID_Talento, t]));
  const horariosByProg = new Map();

  for (const h of state.data.HORARIOS) {
    if (!horariosByProg.has(h.ID_Programa)) horariosByProg.set(h.ID_Programa, []);
    horariosByProg.get(h.ID_Programa).push(h);
  }

  return state.data.PROGRAMAS.map((prog) => {
    const locutorIds = parseEnumList(prog.Locutores);
    const locutores = locutorIds.map((id) => talentosMap.get(id)).filter(Boolean);
    const horarios = (horariosByProg.get(prog.ID_Programa) || []).sort(
      (a, b) =>
        (timeToMinutes(a.Hora_Emision) ?? Number.MAX_SAFE_INTEGER) -
        (timeToMinutes(b.Hora_Emision) ?? Number.MAX_SAFE_INTEGER)
    );
    return { ...prog, locutorIds, locutores, horarios };
  });
}

export function selectTalentosEnriquecidos(state = currentState) {
  const programasByTalento = new Map();
  for (const prog of state.data.PROGRAMAS) {
    for (const idTalento of parseEnumList(prog.Locutores)) {
      if (!programasByTalento.has(idTalento)) programasByTalento.set(idTalento, []);
      programasByTalento.get(idTalento).push(prog);
    }
  }

  return state.data.TALENTOS.map((tal) => ({
    ...tal,
    programasAsignados: programasByTalento.get(tal.ID_Talento) || [],
  }));
}

export function selectHorariosConChoques(state = currentState) {
  const data = state?.data || state || {};
  const horarios = data.HORARIOS || [];
  const programas = data.PROGRAMAS || [];
  const collided = findScheduleCollisions(horarios, programas);
  const progMap = new Map(programas.map((p) => [p.ID_Programa, p]));

  return horarios
    .map((h) => ({
      ...h,
      programa: progMap.get(h.ID_Programa) || null,
      hasCollision: collided.has(h.ID_Horario),
    }))
    .sort((a, b) => {
      const dayA = DAY_ORDER_MAP.get(normalizeTextKey(a.Dia_Semana)) ?? 99;
      const dayB = DAY_ORDER_MAP.get(normalizeTextKey(b.Dia_Semana)) ?? 99;
      if (dayA !== dayB) return dayA - dayB;
      const minA = timeToMinutes(a.Hora_Emision) ?? Number.MAX_SAFE_INTEGER;
      const minB = timeToMinutes(b.Hora_Emision) ?? Number.MAX_SAFE_INTEGER;
      return minA - minB;
    });
}

export function selectControlRedesEnriquecido(state = currentState) {
  const data = state?.data || state || {};
  const controlRedes = data.controlRedes || data.CONTROL_REDES || [];
  const programas = data.PROGRAMAS || [];
  const talentos = data.TALENTOS || [];
  const horarios = data.HORARIOS || [];
  const tiposPrograma = data.CONFIG_TIPOS_PROGRAMA || data.tiposPrograma || [];

  const progMap = new Map(programas.map((p) => [p.ID_Programa, p]));
  const talentosMap = new Map(talentos.map((t) => [t.ID_Talento, t]));
  const horariosCountByProg = new Map();

  for (const h of horarios) {
    const idProg = String(h?.ID_Programa || '').trim();
    if (idProg) {
      horariosCountByProg.set(idProg, (horariosCountByProg.get(idProg) || 0) + 1);
    }
  }

  return controlRedes.map((item) => {
    const idPrograma = String(item?.ID_Programa || '').trim();
    const programa = progMap.get(idPrograma) || null;
    const locutores = parseEnumList(programa?.Locutores)
      .map((id) => talentosMap.get(id))
      .filter(Boolean);
    const locutoresNombres = locutores.map((t) => t.Nombre_Completo).filter(Boolean);
    const visualMeta = getProgramVisualMeta(programa, tiposPrograma);
    const cantidadHorarios = horariosCountByProg.get(idPrograma) || 0;
    const piezas = [item.Foto, item.Historia_Horario, item.Post, item.Video_Promocional];
    const publicadasCount = piezas.filter(
      (val) => normalizeTextKey(val) === 'publicado'
    ).length;

    return {
      ...item,
      programa,
      locutores,
      locutoresNombres,
      tipo: visualMeta.tipo,
      color: visualMeta.color,
      esEspecial: visualMeta.esEspecial,
      tieneHorario: cantidadHorarios > 0,
      cantidadHorarios,
      publicadasCount,
      totalPiezas: 4,
    };
  });
}
