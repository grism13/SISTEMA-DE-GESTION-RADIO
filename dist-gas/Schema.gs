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
    'Activo',
  ],
};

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
