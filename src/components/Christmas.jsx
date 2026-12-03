import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { resolveImage } from '../data/catalog.js';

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

export function ChristmasHero() {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const photoStyle = heroPhotoStyle(settings.navidadHero);
  return (
    <section className="xmas-hero">
      <div className={`xmas-hero-stage ${photoStyle ? 'xmas-hero-custom' : ''}`} style={photoStyle}>
        <div className="xmas-hero-photo" role="img" aria-label={t('navidad.photoAlt')}>
          {photoStyle && <span aria-hidden="true" className="xmas-hero-tree" />}
        </div>
        <div className="xmas-hero-panel">
          <span aria-hidden="true" className="xmas-hero-ornaments" />
          <span aria-hidden="true" className="xmas-hero-spray" />
          <h1 className="xmas-hero-title">
            <span>{t('navidad.title.1')}</span> <span>{t('navidad.title.2')}</span>
          </h1>
          <p className="xmas-hero-text">
            {t('navidad.subtitle.1')} <br />
            {t('navidad.subtitle.2')}
          </p>
        </div>
      </div>
    </section>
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
