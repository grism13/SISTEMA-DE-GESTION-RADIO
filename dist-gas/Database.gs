/**
 * Acceso a datos dinámico por encabezados de fila 1, protegido con LockService.
 * Mantiene integridad referencial (bloqueo en TALENTOS asignados, cascada PROGRAMAS -> HORARIOS).
 */

var ENTITY_META_ = {
  PROGRAMAS: { idField: 'ID_Programa', prefix: 'PROG' },
  TALENTOS: { idField: 'ID_Talento', prefix: 'TAL' },
  HORARIOS: { idField: 'ID_Horario', prefix: 'HOR' },
  CONFIG_TIPOS_PROGRAMA: { idField: 'ID_Tipo', prefix: 'TIPO' },
  CONFIG_CATEGORIAS_PROGRAMA: { idField: 'ID_Categoria', prefix: 'CAT' },
  CONFIG_BECARIOS: { idField: 'ID_Becario', prefix: 'BEC' },
  CATALOGO_ACADEMICO: { idField: null, prefix: null },
  CONTROL_REDES: { idField: 'ID_Control', prefix: 'RED' },
};

var ENTITY_ALIAS_ = {
  programas: 'PROGRAMAS',
  talentos: 'TALENTOS',
  horarios: 'HORARIOS',
  tiposPrograma: 'CONFIG_TIPOS_PROGRAMA',
  configCategoriasPrograma: 'CONFIG_CATEGORIAS_PROGRAMA',
  categoriasPrograma: 'CONFIG_CATEGORIAS_PROGRAMA',
  configBecarios: 'CONFIG_BECARIOS',
  becarios: 'CONFIG_BECARIOS',
  catalogoAcademico: 'CATALOGO_ACADEMICO',
  controlRedes: 'CONTROL_REDES',
};

var TEXT_FORMAT_FIELDS_ = {
  Hora_Emision: true,
  Fecha_Inicio: true,
  Fecha_Limite: true,
  Fechas_Especificas: true,
  Telefono: true,
  Carpeta_Drive_Id: true,
  Carpeta_Drive_Url: true,
  Video_Drive_Url: true,
};

function resolveEntityName_(entity) {
  var key = String(entity || '').trim();
  return ENTITY_ALIAS_[key] || key;
}

function pad2Time_(num) {
  return num < 10 ? '0' + num : String(num);
}

function formatSheetTime_(val, timeZone) {
  if (val === null || val === undefined || val === '') return '';

  if (Object.prototype.toString.call(val) === '[object Date]') {
    if (isNaN(val.getTime())) return '';
    var tz = timeZone || SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    var formatted = Utilities.formatDate(val, tz, 'hh:mm a');
    return formatted.replace(/\s+/g, ' ').toUpperCase();
  }

  var text = String(val).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  if (!text) return '';

  var match12 = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/i);
  if (match12) {
    var hour12 = Number(match12[1]);
    var min12 = Number(match12[2]);
    if (hour12 >= 1 && hour12 <= 12 && min12 >= 0 && min12 <= 59) {
      var period = /^p/i.test(match12[3]) ? 'PM' : 'AM';
      return pad2Time_(hour12) + ':' + pad2Time_(min12) + ' ' + period;
    }
  }

  var match24 = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    var hour24 = Number(match24[1]);
    var min24 = Number(match24[2]);
    if (hour24 >= 0 && hour24 <= 23 && min24 >= 0 && min24 <= 59) {
      var period24 = hour24 >= 12 ? 'PM' : 'AM';
      var h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
      return pad2Time_(h12) + ':' + pad2Time_(min24) + ' ' + period24;
    }
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    var isoDate = new Date(text);
    if (!isNaN(isoDate.getTime())) {
      var isoTz = timeZone || SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
      return Utilities.formatDate(isoDate, isoTz, 'hh:mm a').replace(/\s+/g, ' ').toUpperCase();
    }
  }

  return text;
}

