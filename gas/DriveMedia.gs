/**
 * Gestión de portadas en Google Drive dentro de la carpeta Portadas_Programas/.
 */

var COVERS_FOLDER_NAME_ = 'Portadas_Programas';

function getCoversFolder_(createIfMissing) {
  var shouldCreate = createIfMissing !== false;
  var ss = getTargetSpreadsheet_();
  var parentFolders = getSpreadsheetParentFolders_(ss);

  for (var i = 0; i < parentFolders.length; i += 1) {
    var inParent = parentFolders[i].getFoldersByName(COVERS_FOLDER_NAME_);
    var parentCandidate = pickBestCoversFolder_(inParent);
    if (parentCandidate) return parentCandidate;
  }

  var globalMatches = DriveApp.getFoldersByName(COVERS_FOLDER_NAME_);
  var globalCandidate = pickBestCoversFolder_(globalMatches);
  if (globalCandidate) return globalCandidate;

  if (!shouldCreate) return null;

  return parentFolders.length > 0
    ? parentFolders[0].createFolder(COVERS_FOLDER_NAME_)
    : DriveApp.createFolder(COVERS_FOLDER_NAME_);
}

function pickBestCoversFolder_(folderIterator) {
  var firstMatch = null;
  while (folderIterator.hasNext()) {
    var folder = folderIterator.next();
    if (!firstMatch) firstMatch = folder;
    try {
      if (folder.getFiles().hasNext()) {
        return folder;
      }
    } catch (ignoreErr) {
      // Continúa si no se puede inspeccionar esta carpeta.
    }
  }
  return firstMatch;
}

function buildCoverIndexMap_() {
  var map = {};
  try {
    var folder = getCoversFolder_(false);
    if (!folder) return map;
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      var nameKey = String(file.getName() || '').trim().toLowerCase();
      if (nameKey && !map[nameKey]) {
        map[nameKey] = file.getId();
      }
    }
  } catch (ignoreErr) {
    // Si Drive no es accesible en este contexto, retorna mapa vacío sin romper la carga inicial.
  }
  return map;
}

function extractCoverFileName_(rawValue) {
  var normalizedPath = String(rawValue || '').trim().replace(/\\/g, '/');
  if (!normalizedPath) return '';
  var prefix = COVERS_FOLDER_NAME_ + '/';
  if (normalizedPath.toLowerCase().indexOf(prefix.toLowerCase()) === 0) {
    return normalizedPath.slice(prefix.length).trim();
  }
  return String(normalizedPath.split('/').pop() || '').trim();
}

function extractDriveIdFromUrl_(url) {
  var text = String(url || '').trim();
  var qMatch = text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (qMatch) return qMatch[1];
  var dMatch = text.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return dMatch ? dMatch[1] : '';
}

function resolveCoverUrl_(rawValue, coverMap) {
  var raw = String(rawValue || '').trim();
  if (!raw) return { fileId: '', url: '' };

  if (/^(https?:\/\/|data:image\/)/i.test(raw)) {
    return {
      fileId: extractDriveIdFromUrl_(raw),
      url: raw,
    };
  }

  var fileName = extractCoverFileName_(raw);
  var key = fileName.toLowerCase();
  if (!key) return { fileId: '', url: '' };

  var fileId = coverMap ? (coverMap[key] || '') : '';
  if (!fileId && coverMap) {
    try {
      fileId = coverMap[decodeURIComponent(key)] || '';
    } catch (ignoreErr) {
      fileId = '';
    }
  }

  if (!fileId) {
    try {
      var directFiles = DriveApp.getFilesByName(fileName);
      if (directFiles.hasNext()) {
        fileId = directFiles.next().getId();
        if (coverMap) coverMap[key] = fileId;
      }
    } catch (ignoreErr) {
      fileId = '';
    }
  }

  return fileId
    ? { fileId: fileId, url: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w800' }
    : { fileId: '', url: '' };
}

function resolveFileExtension_(fileName, mimeType) {
  var nameMatch = String(fileName || '').trim().match(/\.([a-zA-Z0-9]+)$/);
  if (nameMatch) {
    return nameMatch[1].toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  }
  var mime = String(mimeType || '').toLowerCase();
  if (mime.indexOf('jpeg') !== -1 || mime.indexOf('jpg') !== -1) return 'jpg';
  if (mime.indexOf('webp') !== -1) return 'webp';
  if (mime.indexOf('gif') !== -1) return 'gif';
  return 'png';
}

function uploadCoverToDrive(filePayload) {
  if (!filePayload || !filePayload.dataUrl) {
    throw new Error('No se recibió ninguna imagen para subir.');
  }

  var parsed = parseDataUrl_(filePayload.dataUrl, filePayload.mimeType);
  var bytes = Utilities.base64Decode(parsed.base64);
  var progId = sanitizeFileName_(filePayload.programId || 'PROG');
  var ext = resolveFileExtension_(filePayload.fileName, parsed.mimeType);
  var tz = 'America/Caracas';
  try {
    tz = getTargetSpreadsheet_().getSpreadsheetTimeZone() || tz;
  } catch (ignoreErr) {
    // Fallback timezone
  }
  var hhmmss = Utilities.formatDate(new Date(), tz, 'HHmmss');
  var fileName = progId + '.Imagen_Portada.' + hhmmss + '.' + ext;
  var blob = Utilities.newBlob(bytes, parsed.mimeType, fileName);

  var folder = getCoversFolder_(true);
  var file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (ignoreErr) {
    // En cuentas institucionales restringidas el archivo queda visible para el dominio.
  }

  var fileId = file.getId();
  return {
    path: COVERS_FOLDER_NAME_ + '/' + fileName,
    fileId: fileId,
    url: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w800',
    viewUrl: file.getUrl(),
  };
}

function getCoverBase64FromDrive(payload) {
  var req = payload || {};
  var fileId = String(req.fileId || '').trim();
  var path = String(req.path || '').trim();
  var file = null;

  if (fileId) {
    try {
      file = DriveApp.getFileById(fileId);
    } catch (ignoreErr) {
      file = null;
    }
  }

  if (!file && path) {
    var fileName = extractCoverFileName_(path);
    if (fileName) {
      try {
        var folder = getCoversFolder_(false);
        if (folder) {
          var inFolder = folder.getFilesByName(fileName);
          if (inFolder.hasNext()) file = inFolder.next();
        }
      } catch (ignoreErr) {
        file = null;
      }
      if (!file) {
        try {
          var globalFiles = DriveApp.getFilesByName(fileName);
          if (globalFiles.hasNext()) file = globalFiles.next();
        } catch (ignoreErr) {
          file = null;
        }
      }
    }
  }

  if (!file) {
    throw new Error('No se encontró la portada solicitada en Drive.');
  }

  var blob = file.getBlob();
  var mime = blob.getContentType() || 'image/png';
  var base64 = Utilities.base64Encode(blob.getBytes());
  return {
    fileId: file.getId(),
    dataUrl: 'data:' + mime + ';base64,' + base64,
  };
}

function getSpreadsheetParentFolders_(ss) {
  var list = [];
  try {
    var file = DriveApp.getFileById(ss.getId());
    var parents = file.getParents();
    while (parents.hasNext()) {
      list.push(parents.next());
    }
  } catch (err) {
    return list;
  }
  return list;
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
