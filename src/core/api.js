const CONNECTION_KEY = 'unimar_radio_connection_v1';
const CSV_OVERLAY_KEY = 'unimar_radio_csv_overlay_v1';

export const SCHEMA_ENTITIES = [
  'PROGRAMAS',
  'TALENTOS',
  'HORARIOS',
  'CATALOGO_ACADEMICO',
  'CONFIG_TIPOS_PROGRAMA',
  'CONFIG_CATEGORIAS_PROGRAMA',
  'CONFIG_BECARIOS',
  'CONTROL_REDES',
];

export function createEmptyDataset() {
  return {
    PROGRAMAS: [],
    TALENTOS: [],
    HORARIOS: [],
    CATALOGO_ACADEMICO: [],
    CONFIG_TIPOS_PROGRAMA: [],
    CONFIG_CATEGORIAS_PROGRAMA: [],
    configCategoriasPrograma: [],
    CONFIG_BECARIOS: [],
    configBecarios: [],
    CONTROL_REDES: [],
    controlRedes: [],
  };
}

function isNativeGasEnvironment() {
  return (
    typeof window !== 'undefined' &&
    typeof window.google !== 'undefined' &&
    Boolean(window.google?.script?.run)
  );
}

export function getConnectionConfig() {
  if (isNativeGasEnvironment()) {
    return { mode: 'gas-native', bridgeUrl: '', bridgeToken: '', primaryUrl: '', csvUrls: {} };
  }
  try {
    const raw = localStorage.getItem(CONNECTION_KEY);
    if (!raw) return { mode: 'unconfigured', bridgeUrl: '', bridgeToken: '', primaryUrl: '', csvUrls: {} };
    const parsed = JSON.parse(raw);
    return {
      mode: parsed.mode || 'unconfigured',
      bridgeUrl: parsed.bridgeUrl || '',
      bridgeToken: parsed.bridgeToken || '',
      primaryUrl: parsed.primaryUrl || parsed.bridgeUrl || '',
      csvUrls: parsed.csvUrls || {},
    };
  } catch {
    return { mode: 'unconfigured', bridgeUrl: '', bridgeToken: '', primaryUrl: '', csvUrls: {} };
  }
}

export function saveConnectionConfig(config) {
  const payload = {
    mode: config.mode || 'unconfigured',
    bridgeUrl: String(config.bridgeUrl || '').trim(),
    bridgeToken: String(config.bridgeToken || '').trim(),
    primaryUrl: String(config.primaryUrl || '').trim(),
    csvUrls: config.csvUrls || {},
  };
  localStorage.setItem(CONNECTION_KEY, JSON.stringify(payload));
  if (payload.mode !== 'csv') {
    localStorage.removeItem(CSV_OVERLAY_KEY);
  }
  return payload;
}

export function clearConnectionConfig() {
  localStorage.removeItem(CONNECTION_KEY);
  localStorage.removeItem(CSV_OVERLAY_KEY);
  return getConnectionConfig();
}

export function resetLocalOverlay() {
  localStorage.removeItem(CSV_OVERLAY_KEY);
}

function runGasNative(methodName, ...args) {
  return new Promise((resolve, reject) => {
    window.google.script.run
      .withSuccessHandler(resolve)
      .withFailureHandler((err) => reject(new Error(err?.message || String(err))))
      [methodName](...args);
  });
}

