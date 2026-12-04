import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchStats, fetchStatsVisit } from '../api.js';
import {
  CLICK_LABELS,
  OUTCOME_LABELS,
  STATS_PERIODS,
  STATS_TABS,
  clickCounts,
  countryName,
  formatDate,
  formatDay,
  formatTime,
  periodFrom,
  productTitle,
  share,
  sourceName,
  visitLength,
} from '../statsView.js';
import SectionPending from './SectionPending.jsx';

const TAB =
  'inline-flex min-h-10 items-center gap-2 border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const tabClass = (pressed) =>
  `${TAB} ${pressed ? 'border-primary bg-primary font-semibold text-background' : 'border-primary/30 hover:border-primary'}`;
const TH = 'border-b border-primary/20 px-3 py-2 text-left font-medium text-primary/75';
const TD = 'border-b border-primary/10 px-3 py-2 align-top';

/**
 * Статистика: visits to the site (each one opens to show its pages and
 * presses) and the reservation's three presses — «¡Reserve ahora!»,
 * WhatsApp, «Confirmar pedido». The site's own count (src/lib/siteStats.js),
 * not Google's or Meta's. Period, tab and filter live in the address.
 */
export default function StatsSection() {
  const [params, setParams] = useSearchParams();
  const days = periodFrom(params.get('days'));
  const tab = STATS_TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'visits';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setError('');
    fetchStats(days)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(e.message || 'Не удалось загрузить статистику'));
    return () => {
      live = false;
    };
  }, [days]);

  const setParam = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === null) next.delete(key);
        else next.set(key, String(value));
        return next;
      },
      { replace: true },
    );

  if (!data || data.days !== days) return <SectionPending error={error} />;

  const counts = clickCounts(data.clicks);
  const visits = data.visits;

  return (
    <div className="space-y-6">
      <div role="group" aria-label="Период" className="flex flex-wrap gap-2">
        {STATS_PERIODS.map((p) => (
          <button
            key={p.days}
            type="button"
            aria-pressed={p.days === days}
            onClick={() => setParam('days', p.days)}
            className={tabClass(p.days === days)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="border border-danger px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Посещения" value={visits.total} />
        <Stat
          label={CLICK_LABELS.reserve}
          value={counts.reserve}
          note={
            share(counts.reserve, visits.total) &&
            `${share(counts.reserve, visits.total)} посещений`
          }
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
            onClick={() => setParam('tab', t.key === 'visits' ? null : t.key)}
            className={tabClass(t.key === tab)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'visits' ? (
        <VisitsPanel visits={visits} />
      ) : (
        <ClicksPanel
          clicks={data.clicks}
          kind={params.get('kind')}
          onKind={(k) => setParam('kind', k)}
        />
      )}

      <p className="text-xs text-primary/75">
        Страна определяется по IP-адресу в момент посещения; сам адрес не сохраняется.{' '}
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

function VisitsPanel({ visits }) {
  const max = Math.max(1, ...visits.byDay.map((d) => d.count));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <section className="border border-primary/15 bg-surface px-4 py-3">
          <h2 className="mb-2 text-sm font-semibold">По дням</h2>
          {visits.byDay.length === 0 ? (
            <p className="text-sm text-primary/75">—</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto pr-1 text-sm">
              {visits.byDay.map((d) => (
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
        <TopList title="Страны" rows={visits.byCountry} name={(r) => countryName(r.country)} />
        <TopList
          title="Откуда пришли"
          rows={visits.bySource}
          name={(r) => r.channel ?? sourceName(r.source)}
        />
        <TopList title="Первая страница" rows={visits.byPath} name={(r) => r.label || r.path} />
      </div>

      {visits.list.length === 0 ? (
        <p className="py-6 text-sm text-primary/75">За этот период посещений нет.</p>
      ) : (
        <section aria-labelledby="stats-visits-list">
          <h2
            id="stats-visits-list"
            className="flex items-baseline gap-2 border-b border-primary/20 pb-2 text-base font-semibold"
          >
            Все посещения{' '}
            <span className="text-sm font-normal text-primary/75">
              нажмите, чтобы увидеть страницы
            </span>
          </h2>
          <ul>
            {visits.list.map((visit) => (
              <VisitRow key={visit.id} visit={visit} />
            ))}
          </ul>
          {visits.list.length < visits.total && (
            <p className="pt-3 text-xs text-primary/75">
              Показаны последние {visits.list.length} из {visits.total}.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function VisitRow({ visit }) {
  const [open, setOpen] = useState(false);
  // The opened visit: its channel, its link's markers and its steps.
  const [detail, setDetail] = useState(null);
  const steps = detail?.steps ?? null;
  const [error, setError] = useState('');
  const bodyId = useId();

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !steps) {
      setError('');
      fetchStatsVisit(visit.id)
        .then((d) => setDetail(d.visit))
        .catch((e) => setError(e.message || 'Не удалось загрузить посещение'));
    }
  };

  return (
    <li className="border-b border-primary/10">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={toggle}
        className="grid w-full grid-cols-[1rem_auto_1fr] items-baseline gap-x-3 gap-y-0.5 px-1 py-2.5 text-left text-sm transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent md:grid-cols-[1rem_9rem_minmax(0,1fr)_10rem_9rem_7rem]"
      >
        <span
          aria-hidden="true"
          className={`text-primary/75 transition-transform ${open ? 'rotate-90' : ''}`}
        >
          ›
        </span>
        <span className="tabular-nums">
          {formatDate(visit.createdAt)}{' '}
          <span className="text-primary/75">{formatTime(visit.createdAt)}</span>
        </span>
        <span className="min-w-0 truncate" title={visit.path}>
          {visit.label || visit.path}
        </span>
        <span className="col-start-3 truncate text-primary/75 md:col-start-auto">
          {visit.channel ?? sourceName(visit.source)}
        </span>
        <span className="col-start-3 text-primary/75 md:col-start-auto">
          {countryName(visit.country)}
        </span>
        <span className="col-start-3 tabular-nums text-primary/75 md:col-start-auto md:text-right">
          {visit.pages} стр.
          {visit.clicks > 0 && (
            <span className="ml-2 font-semibold text-accent-text">● {visit.clicks}</span>
          )}
        </span>
      </button>
      {open && (
        <div id={bodyId} className="pb-3 pl-8 pr-2 text-sm">
          {error ? (
            <p role="alert" className="text-danger">
              {error}
            </p>
          ) : !steps ? (
            <p role="status" className="text-primary/75">
              Загрузка…
            </p>
          ) : (
            <>
              <VisitOrigin detail={detail} />
              <p className="mb-1.5 text-xs text-primary/75">Длительность: {visitLength(visit)}</p>
              <ol className="space-y-1 border-l border-primary/15 pl-4">
                {steps.map((step, i) => (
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
            </>
          )}
        </div>
      )}
    </li>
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
            <li key={m.name} className="border border-primary/20 px-1.5 py-0.5">
              <span className="text-primary/75">{m.name}:</span> {m.value}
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

function ClicksPanel({ clicks, kind, onKind }) {
  const filter = CLICK_LABELS[kind] ? kind : null;
  const listed = filter ? clicks.filter((c) => c.kind === filter) : clicks;
  const counts = clickCounts(clicks);
  const options = [
    { key: null, label: 'Все', count: clicks.length },
    ...Object.entries(CLICK_LABELS).map(([key, label]) => ({ key, label, count: counts[key] })),
  ];

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Какие нажатия" className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.key ?? 'all'}
            type="button"
            aria-pressed={o.key === filter}
            onClick={() => onKind(o.key)}
            className={tabClass(o.key === filter)}
          >
            {o.label} <span className="tabular-nums opacity-80">{o.count}</span>
          </button>
        ))}
      </div>

      {listed.length === 0 ? (
        <p className="py-6 text-sm text-primary/75">За этот период нажатий нет.</p>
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
