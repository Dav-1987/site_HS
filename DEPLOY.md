# DEPLOY.md — Деплой на VPS сервер

> **ВАЖНО:** Этот проект деплоится на собственный VPS, **НЕ на Netlify**.
> Netlify больше не используется для публикации сайта.

---

## Сервер

| Параметр | Значение |
|---|---|
| IP | `185.202.172.59` |
| Пользователь | `root` |
| SSH ключ | `~/.ssh/id_ed25519` (уже настроен) |
| Домен | `https://makeup-muebles.com` (и `www.makeup-muebles.com`); прежний `hsmuebles.es` переадресует |
| Сайт (по IP) | `http://185.202.172.59` |
| Папка проекта | `/var/www/hs-muebles/` |

### Домен и HTTPS

| Параметр | Значение |
|---|---|
| Домен | `makeup-muebles.com`, `www.makeup-muebles.com`; прежние `hsmuebles.es`, `www.hsmuebles.es` |
| DNS | **Cloudflare** (NS `tate`/`eleanor.ns.cloudflare.com`), A-записи `@` и `www` → `185.202.172.59`, **серое облако (DNS only)** |
| SSL | Let's Encrypt через **certbot --nginx**, авто-продление `certbot.timer` (systemd) |
| Редирект | `http → https` (301), оба домена с www и без |

> ⚠️ A-запись держать **серой (DNS only)**, не оранжевой — иначе Cloudflare режет тело запроса на 100 МБ и ломает загрузку видео (до 200 МБ).

```bash
# Перевыпустить/добавить домен к сертификату
ssh root@185.202.172.59 "certbot --nginx -d makeup-muebles.com -d www.makeup-muebles.com --redirect"
# Проверить продление
ssh root@185.202.172.59 "certbot renew --dry-run"
```

**Канонический хост:** публичным является только `https://makeup-muebles.com`.
Nginx должен одним `301` перенаправлять `http` и `www` нового домена и все
варианты прежнего (`hsmuebles.es`, с www и без, http и https) на тот же путь и
query на `https://makeup-muebles.com`. IP-адрес не должен отдавать копию сайта.

**Прежний домен.** Переадресуются только страницы. `/api/`, `/feed/`,
`/uploads/` и `/assets/` на нём продолжают отвечать: 301 превратил бы
POST `/api/order` с открытых вкладок в GET, а фиды и фото читают Meta, Google и
Pinterest. Его сертификат должен продлеваться, редиректы — минимум 180 дней.

### Подключение к серверу
```bash
ssh root@185.202.172.59
```

---

## Структура на сервере

```
/var/www/hs-muebles/
├── dist/          ← собранный фронтенд (React SPA)
├── server/        ← Express API (Node.js)
│   ├── index.js
│   ├── auth.js
│   ├── db.js
│   ├── store.js
│   ├── settings.js
│   └── node_modules/
├── uploads/       ← загруженные картинки и видео
├── src/data/      ← JSON файлы для seed каталога
├── .env           ← секреты (DB, пароли)
└── ecosystem.config.cjs  ← PM2 конфиг
```

---

## Стек на сервере

| Сервис | Описание |
|---|---|
| **PM2** (`hs-api`) | держит Node.js/Express живым, автозапуск |
| **Nginx** (host, не Docker) | порты 80/443, конфиг `/etc/nginx/sites-available/hs-muebles`; отдаёт статику `dist/` и `uploads/`, проксирует `/api/` на Express :4000 |

> **Маршрутизация HTML:** nginx отдаёт prerender-файлы сам (`try_files $uri $uri/index.html @spa`),
> и только если файла нет — уходит в `location @spa` → Express :4000. Именно оттуда работают
> 301-редиректы на переехавшие товары (`server/redirects.js`) и 404-статус для несуществующих
> страниц (`server/index.js`, catch-all). Если вернуть `=404` вместо `@spa`, Express перестанет
> видеть HTML-запросы и редиректы молча умрут. Бэкапы конфига: `/root/hs-muebles.nginx.bak-*`.
| **certbot** | Let's Encrypt SSL для `makeup-muebles.com` и `hsmuebles.es`, авто-продление `certbot.timer` |
| **PostgreSQL 16** | БД `hs_muebles`, пользователь `hs_user` |
| **Express** | порт `4000`, отдаёт API; статику отдаёт nginx напрямую |
| **ffmpeg** | нормализация загруженных видео (`server/video.js`); ставится `apt-get install --no-install-recommends ffmpeg` |

---

## Полный деплой (фронтенд + бэкенд)

Когда изменился и фронтенд (src/) и бэкенд (server/):