async function fetchGasBridge(url, action, payload = null, token = '') {
  if (!payload && action === 'getInitialData') {
    const separator = url.includes('?') ? '&' : '?';
    const tokenParam = token ? `&token=${encodeURIComponent(token)}` : '';
    const res = await fetch(`${url}${separator}action=getInitialData${tokenParam}`, { method: 'GET' });
    if (!res.ok) throw new Error(`Error HTTP ${res.status} al leer GAS.`);
    return parseBridgeJson(res);
  }

  const body = token ? { action, payload, token } : { action, payload };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Error HTTP ${res.status} en puente GAS.`);
  return parseBridgeJson(res);
}

async function parseBridgeJson(res) {
  const data = await res.json();
  if (data && data.ok === false) {
    throw new Error(data.error || 'Error reportado por el backend GAS.');
  }
  return data?.data !== undefined ? data.data : data;
}

export function parseCsvText(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const text = String(csvText || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }

  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((values) => {
    const obj = {};
    headers.forEach((header, idx) => {
      if (header) obj[header] = values[idx] !== undefined ? values[idx] : '';
    });
    return obj;
  });
}

function detectEntityFromHeaders(rows) {
  const sample = rows[0] || {};
  const keys = Object.keys(sample);
  if (keys.includes('ID_Control') || (keys.includes('Historia_Horario') && keys.includes('Video_Promocional'))) {
    return 'CONTROL_REDES';
  }
  if (keys.includes('ID_Becario') || (keys.includes('Nombre_Completo') && keys.includes('Area'))) {
    return 'CONFIG_BECARIOS';
  }
  if (keys.includes('ID_Talento') || keys.includes('Nombre_Completo')) return 'TALENTOS';
  if (keys.includes('ID_Horario') || (keys.includes('Dia_Semana') && keys.includes('Hora_Emision') && !keys.includes('Nombre_Programa'))) {
    return 'HORARIOS';
  }
  if (keys.includes('Dia_Semana') && keys.includes('Hora_Emision') && keys.includes('Nombre_Programa')) {
    return 'PARRILLA_UNIFICADA';
  }
  if (keys.includes('ID_Programa') || keys.includes('Nombre_Programa')) return 'PROGRAMAS';
  if (keys.includes('Decanato') && keys.includes('Carrera')) return 'CATALOGO_ACADEMICO';
  if (keys.includes('ID_Tipo') || keys.includes('Nombre_Tipo')) return 'CONFIG_TIPOS_PROGRAMA';
  if (keys.includes('ID_Categoria') || keys.includes('Nombre_Categoria')) return 'CONFIG_CATEGORIAS_PROGRAMA';
  return null;
}

function normalizeInitialDataset(raw) {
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

function hydrateUnifiedCsvRows(dataset, rows) {
  const progByName = new Map();
  let progSeq = dataset.PROGRAMAS.length;
  let horSeq = dataset.HORARIOS.length;

  rows.forEach((row) => {
    const name = String(row.Nombre_Programa || '').trim();
    if (!name) return;
    let idProg = String(row.ID_Programa || '').trim();

    if (!progByName.has(name)) {
      if (!idProg) {
        progSeq += 1;
        idProg = `PROG-${String(progSeq).padStart(3, '0')}`;
      }
      const prog = {
        ID_Programa: idProg,
        Nombre_Programa: name,
        Descripcion: row.Descripcion || '',
        Locutores: row.Locutores || '',
        Estatus: row.Estatus || 'Al aire',
        Imagen_Portada: row.Imagen_Portada || '',
      };
      progByName.set(name, prog);
      dataset.PROGRAMAS.push(prog);
    } else {
      idProg = progByName.get(name).ID_Programa;
    }

    if (row.Dia_Semana && row.Hora_Emision) {
      horSeq += 1;
      dataset.HORARIOS.push({
        ID_Horario: row.ID_Horario || `HOR-${String(horSeq).padStart(3, '0')}`,
        ID_Programa: idProg,
        Dia_Semana: row.Dia_Semana,
        Hora_Emision: row.Hora_Emision,
      });
    }
  });
}

function normalizeProgramaCsvRows(rows) {
  return rows.map((row, idx) => ({
    ...row,
    ID_Programa: row.ID_Programa || `PROG-${String(idx + 1).padStart(3, '0')}`,
    Estatus: row.Estatus || 'Al aire',
  }));
}

async function loadCsvDataset(cfg) {
  const cachedRaw = localStorage.getItem(CSV_OVERLAY_KEY);
  if (cachedRaw) {
    return { dataset: normalizeInitialDataset(JSON.parse(cachedRaw)), isLocalOverlay: true };
  }

  const dataset = createEmptyDataset();
  const entries = Object.entries(cfg.csvUrls || {}).filter(([, url]) => String(url || '').trim());
  if (entries.length === 0 && cfg.primaryUrl) {
    entries.push(['SINGLE', cfg.primaryUrl]);
  }

  await Promise.all(
    entries.map(async ([slot, url]) => {
      const res = await fetch(url.trim());
      if (!res.ok) throw new Error(`No se pudo descargar CSV (${slot}): HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseCsvText(text);
      const normalizedSlot =
        slot === 'controlRedes'
          ? 'CONTROL_REDES'
          : slot === 'configCategoriasPrograma' || slot === 'categoriasPrograma'
            ? 'CONFIG_CATEGORIAS_PROGRAMA'
            : slot === 'configBecarios' || slot === 'becarios'
              ? 'CONFIG_BECARIOS'
              : slot;
      const detected = SCHEMA_ENTITIES.includes(normalizedSlot)
        ? normalizedSlot
        : detectEntityFromHeaders(parsed);

      if (detected === 'PARRILLA_UNIFICADA') {
        hydrateUnifiedCsvRows(dataset, parsed);
      } else if (detected === 'PROGRAMAS') {
        dataset.PROGRAMAS = normalizeProgramaCsvRows(parsed);
      } else if (detected === 'CONTROL_REDES') {
        dataset.CONTROL_REDES = parsed;
        dataset.controlRedes = parsed;
      } else if (detected === 'CONFIG_CATEGORIAS_PROGRAMA') {
        dataset.CONFIG_CATEGORIAS_PROGRAMA = parsed;
        dataset.configCategoriasPrograma = parsed;
      } else if (detected === 'CONFIG_BECARIOS') {
        dataset.CONFIG_BECARIOS = parsed;
        dataset.configBecarios = parsed;
      } else if (detected && dataset[detected]) {
        dataset[detected] = parsed;
      }
    })
  );

  localStorage.setItem(CSV_OVERLAY_KEY, JSON.stringify(dataset));
  return { dataset, isLocalOverlay: true };
}

