import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import {
  trackGa4Event,
  trackPixel,
  setPixelUserData,
  buildUserData,
  getFbCookies,
  trackGoogleAdsLead,
  trackGa4Lead,
  buildGoogleUserData,
  setGoogleAdsUserData,
  pushDataLayer,
} from '../lib/track.js';
import { getAttribution } from '../lib/attribution.js';
import {
  DEFAULT_SHIPPING_COUNTRY,
  getCountryCallingPrefix,
  getPostalCodePlaceholder,
  getShippingCountryOptions,
  isValidPhone,
  isValidPostalCode,
  normalizePhone,
} from '../../server/order-data.js';
import { isShoppingBot } from '../../server/device.js';
import {
  hasFreeBulbs,
  productDiscount,
  productDisplayName,
  productFullName,
  productLabel,
} from '../data/catalog.js';
import { SITE } from '../data/site.js';
import { reservationMessage, whatsappChatUrl, whatsappNumber } from '../lib/whatsapp.js';
import { recordClick } from '../lib/siteStats.js';
import { useIsDesktop } from '../lib/useIsDesktop.js';
import { GiftLine, IconGift } from './Gift.jsx';
import IconWhatsApp from './IconWhatsApp.jsx';

export default function OrderModal({ product, gift, isOpen, onClose }) {
  const { lang, t } = useLanguage();
  const { settings } = useSettings();
  const { pathname } = useLocation();
  // WhatsApp first, the form one tap behind it. A chat asks nothing of the
  // visitor before they reach a person; the form stays for whoever has no
  // WhatsApp or would rather be called, and it is still the only path that
  // records a lead. No number in /admin, no WhatsApp: the form alone, as before.
  //
  // On a computer there is room for both, and a computer is where WhatsApp is
  // least likely to be at hand (wa.me opens WhatsApp Web, which wants a phone
  // to scan a code): the button stays on top, the form open under it.
  const waNumber = whatsappNumber(settings?.contact?.whatsapp);
  const desktop = useIsDesktop();
  const [formOpen, setFormOpen] = useState(false);
  const showForm = formOpen || !waNumber || desktop;
  // The phone's layout: WhatsApp or the form, one at a time.
  const oneAtATime = Boolean(waNumber) && !desktop;
  const idPrefix = useId();
  const fieldIds = {
    title: `${idPrefix}-title`,
    name: `${idPrefix}-name`,
    nameError: `${idPrefix}-name-error`,
    country: `${idPrefix}-country`,
    countryError: `${idPrefix}-country-error`,
    phone: `${idPrefix}-phone`,
    phoneError: `${idPrefix}-phone-error`,
    postalCode: `${idPrefix}-postal-code`,
    postalCodeError: `${idPrefix}-postal-code-error`,
    address: `${idPrefix}-address`,
    comment: `${idPrefix}-comment`,
  };
  const [name, setName] = useState('');
  const [country, setCountry] = useState(DEFAULT_SHIPPING_COUNTRY);
  const [phone, setPhone] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [address, setAddress] = useState('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState('');
  const dialogRef = useRef(null);
  const eventIdRef = useRef('');
  const submitInFlightRef = useRef(false);
  const leadTrackedRef = useRef(false);

  // onClose is a fresh arrow function on every render of the parent — keep it
  // in a ref so the focus-trap effect below only re-runs on isOpen flips, not
  // on every unrelated re-render while the modal is open.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // A11y: trap Tab/Shift+Tab inside the dialog while open, autofocus the
  // first field on open, and restore focus to the trigger on close.
  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const prevFocus = document.activeElement;
    const focusables = () =>
      dialog
        ? Array.from(
            dialog.querySelectorAll('button, input, select, textarea, [href], [tabindex]'),
          ).filter((el) => el.tabIndex !== -1 && !el.disabled)
        : [];

    // The WhatsApp button when there is one, else the form's first field.
    dialog?.querySelector('[data-autofocus], input[name="name"]')?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const f = focusables();
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (prevFocus instanceof HTMLElement) prevFocus.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Set while the dialog's own entry is being taken off, which also takes the
  // form's: the form must not pop a second time. React runs the cleanups in
  // the order the effects are declared, so this one always runs first.
  const dialogUnwoundRef = useRef(false);

  // Back closes the form instead of leaving the page. On a phone that is the
  // gesture people use to dismiss anything covering the screen, and here it
  // was carrying them off the product page mid-order — the most expensive
  // moment on the site to be sent somewhere unasked.
  //
  // Nothing stacks on top of this dialog, so unlike GiftModal it has no second
  // popstate listener to tell itself apart from; the marker only exists so the
  // entry can be recognised as ours. Dismissing by the X, the backdrop or
  // Escape pops it back off, or the next Back would be swallowed doing nothing
  // visible. Same shape as Lightbox, which has done this since it was written.
  useEffect(() => {
    if (!isOpen) return undefined;
    let closedByBack = false;
    dialogUnwoundRef.current = false;
    history.pushState({ orderModal: true }, '');
    const onPop = () => {
      // Back from the form lands on this dialog's own entry: that one steps
      // back to WhatsApp (the effect below), not out of the dialog.
      if (history.state?.orderModal) return;
      closedByBack = true;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      dialogUnwoundRef.current = true;
      // The form's entry may still be on top of ours; take both off at once —
      // two back() calls in a row are not reliably two steps.
      if (!closedByBack) {
        if (history.state?.orderForm) history.go(-2);
        else history.back();
      }
    };
  }, [isOpen]);

  // The form has an entry of its own over the dialog's, so Back from the form
  // returns to the WhatsApp button — the gesture someone who changed their
  // mind reaches for — and only the next Back closes the dialog. Leaving the
  // form by the link pops the entry; closing the whole dialog is the effect
  // above's to unwind, so it is left in place then.
  useEffect(() => {
    if (!isOpen || !formOpen || !oneAtATime) return undefined;
    let leftByBack = false;
    history.pushState({ orderModal: true, orderForm: true }, '');
    const onPop = () => {
      if (history.state?.orderForm) return;
      leftByBack = true;
      setFormOpen(false);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!leftByBack && !dialogUnwoundRef.current) history.back();
    };
  }, [isOpen, formOpen, oneAtATime]);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setCountry(DEFAULT_SHIPPING_COUNTRY);
      setPhone('');
      setPostalCode('');
      setAddress('');
      setComment('');
      setErrors({});
      setSending(false);
      setSent(false);
      setServerError('');
      setFormOpen(false);
      submitInFlightRef.current = false;
      leadTrackedRef.current = false;
      // Keep one id across network retries while this order dialog is open.
      // The server uses it as the durable idempotency key.
      eventIdRef.current =
        window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // Opening the form is the only signal between viewing a product and
      // actually sending a request. Leads are rare enough that Meta cannot
      // optimise on them alone, so give it this mid-funnel step too.
      trackPixel('InitiateCheckout', {
        content_type: 'product',
        content_ids: [product.id],
        content_name: productLabel(product),
        ...(productDiscount(product).price > 0
          ? { value: productDiscount(product).price, currency: 'EUR' }
          : null),
      });
      recordClick('reserve', product.id);
      // GTM Custom Event trigger — feeds the Pinterest Tag's AddToCart tag. See
      // pushDataLayer in track.js.
      pushDataLayer('add_to_cart', {
        product_id: product.id,
        product_name: productLabel(product),
        ...(productDiscount(product).price > 0
          ? { value: productDiscount(product).price, currency: 'EUR' }
          : null),
      });
    }
    // `product` is read only to describe the dialog that just opened; it cannot
    // change while the dialog is open, so re-running on it would only re-fire
    // the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Revealing the form puts the visitor in its first field, the way opening
  // the dialog used to; going back puts them on the WhatsApp button.
  const formWasOpenRef = useRef(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (formOpen) dialog?.querySelector('input[name="name"]')?.focus();
    else if (formWasOpenRef.current) dialog?.querySelector('[data-autofocus]')?.focus();
    formWasOpenRef.current = formOpen;
  }, [formOpen]);

  if (!isOpen) return null;

  const label = productLabel(product);
  const productName = productFullName(product);
  const productSize = String(product?.subtitle ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const { price } = productDiscount(product);

  // /admin can switch the typed-in message off: the chat then opens empty.
  const prefill = settings?.whatsappMessage?.prefill !== false;
  const waHref = waNumber
    ? whatsappChatUrl(
        waNumber,
        prefill &&
          reservationMessage({
            t,
            item: [productDisplayName(product, lang), productSize].filter(Boolean).join(' '),
            gift: gift?.shortName,
            bulbs: hasFreeBulbs(product),
            url: `${SITE}${pathname}`,
            withLink: settings?.whatsappMessage?.link !== false,
            withGifts: settings?.whatsappMessage?.gifts !== false,
            withBulbs: settings?.whatsappMessage?.bulbs !== false,
          }),
      )
    : null;

  // A tap is an intent to write, not a lead: nobody knows whether the message
  // was sent. So it goes to Meta as Contact and to GA4 as its own event, and
  // the Lead conversions stay with the form, where a request really arrived.
  const handleWhatsAppClick = () => {
    const value = price > 0 ? { value: price, currency: 'EUR' } : null;
    trackPixel('Contact', {
      content_type: 'product',
      content_ids: [product.id],
      content_name: label,
      ...value,
    });
    trackGa4Event('whatsapp_click', { item_id: product.id, item_name: label, ...value });
    recordClick('whatsapp', product.id);
  };

  const validate = () => {
    const e = {};
    if (!name.trim()) e.name = t('order.form.error.required');
    if (!country) e.country = t('order.form.error.required');
    if (!phone.trim()) e.phone = t('order.form.error.required');
    else if (!isValidPhone(phone, country)) e.phone = t('order.form.error.phone');
    if (!postalCode.trim()) e.postalCode = t('order.form.error.required');
    else if (!isValidPostalCode(postalCode)) e.postalCode = t('order.form.error.postalCode');
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitInFlightRef.current || leadTrackedRef.current) return;
    const errs = validate();
    if (Object.keys(errs).length) {
      recordClick('confirm', product.id, 'invalid');
      setErrors(errs);
      // Not `form[fieldName]` — "name" collides with HTMLFormElement's own
      // `name` IDL property and resolves to a string, not the input.
      e.currentTarget.querySelector(`[name="${Object.keys(errs)[0]}"]`)?.focus();
      return;
    }
    submitInFlightRef.current = true;
    setSending(true);
    setServerError('');
    try {
      const eventId = eventIdRef.current;
      const normalizedPhone = normalizePhone(phone, country);
      const { fbp, fbc } = getFbCookies();
      const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          country,
          postalCode,
          address: address.trim() || undefined,
          comment: comment.trim() || undefined,
          productId: product.id,
          // Which channel brought this visitor (captured on their landing page).
          attribution: getAttribution() ?? undefined,
          // Conversions API: shared event_id (dedup with the browser Lead) + match keys.
          eventId,
          fbp,
          fbc,
          eventSourceUrl: window.location.href,
          _gotcha: e.currentTarget.elements.namedItem('_gotcha')?.value ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'error');
      setSent(true);
      leadTrackedRef.current = true;
      // A test purchase by Google's robot is dropped by the stats endpoint too.
      recordClick('confirm', product.id, 'sent');
      // Робот Google Shopping видит обычный успех, но лидом для рекламы не
      // считается — сервер его заявку тоже отбросил (server/device.js).
      if (isShoppingBot(navigator.userAgent)) return;
      // Advanced matching: feed the (browser-hashed) name + phone before the
      // Lead so Meta can attribute the conversion to the ad click.
      setPixelUserData(buildUserData({ name, phone: normalizedPhone, country, postalCode }));
      trackPixel(
        'Lead',
        {
          content_type: 'product',
          content_ids: [product.id],
          content_name: label,
          // The product's price, not a lead's expected worth — Meta only needs a
          // consistent scale to tell a cheap enquiry from an expensive one.
          ...(price > 0 ? { value: price, currency: 'EUR' } : null),
        },
        { eventID: eventId },
      );
      // Enhanced conversions: the customer data has to be set before the
      // conversion fires, not after — gtag reads whatever is set at that moment.
      setGoogleAdsUserData(
        buildGoogleUserData({ name, phone: normalizedPhone, country, postalCode }),
      );
      // Google Ads "Lead" conversion, fired on the same successful submit. Its
      // value is fixed at 1 EUR by the conversion action itself, so the product
      // price goes to GA4 and Meta only.
      trackGoogleAdsLead();
      trackGa4Lead({ value: price });
      // GTM Custom Event trigger — feeds the Pinterest Tag's Lead tag. See
      // pushDataLayer in track.js.
      pushDataLayer('generate_lead', {
        product_id: product.id,
        product_name: label,
        ...(price > 0 ? { value: price, currency: 'EUR' } : null),
      });
    } catch {
      recordClick('confirm', product.id, 'error');
      setServerError(t('order.form.error.generic'));
    } finally {
      submitInFlightRef.current = false;
      setSending(false);
    }
  };

  return (
    // data-lenis-prevent: the site's smooth scroll (Lenis, on computers)
    // takes every wheel turn for the page, so without it the form stood still
    // while the product page moved behind it. On the backdrop too: the page
    // under a dialog has nothing to scroll for.
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={fieldIds.title}
      data-lenis-prevent
    >
      <div
        className="absolute inset-0 bg-primary/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain bg-background shadow-floating">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('nav.close')}
          className="touch-target absolute right-2 top-2 flex items-center justify-center text-xl text-primary/50 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          ×
        </button>

        {/* Tighter than the rest of the site's panels on purpose: this one is
            a long form, and on a phone every row of padding is a row the
            submit button falls below. */}
        <div className="px-8 py-7">
          {sent ? (
            <div className="py-4 text-center">
              <p id={fieldIds.title} className="font-serif text-2xl font-light text-primary">
                {t('order.success.title').replace('{name}', name.trim())}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-secondary">
                {t('order.success.body')}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="touch-target mt-6 inline-flex items-center px-2 text-xs uppercase tracking-[0.2em] text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {t('nav.close')}
              </button>
            </div>
          ) : (
            <>
              <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.25em] text-accent-text">
                {t('order.modal.eyebrow')}
              </p>
              {/* Sized and laid out to keep the submit button on screen. The
                  dimensions run inline after the name, as they do on the product
                  page, instead of claiming a line of their own; and a long name
                  is set smaller rather than wrapping to three lines at full
                  size. Both cost nothing to read and together buy back most of
                  a phone screen's worth of height. */}
              <h2 id={fieldIds.title} className="text-center font-serif text-primary">
                <span
                  className={`font-semibold ${productName.length > 34 ? 'text-base' : 'text-xl'}`}
                >
                  {productName}
                </span>
                {productSize && (
                  <>
                    {/* A real space, not just the margin: this heading is the
                        dialog's accessible name, and without it a screen reader
                        reads "Lateral100 × 40 × 160 cm" as one word. */}{' '}
                    <span className="whitespace-nowrap text-sm font-normal text-primary/60">
                      {productSize}
                    </span>
                  </>
                )}
              </h2>

              {/* Repeated here on purpose: this is the moment the visitor
                  commits, and the offer they are committing to has to be on the
                  same screen as the button that sends the request. */}
              <div className="mt-2 space-y-1">
                <GiftLine gift={gift} compact className="justify-center text-center" />
                {hasFreeBulbs(product) && (
                  <p className="flex items-start justify-center gap-2 text-center text-xs text-promo">
                    <IconGift className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{t('order.modal.bulbs')}</span>
                  </p>
                )}
                <p className="text-center text-xs font-bold text-promo">{t('order.modal.promo')}</p>
              </div>

              {waNumber && (desktop || !showForm) && (
                <div className="mt-6">
                  {desktop && (
                    <p className="mb-3 text-center font-serif text-xl text-primary">
                      {t('order.whatsapp.title')}
                    </p>
                  )}
                  {/* A new tab on a computer, where wa.me opens WhatsApp Web
                      and the product page should still be there after; on a
                      phone the link hands over to the app either way.
                      Sentence case and a size up from the site's small
                      uppercase labels: it is the dialog's main action, and
                      it has to read as one. */}
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-autofocus
                    onClick={handleWhatsAppClick}
                    className="touch-target flex w-full items-center justify-center gap-2.5 bg-whatsapp px-4 py-3 text-base font-bold text-whatsapp-ink transition-colors hover:bg-whatsapp-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  >
                    <IconWhatsApp className="h-6 w-6 shrink-0" />
                    {t('order.whatsapp.button')}
                  </a>
                  {/* "The message is ready, just send it" — only true with one. */}
                  {prefill && (
                    <p className="mt-2.5 text-center text-xs leading-relaxed text-primary/60">
                      {t('order.whatsapp.hint')}{' '}
                      {/* Its own line everywhere: on a phone the pair wrapped mid-sentence,
                        and on a computer it left "enviarlo." alone on the second line. */}
                      <span className="block">{t('order.whatsapp.hint2')}</span>
                    </p>
                  )}

                  <div
                    className={`${desktop ? 'mt-5' : 'my-4'} flex items-center gap-3 text-xs text-primary/50`}
                    aria-hidden={!desktop}
                  >
                    <span className="h-px flex-1 bg-primary/15" />
                    {desktop ? t('order.whatsapp.orForm') : t('order.whatsapp.or')}
                    <span className="h-px flex-1 bg-primary/15" />
                  </div>

                  {!desktop && (
                    <button
                      type="button"
                      onClick={() => setFormOpen(true)}
                      className="touch-target mx-auto flex items-center px-2 text-xs uppercase tracking-[0.15em] text-accent-text underline underline-offset-[3px] transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {t('order.whatsapp.form')}
                    </button>
                  )}
                </div>
              )}

              {/* The way back for someone who opened the form and changed
                  their mind. At the top, not under the submit button: on a
                  phone that is a full screen of fields away. What they typed
                  is kept. */}
              {showForm && oneAtATime && (
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="touch-target mx-auto mt-3 flex items-center gap-1.5 px-2 text-xs font-bold uppercase tracking-[0.15em] text-whatsapp-dark transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span aria-hidden="true">←</span>
                  <IconWhatsApp className="h-3.5 w-3.5 shrink-0" />
                  <span className="underline underline-offset-[3px]">
                    {t('order.whatsapp.button')}
                  </span>
                </button>
              )}

              {showForm && (
                <form
                  onSubmit={handleSubmit}
                  className={`${oneAtATime ? 'mt-2' : desktop && waNumber ? 'mt-4' : 'mt-5'} space-y-3`}
                  noValidate
                >
                  <div>
                    <label
                      htmlFor={fieldIds.name}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {t('order.form.name')} *
                    </label>
                    <input
                      id={fieldIds.name}
                      type="text"
                      name="name"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setErrors((p) => ({ ...p, name: '' }));
                      }}
                      placeholder={t('order.form.name.placeholder')}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? fieldIds.nameError : undefined}
                      className="w-full border border-primary/20 bg-transparent px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    />
                    {errors.name && (
                      <p id={fieldIds.nameError} role="alert" className="mt-1 text-xs text-danger">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={fieldIds.country}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {t('order.form.country')} *
                    </label>
                    <select
                      id={fieldIds.country}
                      name="country"
                      autoComplete="country"
                      required
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        setErrors((p) => ({ ...p, country: '', phone: '' }));
                      }}
                      aria-invalid={Boolean(errors.country)}
                      aria-describedby={errors.country ? fieldIds.countryError : undefined}
                      className="w-full border border-primary/20 bg-background px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {getShippingCountryOptions(lang).map(({ code, name: countryName }) => (
                        <option key={code} value={code}>
                          {countryName}
                        </option>
                      ))}
                    </select>
                    {errors.country && (
                      <p
                        id={fieldIds.countryError}
                        role="alert"
                        className="mt-1 text-xs text-danger"
                      >
                        {errors.country}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={fieldIds.phone}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {/* Named for WhatsApp so people leave the number they use
                        there. The gaps around the icon are margins, not spaces,
                        or the accessible name would read "( WhatsApp)". The mark
                        is a solid shape, so a stroke is what makes it bold. */}
                      {t('order.form.phone')} (
                      <span className="font-bold">
                        <IconWhatsApp className="ml-0.5 mr-1 inline-block h-3.5 w-3.5 stroke-current stroke-1 align-[-0.2em]" />
                        WhatsApp
                      </span>
                      ) *
                    </label>
                    <input
                      id={fieldIds.phone}
                      type="tel"
                      name="phone"
                      autoComplete="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setErrors((p) => ({ ...p, phone: '' }));
                      }}
                      placeholder={`${getCountryCallingPrefix(country)} …`}
                      aria-invalid={Boolean(errors.phone)}
                      aria-describedby={errors.phone ? fieldIds.phoneError : undefined}
                      className="w-full border border-primary/20 bg-transparent px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    />
                    {errors.phone && (
                      <p id={fieldIds.phoneError} role="alert" className="mt-1 text-xs text-danger">
                        {errors.phone}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={fieldIds.postalCode}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {t('order.form.postalCode')} *
                    </label>
                    <input
                      id={fieldIds.postalCode}
                      type="text"
                      name="postalCode"
                      autoComplete="postal-code"
                      value={postalCode}
                      onChange={(e) => {
                        setPostalCode(e.target.value);
                        setErrors((p) => ({ ...p, postalCode: '' }));
                      }}
                      placeholder={getPostalCodePlaceholder(country)}
                      aria-invalid={Boolean(errors.postalCode)}
                      aria-describedby={errors.postalCode ? fieldIds.postalCodeError : undefined}
                      className="w-full border border-primary/20 bg-transparent px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    />
                    {errors.postalCode && (
                      <p
                        id={fieldIds.postalCodeError}
                        role="alert"
                        className="mt-1 text-xs text-danger"
                      >
                        {errors.postalCode}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor={fieldIds.address}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {t('order.form.address')}
                    </label>
                    <input
                      id={fieldIds.address}
                      type="text"
                      name="address"
                      autoComplete="street-address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t('order.form.address.placeholder')}
                      className="w-full border border-primary/20 bg-transparent px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={fieldIds.comment}
                      className="mb-1 block text-xs uppercase tracking-[0.2em] text-primary/70"
                    >
                      {t('order.form.comment')}
                    </label>
                    <textarea
                      id={fieldIds.comment}
                      name="comment"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={2}
                      placeholder={t('order.form.comment.placeholder')}
                      className="w-full resize-none border border-primary/20 bg-transparent px-3 py-2.5 text-sm text-primary outline-none transition-colors focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                    />
                  </div>

                  {serverError && (
                    <p role="alert" aria-live="assertive" className="text-xs text-danger">
                      {serverError}
                    </p>
                  )}

                  <input
                    type="text"
                    name="_gotcha"
                    className="hidden"
                    tabIndex={-1}
                    aria-hidden="true"
                  />

                  <button
                    type="submit"
                    disabled={sending}
                    aria-busy={sending}
                    className="touch-target w-full bg-primary px-4 text-xs uppercase tracking-[0.25em] text-background transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    {sending ? t('order.form.sending') : t('order.form.submit')}
                  </button>
                  <p className="text-center text-xs leading-relaxed text-primary/60">
                    {t('order.form.privacyNotice')}
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
