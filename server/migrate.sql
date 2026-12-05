-- Makeup Muebles — полная схема БД для VPS
-- Запускать: psql -U hs_user -d hs_muebles -f migrate.sql

-- Категории
CREATE TABLE IF NOT EXISTS categories (
  slug            TEXT PRIMARY KEY,
  name_es         TEXT NOT NULL,
  name_en         TEXT NOT NULL,
  tagline_es      TEXT NOT NULL DEFAULT '',
  tagline_en      TEXT NOT NULL DEFAULT '',
  description_es  TEXT NOT NULL DEFAULT '',
  description_en  TEXT NOT NULL DEFAULT '',
  image           TEXT NOT NULL DEFAULT '',
  image_mobile    TEXT NOT NULL DEFAULT '',
  video           TEXT NOT NULL DEFAULT '',
  position        INTEGER NOT NULL DEFAULT 0
);

-- Товары
CREATE TABLE IF NOT EXISTS products (
  id             TEXT PRIMARY KEY,
  category_slug  TEXT NOT NULL REFERENCES categories(slug) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  name_en        TEXT NOT NULL DEFAULT '',
  price          INTEGER NOT NULL DEFAULT 0,
  old_price      INTEGER NOT NULL DEFAULT 0,
  image          TEXT NOT NULL DEFAULT '',
  image_mobile   TEXT NOT NULL DEFAULT '',
  images         JSONB NOT NULL DEFAULT '[]'::jsonb,
  video          TEXT NOT NULL DEFAULT '',
  description_es TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  related        JSONB NOT NULL DEFAULT '[]'::jsonb,
  material_es    TEXT NOT NULL DEFAULT '',
  material_en    TEXT NOT NULL DEFAULT '',
  size           TEXT NOT NULL DEFAULT '',
  reference      TEXT NOT NULL DEFAULT '',
  subtitle       TEXT NOT NULL DEFAULT '',
  position       INTEGER NOT NULL DEFAULT 0
);

-- Idempotent for existing installs: CREATE TABLE IF NOT EXISTS above won't add
-- columns to a table that already exists, so add them explicitly here too.
ALTER TABLE products ADD COLUMN IF NOT EXISTS reference TEXT NOT NULL DEFAULT '';
-- English product name. Separate from `name` (which stays Spanish) rather than
-- a name_es/name_en pair like categories have: the feeds, the order mail and
-- analytics all report the Spanish name and have no language to pass, so an
-- empty value here has to keep meaning "use the Spanish one".
ALTER TABLE products ADD COLUMN IF NOT EXISTS name_en TEXT NOT NULL DEFAULT '';
-- Size of the mirror a dressing table comes with, apart from `size`, which
-- measures the piece assembled (an 80cm table under an 80cm mirror is 160cm
-- there). Was written into the descriptions; kept as a field so rewriting a
-- description does not take it away. See productMirrorSize.
ALTER TABLE products ADD COLUMN IF NOT EXISTS mirror_size TEXT NOT NULL DEFAULT '';
-- Same again for the shelves a dressing table comes with: one product (L-11)
-- had them written into its description, and the audit that found it found
-- nothing else measured separately.
ALTER TABLE products ADD COLUMN IF NOT EXISTS shelves_size TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS subtitle TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS video_first BOOLEAN NOT NULL DEFAULT false;
-- Unified ordered media list (photos + videos): [{ "type": "image"|"video", "src": "..." }]
ALTER TABLE products ADD COLUMN IF NOT EXISTS media JSONB NOT NULL DEFAULT '[]'::jsonb;
-- Variant of the 3-icon "order perks" strip under the order button: names the
-- third perk ('bulbs' | 'led' | 'quality'); the first two are the same for every
-- product. See PERK_VARIANTS in src/data/catalog.js.
ALTER TABLE products ADD COLUMN IF NOT EXISTS perks TEXT NOT NULL DEFAULT 'bulbs';
-- Default switched to 'quality' after the column already existed. Kept as a
-- separate statement so installs created with the old default converge too;
-- it only affects future inserts and rewrites no existing row.
ALTER TABLE products ALTER COLUMN perks SET DEFAULT 'quality';
-- Real per-row last-modified time, for accurate sitemap <lastmod> (see store.js
-- writeCatalog: only bumped when the row's content actually changed, since the
-- editor always re-saves the whole catalog via DELETE+INSERT).
ALTER TABLE categories ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_products_category ON products (category_slug);