function resolveApiEntity(entity) {
  if (entity === 'controlRedes') return 'CONTROL_REDES';
  if (entity === 'tiposPrograma') return 'CONFIG_TIPOS_PROGRAMA';
  if (entity === 'configCategoriasPrograma' || entity === 'categoriasPrograma') {
    return 'CONFIG_CATEGORIAS_PROGRAMA';
  }
  if (entity === 'configBecarios' || entity === 'becarios') {
    return 'CONFIG_BECARIOS';
  }
  return entity;
}

function getIdKey(entity) {
  const map = {
    PROGRAMAS: 'ID_Programa',
    TALENTOS: 'ID_Talento',
    HORARIOS: 'ID_Horario',
    CONFIG_TIPOS_PROGRAMA: 'ID_Tipo',
    CONFIG_CATEGORIAS_PROGRAMA: 'ID_Categoria',
    CONFIG_BECARIOS: 'ID_Becario',
    CATALOGO_ACADEMICO: '_rowKey',
    CONTROL_REDES: 'ID_Control',
    controlRedes: 'ID_Control',
    tiposPrograma: 'ID_Tipo',
    configCategoriasPrograma: 'ID_Categoria',
    categoriasPrograma: 'ID_Categoria',
    configBecarios: 'ID_Becario',
    becarios: 'ID_Becario',
  };
  return map[entity] || 'id';
}

function mutateCsvOverlay(action, entity, payload) {
  const canonicalEntity = resolveApiEntity(entity);
  const raw = localStorage.getItem(CSV_OVERLAY_KEY);
  const dataset = normalizeInitialDataset(raw ? JSON.parse(raw) : createEmptyDataset());
  const list = [...(dataset[canonicalEntity] || [])];
  const idField = getIdKey(canonicalEntity);

  if (action === 'save') {
    const idVal = payload[idField];
    const index = list.findIndex((item) => item[idField] === idVal && idVal);
    if (index >= 0) list[index] = { ...list[index], ...payload };
    else list.push(payload);
    dataset[canonicalEntity] = list;
  } else if (action === 'delete') {
    dataset[canonicalEntity] = list.filter((item) => item[idField] !== payload.id);
    if (canonicalEntity === 'PROGRAMAS') {
      dataset.HORARIOS = (dataset.HORARIOS || []).filter((h) => h.ID_Programa !== payload.id);
      const nextRedes = (dataset.CONTROL_REDES || []).filter((r) => r.ID_Programa !== payload.id);
      dataset.CONTROL_REDES = nextRedes;
      dataset.controlRedes = nextRedes;
    }
  }

  if (canonicalEntity === 'CONTROL_REDES') {
    dataset.controlRedes = dataset.CONTROL_REDES;
  }
  if (canonicalEntity === 'CONFIG_CATEGORIAS_PROGRAMA') {
    dataset.configCategoriasPrograma = dataset.CONFIG_CATEGORIAS_PROGRAMA;
  }
  if (canonicalEntity === 'CONFIG_BECARIOS') {
    dataset.configBecarios = dataset.CONFIG_BECARIOS;
  }

  localStorage.setItem(CSV_OVERLAY_KEY, JSON.stringify(dataset));
  return { dataset, saved: payload };
}

export async function getInitialData() {
  const cfg = getConnectionConfig();

  if (cfg.mode === 'gas-native') {
    const data = await runGasNative('getInitialData');
    return {
      connected: true,
      mode: 'gas-native',
      isLocalOverlay: false,
      data: normalizeInitialDataset(data),
    };
  }
  if (cfg.mode === 'gas-bridge') {
    const data = await fetchGasBridge(cfg.bridgeUrl, 'getInitialData', null, cfg.bridgeToken);
    return {
      connected: true,
      mode: 'gas-bridge',
      isLocalOverlay: false,
      data: normalizeInitialDataset(data),
    };
  }
  if (cfg.mode === 'csv') {
    const { dataset, isLocalOverlay } = await loadCsvDataset(cfg);
    return {
      connected: true,
      mode: 'csv',
      isLocalOverlay,
      data: normalizeInitialDataset(dataset),
    };
  }

  return {
    connected: false,
    mode: 'unconfigured',
    isLocalOverlay: false,
    data: createEmptyDataset(),
  };
}

