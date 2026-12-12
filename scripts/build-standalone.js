#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'index.html');
const DIST_DIR = path.join(ROOT, 'dist');
const OUT_FILE = path.join(DIST_DIR, 'unimar-radio-admin.html');
const BRAND_DIR = path.join(ROOT, 'src', 'assets', 'brand');

const BRAND_PNG_FILES = {
  isotipoNaranja: 'isotipo-naranja.png',
  isotipoBlanco: 'isotipo-blanco.png',
  logoFondoAzul: 'logo-fondo-azul.png',
  logoFondoNaranja: 'logo-fondo-naranja.png',
  logoFondoBlanco: 'logo-fondo-blanco.png',
  placeholderPrograma: 'placeholder-programa.png',
};

function loadBrandDataUris() {
  const result = {};
  for (const [key, filename] of Object.entries(BRAND_PNG_FILES)) {
    const abs = path.join(BRAND_DIR, filename);
    if (!fs.existsSync(abs)) {
      throw new Error(`Falta asset de marca requerido: ${abs}`);
    }
    const b64 = fs.readFileSync(abs).toString('base64');
    result[key] = `data:image/png;base64,${b64}`;
  }
  return result;
}

function collectCss(html) {
  const linkRegex = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi;
  const styles = [];
  const cleanedHtml = html.replace(linkRegex, (full, href) => {
    if (/^https?:\/\//i.test(href)) return full;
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

function buildStandalone() {
  const brandAssets = loadBrandDataUris();
  const indexHtml = fs.readFileSync(INDEX_PATH, 'utf8').replace(
    /href="\.\/src\/assets\/brand\/isotipo-naranja\.png"/gi,
    () => `href="${brandAssets.isotipoNaranja}"`
  );
  const { cleanedHtml, bundledCss } = collectCss(indexHtml);

  const modules = resolveImportOrder('src/main.js');
  if (!modules.some((m) => m.relPath === path.join('src', 'core', 'brand-assets.js'))) {
    const brandModPath = path.join(ROOT, 'src', 'core', 'brand-assets.js');
    if (fs.existsSync(brandModPath)) {
      modules.unshift({
        relPath: path.join('src', 'core', 'brand-assets.js'),
        code: fs.readFileSync(brandModPath, 'utf8'),
      });
    }
  }
  const jsChunks = modules.map(
    (mod) => `/* --- ${mod.relPath} --- */\n${stripModuleSyntax(mod.code)}`
  );

  const brandBanner = `window.UNIMAR_BRAND_ASSETS = ${JSON.stringify(brandAssets)};`;
  const iifeBundle = `(function () {\n'use strict';\n\n${brandBanner}\n\n${jsChunks.join('\n\n')}\n\n})();`;

  let outputHtml = cleanedHtml.replace(
    '</head>',
    () => `  <style>\n${bundledCss}\n  </style>\n</head>`
  );

  outputHtml = outputHtml.replace(
    /<script\s+type="module"\s+src="[^"]+"><\/script>/i,
    () => `<script>\n${iifeBundle}\n</script>`
  );

  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, outputHtml, 'utf8');
  console.log(`Built standalone HTML: ${path.relative(ROOT, OUT_FILE)} (${modules.length} JS modules)`);
}

buildStandalone();
