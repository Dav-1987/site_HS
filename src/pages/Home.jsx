import { useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useCatalog } from '../catalog/CatalogContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import {
  computeFeatured,
  orderHomeCatalogProducts,
  resolveFeaturedCards,
  resolveImage,
  resolveOgImage,
} from '../data/catalog.js';
import SocialMeta from '../components/SocialMeta.jsx';
import HreflangLinks from '../components/HreflangLinks.jsx';
import Media from '../components/Media.jsx';
import VideoMedia from '../components/VideoMedia.jsx';
import Reveal from '../components/Reveal.jsx';
import Button from '../components/Button.jsx';
import Countdown from '../components/Countdown.jsx';
import SectionHeader from '../components/SectionHeader.jsx';
import CategoryCard from '../components/CategoryCard.jsx';
import FeaturedCard from '../components/FeaturedCard.jsx';
import ProductCard from '../components/ProductCard.jsx';
import ReviewTile from '../components/ReviewTile.jsx';
import Lightbox from '../components/Lightbox.jsx';
import { featuredLayouts, homeCatalogLayouts, toLightboxItems } from '../data/settings.js';
import { CarouselArrows, CarouselTrack, useCarousel } from '../components/ProductCarousel.jsx';
import BlackFridayHero from '../components/BlackFridayHero.jsx';
import { ChristmasGifts, ChristmasHero } from '../components/Christmas.jsx';
import { SITE } from '../data/site.js';
import { shownHomeHeroes } from '../data/homeHero.js';
import { Link } from '../components/LocalizedLink.jsx';

const FEATURED_CARD_CLASSNAME =
  'w-[calc(100%-80px)] flex-none snap-start sm:w-[calc(50%-18px)] md:w-[calc(50%-32px)] lg:w-[calc(33.333%-37px)]';
const FEATURED_ASPECT_CLASSNAME = 'aspect-[9/16] sm:aspect-[4/5]';

/** Phone = below Tailwind's md (768 px), the same line Media switches pictures on. */
const SCREEN_CLASS = { '': '', mobile: 'md:hidden', desktop: 'hidden md:block' };
const SCREEN_MEDIA = { mobile: '(max-width: 767px)', desktop: '(min-width: 768px)' };

/** Children on one screen size only; with no `only`, no wrapper at all. */
function ScreenOnly({ only, children }) {
  return only ? <div className={SCREEN_CLASS[only]}>{children}</div> : children;
}

/**
 * `offstage`: a season hero stands in for this one, so its photo must not download.
 * `only`: the owner's banner takes the other screen size (see Media).
 */