function dbGetInitialData() {
  ensureSchema();
  var ss = getTargetSpreadsheet_();
  var tz = ss.getSpreadsheetTimeZone();
  var coverMap = buildCoverIndexMap_();

  var programas = readSheetObjects_(ss, 'PROGRAMAS').map(function (prog) {
    var resolvedCover = resolveCoverUrl_(prog.Imagen_Portada, coverMap);
    return Object.assign({}, prog, {
      Imagen_Portada_Url: resolvedCover.url,
      Imagen_Portada_FileId: resolvedCover.fileId,
    });
  });

  var horarios = readSheetObjects_(ss, 'HORARIOS').map(function (hor) {
    return Object.assign({}, hor, {
      Hora_Emision: formatSheetTime_(hor.Hora_Emision, tz),
    });
  });

  var controlRedes = readSheetObjects_(ss, 'CONTROL_REDES');
  var categoriasPrograma = readSheetObjects_(ss, 'CONFIG_CATEGORIAS_PROGRAMA');
  var becarios = readSheetObjects_(ss, 'CONFIG_BECARIOS');

  return {
    PROGRAMAS: programas,
    TALENTOS: readSheetObjects_(ss, 'TALENTOS'),
    HORARIOS: horarios,
    CATALOGO_ACADEMICO: readSheetObjects_(ss, 'CATALOGO_ACADEMICO'),
    CONFIG_TIPOS_PROGRAMA: readSheetObjects_(ss, 'CONFIG_TIPOS_PROGRAMA'),
    CONFIG_CATEGORIAS_PROGRAMA: categoriasPrograma,
    configCategoriasPrograma: categoriasPrograma,
    CONFIG_BECARIOS: becarios,
    configBecarios: becarios,
    CONTROL_REDES: controlRedes,
    controlRedes: controlRedes,
  };
}

function dbSaveRecord(entity, record) {
  var canonicalEntity = resolveEntityName_(entity);
  if (!ENTITY_META_[canonicalEntity]) {
    throw new Error('Entidad inválida: ' + entity);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    ensureSchema();
    var ss = getTargetSpreadsheet_();
    var sheet = ss.getSheetByName(canonicalEntity);
    var headers = getSheetHeaders_(sheet);
    var meta = ENTITY_META_[canonicalEntity];
    var cleanRecord = Object.assign({}, record || {});

    if (canonicalEntity === 'CATALOGO_ACADEMICO') {
      return upsertCatalogRow_(sheet, headers, cleanRecord);
    }

    if (canonicalEntity === 'CONTROL_REDES') {
      assertProgramaExists_(ss, cleanRecord.ID_Programa);
    }

    if (canonicalEntity === 'CONFIG_TIPOS_PROGRAMA') {
      var rawColor = String(cleanRecord.Color || '').trim();
      cleanRecord.Color = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor : '#64748B';
    }

    if (canonicalEntity === 'HORARIOS' && cleanRecord.Hora_Emision) {
      cleanRecord.Hora_Emision = formatSheetTime_(cleanRecord.Hora_Emision, ss.getSpreadsheetTimeZone());
    }

    var idField = meta.idField;
    var existingRows = readSheetObjects_(ss, canonicalEntity);

    if (canonicalEntity === 'CONTROL_REDES' && !cleanRecord[idField] && cleanRecord.ID_Programa) {
      var targetProgId = String(cleanRecord.ID_Programa || '').trim();
      for (var pIdx = 0; pIdx < existingRows.length; pIdx += 1) {
        if (String(existingRows[pIdx].ID_Programa || '').trim() === targetProgId) {
          cleanRecord[idField] = existingRows[pIdx][idField];
          break;
        }
      }
    }

    if (!cleanRecord[idField]) {
      cleanRecord[idField] = generateCorrelativeId_(meta.prefix, existingRows, idField);
    }

    var rowIndex = findRowIndexByColumn_(sheet, headers, idField, cleanRecord[idField]);
    if (rowIndex > 1) {
      for (var eIdx = 0; eIdx < existingRows.length; eIdx += 1) {
        if (String(existingRows[eIdx][idField] || '').trim() === String(cleanRecord[idField] || '').trim()) {
          cleanRecord = Object.assign({}, existingRows[eIdx], cleanRecord);
          break;
        }
      }
    }
    var rowValues = buildRowArray_(headers, cleanRecord);

    if (rowIndex > 1) {
      writeRowPreservingText_(sheet, rowIndex, headers, rowValues);
    } else {
      var targetRow = sheet.getLastRow() + 1;
      writeRowPreservingText_(sheet, targetRow, headers, rowValues);
    }
    return cleanRecord;
  } finally {
    lock.releaseLock();
  }
}

