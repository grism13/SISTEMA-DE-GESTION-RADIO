# Guía de Despliegue en Google Apps Script — Unimar Radio Global

> **Recomendación crítica de sesión:** Abre tu Google Sheet y el editor de Apps Script en una **ventana de incógnito** iniciando sesión **únicamente** con la cuenta propietaria. Esto evita errores de permisos y redirecciones causados por múltiples cuentas de Google abiertas simultáneamente.

## 1. Preparar los archivos desde `/dist-gas/`
Asegúrate de haber ejecutado los empaquetadores si realizaste cambios locales:
```bash
node scripts/build-gas.js
node scripts/build-standalone.js
```
La carpeta `dist-gas/` contiene exactamente los 8 archivos listos para copiar en Apps Script:
- **Scripts (`.gs`):** `Code.gs`, `Auth.gs`, `Schema.gs`, `Database.gs`, `DriveMedia.gs`
- **HTML (`HtmlService`):** `Index.html`, `Styles.html`, `AppJS.html`

## 2. Cargar el proyecto en Google Apps Script
1. Abre la hoja de cálculo de Google Sheets en tu ventana de incógnito.
2. Ve a **Extensiones → Apps Script**.
3. Crea/renombra los archivos en el panel izquierdo respetando **exactamente** mayúsculas y minúsculas:
   - `Code.gs`, `Auth.gs`, `Schema.gs`, `Database.gs`, `DriveMedia.gs`
   - `Index.html`, `Styles.html`, `AppJS.html`
4. Copia y pega el contenido de cada archivo desde `dist-gas/` y guarda (**Ctrl+S**).

## 3. Inicializar el esquema (`ensureSchema`)
1. En el editor de Apps Script, selecciona el archivo `Schema.gs`.
2. En el selector de funciones de la barra superior, elige **`ensureSchema`** y pulsa **Ejecutar**.
3. Acepta los permisos solicitados (Google Sheets y Google Drive para portadas en `Portadas_Programas/`).
4. `ensureSchema()` es **no destructiva**: crea únicamente las pestañas o cabeceras faltantes (`PROGRAMAS`, `TALENTOS`, `HORARIOS`, `CONFIG_TIPOS_PROGRAMA`, `CATALOGO_ACADEMICO`) sin borrar datos existentes.

## 4. Configurar seguridad en `PropertiesService`
1. En Apps Script, ve a **Configuración del proyecto** (ícono de engranaje) → **Propiedades del script** → **Agregar propiedad del script**:
   - `ALLOWED_EMAILS`: lista separada por comas con los correos autorizados para modo nativo (ej. `radio@unimar.edu.ve,admin@unimar.edu.ve`). Si se deja vacío, solo el propietario tendrá acceso.
   - `BRIDGE_TOKEN` *(opcional)*: token secreto si deseas proteger las peticiones externas al endpoint `/exec` desde el HTML local.
   - `SPREADSHEET_ID` *(opcional)*: solo necesario si el script es independiente (no vinculado a un Google Sheet).

## 5. Desplegar como Aplicación Web (`/exec`)
1. Pulsa **Implementar → Nueva implementación**.
2. Tipo: **Aplicación web**.
3. Configuración recomendada:
   - **Ejecutar como:** *Yo* (cuenta propietaria).
   - **Quién tiene acceso:** *Cualquier persona* (si usarás el Puente `/exec` desde `dist/unimar-radio-admin.html` o con `BRIDGE_TOKEN`) o *Cualquier persona con cuenta de Google* / *Solo usuarios de la organización* (si solo usarás el modo nativo dentro de Apps Script).
4. Copia la **URL de la aplicación web** terminada en `/exec`.

## 6. Conectar el cliente Standalone (`dist/unimar-radio-admin.html`)
1. Haz doble clic en `dist/unimar-radio-admin.html` para abrirlo en tu navegador.
2. En el modal de conexión (ícono de enchufe o pantalla inicial):
   - Pega la URL `/exec` en el campo principal.
   - Si definiste `BRIDGE_TOKEN`, ingrésalo en **Opciones avanzadas → Token de seguridad**.
3. Pulsa **Guardar y conectar**. El sistema sincronizará en vivo con Google Sheets y Drive.
