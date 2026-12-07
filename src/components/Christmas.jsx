import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { resolveImage } from '../data/catalog.js';
import Countdown from './Countdown.jsx';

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

/** `shown`: the Christmas look is on, so its pictures are worth fetching early. */
export function ChristmasHero({ shown = false }) {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const photoStyle = heroPhotoStyle(settings.navidadHero);
  return (
    <>
      {shown &&
        heroPreloads(settings.navidadHero).map(({ href, media }) => (
          <link
            key={href + (media || '')}
            rel="preload"
            as="image"
            href={href}
            media={media}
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
          <div className="xmas-hero-panel">
            <span aria-hidden="true" className="xmas-hero-ornaments" />
            <span aria-hidden="true" className="xmas-hero-spray" />
            <h1 className="xmas-hero-title">
              <span>{t('navidad.title.1')}</span> <span>{t('navidad.title.2')}</span>
            </h1>
            {settings.blocks?.heroCountdown !== false && (
              <Countdown className="xmas-hero-countdown" />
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
