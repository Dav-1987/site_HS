import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { resolveImage } from '../data/catalog.js';
import Countdown from './Countdown.jsx';
import GoldFrame from './GoldFrame.jsx';
import { giftPromoDate } from '../data/giftPromo.js';
import { useActiveGiftPromo } from './useActiveGiftPromo.js';

// Рождественское оформление, вариант 7. Разметка лежит в HTML всегда, а видна
// только под классом `navidad` на <html> (его ставит скрипт в index.html до
// 8 января 2027) — так статический HTML не расходится с тем, что дорисует React.
// Картинки подключены фоном в CSS, а не <img>: фон скрытого блока браузер не
// скачивает, поэтому после праздников страница не тянет лишних килобайт.

/** Four-pointed gold sparkle, the motif the whole look repeats. */
export function Sparkle({ className = '', style }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className={className} style={style}>
      <path
        d="M20 0Q20.8 17.6 25 18.6L40 20 25 21.4Q20.8 22.4 20 40 19.2 22.4 15 21.4L0 20 15 18.6Q19.2 17.6 20 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * The owner's own photo of the dressing table, when one is set in /admin
 * (settings.navidadHero). It goes *under* the look: on a computer the green
 * panel and the tree with its gifts are separate transparent layers cut from
 * the original picture (hero-panel.webp, hero-tree.webp), so only the room
 * between them changes; on a phone the tree stands over the right of the photo.
 * With no photo set the hero is the original picture, untouched.
 */
function heroPhotoStyle(hero) {
  if (!hero?.image) return undefined;
  return {
    '--xmas-photo': `url("${resolveImage(hero.image, 1600)}")`,
    '--xmas-photo-m': `url("${resolveImage(hero.imageMobile || hero.image, 800)}")`,
  };
}

/** The gold mark of the four-pointed star between two thin gold lines. */
function GoldRule() {
  return (
    <span className="xmas-gift-rule" aria-hidden="true">
      <Sparkle />
    </span>
  );
}

/** A gift box, the gold tab's icon. */
function GiftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

/**
 * The gift offer in the green panel, in place of the Christmas title: what
 * comes free, a gold rule, the last day in the countdown's gold frame (none
 * without an end date) and a last nudge. Every text is in «Тексты сайта».
 */
function GiftOffer({ until }) {
  const { t, lang } = useLanguage();
  const date = giftPromoDate(until, lang);
  const untilText = `${t('navidad.gift.until')} ${date}${t('navidad.gift.untilEnd')}`;
  return (
    <div className="xmas-gift">
      <h1 className="xmas-gift-title">{t('navidad.gift.title')}</h1>
      <p className="xmas-gift-offer">
        {t('navidad.gift.offer.1')} <b>{t('navidad.gift.offer.free')}</b>{' '}
        {t('navidad.gift.offer.2')}
      </p>
      <GoldRule />
      {date && (
        <p className="xmas-gift-until">
          <span className="sr-only">{untilText}</span>
          <GoldFrame width={215} height={56} />
          <span className="gold-tab" aria-hidden="true">
            <GiftIcon />
            {t('navidad.gift.until')}
          </span>
          <strong aria-hidden="true">
            {date}
            {t('navidad.gift.untilEnd')}
          </strong>
        </p>
      )}
      <p className="xmas-gift-hurry">{t('navidad.gift.hurry')}</p>
    </div>
  );
}

const DESKTOP = '(min-width: 1024px)';
const PHONE = '(max-width: 1023px)';

/**
 * The hero's pictures are CSS backgrounds, so on its own the browser finds them
 * only once the stylesheet is in, at low priority and behind every other image
 * — and the green panel came last: for a second the owner's photo stood next to
 * a bare green block, with no curve and no branches. Preloads in <head> ask for
 * the layers at once, in the order they must appear: panel, photo, tree. Each
 * screen size gets only the files its layout uses.
 */
function heroPreloads(hero) {
  if (!hero?.image) {
    return [
      { href: '/images/navidad/hero.webp', media: DESKTOP },
      { href: '/images/navidad/hero-mobile.webp', media: PHONE },
    ];
  }
  return [
    { href: '/images/navidad/hero-panel.webp', media: DESKTOP },
    { href: resolveImage(hero.image, 1600), media: DESKTOP },
    { href: resolveImage(hero.imageMobile || hero.image, 800), media: PHONE },
    { href: '/images/navidad/hero-tree.webp' },
  ];
}

/** Both conditions of two media queries; either may be missing. */
function bothMedia(a, b) {
  return a && b ? `${a} and ${b}` : a || b;
}

/**
 * `shown`: the Christmas look is on, so its pictures are worth fetching early.
 * `media`: the screens it is on at all — the owner's banner takes the rest, so
 * the preloads are kept to these screens.
 */
export function ChristmasHero({ shown = false, media }) {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const photoStyle = heroPhotoStyle(settings.navidadHero);
  // The gift offer takes the title's place while it runs (see GiftOffer).
  const giftPromo = useActiveGiftPromo();
  const gift = Boolean(giftPromo);
  return (
    <>
      {shown &&
        heroPreloads(settings.navidadHero).map(({ href, media: screens }) => (
          <link
            key={href + (screens || '')}
            rel="preload"
            as="image"
            href={href}
            media={bothMedia(screens, media)}
            fetchPriority="high"
          />
        ))}
      <section className="xmas-hero">
        <div
          className={`xmas-hero-stage ${photoStyle ? 'xmas-hero-custom' : ''}`}
          style={photoStyle}
        >
          <div className="xmas-hero-photo" role="img" aria-label={t('navidad.photoAlt')}>
            {photoStyle && <span aria-hidden="true" className="xmas-hero-tree" />}
          </div>
          {gift && (
            <span className="xmas-gift-stamp" role="img" aria-label={t('navidad.gift.stampAlt')} />
          )}
          <div className="xmas-hero-panel">
            <span aria-hidden="true" className="xmas-hero-ornaments" />
            {gift ? (
              <GiftOffer until={giftPromo.until} />
            ) : (
              <>
                <h1 className="xmas-hero-title">
                  <span>{t('navidad.title.1')}</span> <span>{t('navidad.title.2')}</span>
                </h1>
                {settings.blocks?.heroCountdown !== false && (
                  <Countdown className="xmas-hero-countdown" />
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

export function ChristmasGifts() {
  const { t } = useLanguage();
  return (
    <section className="xmas-gifts" aria-labelledby="xmas-gifts-title">
      <div className="xmas-gifts-copy">
        <h2 id="xmas-gifts-title">
          {t('navidad.gifts.title.1')} <br />
          {t('navidad.gifts.title.2')}
        </h2>
        <p>{t('navidad.gifts.text')}</p>
      </div>
      <span aria-hidden="true" className="xmas-gifts-bokeh" />
      <span aria-hidden="true" className="xmas-gifts-art xmas-gifts-b1" />
      <span aria-hidden="true" className="xmas-gifts-art xmas-gifts-b2" />
      <span aria-hidden="true" className="xmas-gifts-art xmas-gifts-b3" />
      <span aria-hidden="true" className="xmas-gifts-art xmas-gifts-b4" />
      <Sparkle className="xmas-gifts-spark xmas-gifts-spark-1" />
      <Sparkle className="xmas-gifts-spark xmas-gifts-spark-2" />
      <Sparkle className="xmas-gifts-spark xmas-gifts-spark-3" />
    </section>
  );
}
