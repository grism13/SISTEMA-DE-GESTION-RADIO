/**
 * Migración de esquema no destructiva.
 * Verifica encabezados existentes, agrega solo columnas faltantes al final
 * y crea CONFIG_TIPOS_PROGRAMA si no existe. Nunca modifica CARTELERA_WEB ni PARRILLA_UNIFICADA.
 */

var SCHEMA_SPEC_ = {
  TALENTOS: [
    'ID_Talento',
    'Nombre_Completo',
    'Tipo_Talento',
    'Decanato',
    'Carrera',
    'Area_Grado',
    'Correo_Electronico',
    'Telefono',
  ],
  CATALOGO_ACADEMICO: [
    'Decanato',
    'Carrera',
  ],
  PROGRAMAS: [
    'ID_Programa',
    'Nombre_Programa',
    'Descripcion',
    'Locutores',
    'Estatus',
    'Imagen_Portada',
    'Observaciones_Motivo',
    'Tipo_Programa',
    'Categoria',
    'Fecha_Inicio',
    'Fecha_Limite',
    'Pub_Historia',
    'Pub_Feed',
    'Pub_Video_Promo',
    'Fechas_Especificas',
  ],
  HORARIOS: [
    'ID_Horario',
    'ID_Programa',
    'Dia_Semana',
    'Hora_Emision',
  ],
  CONFIG_TIPOS_PROGRAMA: [
    'ID_Tipo',
    'Nombre_Tipo',
    'Color',
    'Activo',
  ],
  CONFIG_CATEGORIAS_PROGRAMA: [
    'ID_Categoria',
    'Nombre_Categoria',
    'Activa',
  ],
  CONFIG_BECARIOS: [
    'ID_Becario',
    'Nombre_Completo',
    'Area',
    'Rol',
    'Activo',
  ],
  CONTROL_REDES: [
    'ID_Control',
    'ID_Programa',
    'Foto',
    'Historia_Horario',
    'Post',
    'Video_Promocional',
    'Estado_General',
    'Notas_Pendientes',
    'Carpeta_Drive_Id',
    'Carpeta_Drive_Url',
    'Video_Drive_Url',
  ],
};

var BASE_TIPOS_PROGRAMA_ = [
  { ID_Tipo: 'TIPO-001', Nombre_Tipo: 'Programación Fija', Color: '#208CE0', Activo: 'Sí' },
  { ID_Tipo: 'TIPO-002', Nombre_Tipo: 'Rotativo', Color: '#F39200', Activo: 'Sí' },
  { ID_Tipo: 'TIPO-003', Nombre_Tipo: 'Programación Especial', Color: '#8B5CF6', Activo: 'Sí' },
];

var BASE_CATEGORIAS_PROGRAMA_ = [
  { ID_Categoria: 'CAT-001', Nombre_Categoria: 'Ambiental', Activa: 'TRUE' },
  { ID_Categoria: 'CAT-002', Nombre_Categoria: 'Deportivo', Activa: 'TRUE' },
  { ID_Categoria: 'CAT-003', Nombre_Categoria: 'Cultural', Activa: 'TRUE' },
  { ID_Categoria: 'CAT-004', Nombre_Categoria: 'Educativo', Activa: 'TRUE' },
  { ID_Categoria: 'CAT-005', Nombre_Categoria: 'Tecnológico', Activa: 'TRUE' },
  { ID_Categoria: 'CAT-006', Nombre_Categoria: 'Entretenimiento', Activa: 'TRUE' },
];

var CONTROL_REDES_SEED_ = [
  { nombre: 'Actualidad Ecológica', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'Publicado', Video_Promocional: 'Publicado', Estado_General: 'Completo', Notas_Pendientes: 'Todo publicado y al día' },
  { nombre: 'Aula de Letras al Aire', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'Listo', Video_Promocional: 'Listo', Estado_General: 'En proceso', Notas_Pendientes: '' },
  { nombre: 'Detrás del Lente', Foto: 'Listo', Historia_Horario: 'Listo', Post: 'Listo', Video_Promocional: 'Sin empezar', Estado_General: 'En proceso', Notas_Pendientes: '' },
  { nombre: 'Dato Global', Foto: 'Sin empezar', Historia_Horario: 'Sin empezar', Post: 'Sin empezar', Video_Promocional: 'Sin empezar', Estado_General: 'Sin empezar', Notas_Pendientes: '' },
  { nombre: 'Fábulas', Foto: 'Sin empezar', Historia_Horario: 'Listo', Post: 'Sin empezar', Video_Promocional: 'Sin empezar', Estado_General: 'En proceso', Notas_Pendientes: '' },
  { nombre: 'Latencia Cero', Foto: 'Listo', Historia_Horario: 'Listo', Post: 'Listo', Video_Promocional: 'Sin empezar', Estado_General: 'En proceso', Notas_Pendientes: '' },
  { nombre: 'Ping al Futuro', Foto: 'Sin empezar', Historia_Horario: 'Sin empezar', Post: 'Sin empezar', Video_Promocional: 'Sin empezar', Estado_General: 'Sin empezar', Notas_Pendientes: '' },
  { nombre: 'Inglés al Minuto', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'Publicado', Video_Promocional: 'Publicado', Estado_General: 'Completo', Notas_Pendientes: 'Todo publicado y al día' },
  { nombre: 'Notas de mi Diario', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'Listo', Video_Promocional: 'Sin empezar', Estado_General: 'En proceso', Notas_Pendientes: '' },
  { nombre: 'Píldoras Constitucionales', Foto: 'Listo', Historia_Horario: 'PUBLICAR', Post: 'Listo', Video_Promocional: 'Listo', Estado_General: 'Por publicar', Notas_Pendientes: '' },
  { nombre: 'Realidades sin Respuestas', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'PUBLICAR', Video_Promocional: 'PUBLICAR', Estado_General: 'Por publicar', Notas_Pendientes: '' },
  { nombre: 'Reto Bitcoin 365', Foto: 'Listo', Historia_Horario: 'Publicado', Post: 'Publicado', Video_Promocional: 'Publicado', Estado_General: 'Completo', Notas_Pendientes: 'Todo publicado y al día' },
  { nombre: 'VIDA GLOBAL', Foto: 'Listo', Historia_Horario: 'Falta horario', Post: 'Sin empezar', Video_Promocional: 'Sin empezar', Estado_General: 'En proceso', Notas_Pendientes: '' },
];

