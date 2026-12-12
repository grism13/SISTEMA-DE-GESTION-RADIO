const BRAND_DEFAULT_ASSETS = Object.freeze({
  isotipoNaranja: './src/assets/brand/isotipo-naranja.png',
  isotipoBlanco: './src/assets/brand/isotipo-blanco.png',
  logoFondoAzul: './src/assets/brand/logo-fondo-azul.png',
  logoFondoNaranja: './src/assets/brand/logo-fondo-naranja.png',
  logoFondoBlanco: './src/assets/brand/logo-fondo-blanco.png',
  placeholderPrograma: './src/assets/brand/placeholder-programa.png',
});

if (typeof window !== 'undefined' && !window.UNIMAR_BRAND_ASSETS) {
  window.UNIMAR_BRAND_ASSETS = { ...BRAND_DEFAULT_ASSETS };
}

export function brandGetAsset(key) {
  if (typeof window !== 'undefined' && window.UNIMAR_BRAND_ASSETS?.[key]) {
    return window.UNIMAR_BRAND_ASSETS[key];
  }
  return BRAND_DEFAULT_ASSETS[key] || '';
}
