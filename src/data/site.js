// ============================================================
// Name and address of the shop, in one place. Shared by the site, the API and
// the build scripts, so it imports nothing.
//
// ⚠️ The API reads this file on the VPS (scripts/deploy-server.mjs ships it).
// ============================================================

export const SITE_NAME = 'Mirage Muebles';

/** The public host: no scheme, no www. */
export const SITE_HOST = 'hsmuebles.es';

/** The canonical origin, without a trailing slash. */
export const SITE = `https://${SITE_HOST}`;

/**
 * Every domain that belongs to the shop, the current one and the other side of
 * the move to makeup-muebles.com. server/visit.js treats all of them as «our
 * own pages»: nginx keeps 14 days of log, so visits straddle the switch.
 */
export const OWN_DOMAINS = ['hsmuebles.es', 'makeup-muebles.com'];