export async function saveRecord(entity, record) {
  const cfg = getConnectionConfig();
  if (cfg.mode === 'gas-native') return runGasNative('saveRecord', entity, record);
  if (cfg.mode === 'gas-bridge') return fetchGasBridge(cfg.bridgeUrl, 'saveRecord', { entity, record }, cfg.bridgeToken);
  if (cfg.mode === 'csv') return mutateCsvOverlay('save', entity, record).saved;
  throw new Error('No hay una fuente de datos conectada.');
}

export async function deleteRecord(entity, id) {
  const cfg = getConnectionConfig();
  if (cfg.mode === 'gas-native') return runGasNative('deleteRecord', entity, id);
  if (cfg.mode === 'gas-bridge') return fetchGasBridge(cfg.bridgeUrl, 'deleteRecord', { entity, id }, cfg.bridgeToken);
  if (cfg.mode === 'csv') return mutateCsvOverlay('delete', entity, { id });
  throw new Error('No hay una fuente de datos conectada.');
}

const coverBase64Cache = new Map();
const coverBase64InFlight = new Map();

export async function uploadCover(filePayload) {
  const cfg = getConnectionConfig();
  if (cfg.mode === 'gas-native') return runGasNative('uploadCover', filePayload);
  if (cfg.mode === 'gas-bridge') return fetchGasBridge(cfg.bridgeUrl, 'uploadCover', filePayload, cfg.bridgeToken);
  if (cfg.mode === 'csv') {
    return { url: filePayload.dataUrl, fileId: 'local-preview' };
  }
  throw new Error('No hay una fuente de datos conectada.');
}

export async function getCoverBase64({ fileId = '', path = '' } = {}) {
  const cleanId = String(fileId || '').trim();
  const cleanPath = String(path || '').trim();
  if (!cleanId && !cleanPath) return { dataUrl: '' };

  const cacheKey = `${cleanId}|${cleanPath}`;
  if (coverBase64Cache.has(cacheKey)) {
    return { dataUrl: coverBase64Cache.get(cacheKey) };
  }
  if (coverBase64InFlight.has(cacheKey)) {
    return coverBase64InFlight.get(cacheKey);
  }

  const cfg = getConnectionConfig();
  let promise;
  if (cfg.mode === 'gas-native') {
    promise = runGasNative('getCoverBase64', { fileId: cleanId, path: cleanPath });
  } else if (cfg.mode === 'gas-bridge') {
    promise = fetchGasBridge(
      cfg.bridgeUrl,
      'getCoverBase64',
      { fileId: cleanId, path: cleanPath },
      cfg.bridgeToken
    );
  } else {
    return { dataUrl: '' };
  }

  const wrapped = promise
    .then((res) => {
      const dataUrl = String(res?.dataUrl || '').trim();
      if (dataUrl) coverBase64Cache.set(cacheKey, dataUrl);
      return { dataUrl };
    })
    .finally(() => {
      coverBase64InFlight.delete(cacheKey);
    });

  coverBase64InFlight.set(cacheKey, wrapped);
  return wrapped;
}

export async function ensureRedesFolder({ idPrograma, nombrePrograma = '' } = {}) {
  const payload = {
    idPrograma: String(idPrograma || '').trim(),
    nombrePrograma: String(nombrePrograma || '').trim(),
  };
  if (!payload.idPrograma) {
    throw new Error('idPrograma es obligatorio para crear o ubicar la carpeta en Drive.');
  }
  const cfg = getConnectionConfig();
  if (cfg.mode === 'gas-native') return runGasNative('ensureRedesFolder', payload);
  if (cfg.mode === 'gas-bridge') {
    return fetchGasBridge(cfg.bridgeUrl, 'ensureRedesFolder', payload, cfg.bridgeToken);
  }
  throw new Error('Las carpetas de Drive requieren conexión activa con Google Apps Script.');
}

export async function syncRedesFiles({ idPrograma, nombrePrograma = '', folderId = '' } = {}) {
  const payload = {
    idPrograma: String(idPrograma || '').trim(),
    nombrePrograma: String(nombrePrograma || '').trim(),
    folderId: String(folderId || '').trim(),
  };
  if (!payload.idPrograma) {
    throw new Error('idPrograma es obligatorio para sincronizar archivos de Drive.');
  }
  const cfg = getConnectionConfig();
  if (cfg.mode === 'gas-native') return runGasNative('syncRedesFiles', payload);
  if (cfg.mode === 'gas-bridge') {
    return fetchGasBridge(cfg.bridgeUrl, 'syncRedesFiles', payload, cfg.bridgeToken);
  }
  throw new Error('La sincronización con Google Drive requiere conexión activa con Google Apps Script.');
}
