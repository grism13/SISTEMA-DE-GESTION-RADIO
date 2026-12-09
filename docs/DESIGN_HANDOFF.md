# Guía de Handoff de Diseño — Unimar Radio Global

Este proyecto separa completamente los **estilos visuales** de la **lógica JavaScript**, permitiendo ajustar colores, tipografías, espaciados, animaciones y gráficos sin riesgo de romper el funcionamiento ni los scripts de compilación.

## 1. Archivo maestro de diseño: `src/styles/tokens.css`
Modifica **primero** `src/styles/tokens.css`. Todas las pantallas y componentes consumen estas variables CSS:
- **Paleta y superficies:** `--color-bg-app`, `--color-bg-surface`, `--color-bg-subtle`, `--color-bg-muted`, `--color-bg-sidebar`, `--color-bg-sidebar-hover`, `--color-bg-sidebar-active`.
- **Marca y textos:** `--color-brand-primary`, `--color-brand-primary-hover`, `--color-brand-accent`, `--color-brand-soft`, `--color-text-primary`, `--color-text-secondary`, `--color-text-muted`, `--color-text-inverse`.
- **Estatus semánticos:**
  - `Al aire`: `--color-status-aire` / `--color-status-aire-bg`
  - `En proceso`: `--color-status-proceso` / `--color-status-proceso-bg`
  - `Pendientes`: `--color-status-pendiente` / `--color-status-pendiente-bg`
  - `Salió del aire`: `--color-status-fuera` / `--color-status-fuera-bg`
- **Tipografía y escala:** `--font-sans`, `--font-mono`, `--text-xs` a `--text-2xl`, `--space-1` a `--space-8`.
- **Dimensiones, radios y sombras:** `--sidebar-width`, `--topbar-height`, `--content-max-width`, `--radius-*`, `--shadow-*`.

## 2. Mapa de hojas de estilo
| Archivo | Responsabilidad |
| :--- | :--- |
| `src/styles/reset.css` | Normalización base y accesibilidad de foco |
| `src/styles/layout.css` | Shell principal (Sidebar + Topbar + área de pantalla) |
| `src/styles/components.css` | Botones, badges, formularios, tarjetas y tablas reutilizables |
| `src/styles/animations.css` | Transiciones GPU (`transform` / `opacity`) y `prefers-reduced-motion` |
| `src/components/sidebar/sidebar.css` | Barra lateral fija e ítems de navegación |
| `src/components/modal/modal.css` | Diálogos modales y overlays |
| `src/components/toast/toast.css` | Notificaciones flotantes |
| `src/screens/dashboard/dashboard.css` | Cuadrícula del Dashboard, KPIs y gráficas SVG |
| `src/screens/programas/programas.css` | Tarjetas de programas, ficha y subtabla de horarios |
| `src/screens/talentos/talentos.css` | Vista Master–Detail de locutores e invitados |
| `src/screens/horarios/horarios.css` | Parrilla semanal por columnas y vista por día |
| `src/screens/configuracion/configuracion.css` | Catálogo académico y tipos de programa |

## 3. Activos gráficos (`/assets/`)
- `assets/img/logo-unimar.svg`: logotipo institucional vectorial.
- `assets/img/cover-placeholder.svg`: portada por defecto cuando un programa no tiene imagen subida.
- `assets/icons/icons.svg`: sprite de íconos vectoriales.

## 4. Reglas para mantener intacta la compilación
1. **No elimines ni renombres** clases que empiecen por `js-` o atributos `data-*` en el HTML/JS.
2. **Mantén las rutas de `<link rel="stylesheet">` en `index.html`** si agregas o mueves archivos CSS, ya que `scripts/build-standalone.js` y `scripts/build-gas.js` leen `index.html` para empaquetar todo el CSS automáticamente.
3. Después de editar estilos, regenera los entregables ejecutando:
   ```bash
   node scripts/build-standalone.js
   node scripts/build-gas.js
   ```
