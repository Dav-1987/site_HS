import { useEffect } from 'react';
import { useSettings } from '../settings/SettingsContext.jsx';
import { isInStock, productDiscount, resolveImage, resolveOgImage } from '../data/catalog.js';
import { absUrl } from '../seo/schema.js';
import { shareDescription } from '../seo/description.js';
import { SITE, SITE_NAME } from '../data/site.js';

// Last-resort fallback when neither the page nor the admin set a preview image.
const FALLBACK_IMAGE = `${SITE}/logo-makeup.png`;

// Pinterest reads up to six og:image tags per page and picks the best one for
// the pin; a single tag is all Facebook/Instagram ever look at, but the extra
// five cost nothing there.
const MAX_OG_IMAGES = 6;

/**
 * Open Graph + Twitter Card tags, emitted consistently for every page.
 * - `image` is made absolute (social scrapers reject relative URLs).
 * - `images`, when passed, replaces the single `og:image` with up to six —
 *   the raw gallery a product page already resolved, most-important first.
 *   `image` still decides the single `twitter:image` and the OG fallback
 *   order below; Twitter has never read more than one.
 * - When a page passes no image, the admin-set default (settings.seo.image)
 *   is used, then the logo as a last resort.
 * - `description` is tidied by shareDescription, which keeps deliberate line
 *   breaks (Telegram renders them) but collapses stray spacing.
 * - passing `product` adds the `product:*` tags. `og:type="product"` on its own
 *   only declares "this is a product page"; Facebook and Instagram read the
 *   price from this namespace, and without it they do not treat the page as
 *   something for sale — which is also why a link preview never showed a price.
 *   Pinterest reads the same price pair under its own property name,
 *   `og:availability` rather than `product:availability` — both are emitted
 *   rather than picking one, since neither platform reads the other's.
 * React 19 hoists these <meta> tags into <head>; the prerenderer keeps them
 * there too, so link previews work without running JS.
 */
export default function SocialMeta({
  title,
  description,
  url,
  type = 'website',
  image,
  images,
  product,
}) {
  const { settings } = useSettings();
  useEffect(() => {
    // Signals that the lazy page containing the complete SEO head has committed.
    // ClientReady uses this boundary to reconcile prerendered and React-owned
    // head nodes without ever exposing an empty metadata window.
    document.documentElement.dataset.reactHeadReady = window.location.pathname;
    window.dispatchEvent(new Event('react-head-ready'));
  }, [url]);

  const seoFallback = settings?.seo?.image ? resolveOgImage(settings.seo.image) : null;
  const img = absUrl(image) || absUrl(seoFallback) || FALLBACK_IMAGE;
  // The first photo as the JPEG preview copy: WhatsApp and Facebook take the
  // first og:image, and WhatsApp shows the site's icon instead of a WebP.
  // The rest stay WebP for Pinterest, which reads them all and handles it.
  const ogImages = (images ?? [])
    .map((src, i) => absUrl(i === 0 ? resolveOgImage(src) : resolveImage(src, 1600)))
    .filter(Boolean)
    .slice(0, MAX_OG_IMAGES);
  const desc = shareDescription(description);
  // Deliberately the price the customer actually pays, not the pre-discount one
  // the product feed puts in its own `price` field: a link preview has no room
  // for a struck-through pair, so it must show the real number.
  const price = product ? productDiscount(product).price : 0;
  return (
    <>
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={title} />
      {desc && <meta property="og:description" content={desc} />}
      <meta property="og:url" content={url} />
      <meta property="og:type" content={type} />
      {ogImages.length ? (
        ogImages.map((src) => <meta property="og:image" content={src} key={src} />)
      ) : (
        <meta property="og:image" content={img} />
      )}
      {price > 0 && (
        <>
          <meta property="product:price:amount" content={price.toFixed(2)} />
          <meta property="product:price:currency" content="EUR" />
          <meta
            property="product:availability"
            content={isInStock(product) ? 'in stock' : 'out of stock'}
          />
          {/* Pinterest's own property for the same fact — see the doc comment
              above. `instock` (no space) is the value Pinterest's own example
              uses; "out of stock" (with one) is what its docs list for the
              other state, oddly enough, so it is kept as written there rather
              than made to match the in-stock spelling. */}
          <meta
            property="og:availability"
            content={isInStock(product) ? 'instock' : 'out of stock'}
          />
          <meta property="product:condition" content="new" />
          <meta property="product:brand" content={SITE_NAME} />
          {/* Same identifier the feed uses as g:id, so the page and the catalog
              point at one another. */}
          <meta property="product:retailer_item_id" content={product.id} />
        </>
      )}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      {desc && <meta name="twitter:description" content={desc} />}
      <meta name="twitter:image" content={img} />
    </>
  );
}