function getTargetSpreadsheet_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;

  var sheetId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!sheetId) {
    throw new Error('No hay hoja activa ni SPREADSHEET_ID configurado en ScriptProperties.');
  }
  return SpreadsheetApp.openById(sheetId);
}

function ensureSchema() {
  var ss = getTargetSpreadsheet_();
  var sheetNames = Object.keys(SCHEMA_SPEC_);

  for (var i = 0; i < sheetNames.length; i += 1) {
    var name = sheetNames[i];
    ensureSheetHeaders_(ss, name, SCHEMA_SPEC_[name]);
  }

  seedTiposProgramaIfEmpty_(ss);
  seedCategoriasProgramaIfEmpty_(ss);
  backfillProgramasTipoIfEmpty_(ss);
  configureControlRedesValidations_(ss);
  seedControlRedesIfEmpty_(ss);
  applyStructuralHygiene_(ss);
  return true;
}

function ensureSheetHeaders_(ss, sheetName, requiredColumns) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, requiredColumns.length).setValues([requiredColumns]);
    sheet.setFrozenRows(1);
    return;
  }

  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || '').trim(); })
    .filter(Boolean);

  if (currentHeaders.length === 0) {
    sheet.getRange(1, 1, 1, requiredColumns.length).setValues([requiredColumns]);
    sheet.setFrozenRows(1);
    return;
  }

  var missing = [];
  for (var i = 0; i < requiredColumns.length; i += 1) {
    if (currentHeaders.indexOf(requiredColumns[i]) === -1) {
      missing.push(requiredColumns[i]);
    }
  }

  if (missing.length > 0) {
    var startCol = currentHeaders.length + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
  }
}

function normalizeSchemaKey_(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function getHeaderMap_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || '').trim(); });
  var map = {};
  for (var i = 0; i < headers.length; i += 1) {
    if (headers[i]) map[headers[i]] = i;
  }
  return { headers: headers, map: map };
}

function hasDataRows_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  var values = sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), 1)).getDisplayValues();
  return values.some(function (row) {
    return row.some(function (cell) { return String(cell || '').trim() !== ''; });
  });
}

function seedTiposProgramaIfEmpty_(ss) {
  var sheet = ss.getSheetByName('CONFIG_TIPOS_PROGRAMA');
  if (!sheet || hasDataRows_(sheet)) return;

  var info = getHeaderMap_(sheet);
  var rows = BASE_TIPOS_PROGRAMA_.map(function (item) {
    return info.headers.map(function (h) {
      return item[h] !== undefined ? item[h] : '';
    });
  });
  sheet.getRange(2, 1, rows.length, info.headers.length).setValues(rows);
}

function seedCategoriasProgramaIfEmpty_(ss) {
  var sheet = ss.getSheetByName('CONFIG_CATEGORIAS_PROGRAMA');
  if (!sheet || hasDataRows_(sheet)) return;

  var info = getHeaderMap_(sheet);
  var rows = BASE_CATEGORIAS_PROGRAMA_.map(function (item) {
    return info.headers.map(function (h) {
      return item[h] !== undefined ? item[h] : '';
    });
  });
  sheet.getRange(2, 1, rows.length, info.headers.length).setValues(rows);
}