function dbDeleteRecord(entity, id) {
  var canonicalEntity = resolveEntityName_(entity);
  if (!ENTITY_META_[canonicalEntity]) {
    throw new Error('Entidad inválida: ' + entity);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getTargetSpreadsheet_();
    if (canonicalEntity === 'TALENTOS') {
      assertTalentoNotAssigned_(ss, id);
    }
    if (canonicalEntity === 'CATALOGO_ACADEMICO') {
      return deleteCatalogRow_(ss, id);
    }

    var sheet = ss.getSheetByName(canonicalEntity);
    if (!sheet) {
      return { deleted: false, id: id };
    }
    var headers = getSheetHeaders_(sheet);
    var idField = ENTITY_META_[canonicalEntity].idField;
    var rowIndex = findRowIndexByColumn_(sheet, headers, idField, id);
    if (rowIndex > 1) {
      sheet.deleteRow(rowIndex);
    }

    if (canonicalEntity === 'PROGRAMAS') {
      cascadeDeleteByPrograma_(ss, 'HORARIOS', id);
      cascadeDeleteByPrograma_(ss, 'CONTROL_REDES', id);
    }
    return { deleted: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function readSheetObjects_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return [];

  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var result = [];
  for (var r = 1; r < values.length; r += 1) {
    var row = values[r];
    var hasContent = row.some(function (cell) { return String(cell || '').trim() !== ''; });
    if (!hasContent) continue;

    var obj = {};
    for (var c = 0; c < headers.length; c += 1) {
      if (headers[c]) obj[headers[c]] = String(row[c] || '').trim();
    }
    result.push(obj);
  }
  return result;
}

function getSheetHeaders_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h || '').trim(); });
}

function findRowIndexByColumn_(sheet, headers, colName, targetValue) {
  var colIdx = headers.indexOf(colName);
  if (colIdx === -1) return -1;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  var colValues = sheet.getRange(2, colIdx + 1, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < colValues.length; i += 1) {
    if (String(colValues[i][0] || '').trim() === String(targetValue || '').trim()) {
      return i + 2;
    }
  }
  return -1;
}

function buildRowArray_(headers, record) {
  return headers.map(function (header) {
    if (!header) return '';
    return record[header] !== undefined && record[header] !== null ? String(record[header]) : '';
  });
}

function writeRowPreservingText_(sheet, rowIndex, headers, rowValues) {
  var range = sheet.getRange(rowIndex, 1, 1, headers.length);
  for (var c = 0; c < headers.length; c += 1) {
    if (TEXT_FORMAT_FIELDS_[headers[c]]) {
      sheet.getRange(rowIndex, c + 1).setNumberFormat('@');
    }
  }
  range.setValues([rowValues]);
}

function generateCorrelativeId_(prefix, rows, idField) {
  var maxNum = 0;
  var regex = new RegExp('^' + prefix + '-(\\d+)$', 'i');
  for (var i = 0; i < rows.length; i += 1) {
    var match = String(rows[i][idField] || '').trim().match(regex);
    if (match) {
      var num = Number(match[1]);
      if (num > maxNum) maxNum = num;
    }
  }
  var next = String(maxNum + 1);
  while (next.length < 3) next = '0' + next;
  return prefix + '-' + next;
}

