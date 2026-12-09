#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');
const GAS_SRC_DIR = path.join(ROOT, 'gas');
const DIST_GAS_DIR = path.join(ROOT, 'dist-gas');

const GS_FILES = ['Code.gs', 'Auth.gs', 'Schema.gs', 'Database.gs', 'DriveMedia.gs'];

function collectCss(html) {
  const linkRegex = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi;
  const styles = [];
  const cleanedHtml = html.replace(linkRegex, (_, href) => {
    const abs = path.resolve(ROOT, href);
    if (fs.existsSync(abs)) {
      styles.push(`/* ${href} */\n${fs.readFileSync(abs, 'utf8')}`);
    }
    return '';
  });
  return { cleanedHtml, bundledCss: styles.join('\n\n') };
}

function resolveImportOrder(entryRelPath) {
  const visited = new Set();
  const ordered = [];

  function visit(relPath) {
    const abs = path.resolve(ROOT, relPath);
    const normalized = path.relative(ROOT, abs);
    if (visited.has(normalized) || !fs.existsSync(abs)) return;
    visited.add(normalized);

    const code = fs.readFileSync(abs, 'utf8');
    const dir = path.dirname(abs);
    const importRegex = /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"];?\s*$/gm;
    let match;
    while ((match = importRegex.exec(code)) !== null) {
      const targetAbs = path.resolve(dir, match[1]);
      visit(path.relative(ROOT, targetAbs));
    }
    ordered.push({ relPath: normalized, code });
  }

  visit(entryRelPath);
  return ordered;
}

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(async\s+)?function|const|let|var|class)/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '');
}

function inlineSvgAssets(html) {
  let out = html.replace(/<img\s+[^>]*src="([^"]+\.svg)"[^>]*\/?>/gi, (full, src) => {
    const abs = path.resolve(ROOT, src);
    if (!fs.existsSync(abs)) return full;
    return fs.readFileSync(abs, 'utf8');
  });

  const iconsPath = path.join(ROOT, 'assets', 'icons', 'icons.svg');
  if (fs.existsSync(iconsPath) && !out.includes('id="unimar-svg-sprite"')) {
    const sprite = fs.readFileSync(iconsPath, 'utf8').trim();
    out = out.replace('<body>', () => `<body>\n  <div id="unimar-svg-sprite" hidden>${sprite}</div>`);
  }
  return out;
}

function buildGasBundle() {
  fs.mkdirSync(DIST_GAS_DIR, { recursive: true });

  GS_FILES.forEach((file) => {
    const src = path.join(GAS_SRC_DIR, file);
    if (!fs.existsSync(src)) {
      throw new Error(`Falta archivo GAS requerido: ${src}`);
    }
    fs.copyFileSync(src, path.join(DIST_GAS_DIR, file));
  });

  const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
  const { cleanedHtml, bundledCss } = collectCss(indexHtml);

  const modules = resolveImportOrder('src/main.js');
  const jsChunks = modules.map(
    (mod) => `/* --- ${mod.relPath} --- */\n${stripModuleSyntax(mod.code)}`
  );
  const iifeBundle = `(function () {\n'use strict';\n\n${jsChunks.join('\n\n')}\n\n})();`;

  const stylesHtml = `<style>\n${bundledCss}\n</style>\n`;
  const appJsHtml = `<script>\n${iifeBundle}\n</script>\n`;

  let gasIndexHtml = inlineSvgAssets(cleanedHtml);
  gasIndexHtml = gasIndexHtml.replace('</head>', () => `  <?!= include('Styles'); ?>\n</head>`);
  gasIndexHtml = gasIndexHtml.replace(
    /<script\s+type="module"\s+src="[^"]+"><\/script>/i,
    () => `<?!= include('AppJS'); ?>`
  );

  fs.writeFileSync(path.join(DIST_GAS_DIR, 'Styles.html'), stylesHtml, 'utf8');
  fs.writeFileSync(path.join(DIST_GAS_DIR, 'AppJS.html'), appJsHtml, 'utf8');
  fs.writeFileSync(path.join(DIST_GAS_DIR, 'Index.html'), gasIndexHtml, 'utf8');

  console.log(
    `Built GAS bundle in dist-gas/: ${GS_FILES.length} .gs files + Index.html + Styles.html + AppJS.html (${modules.length} JS modules)`
  );
}

buildGasBundle();
