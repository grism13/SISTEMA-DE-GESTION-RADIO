/**
 * Punto de entrada unificado para Google Apps Script:
 * - Modo nativo (HtmlService sin parámetros ?action)
 * - Modo API Puente (/exec con GET ?action=getInitialData y POST text/plain)
 */

function doGet(e) {
  var action = e && e.parameter && e.parameter.action ? String(e.parameter.action) : '';
  if (action) {
    return handleBridgeGet_(e, action);
  }

  assertNativeAuthorized_();
  var template = HtmlService.createTemplateFromFile('Index');
  return template
    .evaluate()
    .setTitle('Unimar Radio Global — Gestor de Programación')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    assertBridgeAuthorized_(e, body);

    var action = String(body.action || '');
    var payload = body.payload || {};
    var result = dispatchAction_(action, payload);
    return jsonResponse_({ ok: true, data: result, error: null });
  } catch (err) {
    return jsonResponse_({ ok: false, data: null, error: err.message || String(err) });
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* --- Funciones globales expuestas para google.script.run (gas-native) --- */

function getInitialData() {
  assertNativeAuthorized_();
  return dbGetInitialData();
}

function saveRecord(entity, record) {
  assertNativeAuthorized_();
  return dbSaveRecord(entity, record);
}

function deleteRecord(entity, id) {
  assertNativeAuthorized_();
  return dbDeleteRecord(entity, id);
}

function uploadCover(filePayload) {
  assertNativeAuthorized_();
  return uploadCoverToDrive(filePayload);
}

function getCoverBase64(payload) {
  assertNativeAuthorized_();
  return getCoverBase64FromDrive(payload);
}

function ensureRedesFolder(payload) {
  assertNativeAuthorized_();
  return ensureRedesFolderInDrive(payload);
}

function syncRedesFiles(payload) {
  assertNativeAuthorized_();
  return syncRedesFilesFromDrive(payload);
}

/* --- Helpers internos de enrutamiento puente --- */

function handleBridgeGet_(e, action) {
  try {
    assertBridgeAuthorized_(e, null);
    var result = dispatchAction_(action, e.parameter || {});
    return jsonResponse_({ ok: true, data: result, error: null });
  } catch (err) {
    return jsonResponse_({ ok: false, data: null, error: err.message || String(err) });
  }
}

function dispatchAction_(action, payload) {
  switch (action) {
    case 'ping':
      return { status: 'ready', timestamp: new Date().toISOString() };
    case 'getInitialData':
      return dbGetInitialData();
    case 'saveRecord':
      return dbSaveRecord(payload.entity, payload.record);
    case 'deleteRecord':
      return dbDeleteRecord(payload.entity, payload.id);
    case 'uploadCover':
      return uploadCoverToDrive(payload);
    case 'getCoverBase64':
      return getCoverBase64FromDrive(payload);
    case 'ensureRedesFolder':
      return ensureRedesFolderInDrive(payload);
    case 'syncRedesFiles':
      return syncRedesFilesFromDrive(payload);
    default:
      throw new Error('Acción no soportada en endpoint GAS: ' + action);
  }
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
