import { createContext, useContext, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchStats, fetchStatsVisit } from '../api.js';
import { INPUT_BASE } from '../ui.js';
import {
  CLICK_LABELS,
  CLICK_SORTS,
  OUTCOME_LABELS,
  STATS_PERIODS,
  STATS_TABS,
  VISIT_FILTERS,
  VISIT_SORTS,
  browserTimeZone,
  channelName,
  cleanDay,
  clickCounts,
  clicksOfVisits,
  countryName,
  filterOptions,
  filterVisits,
  formatDate,
  formatDay,
  formatDuration,
  formatTime,
  localDay,
  markerFilters,
  markerKey,
  productTitle,
  rangeFrom,
  readFilters,
  share,
  sinceVisit,
  sortFrom,
  sortRows,
  summarize,
  visitNumberLabel,
  visitSeconds,
} from '../statsView.js';
import SectionPending from './SectionPending.jsx';

const TAB =
  'inline-flex min-h-10 items-center gap-2 border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const tabClass = (pressed) =>
  `${TAB} ${pressed ? 'border-primary bg-primary font-semibold text-background' : 'border-primary/30 hover:border-primary'}`;
const TH = 'border-b border-primary/20 px-3 py-2 text-left font-medium text-primary/75';
const TD = 'border-b border-primary/10 px-3 py-2 align-top';
const ROW_GRID =
  'grid w-full grid-cols-[1rem_auto_1fr] items-baseline gap-x-3 gap-y-0.5 px-1 text-left text-sm xl:grid-cols-[1rem_8.5rem_minmax(0,1fr)_minmax(0,12rem)_7rem_5.5rem_6.5rem_5rem]';
const CELL = 'col-start-3 xl:col-start-auto';
// Rows put on the page at a time: a long period holds thousands.
const PAGE_SIZE = 100;
// The markers filtered by, and how to switch one: an opened visit sits deep.
const MarkerFilter = createContext({ filters: {}, toggle: () => {} });

/**
 * Статистика: visits to the site (each one opens to show its pages and
 * presses) and the reservation's three presses — «¡Reserve ahora!»,
 * WhatsApp, «Confirmar pedido». The site's own count (src/lib/siteStats.js),
 * not Google's or Meta's. Period, filters, sorting and tab live in the
 * address. The filters pick visits; every number below is of those picked.
 */
export default function StatsSection() {
  const [params, setParams] = useSearchParams();
  const { period, from, to } = rangeFrom(params);
  const tab = STATS_TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'visits';
  const filters = readFilters(params);
  const range = `${from}…${to}`;
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setError('');
    fetchStats({ from, to, tz: browserTimeZone() })
      .then((data) => live && setLoaded({ range: `${from}…${to}`, data }))
      .catch((e) => live && setError(e.message || 'Не удалось загрузить статистику'));
    return () => {
      live = false;
    };
  }, [from, to]);

  /** Changes several parts of the address at once; null or '' removes one. */
  const setAddress = (changes) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === '') next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      },
      { replace: true },
    );

  const data = loaded?.range === range ? loaded.data : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div role="group" aria-label="Период" className="flex flex-wrap gap-2">
          {STATS_PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={p.key === period}
              onClick={() => setAddress({ period: p.key, from: null, to: null })}
              className={tabClass(p.key === period)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Свои даты" className="flex flex-wrap items-center gap-3">
          <DateField
            label="с"
            value={from}
            onPick={(day) => setAddress({ period: null, from: day, to: day > to ? day : to })}
          />
          <DateField
            label="по"
            value={to}
            onPick={(day) => setAddress({ period: null, from: day < from ? day : from, to: day })}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="border border-danger px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {data ? (
        <Report data={data} tab={tab} params={params} filters={filters} setAddress={setAddress} />
      ) : (
        !error && <SectionPending />
      )}

      <p className="text-xs text-primary/75">
        Длительность — сколько времени сайт был на экране; у посещений без такой отметки — от первой
        страницы до последней. Номер визита считается по браузеру: другой телефон или встроенный
        браузер Instagram — уже другой посетитель. Страна определяется по IP-адресу в момент
        посещения; сам адрес не сохраняется.{' '}
        <a
          href="https://db-ip.com"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-primary"
        >
          IP Geolocation by DB-IP
        </a>
      </p>
    </div>
  );
}

