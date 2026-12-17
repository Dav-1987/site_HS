import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Link, NavLink } from './LocalizedLink.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { LANGUAGES } from '../i18n/translations.js';
import { useCatalog } from '../catalog/CatalogContext.jsx';
import { categoryHasGift } from '../data/catalog.js';
import { useActiveGiftPromo } from './useActiveGiftPromo.js';
import { IconGift } from './Gift.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { stripLangPrefix, withLang } from '../i18n/routing.js';
import { homeCatalogLayouts } from '../data/settings.js';
import PromoBar from './PromoBar.jsx';
import { SITE_NAME } from '../data/site.js';

function LangToggle({ className = '' }) {
  const { lang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  // Switches language while staying on the same page (same category/product),
  // rather than resetting to home — the URL itself carries the language, so
  // this is a real navigation, not just a state flip.
  const switchTo = (code) => {
    if (code === lang) return;
    const { path } = stripLangPrefix(location.pathname);
    navigate(`${withLang(path, code)}${location.search}${location.hash}`);
  };

  return (
    <div className={`flex items-center gap-2 text-xs uppercase tracking-[0.2em] ${className}`}>
      {LANGUAGES.map((l, i) => (
        <span key={l.code} className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchTo(l.code)}
            aria-label={`${l.label}`}
            aria-pressed={lang === l.code}
            className={`touch-target inline-flex items-center justify-center px-1 transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
              lang === l.code ? 'text-accent-text' : 'text-primary/70 hover:text-primary'
            }`}
          >
            {l.label}
          </button>
          {i === 0 && <span className="text-primary/40">/</span>}
        </span>
      ))}
    </div>
  );
}