```bash
# 1. Проверить, собрать SEO-снимки и атомарно развернуть фронтенд
npm run deploy:seo

# 2. Скопировать изменённые файлы сервера
scp server/index.js server/redirects.js server/store.js server/settings.js server/auth.js server/order.js server/notify.js server/feed.js server/uploads-cleanup.js root@185.202.172.59:/var/www/hs-muebles/server/
scp src/data/catalog.js src/data/site.js root@185.202.172.59:/var/www/hs-muebles/src/data/

# 3. Перезапустить API
ssh root@185.202.172.59 "pm2 restart hs-api"
```

> Если менялся `server/package.json` (новые зависимости), перед перезапуском:
> `ssh root@185.202.172.59 "cd /var/www/hs-muebles/server && npm ci --omit=dev"`
>
> Клиент и API требуют Node.js 20.9 или новее. На VPS перед обновлением
> зависимостей проверьте `node --version`.

---

## Пересборка каталога (SEO) — кнопка «Пересобрать сайт» в /admin

Правки каталога/настроек через `/admin` попадают в БД и видны на сайте сразу
(`/api/*`), но prerendered HTML (то, что видит Google) обновляется только
пересборкой — `npm run build:seo` + деплой `dist/`. Кнопка в админке гоняет
это на **GitHub Actions**, не на VPS: сервер общий (1 vCPU, ~2 ГБ RAM уже в
свопе при обычной нагрузке, диск >90% занят чужими Docker-сервисами — n8n,
несколько ботов), `vite build` там рисковал уронить и сайт, и соседей.

- Workflow: `.github/workflows/rebuild-deploy.yml` (`workflow_dispatch`) —
  запускается только для `main`; выполняет чистую установку клиентских и серверных
  зависимостей → security-аудит → lint и тесты → `data:pull` (каталог, настройки и
  опубликованные статьи «Guías») → `build:seo`
  с браузерной проверкой → сохраняет проверенный `dist` как артефакт → деплоит
  на VPS по SSH через `scripts/deploy-dist.mjs`.
- После переключения релиза workflow проверяет публичный маркер сборки и
  `/api/health`. При ошибке предыдущая версия `dist` восстанавливается автоматически.
- После деплоя workflow отправляет в **IndexNow** (Bing, Яндекс, Seznam, Naver)
  адреса, которые изменились в `sitemap.xml` по сравнению с живой версией до
  деплоя: новые, с новым `lastmod` и выпавшие из карты (`scripts/indexnow.mjs`).
  Ключ публичный, лежит в `public/<ключ>.txt`. Шаг `continue-on-error`: отказ
  IndexNow виден в логе, но выкладку не валит. `npm run deploy:seo` с локальной
  машины IndexNow не шлёт — после него можно вручную:
  `node scripts/indexnow.mjs --all dist/sitemap.xml`.
- Триггерит и опрашивает статус `server/rebuild.js` через GitHub API —
  нужен `GH_REBUILD_TOKEN` в `.env` (fine-grained PAT, только этот репозиторий,
  Actions: Read and write; см. `.env.example`). Без токена кнопка в админке
  не отображается.
- Деплой в workflow идёт через **отдельный** SSH-ключ (не личный ключ
  разработчика) — публичная часть добавлена в `authorized_keys` на VPS,
  приватная лежит в GitHub Secrets (`VPS_SSH_KEY`, `VPS_HOST_KEY`). Ключ можно
  отозвать независимо: удалить строку из `authorized_keys` на сервере и
  сгенерировать новый (`gh secret set VPS_SSH_KEY --repo Dav-1987/site_HS`).
- Ручной запуск без кнопки: `gh workflow run rebuild-deploy.yml --repo Dav-1987/site_HS`.

---

## Деплой только фронтенда

Когда изменился только src/ (React компоненты, страницы, стили):

```bash
npm run deploy:seo
```
Перезапуск PM2 **не нужен** — статика отдаётся напрямую.

---

## Деплой только бэкенда

