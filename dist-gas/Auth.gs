/**
 * Control de acceso para modo nativo (lista blanca de correos)
 * y modo API Puente externo (token opcional en PropertiesService).
 *
 * Propiedades soportadas en ScriptProperties:
 * - ALLOWED_EMAILS: correos separados por coma (ej. "uniradio@unimar.edu.ve,admin@unimar.edu.ve")
 * - BRIDGE_TOKEN: token secreto opcional para peticiones externas al endpoint /exec
 */

function assertNativeAuthorized_() {
  var props = PropertiesService.getScriptProperties();
  var whitelistRaw = String(props.getProperty('ALLOWED_EMAILS') || '').trim();
  var activeEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();

  if (!whitelistRaw) {
    var ownerEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
    if (activeEmail && ownerEmail && activeEmail !== ownerEmail) {
      throw new Error('Acceso restringido: configura ALLOWED_EMAILS en ScriptProperties.');
    }
    return true;
  }

  var allowed = whitelistRaw
    .split(',')
    .map(function (mail) { return mail.trim().toLowerCase(); })
    .filter(Boolean);

  if (!activeEmail || allowed.indexOf(activeEmail) === -1) {
    throw new Error('Usuario no autorizado (' + (activeEmail || 'anónimo') + ').');
  }
  return true;
}

function assertBridgeAuthorized_(e, body) {
  var props = PropertiesService.getScriptProperties();
  var expectedToken = String(props.getProperty('BRIDGE_TOKEN') || '').trim();
  if (!expectedToken) return true;

  var paramToken = e && e.parameter && e.parameter.token ? String(e.parameter.token).trim() : '';
  var bodyToken = body && body.token ? String(body.token).trim() : '';
  var provided = bodyToken || paramToken;

  if (provided !== expectedToken) {
    throw new Error('Token de puente GAS inválido o ausente.');
  }
  return true;
}

/**
 * Utilidad manual para inicializar seguridad desde el editor de Apps Script.
 */
function configureSecurityProperties(allowedEmailsCsv, bridgeToken) {
  var props = PropertiesService.getScriptProperties();
  if (allowedEmailsCsv !== undefined) {
    props.setProperty('ALLOWED_EMAILS', String(allowedEmailsCsv || '').trim());
  }
  if (bridgeToken !== undefined) {
    props.setProperty('BRIDGE_TOKEN', String(bridgeToken || '').trim());
  }
}