export default function Header({ promo = false }) {
  const { lang, t } = useLanguage();
  const { categories, allCategories, homeCatalogProducts } = useCatalog();
  const giftPromo = useActiveGiftPromo();
  // Worked out once per catalog rather than per menu row: both menus ask the
  // same question about the same five collections, and the answer walks the
  // products of any collection without a rule of its own.
  const giftedSlugs = useMemo(() => {
    const out = new Set();
    for (const c of categories) {
      if (categoryHasGift(allCategories, c, giftPromo)) out.add(c.slug);
    }
    return out;
  }, [categories, allCategories, giftPromo]);
  // Выключенный в /admin раздел отзывов пропадает и из меню — иначе ссылка
  // вела бы на 404, который сама же страница и отдаёт.
  const { settings } = useSettings();
  const reviewsOn = settings.blocks?.reviews !== false;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  // Transparent only at the very top of the home page; solid everywhere else.
  const isHome = stripLangPrefix(location.pathname).path === '/';
  const transparent = isHome && !scrolled;
  // «Каталог» leads to the catalog on the home page from every page, not only
  // from the home page itself — the owner wants one catalog visitors land in.
  const catalogScroll = settings.homeNavigation?.catalogScroll === true;
  const contactsScroll = isHome && settings.homeNavigation?.contactsScroll === true;
  const catalogLayouts = homeCatalogLayouts(settings.blocks);
  const catalogTarget = (device) =>
    homeCatalogProducts.length && catalogLayouts[device] ? '/#home-catalog' : '/catalogo';
  const scrollAgain = (id) => {
    setMobileOpen(false);
    if (location.hash === `#${id}`)
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  // Track scroll position to toggle the solid/transparent header state.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close menus on navigation.
  useEffect(() => {
    setMobileOpen(false);
    setCatOpen(false);
  }, [location]);

  // Lock body scroll while the mobile menu is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const navLinkClass = ({ isActive }) =>
    `link-underline text-xs uppercase tracking-[0.2em] py-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-offset-2 ${
      isActive ? 'text-primary' : 'text-primary hover:text-primary'
    }`;

  return (
    <header
      className={`site-header fixed inset-x-0 top-0 z-50 text-primary transition-colors duration-500 ${
        transparent
          ? 'bg-transparent'
          : 'border-b border-primary/10 bg-background/90 backdrop-blur-md'
      }`}
    >
      {/* Christmas strip above the menu; shown only under html.navidad. */}
      <div className="xmas-strip">
        <p>{t('navidad.strip')}</p>
      </div>
      <div className="site-header-row flex h-14 items-center justify-between px-6 md:px-12 lg:h-20 lg:px-20">
        <Link
          to="/"
          className="flex items-center gap-2.5 font-serif text-xl tracking-tight text-primary md:text-2xl"
          aria-label={SITE_NAME}
        >
          <img
            src="/logo-makeup.png"
            alt=""
            width="438"
            height="339"
            className="h-7 w-auto object-contain md:h-9"
          />
          <span className="site-logo-name text-accent-text">{SITE_NAME}</span>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-10 lg:flex" aria-label={t('nav.menu')}>
          <NavLink to="/" className={navLinkClass} end>
            {t('nav.home')}
          </NavLink>

          {catalogScroll ? (
            <NavLink
              to={catalogTarget('desktop')}
              className={navLinkClass}
              onClick={() => scrollAgain('home-catalog')}
            >
              {t('nav.catalog')}
            </NavLink>
          ) : (
            <div className="group relative">
              <NavLink to="/catalogo" className={navLinkClass}>
                {t('nav.catalog')}
              </NavLink>
              {/* Dropdown */}
              <div className="invisible absolute left-1/2 top-full z-50 w-[34rem] -translate-x-1/2 pt-5 opacity-0 transition-all duration-300 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
                <div className="grid grid-cols-2 gap-x-8 border border-primary/10 bg-background p-6 shadow-floating">
                  {categories.map((c) => (
                    <Link
                      key={c.slug}
                      to={`/${c.slug}`}
                      className="group/item flex items-center justify-between border-b border-primary/5 py-2.5 text-sm text-primary/70 transition-colors duration-300 hover:text-accent-text focus-visible:outline-none focus-visible:text-accent-text"
                    >
                      <span>
                        {c.name[lang]}
                        {giftedSlugs.has(c.slug) && (
                          <span className="ml-2 inline-flex items-center gap-1 align-middle text-xs font-medium text-promo">
                            {t('nav.giftBadge')}
                            <IconGift className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-[10px] opacity-0 transition-opacity duration-300 group-hover/item:opacity-60"
                      >
                        →
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}

          {reviewsOn && (
            <NavLink to="/opiniones" className={navLinkClass}>
              {t('nav.reviews')}
            </NavLink>
          )}

          <NavLink
            to={contactsScroll ? '/#home-contacts' : '/contacto'}
            className={navLinkClass}
            onClick={contactsScroll ? () => scrollAgain('home-contacts') : undefined}
          >
            {t('nav.contact')}
          </NavLink>
        </nav>

        <div className="flex items-center gap-3 md:gap-5">
          <LangToggle className="flex" />

          {/* Mobile toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? t('nav.close') : t('nav.menu')}
            aria-expanded={mobileOpen}
            className="touch-target flex flex-col items-center justify-center gap-[5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
          >
            <span
              className={`h-px w-6 bg-primary transition-transform duration-300 ${
                mobileOpen ? 'translate-y-[6px] rotate-45' : ''
              }`}
            />
            <span
              className={`h-px w-6 bg-primary transition-opacity duration-300 ${
                mobileOpen ? 'opacity-0' : ''
              }`}
            />
            <span
              className={`h-px w-6 bg-primary transition-transform duration-300 ${
                mobileOpen ? '-translate-y-[6px] -rotate-45' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {promo && <PromoBar />}

      {/* Mobile menu — opens below the nav row and the promo strip. */}
      <div
        className={`fixed inset-x-0 top-[calc(3.5rem+var(--promo-h))] z-40 overflow-y-auto bg-background transition-opacity duration-300 lg:hidden ${
          mobileOpen ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
        style={{ height: mobileOpen ? 'calc(100dvh - 3.5rem - var(--promo-h))' : 0 }}
      >
        <nav className="flex flex-col px-6 py-8" aria-label={t('nav.menu')}>
          <NavLink
            to="/"
            className="border-b border-primary/10 py-4 font-serif text-2xl font-light"
          >
            {t('nav.home')}
          </NavLink>

          {catalogScroll ? (
            <Link
              to={catalogTarget('mobile')}
              onClick={() => scrollAgain('home-catalog')}
              className="border-b border-primary/10 py-4 font-serif text-2xl font-light"
            >
              {t('nav.catalog')}
            </Link>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setCatOpen((v) => !v)}
                aria-expanded={catOpen}
                className="flex items-center justify-between border-b border-primary/10 py-4 text-left font-serif text-2xl font-light"
              >
                {t('nav.catalog')}
                <span
                  className={`text-base transition-transform duration-300 ${catOpen ? 'rotate-45' : ''}`}
                  aria-hidden="true"
                >
                  +
                </span>
              </button>
              <div
                aria-hidden={!catOpen}
                className={`grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${
                  catOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="flex flex-col border-b border-primary/10 py-2">
                    <Link
                      to="/catalogo"
                      className="py-2 text-sm uppercase tracking-[0.15em] text-accent-text"
                    >
                      {t('common.viewAll')}
                    </Link>
                    {categories.map((c) => (
                      <Link
                        key={c.slug}
                        to={`/${c.slug}`}
                        className="py-2 text-base text-primary/70"
                      >
                        {c.name[lang]}
                        {giftedSlugs.has(c.slug) && (
                          <span className="ml-2 inline-flex items-center gap-1 align-middle text-sm font-medium text-promo">
                            {t('nav.giftBadge')}
                            <IconGift className="h-4 w-4" />
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {reviewsOn && (
            <NavLink
              to="/opiniones"
              className="border-b border-primary/10 py-4 font-serif text-2xl font-light"
            >
              {t('nav.reviews')}
            </NavLink>
          )}

          <NavLink
            to={contactsScroll ? '/#home-contacts' : '/contacto'}
            onClick={contactsScroll ? () => scrollAgain('home-contacts') : undefined}
            className="border-b border-primary/10 py-4 font-serif text-2xl font-light"
          >
            {t('nav.contact')}
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