/** A date input that only passes on a whole date: typing a year goes through 0002. */
function DateField({ label, value, onPick }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="flex items-center gap-2 text-sm text-primary/75">
      {label}
      <input
        type="date"
        value={draft}
        min="2020-01-01"
        max={localDay(new Date())}
        onChange={(e) => {
          setDraft(e.target.value);
          const day = cleanDay(e.target.value);
          if (day) onPick(day);
        }}
        onBlur={() => setDraft(value)}
        className={`${INPUT_BASE} w-40`}
      />
    </label>
  );
}

function Select({ label, value, onChange, options, all, className = '' }) {
  return (
    <label className={`block min-w-0 text-xs text-primary/75 ${className}`}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT_BASE} mt-1 ${value && all ? 'border-primary font-semibold' : ''}`}
      >
        {all && <option value="">{all}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Report({ data, tab, params, filters, setAddress }) {
  const { visits, clicks } = data;
  const filtered = Object.keys(filters).length > 0;
  const picked = filterVisits(visits.list, filters);
  const pickedClicks = filtered ? clicksOfVisits(clicks, picked) : clicks;
  const counts = clickCounts(pickedClicks);
  const capped = visits.list.length < visits.total;
  const total = filtered ? picked.length : visits.total;
  // A new selection starts its list from the top.
  const selection = JSON.stringify([data.from, data.to, filters, params.get('sort')]);
  const markers = markerFilters(filters);
  const toggleMarker = (name, value) => {
    const key = markerKey(name);
    setAddress({ [key]: filters[key] === value ? null : value });
  };

  return (
    <div className="space-y-6">
      <div role="group" aria-label="Фильтры" className="space-y-2">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {VISIT_FILTERS.map((f) => (
            <Select
              key={f.key}
              label={f.label}
              all="все"
              value={filters[f.key] ?? ''}
              options={filterOptions(f, visits.list, filters[f.key])}
              onChange={(value) => setAddress({ [f.key]: value })}
            />
          ))}
        </div>
        {filtered && (
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span role="status">
              Отобрано посещений: {picked.length} из {visits.list.length}
            </span>
            {markers.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-label={`Убрать фильтр ${m.name}: ${m.value}`}
                onClick={() => toggleMarker(m.name, m.value)}
                className={`${markerClass(true)} text-xs`}
              >
                {m.name}: {m.value} <span aria-hidden="true">×</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setAddress(Object.fromEntries(Object.keys(filters).map((key) => [key, null])))
              }
              className="underline underline-offset-2 hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Сбросить фильтры
            </button>
          </p>
        )}
        {capped && (
          <p className="text-xs text-primary/75">
            За этот период посещений {visits.total}; фильтры и сводка считаются по последним{' '}
            {visits.list.length}. Выберите период короче, чтобы увидеть все.
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Посещения" value={total} />
        <Stat
          label={CLICK_LABELS.reserve}
          value={counts.reserve}
          note={share(counts.reserve, total) && `${share(counts.reserve, total)} посещений`}
        />
        <Stat
          label={CLICK_LABELS.whatsapp}
          value={counts.whatsapp}
          note={
            share(counts.whatsapp, counts.reserve) &&
            `${share(counts.whatsapp, counts.reserve)} от «Reserve»`
          }
        />
        <Stat
          label={CLICK_LABELS.confirm}
          value={counts.confirm}
          note={`заявок ушло: ${counts.sent}`}
        />
      </dl>

      <div role="group" aria-label="Что показать" className="flex flex-wrap gap-2">
        {STATS_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === tab}
            onClick={() => setAddress({ tab: t.key === 'visits' ? null : t.key })}
            className={tabClass(t.key === tab)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'visits' ? (
        <MarkerFilter.Provider value={{ filters, toggle: toggleMarker }}>
          <VisitsPanel
            selection={selection}
            visits={picked}
            filtered={filtered}
            sort={sortFrom(VISIT_SORTS, params.get('sort'))}
            onSort={(key) => setAddress({ sort: key === VISIT_SORTS[0].key ? null : key })}
          />
        </MarkerFilter.Provider>
      ) : (
        <ClicksPanel
          clicks={pickedClicks}
          filtered={filtered}
          params={params}
          setAddress={setAddress}
        />
      )}
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="border border-primary/15 bg-surface px-4 py-3">
      <dt className="text-sm text-primary/75">{label}</dt>
      <dd className="mt-1 font-serif text-3xl tabular-nums">{value}</dd>
      {note && <dd className="mt-0.5 text-xs text-primary/75">{note}</dd>}
    </div>
  );
}

// ─── Посещения ───────────────────────────────────────────────────────────────

function TopList({ title, rows, name }) {
  return (
    <section className="border border-primary/15 bg-surface px-4 py-3">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-primary/75">—</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.slice(0, 6).map((row, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate" title={name(row)}>
                {name(row)}
              </span>
              <span className="tabular-nums text-primary/75">{row.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function VisitsPanel({ selection, visits, filtered, sort, onSort }) {
  // A new selection counts its rows from the first page again. The panel itself
  // stays, so a visit whose marker was just pressed is still open.
  const [page, setPage] = useState({ selection, shown: PAGE_SIZE });
  const shown = page.selection === selection ? page.shown : PAGE_SIZE;
  const summary = summarize(visits);
  const max = Math.max(1, ...summary.byDay.map((d) => d.count));
  const sorted = sortRows(visits, sort);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <section className="border border-primary/15 bg-surface px-4 py-3">
          <h2 className="mb-2 text-sm font-semibold">По дням</h2>
          {summary.byDay.length === 0 ? (
            <p className="text-sm text-primary/75">—</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto pr-1 text-sm" data-lenis-prevent>
              {summary.byDay.map((d) => (
                <li key={d.day} className="flex items-center gap-2">
                  <span className="w-12 shrink-0 tabular-nums text-primary/75">
                    {formatDay(d.day)}
                  </span>
                  <span className="h-2 flex-1 bg-primary/5">
                    <span
                      className="block h-full bg-accent"
                      style={{ width: `${(d.count / max) * 100}%` }}
                    />
                  </span>
                  <span className="w-10 shrink-0 text-right tabular-nums">{d.count}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <TopList title="Страны" rows={summary.byCountry} name={(r) => countryName(r.country)} />
        <TopList title="Откуда пришли" rows={summary.bySource} name={(r) => r.channel} />
        <TopList title="Первая страница" rows={summary.byPath} name={(r) => r.label || r.path} />
      </div>

      {visits.length === 0 ? (
        <p className="py-6 text-sm text-primary/75">
          {filtered ? 'Под эти фильтры посещений нет.' : 'За этот период посещений нет.'}
        </p>
      ) : (
        <section aria-labelledby="stats-visits-list">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-primary/20 pb-2">
            <h2
              id="stats-visits-list"
              className="flex items-baseline gap-2 text-base font-semibold"
            >
              Все посещения{' '}
              <span className="text-sm font-normal text-primary/75">
                нажмите, чтобы увидеть страницы
              </span>
            </h2>
            <Select
              label="Сортировка"
              value={sort.key}
              options={VISIT_SORTS.map((s) => ({ value: s.key, label: s.label }))}
              onChange={onSort}
              className="w-full sm:w-64"
            />
          </div>
          <div
            aria-hidden="true"
            className={`${ROW_GRID} hidden border-b border-primary/10 py-1.5 text-xs text-primary/75 xl:grid`}
          >
            <span />
            <span>Дата и время</span>
            <span>Первая страница</span>
            <span>Откуда</span>
            <span>Страна</span>
            <span>Визит</span>
            <span>Длительность</span>
            <span className="text-right">Страницы</span>
          </div>
          <ul>
            {sorted.slice(0, shown).map((visit) => (
              <VisitRow key={visit.id} visit={visit} />
            ))}
          </ul>
          {sorted.length > shown && (
            <button
              type="button"
              onClick={() => setPage({ selection, shown: shown + PAGE_SIZE })}
              className={`${tabClass(false)} mt-3`}
            >
              Показать ещё (осталось {sorted.length - shown})
            </button>
          )}
        </section>
      )}
    </div>
  );
}

/** A visit's detail, fetched the first time it is opened. */
function useVisitDetail(id) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      setError('');
      fetchStatsVisit(id)
        .then((d) => setDetail(d.visit))
        .catch((e) => setError(e.message || 'Не удалось загрузить посещение'));
    }
  };
  return { open, detail, error, toggle };
}

function VisitRow({ visit }) {
  const { open, detail, error, toggle } = useVisitDetail(visit.id);
  const bodyId = useId();

  return (
    <li className="border-b border-primary/10">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={toggle}
        className={`${ROW_GRID} py-2.5 transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent`}
      >
        <Chevron open={open} />
        <span className="tabular-nums">
          {formatDate(visit.createdAt)}{' '}
          <span className="text-primary/75">{formatTime(visit.createdAt)}</span>
        </span>
        <span className="min-w-0 truncate" title={visit.path}>
          {visit.label || visit.path}
        </span>
        <span className={`${CELL} truncate text-primary/75`}>{channelName(visit)}</span>
        <span className={`${CELL} truncate text-primary/75`}>{countryName(visit.country)}</span>
        <span
          className={`${CELL} ${visit.visitNumber > 1 ? 'font-semibold text-accent-text' : 'text-primary/75'}`}
        >
          {visitNumberLabel(visit.visitNumber)}
        </span>
        <span className={`${CELL} tabular-nums text-primary/75`}>
          {formatDuration(visitSeconds(visit))}
        </span>
        <span className={`${CELL} tabular-nums text-primary/75 xl:text-right`}>
          {visit.pages} стр.
          {visit.clicks > 0 && (
            <span className="ml-2 font-semibold text-accent-text">● {visit.clicks}</span>
          )}
        </span>
      </button>
      {open && (
        <div id={bodyId} className="pb-3 pl-8 pr-2 text-sm">
          <VisitBody visit={visit} detail={detail} error={error} />
        </div>
      )}
    </li>
  );
}

function Chevron({ open }) {
  return (
    <span
      aria-hidden="true"
      className={`text-primary/75 transition-transform ${open ? 'rotate-90' : ''}`}
    >
      ›
    </span>
  );
}

function VisitBody({ visit, detail, error, withOthers = true }) {
  if (error) {
    return (
      <p role="alert" className="text-danger">
        {error}
      </p>
    );
  }
  if (!detail) {
    return (
      <p role="status" className="text-primary/75">
        Загрузка…
      </p>
    );
  }
  return (
    <>
      <VisitOrigin detail={detail} />
      <p className="mb-1.5 text-xs text-primary/75">
        Длительность: {formatDuration(visitSeconds(visit))}
        {visit.visitNumber > 0 && ` · ${visitNumberLabel(visit.visitNumber)} этого посетителя`}
        {visit.previousAt &&
          ` · прошлый ${formatDate(visit.previousAt)} ${formatTime(visit.previousAt)} (${sinceVisit(visit)})`}
      </p>
      <ol className="space-y-1 border-l border-primary/15 pl-4">
        {detail.steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-11 shrink-0 tabular-nums text-primary/75">
              {formatTime(step.at)}
            </span>
            {step.type === 'page' ? (
              <span className="min-w-0 break-words" title={step.path}>
                {step.label || step.path}
              </span>
            ) : (
              <span className="min-w-0 font-semibold text-accent-text">
                Нажал {CLICK_LABELS[step.kind] ?? step.kind}
                {step.outcome && ` — ${OUTCOME_LABELS[step.outcome] ?? step.outcome}`}
              </span>
            )}
          </li>
        ))}
      </ol>
      {withOthers && detail.others?.length > 0 && (
        <section className="mt-3">
          <h3 className="text-xs font-semibold">Другие визиты этого посетителя</h3>
          <ul className="mt-1 border-t border-primary/10">
            {detail.others.map((other) => (
              <OtherVisit key={other.id} visit={other} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** Another visit of the same browser, from any period, openable in place. */
function OtherVisit({ visit }) {
  const { open, detail, error, toggle } = useVisitDetail(visit.id);
  const bodyId = useId();
  return (
    <li className="border-b border-primary/10">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={toggle}
        className="flex w-full flex-wrap items-baseline gap-x-3 py-1.5 text-left hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <Chevron open={open} />
        <span className="tabular-nums">
          {formatDate(visit.createdAt)} {formatTime(visit.createdAt)}
        </span>
        <span>{visitNumberLabel(visit.visitNumber)}</span>
        <span className="min-w-0 truncate">{visit.label || visit.path}</span>
        <span className="text-primary/75">
          {formatDuration(visitSeconds(visit))} · {visit.pages} стр.
          {visit.clicks > 0 && ` · нажатий: ${visit.clicks}`}
        </span>
      </button>
      {open && (
        <div id={bodyId} className="pb-2 pl-6">
          <VisitBody visit={visit} detail={detail} error={error} withOthers={false} />
        </div>
      )}
    </li>
  );
}

const markerClass = (pressed) =>
  `break-all border px-1.5 py-0.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
    pressed
      ? 'border-primary bg-primary text-background'
      : 'border-primary/20 hover:border-primary hover:bg-surface'
  }`;

/** One marker of a visit's link: a press shows only the visits that carry it. */
function MarkerButton({ name, value }) {
  const { filters, toggle } = useContext(MarkerFilter);
  const pressed = filters[markerKey(name)] === value;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={pressed ? 'Убрать этот фильтр' : 'Показать только посещения с этой меткой'}
      onClick={() => toggle(name, value)}
      className={markerClass(pressed)}
    >
      <span className="opacity-75">{name}:</span> {value}
    </button>
  );
}

/**
 * Where the opened visit came from: the channel, the ad inside it, and the
 * markers its link carried, as they came — the campaign names the owner typed
 * into the ad account, so they can be checked against it.
 */
function VisitOrigin({ detail }) {
  return (
    <div className="mb-2 space-y-1">
      <p>
        <span className="text-primary/75">Откуда: </span>
        <span className="font-semibold">{detail.channel}</span>
        {detail.adDetail && <span className="text-primary/75"> · {detail.adDetail}</span>}
      </p>
      {detail.markers?.length > 0 && (
        <ul aria-label="Метки ссылки" className="flex flex-wrap gap-1.5 text-xs">
          {detail.markers.map((m) => (
            <li key={m.name}>
              <MarkerButton {...m} />
            </li>
          ))}
        </ul>
      )}
      {detail.referrer && (
        <p className="break-all text-xs text-primary/75">Перешёл со страницы: {detail.referrer}</p>
      )}
    </div>
  );
}

// ─── Нажатия ─────────────────────────────────────────────────────────────────

const PRODUCT_FILTER = {
  key: 'product',
  value: (c) => c.productId,
  name: (c) => productTitle(c.productName) || c.productId,
};

function ClicksPanel({ clicks, filtered, params, setAddress }) {
  const product = params.get('product') ?? '';
  const sort = sortFrom(CLICK_SORTS, params.get('csort'));
  const ofProduct = product ? clicks.filter((c) => c.productId === product) : clicks;
  const kind = CLICK_LABELS[params.get('kind')] ? params.get('kind') : null;
  const listed = sortRows(kind ? ofProduct.filter((c) => c.kind === kind) : ofProduct, sort);
  const counts = clickCounts(ofProduct);
  const options = [
    { key: null, label: 'Все', count: ofProduct.length },
    ...Object.entries(CLICK_LABELS).map(([key, label]) => ({ key, label, count: counts[key] })),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="group" aria-label="Какие нажатия" className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              key={o.key ?? 'all'}
              type="button"
              aria-pressed={o.key === kind}
              onClick={() => setAddress({ kind: o.key })}
              className={tabClass(o.key === kind)}
            >
              {o.label} <span className="tabular-nums opacity-80">{o.count}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap gap-3 sm:w-auto">
          <Select
            label="Товар"
            all="все"
            value={product}
            options={filterOptions(PRODUCT_FILTER, clicks, product)}
            onChange={(value) => setAddress({ product: value })}
            className="w-full sm:w-72"
          />
          <Select
            label="Сортировка"
            value={sort.key}
            options={CLICK_SORTS.map((s) => ({ value: s.key, label: s.label }))}
            onChange={(key) => setAddress({ csort: key === CLICK_SORTS[0].key ? null : key })}
            className="w-full sm:w-48"
          />
        </div>
      </div>

      {listed.length === 0 ? (
        <p className="py-6 text-sm text-primary/75">
          {filtered || product || kind
            ? 'Под эти фильтры нажатий нет.'
            : 'За этот период нажатий нет.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-sm">
            <thead>
              <tr>
                <th className={TH}>Дата</th>
                <th className={TH}>Время</th>
                <th className={TH}>Нажатие</th>
                <th className={TH}>Товар</th>
                <th className={TH}>Страна</th>
                <th className={TH}>Результат</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((c) => (
                <tr key={c.id}>
                  <td className={`${TD} tabular-nums`}>{formatDate(c.createdAt)}</td>
                  <td className={`${TD} tabular-nums`}>{formatTime(c.createdAt)}</td>
                  <td className={TD}>{CLICK_LABELS[c.kind] ?? c.kind}</td>
                  <td className={TD}>
                    {productTitle(c.productName) || c.productId}
                    <span className="block text-xs text-primary/75">{c.productId}</span>
                  </td>
                  <td className={TD}>{countryName(c.country)}</td>
                  <td
                    className={`${TD} ${c.outcome === 'sent' ? 'font-semibold text-primary' : c.outcome ? 'text-primary/75' : ''}`}
                  >
                    {c.outcome ? OUTCOME_LABELS[c.outcome] : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