function Hero({ offstage = false, only = '' }) {
  const { t } = useLanguage();
  const { settings } = useSettings();
  return (
    <section className="regular-hero relative flex min-h-[100svh] flex-col overflow-hidden bg-surface text-center">
      {/* Full-bleed background image (LCP — loaded eagerly). Editable in /admin;
          a warm, styled interior with a calm zone behind the centered headline. */}
      <div className="absolute inset-0">
        {settings.hero.video ? (
          <VideoMedia
            src={settings.hero.video}
            poster={resolveImage(settings.hero.image, 1600)}
            autoPlay
          />
        ) : (
          <Media
            id={settings.hero.image}
            idMobile={settings.hero.imageMobile}
            alt={t('hero.eyebrow')}
            w={2000}
            eager
            offstage={offstage}
            only={only}
          />
        )}
      </div>

      {/* Light legibility wash — barely lifts the photo so dark text reads cleanly,
          with a slightly heavier base under the subtitle/CTA. Uniform, never a blob. */}
      <div aria-hidden="true" className="absolute inset-0 bg-background/25" />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-background/60 via-background/25 to-transparent"
      />

      {/* Eyebrow — sits in normal flow at the top, just under the header, so it
          can never overlap the centered content below it even on short screens. */}
      <p className="relative z-10 px-6 pt-[calc(clamp(4.5rem,11vh,7rem)+var(--promo-h))] text-xs font-semibold uppercase tracking-[0.2em] text-accent-text sm:text-sm sm:tracking-[0.4em] lg:pt-[calc(clamp(6rem,11vh,7rem)+var(--promo-h))]">
        {t('hero.eyebrow')}
      </p>

      {/* Remaining content centers in whatever space is left below the eyebrow. */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-6 pb-[clamp(1.25rem,5vh,3.5rem)]">
        <Reveal stagger className="mx-auto max-w-3xl">
          <h1 className="font-serif font-semibold leading-[1.05] tracking-tightest text-primary text-[clamp(2rem,7vw,3.5rem)]">
            <span className="block">{t('hero.title.1')}</span>
            <span className="block italic text-primary">{t('hero.title.2')}</span>
            <span className="block">{t('hero.title.3')}</span>
          </h1>
          <p className="mx-auto mt-[clamp(0.875rem,3.5vh,2rem)] max-w-md text-base leading-relaxed text-primary">
            {t('hero.subtitle')}
          </p>
          {settings.blocks?.heroPromo !== false && (
            <div className="mx-auto mt-[clamp(0.875rem,3.5vh,2rem)] max-w-lg space-y-3">
              <p className="text-lg font-bold uppercase tracking-[0.15em] text-primary">
                {t('hero.promo')}
              </p>
            </div>
          )}
          {settings.blocks?.heroCountdown !== false && (
            <div className="mt-[clamp(1.25rem,4vh,2.5rem)] flex justify-center empty:hidden">
              <Countdown className="hero-countdown" />
            </div>
          )}
          <div className="mt-[clamp(1rem,4vh,2.5rem)] flex justify-center">
            <Button to="/catalogo" variant="solid">
              {t('hero.cta')}
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * «Только картинка» from /admin: the owner's banner is the whole first screen
 * and opens the catalog. It sits under the fixed header (not beneath it, as the
 * photo hero does) so no part of the banner is covered. The box keeps the
 * recommended ratios before the picture arrives, so nothing below jumps when it
 * loads: 2:3 on phones and 12:5 wider — what is left of a usual window under
 * the header and strip (1920×950 leaves ~2.35:1, a phone with its browser bars
 * ~2:3), so a banner of that ratio fills the screen edge to edge.
 * Its height still stops at the window's, header and strip taken off; the width
 * then follows the ratio down and the box is centred. The picture is shown
 * whole (`contain`), never cropped: the owner's banners carry their headline
 * and button near the edges, and one of another ratio — the 16:9 and 9:16 ones
 * asked for before — just gets plain margins.
 *
 * `only` ('mobile' | 'desktop'): the banner is on one screen size and the usual
 * hero, with its own h1, on the other — so the page's heading is left to it.
 */
function ImageHero({ only = '' }) {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const title = [1, 2, 3].map((n) => t(`hero.title.${n}`)).join(' ');
  return (
    <section
      className={`image-hero bg-surface pt-[calc(3.5rem+var(--promo-h,0px))] lg:pt-[calc(5rem+var(--promo-h,0px))] ${SCREEN_CLASS[only]}`}
    >
      {/* The page still needs its one heading for search engines and screen readers. */}
      {!only && <h1 className="sr-only">{title}</h1>}
      <Link
        to="/catalogo"
        aria-label={t('hero.cta')}
        className="relative mx-auto block aspect-[2/3] max-h-[calc(100svh_-_3.5rem_-_var(--promo-h,0px))] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent md:aspect-[12/5] lg:max-h-[calc(100svh_-_5rem_-_var(--promo-h,0px))]"
      >
        <Media
          id={settings.hero.image}
          idMobile={settings.hero.imageMobile}
          alt={title}
          w={2000}
          eager
          only={only}
          contain
        />
      </Link>
    </section>
  );
}

function FeaturedSection() {
  const { t } = useLanguage();
  // Curated by hand in /admin, so it resolves against the full catalog —
  // a hand-picked card keeps working even if its product sits in a section
  // that isn't listed anywhere (see isHiddenCategory).
  const { allCategories } = useCatalog();
  const { settings } = useSettings();
  // Admin-curated video cards take priority; if none are configured, fall back to
  // the legacy auto/id-list selection rendered as plain product cards.
  const cards = useMemo(
    () => resolveFeaturedCards(allCategories, settings.featuredCards),
    [allCategories, settings.featuredCards],
  );
  const fallback = useMemo(
    () => (cards.length ? [] : computeFeatured(allCategories, settings.featured)),
    [cards.length, allCategories, settings.featured],
  );
  const items = cards.length ? cards : fallback;
  const carousel = useCarousel();
  // Separate switches for phones and md+ screens (see BLOCKS in data/settings.js);
  // the desktop one is opt-in, so a missing key keeps the section phone-only.
  const { mobile: onMobile, desktop: onDesktop } = featuredLayouts(settings.blocks);
  if (!items.length || (!onMobile && !onDesktop)) return null;
  const visibility = onMobile && onDesktop ? '' : onMobile ? 'md:hidden' : 'hidden md:block';

  return (
    <section className={`py-14 md:py-20 ${visibility}`}>
      <div className="px-6 md:px-12 lg:px-20">
        <SectionHeader
          title={t('section.featured.title')}
          gapClassName="mb-6 md:mb-20"
          action={
            <div className="hidden md:block">
              <CarouselArrows carousel={carousel} />
            </div>
          }
        />
      </div>

      <CarouselTrack
        products={items}
        carousel={carousel}
        cardClassName={FEATURED_CARD_CLASSNAME}
        imageAspectClassName={FEATURED_ASPECT_CLASSNAME}
        renderItem={
          cards.length
            ? (item) => <FeaturedCard item={item} aspectClassName={FEATURED_ASPECT_CLASSNAME} />
            : undefined
        }
      />
    </section>
  );
}

function HomeCatalogSection() {
  const { t } = useLanguage();
  const { homeCatalogProducts: products } = useCatalog();
  const { settings } = useSettings();
  const { mobile, desktop } = homeCatalogLayouts(settings.blocks);
  if ((!mobile && !desktop) || !products.length) return null;
  const visibility = mobile && desktop ? '' : mobile ? 'md:hidden' : 'hidden md:block';
  const orderedProducts = orderHomeCatalogProducts(products, settings.homeCatalogOrder);

  return (
    <section
      id="home-catalog"
      className={`scroll-mt-[calc(5rem+var(--promo-h,0px))] px-6 py-14 md:px-12 md:py-20 lg:px-20 ${visibility}`}
    >
      <SectionHeader title={t('section.homeCatalog.title')} gapClassName="mb-8 md:mb-12" />
      <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 md:gap-x-8 lg:grid-cols-4">
        {orderedProducts.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            categorySlug={product.categorySlug}
            categoryName={product.category}
          />
        ))}
      </div>
    </section>
  );
}

/** Сколько последних отзывов показываем на главной; остальное — на /opiniones. */
const REVIEWS_ON_HOME = 8;

const REVIEW_CARD_CLASSNAME =
  'w-[calc(100%-120px)] flex-none snap-start sm:w-[calc(50%-24px)] md:w-[calc(33.333%-32px)] lg:w-[calc(25%-30px)]';

/**
 * Лента последних отзывов на главной. Два независимых тумблера: `reviews`
 * выключает раздел целиком (тогда и ленты быть не может), `reviewsHome` —
 * только эту ленту, оставляя страницу /opiniones живой.
 */
function ReviewsSection() {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const [lightbox, setLightbox] = useState(-1);
  // Хуки — до любого раннего выхода, иначе их порядок между рендерами поедет.
  const carousel = useCarousel();

  const reviews = useMemo(
    () => (settings.reviews ?? []).slice(0, REVIEWS_ON_HOME),
    [settings.reviews],
  );
  // Индекс кладём в сам элемент: CarouselTrack отдаёт в renderItem только его,
  // а лайтбоксу нужно знать, с какой позиции открываться. `id` там же служит
  // ключом списка.
  const items = useMemo(
    () => reviews.map((r, i) => ({ ...r, id: r.video || r.image, index: i })),
    [reviews],
  );

  if (
    !reviews.length ||
    settings.blocks?.reviews === false ||
    settings.blocks?.reviewsHome === false
  ) {
    return null;
  }

  return (
    <section className="py-14 md:py-20">
      <div className="px-6 md:px-12 lg:px-20">
        <SectionHeader
          eyebrow={t('reviews.eyebrow')}
          title={t('reviews.title')}
          gapClassName="mb-8 md:mb-12"
          action={<Button to="/opiniones">{t('reviews.all')}</Button>}
        />
      </div>

      <CarouselTrack
        products={items}
        carousel={carousel}
        cardClassName={REVIEW_CARD_CLASSNAME}
        renderItem={(item) => <ReviewTile review={item} index={item.index} onOpen={setLightbox} />}
      />

      {lightbox >= 0 && (
        <Lightbox
          items={toLightboxItems(reviews)}
          index={lightbox}
          alt={t('reviews.alt')}
          onClose={() => setLightbox(-1)}
          onIndex={setLightbox}
        />
      )}
    </section>
  );
}

function CategoriesSection() {
  const { t } = useLanguage();
  const { categories } = useCatalog();
  const { settings } = useSettings();
  if (!categories.length || settings.blocks?.collections === false) return null;
  return (
    <section className="bg-surface px-3 py-14 md:px-12 md:py-20 lg:px-20">
      <SectionHeader
        eyebrow={t('section.categories.eyebrow')}
        title={t('section.categories.title')}
      />
      {/* Four collections, one desktop row — no orphan card on a second line. */}
      <Reveal
        stagger
        className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4 md:gap-6 lg:gap-8"
      >
        {categories.map((c) => (
          <CategoryCard key={c.slug} category={c} />
        ))}
      </Reveal>
    </section>
  );
}

export default function Home() {
  const { t, localize } = useLanguage();
  const { settings } = useSettings();
  const seo = settings?.seo || {};
  const esPath = '/';
  const canonicalUrl = `${SITE}${localize(esPath)}`;
  const heroes = shownHomeHeroes();
  // The owner's banner replaces every hero, the season ones included — on
  // phones, on wider screens, or on both.
  const bannerMobile = settings?.hero?.imageOnlyMobile === true;
  const bannerDesktop = settings?.hero?.imageOnlyDesktop === true;
  // Where the banner is on one screen size only, the usual heroes take the other.
  const bannerOnly = bannerMobile === bannerDesktop ? '' : bannerMobile ? 'mobile' : 'desktop';
  const heroesOnly = { '': '', mobile: 'desktop', desktop: 'mobile' }[bannerOnly];
  return (
    <>
      <title>{t('home.meta.title')}</title>
      <meta name="description" content={t('home.meta.description')} />
      <link rel="canonical" href={canonicalUrl} />
      <HreflangLinks esPath={esPath} />
      <SocialMeta
        title={seo.title || t('home.og.title')}
        description={seo.description || t('home.og.description')}
        url={canonicalUrl}
        image={resolveOgImage(seo.image || settings?.hero?.image)}
      />
      {(bannerMobile || bannerDesktop) && <ImageHero only={bannerOnly} />}
      {!(bannerMobile && bannerDesktop) && (
        <ScreenOnly only={heroesOnly}>
          <Hero offstage={!heroes.regular} only={heroesOnly} />
          <BlackFridayHero offstage={!heroes.blackFriday} only={heroesOnly} />
          <ChristmasHero shown={heroes.navidad} media={SCREEN_MEDIA[heroesOnly]} />
        </ScreenOnly>
      )}
      <FeaturedSection />
      <HomeCatalogSection />
      <CategoriesSection />
      <ReviewsSection />
      <ChristmasGifts />
    </>
  );
}