Когда изменились только server/*.js файлы:

```bash
scp server/index.js server/store.js server/settings.js server/feed.js root@185.202.172.59:/var/www/hs-muebles/server/
ssh root@185.202.172.59 "pm2 restart hs-api"
```

### Через GitHub Actions (без SSH-ключа на своей машине)

Workflow `.github/workflows/deploy-server.yml` (`workflow_dispatch`, только `main`)
делает то же самое из облака — тем же ключом `VPS_SSH_KEY`, что и фронтенд-деплой:

```bash
gh workflow run deploy-server.yml --repo Dav-1987/site_HS
```

- Проверки как у фронтенда: аудит зависимостей, lint и тесты.
- Выкладывает **все** `server/*.js` (без тестов), `server/package*.json`,
  `src/data/catalog.js`, `src/data/settings.default.json`, `src/data/guides.js`,
  `src/data/guides.seed.json` и `src/data/site.js` (правила 8, 10, 11 и 12 ниже).
- Перед распаковкой сохраняет текущие файлы в `server.rollback.tgz`. Если
  `server/package-lock.json` изменился — запускает `npm ci --omit=dev`.
- После `pm2 restart hs-api` проверяет `/api/health` и `/api/settings`; при ошибке
  возвращает прежние файлы и перезапускает API.
- Использует тот же `.deploy-lock` и ту же очередь, что и «Rebuild & Deploy», —
  два деплоя одновременно не идут.
- **SQL-миграции не применяет** — их по-прежнему запускать вручную, до деплоя.

Если изменились и сервер, и фронтенд: сначала `deploy-server.yml`, потом
`rebuild-deploy.yml` (кнопка «Пересобрать сайт»).

---

## Управление сервером

```bash
# Статус процессов
ssh root@185.202.172.59 "pm2 status"

# Логи (последние 50 строк)
ssh root@185.202.172.59 "pm2 logs hs-api --nostream --lines 50"

# Перезапуск API
ssh root@185.202.172.59 "pm2 restart hs-api"

# Переменные окружения (.env)
ssh root@185.202.172.59 "cat /var/www/hs-muebles/.env"

# Редактировать .env (например сменить пароль)
ssh root@185.202.172.59 "nano /var/www/hs-muebles/.env"
# После правки .env:
ssh root@185.202.172.59 "pm2 restart hs-api --update-env"
```

---

## База данных

```bash
# Подключиться к БД
ssh root@185.202.172.59 "PGPASSWORD='hs_secure_2024' psql -U hs_user -d hs_muebles -h 127.0.0.1"

# Применить SQL миграцию
ssh root@185.202.172.59 "PGPASSWORD='hs_secure_2024' psql -U hs_user -d hs_muebles -h 127.0.0.1 -f /path/to/migration.sql"
```

**Схема таблиц:** `categories`, `products`, `catalog_versions`, `site_settings`,
`pending_deletions`, `orders`, `guides`, `guides_seeded`, `site_visits`,
`visit_pages`, `click_events`
Подробнее: `server/migrate.sql`

---

## Статистика в /admin: страна по IP (DB-IP)

Раздел «Статистика» пишет посещения и нажатия в таблицы `site_visits`,
`visit_pages`, `click_events` (`server/migrate.sql`, применить вручную; новые
колонки `visitor_key` и `active_seconds` — **до** выкладки сервера, иначе новые
посещения не записываются). Страну
сервер определяет по IP в бесплатной базе **DB-IP IP to Country Lite**
(CC BY 4.0, подпись «IP Geolocation by DB-IP» стоит в разделе). Сам IP нигде
не сохраняется.

- Файл базы в репозиторий не входит (8 МБ, обновляется ежемесячно):
  `/var/www/hs-muebles/geo/dbip-country-lite.mmdb` (или путь из `GEOIP_DB_PATH`).
- Скачать или обновить: `node /var/www/hs-muebles/server/geo-update.js`. Скрипт берёт
  файл текущего месяца, а если его ещё нет, то прошлого. Файл заменяется атомарно,
  API подхватывает его в течение часа без перезапуска.
- Cron (раз в месяц):
  `0 5 3 * * cd /var/www/hs-muebles/server && node geo-update.js >> /var/log/hs-api/geo-update.log 2>&1`
- Нет файла → страна «неизвестно», остальное работает.

---

## API эндпоинты

| Метод | URL | Доступ |
|---|---|---|
| GET | `/api/catalog` | публичный |
| POST/PUT | `/api/catalog` | только авторизованный |
| GET | `/api/settings` | публичный |
| POST/PUT | `/api/settings` | только авторизованный |
| GET | `/api/admin/login` | — |
| POST | `/api/admin/login` | — |
| DELETE | `/api/admin/login` | — |
| POST | `/api/upload` | только авторизованный |
| GET | `/api/versions` | только авторизованный |
| POST | `/api/versions` | только авторизованный |
| POST | `/api/order` | публичный (rate-limit 5/мин) |
| GET | `/api/orders` | только авторизованный |
| PATCH | `/api/orders/:id` | только авторизованный — статус и заметка заявки |
| DELETE | `/api/orders/:id` | только авторизованный |
| POST | `/api/stats/visit`, `/api/stats/page`, `/api/stats/click` | публичный (rate-limit 60/мин) — посещения и нажатия для «Статистики» |
| GET | `/api/stats?days=N` | только авторизованный — сводка и списки за N дней |
| GET | `/api/stats/visits/:id` | только авторизованный — страницы и нажатия одного посещения |
| GET | `/api/guides` | публичный — только опубликованные статьи; админу — и черновики |
| POST | `/api/guides` | только авторизованный — новая статья |
| PUT | `/api/guides/:id` | только авторизованный — сохранить статью (`baseRevision`, 409 при конфликте) |
| PUT | `/api/guides/order` | только авторизованный — порядок статей `{ ids }` |
| DELETE | `/api/guides/:id` | только авторизованный |

### Заявки из корзины (`/api/order`)

Заявка отправляется в **Telegram** и/или на **email** — каналы включаются
env-переменными в `/var/www/hs-muebles/.env` (см. `.env.example`):

```
TELEGRAM_BOT_TOKEN=...   # бот от @BotFather
TELEGRAM_CHAT_ID=...     # id чата/группы, куда слать заявки
SMTP_HOST=...            # SMTP сервер почты
SMTP_PORT=465
SMTP_USER=...
SMTP_PASS=...
ORDER_EMAIL_TO=...       # получатель (по умолчанию SMTP_USER)
ORDER_EMAIL_FROM=...     # отправитель (по умолчанию SMTP_USER)
```

После правки `.env`: `pm2 restart hs-api --update-env`.
Каждая заявка дублируется в логи PM2 (`pm2 logs hs-api`) — даже если оба канала упали.
Требуется пакет `nodemailer` (`cd /var/www/hs-muebles/server && npm ci --omit=dev`).

---

## Загрузка файлов

- **Картинки:** JPG, PNG, WebP, AVIF, GIF — макс. **5 МБ**
- **Видео:** MP4, WebM, MOV, OGV — макс. **200 МБ**
- Хранятся в: `/var/www/hs-muebles/uploads/`
- URL на сайте: `/uploads/<hash>.<ext>`

### Нормализация видео (ffmpeg)

Телефон пишет **HEVC**, а браузеры тянут его неравномерно: Safari играет всегда,
Chrome только при аппаратном декодере, Firefox долго не умел вовсе — у части
посетителей вместо ролика чёрный прямоугольник, и в аналитике это не видно.
Плюс сырая запись приезжает в 1440×2560 или 4K там, где рамка шириной 600 px.

Поэтому загруженные видео приводятся к **H.264** и ужимаются до 720 px по
ширине (портрет) / 1280 px (ландшафт) — `server/video.js`.

- **Когда:** проход запускается по кнопке «Пересобрать сайт»
  (`POST /api/admin/rebuild`), а не при загрузке — на одноядерном VPS
  кодирование в момент загрузки отобрало бы процессор у Express и Postgres.
  Залитое видео до ближайшей пересборки отдаётся как есть.
- **Идемпотентность:** уже нормализованные файлы отсеиваются по `ffprobe`,
  повторный проход по всему каталогу стоит ~3 секунды.
- **Приоритет:** ffmpeg вызывается через `nice -n 19` и `-threads 1`, чтобы
  запрос к сайту всегда получал процессор раньше кодировщика.
- **Замена на месте:** имя файла не меняется (URL — это sha256 исходных байт,
  он лежит в БД). Результат пишется во временный файл и переименовывается
  поверх только после проверки — оборванная кодировка не оставит битый ролик.
- ⚠️ **Поворот.** Телефон часто пишет кадр «как есть» плюс матрицу поворота,
  поэтому размеры из контейнера могут быть перевёрнуты относительно того, что
  увидит браузер. `parseProbe` учитывает это; при правках не переходить обратно
  на «сырые» `width`/`height`, иначе портрет получит ландшафтный лимит.
- **Звук** сохраняется, если дорожка не тишина (порог −50 дБ): на странице
  товара и в лайтбоксе видео играет с элементами управления, то есть со звуком.

Разовая пакетная обработка (например, после переезда) — тем же модулем:

```bash
ssh root@185.202.172.59 "cd /var/www/hs-muebles/server && node --input-type=module -e \"
import { readdirSync } from 'node:fs';
import { isVideoFile, sweepVideos } from '/var/www/hs-muebles/server/video.js';
const dir = '/var/www/hs-muebles/uploads';
console.log(await sweepVideos(dir, readdirSync(dir).filter(isVideoFile)));
\""
```

---

## Важные правила

1. **Всегда используй `vite.config.vps.js`** для сборки, не стандартный `vite.config.js`
   (стандартный подключает Netlify плагин — он не нужен на VPS)

2. **SSH ключ уже настроен** — подключение без пароля работает автоматически

3. **Не деплоить через Netlify MCP** — сайт больше не хостится там

4. **После изменения `.env`** всегда перезапускать с флагом `--update-env`:
   `pm2 restart hs-api --update-env`

5. **SQL миграции** — применять вручную через psql перед деплоем бэкенда

6. **Обычный `npm run build` не деплоить** — он создаёт только SPA-оболочку без
   prerender-страниц и sitemap. Для любого публичного фронтенд-деплоя использовать
   `npm run deploy:seo`; встроенный SEO-гейт остановит публикацию неполной сборки.

7. **Миграция раньше фронтенда.** Если фронтенд начинает читать новое поле каталога,
   порядок строго такой: сначала psql-миграция, затем `scp server/*` + `pm2 restart`,
   и только потом `npm run catalog:pull` и `npm run deploy:seo`. Иначе `/api/catalog`
   какое-то время отдаёт данные без нового поля, и фронтенд отработает по значению
   по умолчанию — например, покажет раздел, который должен быть скрыт.

8. **`src/data/catalog.js` тоже деплоится.** `server/feed.js` импортирует его
   (`../src/data/catalog.js`) — товарный фид намеренно считает цену, скидку, заголовок
   и наличие тем же кодом, что и страница товара, иначе фид и посадочная разъезжаются
   и Merchant Center отклоняет товары. Файла нет на VPS → API **не стартует**:
   `scp src/data/catalog.js root@185.202.172.59:/var/www/hs-muebles/src/data/`

9. **Роуты фидов требуют правила в nginx.** `/feed/google.xml`, `/feed/meta.csv` и
   `/feed/pinterest.xml` отдаёт Express, но `location /` сначала ищет файл на диске,
   поэтому нужен отдельный `location /feed/` с `proxy_pass http://127.0.0.1:4000`
   (уже добавлен). Без него — молчаливый 404, и платформы не заберут фиды.

10. **`src/data/settings.default.json` тоже деплоится.** `server/settings.js` читает
   этот файл с диска (`../src/data/settings.default.json`), поэтому при добавлении
   новых настроек его нужно копировать вместе с серверными файлами:
   `scp src/data/settings.default.json root@185.202.172.59:/var/www/hs-muebles/src/data/`

11. **Статьи «Guías»: `src/data/guides.js` и `src/data/guides.seed.json` тоже деплоятся.**
   `server/guides.js` и `server/redirects.js` импортируют правила статей из
   `src/data/guides.js` — без него API **не стартует**. `guides.seed.json` — статьи,
   которые приходят с релизом: при старте сервер добавляет в базу каждую ровно один раз
   (по адресу, таблица `guides_seeded`), черновиком, если в файле не сказано иначе;
   удалённая владельцем статья не вернётся. `deploy-server.yml` возит оба файла сам.
   Таблицы `guides` и `guides_seeded` создаёт `server/migrate.sql` — **миграцию
   применить до деплоя сервера**, иначе статьи не читаются, а часовая чистка `uploads/`
   пропускает проход (она не удаляет файлы, пока не может прочитать статьи).
   На сайт статьи попадают только пересборкой: `npm run guides:pull` (часть `data:pull`)
   кладёт опубликованные в `src/data/guides.default.json` и `src/data/guide-articles/`,
   из них строятся страницы `/guias`, карта сайта и список статей в `dist/llms.txt`.
   **Новые статьи из `guides.seed.json` — сначала «Deploy Server»** (сервер заносит их
   в базу при старте), **потом «Пересобрать сайт»**; в обратном порядке пересборка их
   не увидит. Для ветки, чьи статьи ещё не в базе: `node scripts/pull-guides.mjs --seed`.
   Правят статьи в админке, раздел «Статьи» (`src/admin/sections/GuidesSection.jsx`); их
   сохраняет общая кнопка «Сохранить». Поля статьи — whitelist `sanitizeGuide` в
   `src/data/guides.js`: если админка начинает слать новое поле (как «Ключевые запросы»),
   **сначала «Deploy Server», потом «Пересобрать сайт»** — иначе старый сервер молча
   отбросит поле при сохранении.

12. **`src/data/site.js` тоже деплоится.** Название и адрес сайта заданы только там;
   его импортируют `server/feed.js`, `order.js`, `order-handler.js` и `visit.js` — без
   него API **не стартует**. `deploy-server.yml` возит его сам; вручную:
   `scp src/data/site.js root@185.202.172.59:/var/www/hs-muebles/src/data/`
