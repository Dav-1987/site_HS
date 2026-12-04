import { describe, expect, it } from 'vitest';
import { validateSeoPage } from '../../scripts/seo-build-check.js';

const expected = {
  loc: 'https://makeup-muebles.com/catalogo',
  alternates: [
    { hreflang: 'es', href: 'https://makeup-muebles.com/catalogo' },
    { hreflang: 'en', href: 'https://makeup-muebles.com/en/catalogo' },
    { hreflang: 'x-default', href: 'https://makeup-muebles.com/catalogo' },
  ],
};

function validPage(extraHead = '') {
  return `<!doctype html><html lang="es"><head>
    <title data-prerender-head>Catálogo | Makeup Muebles</title>
    <meta name="description" content="Todas las colecciones" />
    <link rel="canonical" href="https://makeup-muebles.com/catalogo" />
    <link rel="alternate" hreflang="es" href="https://makeup-muebles.com/catalogo" />
    <link rel="alternate" hreflang="en" href="https://makeup-muebles.com/en/catalogo" />
    <link rel="alternate" hreflang="x-default" href="https://makeup-muebles.com/catalogo" />
    ${extraHead}
  </head><body><main><section><h1>Catálogo</h1></section></main></body></html>`;
}

describe('validateSeoPage', () => {
  it('accepts a complete indexable prerender', () => {
    expect(validateSeoPage(validPage(), expected).errors).toEqual([]);
  });

  it('rejects the layout-only fallback that caused duplicate pages', () => {
    const html = validPage().replace('<section><h1>Catálogo</h1></section>', '');
    expect(validateSeoPage(html, expected).errors).toContain('missing rendered <h1> inside <main>');
  });

  it('rejects a page React outlined behind the loading skeleton', () => {
    const html = validPage().replace(
      '<main><section><h1>Catálogo</h1></section></main></body>',
      '<main><!--$?--><template id="B:0"></template><div role="status">Cargando</div><!--/$--></main>' +
        '<div hidden id="S:0"><section><h1>Catálogo</h1></section></div>' +
        '<script>$RC("B:0","S:0")</script></body>',
    );
    expect(validateSeoPage(html, expected).errors).toContain(
      'page content is outlined behind the loading skeleton',
    );
  });

  it('rejects conflicting canonical and noindex directives', () => {
    const html = validPage('<meta name="robots" content="noindex" />').replace(
      '<link rel="canonical" href="https://makeup-muebles.com/catalogo" />',
      '<link rel="canonical" href="https://www.makeup-muebles.com/catalogo" />',
    );
    const errors = validateSeoPage(html, expected).errors;
    expect(errors).toContain(
      'canonical is https://www.makeup-muebles.com/catalogo, expected https://makeup-muebles.com/catalogo',
    );
    expect(errors).toContain('sitemap page contains noindex');
  });
});