-- История версий каталога
CREATE TABLE IF NOT EXISTS catalog_versions (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data       JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_versions_created ON catalog_versions (created_at DESC);

-- Настройки сайта (hero image, featured products, etc.)
CREATE TABLE IF NOT EXISTS site_settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

-- Файлы из uploads/, на которые больше никто не ссылается. Удаление в две
-- ступени: сюда файл попадает при сохранении каталога/настроек, где он исчез,
-- либо часовым проходом, который находит загрузки, вообще не дошедшие ни до
-- одного сохранения (server/uploads-cleanup.js). Физически файл стирается
-- только после delete_after — сутки на случай, если правку откатят или файл
-- вернут в каталог.
CREATE TABLE IF NOT EXISTS pending_deletions (
  filename     TEXT PRIMARY KEY,
  delete_after TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '1 day',
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Заявки из корзины (POST /api/order). Telegram/email — лучшая попытка
-- уведомления, эта таблица — единственная надёжная история заявок.
CREATE TABLE IF NOT EXISTS orders (
  id             BIGSERIAL PRIMARY KEY,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  comment        TEXT NOT NULL DEFAULT '',
  product_id     TEXT NOT NULL DEFAULT '',
  product_name   TEXT NOT NULL DEFAULT '',
  telegram_sent  BOOLEAN NOT NULL DEFAULT false,
  email_sent     BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);

-- Actual (non-struck-through) price at the moment of the order request.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS price INTEGER;

ALTER TABLE orders ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';

-- Required on the form since 2026-08; legacy rows keep the empty default.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '';

-- Delivery country for international orders. Deliberately nullable and has no
-- default: legacy rows must remain unknown rather than being rewritten as ES.
-- POST /api/order enforces ES/FR/PT for every new customer order.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS country VARCHAR(2);

-- Where the visitor came from (click ids, utm parameters, referrer), captured
-- on the landing page. Stored raw so the human-readable label stays derived
-- (server/attribution.js) and can be improved for past orders too.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS attribution JSONB;

-- Заголовок User-Agent браузера, из которого пришла заявка. Хранится сырым, как
-- и attribution: строку «Dispositivo» выводит server/device.js. Старые заявки
-- остаются с NULL — у них строки устройства просто нет.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_agent TEXT;

-- Stable browser-generated request id. The partial unique index keeps legacy
-- rows (which have NULL here) valid while making every new order idempotent.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS event_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_event_id
  ON orders (event_id) WHERE event_id IS NOT NULL;

-- Where the order is in the call-back workflow (ORDER_STATUSES in
-- server/order-data.js): new → called → confirmed → delivered, or refused.
-- The API validates the value, not a CHECK, so the list has a single home.
-- Rows that predate the column stay NULL ("no status"): their outcome was never
-- recorded, and stamping them 'new' would bury today's orders under months-old
-- ones. Adding the column without a default is what leaves them NULL; the
-- default set afterwards applies to new orders only. Both lines are safe to
-- re-run.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS status TEXT;
ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'new';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMPTZ;

-- The owner's own note on the order: how the call went, the delivery date.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT '';

-- ─── Visibility ──────────────────────────────────────────────────────────────
-- Three states, admin-editable (see VISIBILITY in src/data/catalog.js):
--   'public'   — listed everywhere (default)
--   'unlisted' — no links to it anywhere on the site, but the page still works
--                and stays in the sitemap/index
--   'off'      — page 404s, dropped from the sitemap and the prerender
-- A category set to 'off' cascades to its products' pages.
--
-- The backfill sits inside the "column did not exist" branch so it runs exactly
-- once: "Otros Modelos" used to be hidden by a hardcoded slug list in
-- src/data/catalog.js, and this is the migration of that state into data. An
-- unconditional UPDATE here would silently re-hide it after every deploy.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name = 'categories' AND column_name = 'visibility') THEN
    ALTER TABLE categories ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public';
    UPDATE categories SET visibility = 'unlisted' WHERE slug = 'otros-modelos';
  END IF;
END $$;

ALTER TABLE products ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'public';

-- Explicit selection for the homepage product catalog. Independent of the
-- category visibility so a selected product stays reachable when its category
-- is off; an individual product set to off is still excluded.
ALTER TABLE products ADD COLUMN IF NOT EXISTS on_home_catalog BOOLEAN NOT NULL DEFAULT false;

-- Per-product switch for the "-N%" sale badge in the corner of the photo
-- (see showsDiscountBadge in src/data/catalog.js). Positive and on by default:
-- the badge has always been shown whenever a higher old price is set, and this
-- only adds a way to keep the struck-through old price while leaving the photo
-- itself clean. NULL/absent reads as true everywhere.
ALTER TABLE products ADD COLUMN IF NOT EXISTS show_discount_badge BOOLEAN NOT NULL DEFAULT true;

-- Whether the product can be ordered right now. Deliberately NOT a visibility
-- state: an out-of-stock product keeps its place in every listing, its page and
-- the sitemap — only the corner badge, the order button and the Offer's
-- availability change. On by default, so every existing row (and any row
-- written before the column) stays orderable.
ALTER TABLE products ADD COLUMN IF NOT EXISTS in_stock BOOLEAN NOT NULL DEFAULT true;

-- Gift with purchase: what comes free with the piece. Written once on a
-- category — the rule every product in it inherits — and optionally overridden
-- on a single product, which may also opt out of the rule entirely. Shape (see
-- productGift in src/data/catalog.js and normalizeGift in store.js):
--   { mode?: 'inherit'|'own'|'off',   -- products only; categories carry the rule
--     source: 'catalog'|'custom',
--     productId?: string,             -- source 'catalog': the gift's own product
--     name?: { es, en }, size?,       -- source 'custom': typed by hand
--     image?, images?: string[],      -- source 'custom': cover, then the rest
--     price?: number,                 -- source 'custom': taken from the product otherwise
--     showPrice?: false }             -- absent means the value is shown
--
-- Adding to the shape needs no migration — that is the point of the column —
-- but normalizeGift in store.js is a whitelist, so a field missing from it is
-- dropped on save without a word. giftEqual has to learn it too, or the admin
-- saves the change and the history panel reports nothing happened.
--
-- One jsonb column rather than seven scalar ones because the two sources share
-- almost no fields, and because the whole object is written and read as a unit.
-- Empty '{}' means no offer, which is what every existing row gets — nothing on
-- the site changes until a rule is set in /admin.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS gift JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE products   ADD COLUMN IF NOT EXISTS gift JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Per-product switch for the "+ bulbs de regalo" chip that shares the photo's
-- corner with the discount (see showsBulbsBadge in src/data/catalog.js).
-- Nullable on purpose, unlike show_discount_badge above: three states, not two.
-- NULL means nobody has decided here, and the chip follows the claim the
-- product already makes elsewhere — its perk variant, where 'bulbs' is exactly
-- "Bombillas LED de regalo". A row saved with true/false overrides that.
ALTER TABLE products ADD COLUMN IF NOT EXISTS show_bulbs_badge BOOLEAN;

-- ─── Guías ───────────────────────────────────────────────────────────────────
-- The articles of the guides section (/guias), edited one at a time in /admin
-- «Статьи» — so a row each, not one document like site_settings: two articles
-- saved from two tabs never collide, and updated_at is each article's own (it
-- becomes the article's <lastmod> in the sitemap, which IndexNow reads).
--   visibility   'public' — on the site; 'off' — a draft (src/data/guides.js)
--   data         topic, cover, the block of models, both languages. Its shape is
--                sanitizeGuide in src/data/guides.js — a whitelist, so a new
--                field needs no migration but does need adding there.
--   published_at the first publication. From then on the slug is fixed: search
--                results and AI answers may already link to it.
CREATE TABLE IF NOT EXISTS guides (
  id           BIGSERIAL PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  visibility   TEXT NOT NULL DEFAULT 'off',
  position     INTEGER NOT NULL DEFAULT 0,
  data         JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Articles that came with a release (src/data/guides.seed.json), remembered by
-- slug so each reaches /admin exactly once: one the owner deleted there is not
-- brought back by the next restart.
CREATE TABLE IF NOT EXISTS guides_seeded (
  slug      TEXT PRIMARY KEY,
  seeded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Статистика ─────────────────────────────────────────────────────────────
-- /admin «Статистика» (server/stats.js). No table keeps an IP address or
-- anything that names a person: the country is looked up from the IP when the
-- row is written (server/geo.js) and only its two letters are kept.
--
-- site_visits: one browser tab on the site. visit_key is a random id the tab
-- makes and keeps in sessionStorage until it closes, so the pages and presses
-- after the first are added to this row's visit. path is the page it began
-- on; source the host it came from ('' when none).
CREATE TABLE IF NOT EXISTS site_visits (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  visit_key  TEXT NOT NULL UNIQUE,
  path       TEXT NOT NULL,
  source     TEXT NOT NULL DEFAULT '',
  country    VARCHAR(2)
);
CREATE INDEX IF NOT EXISTS idx_site_visits_created ON site_visits (created_at DESC);

-- The visit's campaign markers — utm_*, the ad click id's name and value, the
-- referrer — in the shape of orders.attribution (server/attribution.js keeps
-- the whitelist). NULL for a visit whose link carried none.
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS attribution JSONB;

-- visitor_key is a random id the browser keeps in localStorage, the same for
-- all its visits: it numbers them. active_seconds is how long the tab was on
-- screen, as it last reported. Both NULL for visits made before them.
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS visitor_key TEXT;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS active_seconds INTEGER;
CREATE INDEX IF NOT EXISTS idx_site_visits_visitor ON site_visits (visitor_key, created_at);

-- visit_pages: every page of a visit, the first included, in order.
CREATE TABLE IF NOT EXISTS visit_pages (
  id         BIGSERIAL PRIMARY KEY,
  visit_id   BIGINT NOT NULL REFERENCES site_visits (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  path       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_visit_pages_visit ON visit_pages (visit_id, created_at);

-- click_events: one press of «¡RESERVE AHORA!» (kind 'reserve' — the order
-- dialog opening), the WhatsApp button ('whatsapp') or «Confirmar pedido»
-- ('confirm'). A confirm says how it ended: 'invalid' (fields missing or
-- wrong), 'sent' or 'error'; the other two leave outcome NULL. product_name is
-- the name at the time of the press, so a piece renamed or deleted later
-- still reads as it did. visit_key ties the press to its visit, when known.
CREATE TABLE IF NOT EXISTS click_events (
  id           BIGSERIAL PRIMARY KEY,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind         TEXT NOT NULL,
  product_id   TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  country      VARCHAR(2),
  outcome      TEXT,
  visit_key    TEXT
);
CREATE INDEX IF NOT EXISTS idx_click_events_created ON click_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_click_events_visit ON click_events (visit_key);