function backfillProgramasTipoIfEmpty_(ss) {
  var sheet = ss.getSheetByName('PROGRAMAS');
  if (!sheet || sheet.getLastRow() < 2) return;

  var info = getHeaderMap_(sheet);
  var tipoIdx = info.map.Tipo_Programa;
  if (tipoIdx === undefined) return;

  var numRows = sheet.getLastRow() - 1;
  var allValues = sheet.getRange(2, 1, numRows, info.headers.length).getDisplayValues();
  var tipoColRange = sheet.getRange(2, tipoIdx + 1, numRows, 1);
  var tipoValues = tipoColRange.getValues();
  var changed = false;

  for (var r = 0; r < numRows; r += 1) {
    var rowHasData = allValues[r].some(function (cell) { return String(cell || '').trim() !== ''; });
    if (!rowHasData) continue;
    if (String(allValues[r][tipoIdx] || '').trim() === '') {
      tipoValues[r][0] = 'Programación Fija';
      changed = true;
    }
  }

  if (changed) {
    tipoColRange.setValues(tipoValues);
  }
}

function setListValidation_(range, values) {
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(values, true)
    .setAllowInvalid(true)
    .build();
  range.setDataValidation(rule);
}

function configureControlRedesValidations_(ss) {
  var sheet = ss.getSheetByName('CONTROL_REDES');
  if (!sheet) return;
  var info = getHeaderMap_(sheet);

  var piezaCols = ['Foto', 'Post', 'Video_Promocional'];
  var piezaOptions = ['Sin empezar', 'Listo', 'PUBLICAR', 'Publicado'];
  for (var i = 0; i < piezaCols.length; i += 1) {
    var colIdx = info.map[piezaCols[i]];
    if (colIdx !== undefined) {
      setListValidation_(sheet.getRange(2, colIdx + 1, 199, 1), piezaOptions);
    }
  }

  if (info.map.Historia_Horario !== undefined) {
    setListValidation_(
      sheet.getRange(2, info.map.Historia_Horario + 1, 199, 1),
      ['Sin empezar', 'Falta horario', 'Listo', 'PUBLICAR', 'Publicado']
    );
  }

  if (info.map.Estado_General !== undefined) {
    setListValidation_(
      sheet.getRange(2, info.map.Estado_General + 1, 199, 1),
      ['Sin empezar', 'En proceso', 'Por publicar', 'Completo']
    );
  }
}

function seedControlRedesIfEmpty_(ss) {
  var redesSheet = ss.getSheetByName('CONTROL_REDES');
  if (!redesSheet || hasDataRows_(redesSheet)) return;

  var progSheet = ss.getSheetByName('PROGRAMAS');
  if (!progSheet || progSheet.getLastRow() < 2) return;

  var progInfo = getHeaderMap_(progSheet);
  var idIdx = progInfo.map.ID_Programa;
  var nameIdx = progInfo.map.Nombre_Programa;
  if (idIdx === undefined || nameIdx === undefined) return;

  var progRows = progSheet.getRange(2, 1, progSheet.getLastRow() - 1, progInfo.headers.length).getDisplayValues();
  var progIdByName = {};
  for (var i = 0; i < progRows.length; i += 1) {
    var progName = normalizeSchemaKey_(progRows[i][nameIdx]);
    var progId = String(progRows[i][idIdx] || '').trim();
    if (progName && progId && !progIdByName[progName]) {
      progIdByName[progName] = progId;
    }
  }

  var redesInfo = getHeaderMap_(redesSheet);
  var rowsToInsert = [];
  var seq = 0;
  for (var j = 0; j < CONTROL_REDES_SEED_.length; j += 1) {
    var seed = CONTROL_REDES_SEED_[j];
    var matchedId = progIdByName[normalizeSchemaKey_(seed.nombre)];
    if (!matchedId) continue;
    seq += 1;
    var numStr = String(seq);
    while (numStr.length < 3) numStr = '0' + numStr;
    var record = {
      ID_Control: 'RED-' + numStr,
      ID_Programa: matchedId,
      Foto: seed.Foto,
      Historia_Horario: seed.Historia_Horario,
      Post: seed.Post,
      Video_Promocional: seed.Video_Promocional,
      Estado_General: seed.Estado_General,
      Notas_Pendientes: seed.Notas_Pendientes,
    };
    rowsToInsert.push(redesInfo.headers.map(function (h) {
      return record[h] !== undefined ? record[h] : '';
    }));
  }

  if (rowsToInsert.length > 0) {
    redesSheet.getRange(2, 1, rowsToInsert.length, redesInfo.headers.length).setValues(rowsToInsert);
  }
}

function applyStructuralHygiene_(ss) {
  var sheetNames = Object.keys(SCHEMA_SPEC_);
  for (var i = 0; i < sheetNames.length; i += 1) {
    var sheet = ss.getSheetByName(sheetNames[i]);
    if (sheet) {
      sheet.getRange('A2:A').setNumberFormat('@');
    }
  }

  var talentos = ss.getSheetByName('TALENTOS');
  if (talentos) {
    talentos.getRange('H2:H').setNumberFormat('@');
    setListValidation_(talentos.getRange('C2:C'), ['Estudiante', 'Profesor', 'Invitado']);
  }

  var programas = ss.getSheetByName('PROGRAMAS');
  if (programas) {
    setListValidation_(programas.getRange('E2:E'), ['Al aire', 'En proceso', 'Pendientes', 'Salió del aire']);
  }

  var horarios = ss.getSheetByName('HORARIOS');
  if (horarios) {
    setListValidation_(horarios.getRange('C2:C'), ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']);
  }
}
