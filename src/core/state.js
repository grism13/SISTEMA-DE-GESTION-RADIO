import { createEmptyDataset } from './api.js';
import { findScheduleCollisions } from './validators.js';
import { parseEnumList, timeToMinutes } from './formatters.js';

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
        data: { ...createEmptyDataset(), ...(action.data || {}) },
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
  const list = [...(state.data[entity] || [])];
  const idx = list.findIndex((item) => item[idField] === record[idField]);
  if (idx >= 0) list[idx] = { ...list[idx], ...record };
  else list.push(record);
  return { ...state, data: { ...state.data, [entity]: list } };
}

function reduceDelete(state, entity, id, idField) {
  const nextData = {
    ...state.data,
    [entity]: (state.data[entity] || []).filter((item) => item[idField] !== id),
  };
  if (entity === 'PROGRAMAS') {
    nextData.HORARIOS = (state.data.HORARIOS || []).filter((h) => h.ID_Programa !== id);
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
      (a, b) => timeToMinutes(a.Hora_Emision) - timeToMinutes(b.Hora_Emision)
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
  const collided = findScheduleCollisions(state.data.HORARIOS);
  const progMap = new Map(state.data.PROGRAMAS.map((p) => [p.ID_Programa, p]));
  return state.data.HORARIOS.map((h) => ({
    ...h,
    programa: progMap.get(h.ID_Programa) || null,
    hasCollision: collided.has(h.ID_Horario),
  }));
}