function assertTalentoNotAssigned_(ss, idTalento) {
  var programas = readSheetObjects_(ss, 'PROGRAMAS');
  var assigned = [];
  for (var i = 0; i < programas.length; i += 1) {
    var locutores = String(programas[i].Locutores || '')
      .split(',')
      .map(function (id) { return id.trim(); })
      .filter(Boolean);
    if (locutores.indexOf(String(idTalento).trim()) !== -1) {
      assigned.push(programas[i].Nombre_Programa || programas[i].ID_Programa);
    }
  }
  if (assigned.length > 0) {
    throw new Error('No se puede eliminar este talento porque está asignado a: ' + assigned.join(', '));
  }
}

function assertProgramaExists_(ss, idPrograma) {
  var targetId = String(idPrograma || '').trim();
  if (!targetId) {
    throw new Error('ID_Programa es obligatorio para CONTROL_REDES.');
  }
  var programas = readSheetObjects_(ss, 'PROGRAMAS');
  var exists = programas.some(function (prog) {
    return String(prog.ID_Programa || '').trim() === targetId;
  });
  if (!exists) {
    throw new Error('No existe un programa con ID_Programa: ' + targetId);
  }
}

function cascadeDeleteByPrograma_(ss, sheetName, idPrograma) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return;
  var headers = getSheetHeaders_(sheet);
  var progIdx = headers.indexOf('ID_Programa');
  if (progIdx === -1) return;

  var colValues = sheet.getRange(2, progIdx + 1, sheet.getLastRow() - 1, 1).getDisplayValues();
  for (var i = colValues.length - 1; i >= 0; i -= 1) {
    if (String(colValues[i][0] || '').trim() === String(idPrograma).trim()) {
      sheet.deleteRow(i + 2);
    }
  }
}

function upsertCatalogRow_(sheet, headers, record) {
  var dec = String(record.Decanato || '').trim();
  var car = String(record.Carrera || '').trim();
  var origDec = String(record._origDecanato || dec).trim();
  var origCar = String(record._origCarrera || car).trim();

  var lastRow = sheet.getLastRow();
  var decIdx = headers.indexOf('Decanato');
  var carIdx = headers.indexOf('Carrera');
  var values = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getDisplayValues() : [];

  for (var i = 0; i < values.length; i += 1) {
    var rowDec = String(values[i][decIdx] || '').trim();
    var rowCar = String(values[i][carIdx] || '').trim();
    if (rowDec === origDec && rowCar === origCar) {
      sheet.getRange(i + 2, 1, 1, headers.length).setValues([buildRowArray_(headers, { Decanato: dec, Carrera: car })]);
      return { Decanato: dec, Carrera: car };
    }
  }
  sheet.getRange(lastRow + 1, 1, 1, headers.length).setValues([buildRowArray_(headers, { Decanato: dec, Carrera: car })]);
  return { Decanato: dec, Carrera: car };
}

function deleteCatalogRow_(ss, compositeKey) {
  var parts = String(compositeKey || '').split('||');
  var targetDec = String(parts[0] || '').trim();
  var targetCar = String(parts[1] || '').trim();
  var sheet = ss.getSheetByName('CATALOGO_ACADEMICO');
  if (!sheet || sheet.getLastRow() < 2) return { deleted: false };

  var headers = getSheetHeaders_(sheet);
  var decIdx = headers.indexOf('Decanato');
  var carIdx = headers.indexOf('Carrera');
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getDisplayValues();

  for (var i = values.length - 1; i >= 0; i -= 1) {
    if (String(values[i][decIdx] || '').trim() === targetDec && String(values[i][carIdx] || '').trim() === targetCar) {
      sheet.deleteRow(i + 2);
      return { deleted: true, id: compositeKey };
    }
  }
  return { deleted: false };
}
