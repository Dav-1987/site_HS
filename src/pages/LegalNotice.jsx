import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import Reveal from '../components/Reveal.jsx';
import SocialMeta from '../components/SocialMeta.jsx';
import HreflangLinks from '../components/HreflangLinks.jsx';
import { SITE, SITE_HOST, SITE_NAME } from '../data/site.js';

export default function LegalNotice() {
  const { t, localize } = useLanguage();
  const { settings } = useSettings();
  const email = settings.contact.email;
  const [before, after] = t('legal.p3').split('{email}');
  const esPath = '/legal-notice';
  const canonicalUrl = `${SITE}${localize(esPath)}`;

  return (
    <>
      <title>{`${t('legal.title')} | ${SITE_NAME}`}</title>
      <meta name="description" content={t('legal.p1')} />
      <link rel="canonical" href={canonicalUrl} />
      <HreflangLinks esPath={esPath} />
      <SocialMeta
        title={`${t('legal.title')} | ${SITE_NAME}`}
        description={t('legal.p1')}
        url={canonicalUrl}
      />
      <section className="px-6 pb-24 pt-8 md:px-12 md:pb-32 md:pt-12 lg:px-20">
        <Reveal className="max-w-xl">
          <h1 className="font-serif text-[clamp(2.5rem,4vw,3.25rem)] font-light leading-[1.05] tracking-tight text-primary">
            {t('legal.title')}
          </h1>
        </Reveal>

        <Reveal delay={0.1} className="mt-10 max-w-xl">
          <dl className="divide-y divide-primary/10 border-t border-primary/10">
            <div className="flex items-center gap-5 py-4">
              <dt className="w-28 shrink-0 text-xs uppercase tracking-[0.2em] text-secondary">
                {t('legal.companyLabel')}
              </dt>
              <dd className="text-sm text-primary">{SITE_NAME}</dd>
            </div>
            <div className="flex items-center gap-5 py-4">
              <dt className="w-28 shrink-0 text-xs uppercase tracking-[0.2em] text-secondary">
                {t('legal.website')}
              </dt>
              <dd className="text-sm">
                <a href={SITE} className="text-primary transition-colors hover:text-accent-text">
                  {SITE_HOST}
                </a>
              </dd>
            </div>
            <div className="flex items-center gap-5 py-4">
              <dt className="w-28 shrink-0 text-xs uppercase tracking-[0.2em] text-secondary">
                {t('legal.email')}
              </dt>
              <dd className="text-sm">
                <a
                  href={`mailto:${email}`}
                  className="text-primary transition-colors hover:text-accent-text"
                >
                  {email}
                </a>
              </dd>
            </div>
          </dl>

          <div className="mt-8 space-y-5 text-sm leading-relaxed text-secondary">
            <p>{t('legal.p1')}</p>
            <p>{t('legal.p2')}</p>
            <p>
              {before}
              <a
                href={`mailto:${email}`}
                className="text-primary underline transition-colors hover:text-accent-text"
              >
                {email}
              </a>
              {after}
            </p>
          </div>
        </Reveal>
      </section>
    </>
  );
}
