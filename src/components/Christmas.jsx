import { Link } from './LocalizedLink.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

// Рождественское оформление, вариант 7. Разметка лежит в HTML всегда, а видна
// только под классом `navidad` на <html> (его ставит скрипт в index.html до
// 8 января 2027) — так статический HTML не расходится с тем, что дорисует React.
// Картинки подключены фоном в CSS, а не <img>: фон скрытого блока браузер не
// скачивает, поэтому после праздников страница не тянет лишних килобайт.

const PERK_ICONS = {
  delivery: (
    <>
      <path d="M2 6h12v11H2zM14 10h4.5l3.5 4v3h-8z" />
      <circle cx="6.5" cy="18.5" r="2" />
      <circle cx="17.5" cy="18.5" r="2" />
    </>
  ),
  made: <path d="M6 3h12l4 6-10 12L2 9zM2 9h20M9 3l-2 6 5 12 5-12-2-6" />,
  assembly: (
    <path d="M14.7 6.3a4 4 0 0 0 5 5L22 9.5a6 6 0 0 1-8 6.5l-6.3 6.3a2.1 2.1 0 0 1-3-3L11 13a6 6 0 0 1 6.5-8z" />
  ),
  care: (
    <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14a2 2 0 0 1 2-2h1v6H6a2 2 0 0 1-2-2zM20 14a2 2 0 0 0-2-2h-1v6h1a2 2 0 0 0 2-2zM18 18c0 2-2 3-5 3" />
  ),
};

const PERKS = ['delivery', 'made', 'assembly', 'care'];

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

function Perks() {
  const { t } = useLanguage();
  return (
    <ul className="xmas-perks">
      {PERKS.map((key) => (
        <li key={key}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {PERK_ICONS[key]}
          </svg>
          {t(`navidad.perk.${key}`)}
        </li>
      ))}
    </ul>
  );
}

export function ChristmasHero() {
  const { t } = useLanguage();
  return (
    <section className="xmas-hero">
      <div className="xmas-hero-stage">
        <div className="xmas-hero-photo" role="img" aria-label={t('navidad.photoAlt')} />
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
          <Link to="/catalogo" className="xmas-hero-cta">
            {t('navidad.cta')} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <Perks />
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
        <Link to="/catalogo" className="xmas-gifts-cta">
          {t('navidad.gifts.cta')} <span aria-hidden="true">→</span>
        </Link>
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
