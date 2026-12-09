/**
 * Acceso a datos dinámico por encabezados de fila 1, protegido con LockService.
 * Mantiene integridad referencial (bloqueo en TALENTOS asignados, cascada PROGRAMAS -> HORARIOS).
 */

var ENTITY_META_ = {
  PROGRAMAS: { idField: 'ID_Programa', prefix: 'PROG' },
  TALENTOS: { idField: 'ID_Talento', prefix: 'TAL' },
  HORARIOS: { idField: 'ID_Horario', prefix: 'HOR' },
  CONFIG_TIPOS_PROGRAMA: { idField: 'ID_Tipo', prefix: 'TIPO' },
  CATALOGO_ACADEMICO: { idField: null, prefix: null },
};

var TEXT_FORMAT_FIELDS_ = {
  Hora_Emision: true,
  Fecha_Inicio: true,
  Fecha_Limite: true,
  Telefono: true,
};

function dbGetInitialData() {
  ensureSchema();
  var ss = getTargetSpreadsheet_();
  return {
    PROGRAMAS: readSheetObjects_(ss, 'PROGRAMAS'),
    TALENTOS: readSheetObjects_(ss, 'TALENTOS'),
    HORARIOS: readSheetObjects_(ss, 'HORARIOS'),
    CATALOGO_ACADEMICO: readSheetObjects_(ss, 'CATALOGO_ACADEMICO'),
    CONFIG_TIPOS_PROGRAMA: readSheetObjects_(ss, 'CONFIG_TIPOS_PROGRAMA'),
  };
}

function dbSaveRecord(entity, record) {
  if (!ENTITY_META_[entity]) {
    throw new Error('Entidad inválida: ' + entity);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    ensureSchema();
    var ss = getTargetSpreadsheet_();
    var sheet = ss.getSheetByName(entity);
    var headers = getSheetHeaders_(sheet);
    var meta = ENTITY_META_[entity];
    var cleanRecord = Object.assign({}, record || {});

    if (entity === 'CATALOGO_ACADEMICO') {
      return upsertCatalogRow_(sheet, headers, cleanRecord);
    }

    var idField = meta.idField;
    var existingRows = readSheetObjects_(ss, entity);
    if (!cleanRecord[idField]) {
      cleanRecord[idField] = generateCorrelativeId_(meta.prefix, existingRows, idField);
    }

    var rowIndex = findRowIndexByColumn_(sheet, headers, idField, cleanRecord[idField]);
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
  if (!ENTITY_META_[entity]) {
    throw new Error('Entidad inválida: ' + entity);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getTargetSpreadsheet_();
    if (entity === 'TALENTOS') {
      assertTalentoNotAssigned_(ss, id);
    }
    if (entity === 'CATALOGO_ACADEMICO') {
      return deleteCatalogRow_(ss, id);
    }

    var sheet = ss.getSheetByName(entity);
    var headers = getSheetHeaders_(sheet);
    var idField = ENTITY_META_[entity].idField;
    var rowIndex = findRowIndexByColumn_(sheet, headers, idField, id);
    if (rowIndex > 1) {
      sheet.deleteRow(rowIndex);
    }

    if (entity === 'PROGRAMAS') {
      cascadeDeleteHorarios_(ss, id);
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

function cascadeDeleteHorarios_(ss, idPrograma) {
  var sheet = ss.getSheetByName('HORARIOS');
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
