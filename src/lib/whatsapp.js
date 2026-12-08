// The reservation dialog's way into WhatsApp: a chat with the shop's number,
// the message already typed. The visitor still presses send — a link cannot.

/**
 * The shop's number, as digits with the country code, read from whatever
 * WhatsApp link /admin holds: the catalog link it ships with
 * (`wa.me/c/34614848301`), a plain chat link (`wa.me/34614848301`) or the long
 * form (`api.whatsapp.com/send?phone=34614848301`). Null when none of those
 * carries a number — the dialog then shows the form alone, as it always did.
 */
export function whatsappNumber(link) {
  let url;
  try {
    url = new URL(String(link ?? '').trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  let raw = '';
  if (host === 'wa.me') raw = url.pathname.replace(/^\/(?:c\/)?/, '').split('/')[0];
  else if (host === 'api.whatsapp.com' || host === 'whatsapp.com')
    raw = url.searchParams.get('phone') ?? '';
  const digits = raw.replace(/[\s+()-]/g, '');
  // E.164: at most 15 digits; under 8 is no international number at all.
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

/** A chat with `number`, `text` typed into it — or an empty chat without one. */
export function whatsappChatUrl(number, text) {
  if (!text) return `https://wa.me/${number}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/**
 * What the visitor sends: the piece in the short words the catalog titles it
 * with, what comes free with it, and its page.
 *
 *   ¡Hola! Quiero hacer una reserva: Tocador 130 × 40 × 160 cm
 *   (con Estantería y bombillas LED de regalo)
 *   https://makeup-muebles.com/tocadores/Tocador-L-22
 *
 * "Tocador and a size" alone names five pieces; the link is what names one,
 * and WhatsApp shows its photo, so it is not optional. The gifts are the same
 * two the dialog itself lists, so the message promises nothing the page did
 * not. A colon, not "el …": the piece's gender changes with its type.
 *
 * The line with the link is a text of its own (`{url}` is the page). /admin can
 * switch off the link (`withLink`), the bracket with the gifts (`withGifts`)
 * and the bulbs inside it (`withBulbs`). `t` is the language's translate
 * function; `item` the piece's short name and size; `gift` the short name of
 * the gift or empty.
 */
export function reservationMessage({
  t,
  item,
  gift,
  bulbs,
  url,
  withLink = true,
  withGifts = true,
  withBulbs = true,
}) {
  const free = withGifts
    ? [gift, bulbs && withBulbs ? t('order.whatsapp.bulbs') : ''].filter(Boolean)
    : [];
  const gifts = free.length
    ? ` ${t('order.whatsapp.gifts').replace('{list}', free.join(` ${t('order.whatsapp.and')} `))}`
    : '';
  const text = `${t('order.whatsapp.message').replace('{item}', item)}${gifts}`;
  if (!withLink) return text;
  return `${text}\n${t('order.whatsapp.link').replaceAll('{url}', url)}`;
}
