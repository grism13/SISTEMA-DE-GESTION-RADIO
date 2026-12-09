/**
 * Gestión de portadas en Google Drive dentro de la carpeta Portadas_Programas/.
 */

var COVERS_FOLDER_NAME_ = 'Portadas_Programas';

function uploadCoverToDrive(filePayload) {
  if (!filePayload || !filePayload.dataUrl) {
    throw new Error('No se recibió ninguna imagen para subir.');
  }

  var parsed = parseDataUrl_(filePayload.dataUrl, filePayload.mimeType);
  var bytes = Utilities.base64Decode(parsed.base64);
  var safeName = sanitizeFileName_(filePayload.fileName || ('portada_' + Date.now() + '.png'));
  var blob = Utilities.newBlob(bytes, parsed.mimeType, safeName);

  var folder = getOrCreateCoversFolder_();
  var file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (ignoreErr) {
    // En cuentas institucionales restringidas el archivo queda visible para el dominio.
  }

  var fileId = file.getId();
  return {
    fileId: fileId,
    url: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1000',
    viewUrl: file.getUrl(),
  };
}

function getOrCreateCoversFolder_() {
  var ss = getTargetSpreadsheet_();
  var parentFolder = getSpreadsheetParentFolder_(ss);
  var searchRoot = parentFolder || DriveApp;
  var existing = searchRoot.getFoldersByName(COVERS_FOLDER_NAME_);

  if (existing.hasNext()) {
    return existing.next();
  }
  return parentFolder
    ? parentFolder.createFolder(COVERS_FOLDER_NAME_)
    : DriveApp.createFolder(COVERS_FOLDER_NAME_);
}

function getSpreadsheetParentFolder_(ss) {
  try {
    var file = DriveApp.getFileById(ss.getId());
    var parents = file.getParents();
    return parents.hasNext() ? parents.next() : null;
  } catch (err) {
    return null;
  }
}

function parseDataUrl_(dataUrl, fallbackMime) {
  var text = String(dataUrl || '');
  var match = text.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], base64: match[2] };
  }
  return { mimeType: fallbackMime || 'image/png', base64: text };
}

function sanitizeFileName_(name) {
  return String(name || 'portada.png').replace(/[^a-zA-Z0-9._-]/g, '_');
}
