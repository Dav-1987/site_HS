// The site's reports for /admin «Статистика» (see stats.js):
//   POST /api/stats/visit — a visit begins, on its first page
//   POST /api/stats/page  — a further page of that visit
//   POST /api/stats/time  — how long the tab has been on screen, as it leaves it
//   POST /api/stats/click — «¡RESERVE AHORA!», WhatsApp or «Confirmar pedido»
// All answer 204 whatever happens to the row: the page never waits on them
// and has nothing to show for them.

import { readOrSeedCatalog } from './store.js';
import { resolveOrderProduct } from './order.js';
import { isShoppingBot } from './device.js';
import {
  parseClick,
  parsePage,
  parseTime,
  parseVisit,
  saveClick,
  savePage,
  saveTime,
  saveVisit,
} from './stats.js';
import { countryOf } from './geo.js';

// Crawlers that run scripts open pages and may press buttons; so might a
// headless check. Google's shopping robot really does place test orders
// (storebot-test-orders).
const ROBOT = /bot\b|crawler|spider|headless|lighthouse|pagespeed/i;

export function isRobot(userAgent) {
  return (
    typeof userAgent !== 'string' || !userAgent || isShoppingBot(userAgent) || ROBOT.test(userAgent)
  );
}

const DEFAULT_DEPENDENCIES = {
  readOrSeedCatalog,
  resolveOrderProduct,
  saveClick,
  saveVisit,
  savePage,
  saveTime,
  countryOf,
};

/** The shared shape: validate, drop robots, write, never fail the page. */
function reportHandler(parse, write, label) {
  return async function handle(req, res) {
    const { error, ...parsed } = parse(req.body);
    if (error) return res.status(400).json({ error });
    if (isRobot(req.get('user-agent'))) return res.status(204).end();
    try {
      await write(Object.values(parsed)[0], req);
    } catch (err) {
      console.error(`[stats] ${label} not saved:`, err.message);
    }
    res.status(204).end();
  };
}

export function createStatsHandlers(overrides = {}) {
  const deps = { ...DEFAULT_DEPENDENCIES, ...overrides };
  return {
    handleClick: reportHandler(
      parseClick,
      async (click, req) => {
        // The catalog names the piece, so a forged request cannot write any
        // product it likes into /admin; one it does not know is not counted.
        const product = deps.resolveOrderProduct(await deps.readOrSeedCatalog(), click.productId);
        if (!product) return;
        await deps.saveClick({
          ...click,
          productName: product.productName,
          country: deps.countryOf(req.ip),
        });
      },
      'click',
    ),
    handleVisit: reportHandler(
      parseVisit,
      (visit, req) => deps.saveVisit({ ...visit, country: deps.countryOf(req.ip) }),
      'visit',
    ),
    handlePage: reportHandler(parsePage, (page) => deps.savePage(page), 'page'),
    handleTime: reportHandler(parseTime, (time) => deps.saveTime(time), 'time'),
  };
}

export const { handleClick, handleVisit, handlePage, handleTime } = createStatsHandlers();
