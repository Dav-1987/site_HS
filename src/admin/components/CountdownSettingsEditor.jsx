import { useId } from 'react';
import Collapsible from './Collapsible.jsx';
import Switch from './Switch.jsx';
import { INPUT, LABEL } from '../ui.js';
import { sanitizeCountdown } from '../../data/settings.js';
import { countdownSeconds, parseDateTime } from '../../data/countdown.js';

const HINT = 'text-xs leading-relaxed text-primary/75';

/** "2026-12-24T23:59" → "24.12.2026 23:59". */
function formatUntil(until) {
  const parts = parseDateTime(until);
  if (!parts) return '';
  const [y, mo, d, h, mi] = parts.map((n) => String(n).padStart(2, '0'));
  return `${d}.${mo}.${y} ${h}:${mi}`;
}

/** 93784 → "1 д 2 ч 3 мин"; under a minute → "меньше минуты". */
function formatLeft(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const out = [days && `${days} д`, hours && `${hours} ч`, minutes && `${minutes} мин`].filter(
    Boolean,
  );
  return out.length ? out.join(' ') : 'меньше минуты';
}

/**
 * «Таймер в первом экране»: on/off (the `heroCountdown` block) and where it
 * counts to — every day until a time on Madrid's clock, or once, until a fixed
 * date and time (see sanitizeCountdown / src/data/countdown.js).
 */
export default function CountdownSettingsEditor({ settings, onChange }) {
  const countdown = sanitizeCountdown(settings.countdown);
  const enabled = settings.blocks?.heroCountdown !== false;
  const set = (patch) =>
    onChange((s) => ({ ...s, countdown: { ...sanitizeCountdown(s.countdown), ...patch } }));
  const setEnabled = (on) =>
    onChange((s) => ({ ...s, blocks: { ...s.blocks, heroCountdown: on } }));
  const name = useId();
  const timeId = useId();
  const untilId = useId();

  const daily = countdown.mode === 'daily';
  const untilText = formatUntil(countdown.until);
  // Read once per render: the admin is never prerendered, and the line below
  // only needs to be right when the owner looks at it.
  const left = daily ? null : countdownSeconds(countdown);

  let status;
  if (daily) {
    status = `Каждый день отсчёт до ${countdown.time} по Мадриду, после этого — заново до ${countdown.time} следующего дня.`;
  } else if (!untilText) {
    status = 'Дата не выбрана — таймер на сайте не показывается.';
  } else if (left > 0) {
    status = `До ${untilText} по Мадриду осталось ${formatLeft(left)}. После этого таймер сам исчезнет с сайта.`;
  } else {
    status = `${untilText} уже прошло — таймер на сайте не показывается. Выберите новую дату.`;
  }
  const warn = !daily && !(left > 0);

  const summary = !enabled
    ? 'выключен'
    : daily
      ? `каждый день до ${countdown.time}`
      : left > 0
        ? `до ${untilText}`
        : 'срок прошёл';

  return (
    <Collapsible title="Таймер в первом экране" summary={summary}>
      <Switch checked={enabled} onChange={setEnabled}>
        Показывать таймер на главной
      </Switch>

      <fieldset className="space-y-3">
        <legend className={LABEL}>До какого времени считать (время Мадрида)</legend>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
            <input
              type="radio"
              name={name}
              checked={daily}
              onChange={() => set({ mode: 'daily' })}
              className="h-4 w-4 shrink-0 accent-primary"
            />
            Каждый день до
          </label>
          <label htmlFor={timeId} className="sr-only">
            Время, до которого считает таймер каждый день
          </label>
          <input
            id={timeId}
            type="time"
            value={countdown.time}
            onChange={(e) => e.target.value && set({ mode: 'daily', time: e.target.value })}
            className={`${INPUT} !mt-0 !w-36`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex min-h-11 items-center gap-2 text-sm sm:min-h-0">
            <input
              type="radio"
              name={name}
              checked={!daily}
              onChange={() => set({ mode: 'until' })}
              className="h-4 w-4 shrink-0 accent-primary"
            />
            Один раз, до даты и времени
          </label>
          <label htmlFor={untilId} className="sr-only">
            Дата и время, до которых считает таймер
          </label>
          <input
            id={untilId}
            type="datetime-local"
            value={countdown.until}
            onChange={(e) => set({ mode: 'until', until: e.target.value })}
            className={`${INPUT} !mt-0 !w-60`}
          />
        </div>
      </fieldset>

      <p role="status" className={warn ? 'text-sm text-danger' : 'text-sm text-primary'}>
        {status}
      </p>

      <p className={HINT}>
        00:00 — это «до полуночи», как было раньше. Время везде по Мадриду, у всех посетителей одни
        и те же цифры. Если до даты больше суток, часы идут дальше 24 (например, 72:00:00). Надпись
        над цифрами («¡Reserve su pedido hoy!») меняется в «Тексты сайта» → «Главный экран» — для
        акции на несколько дней уберите из неё «hoy».
      </p>
      <p className={HINT}>
        На сайте видно сразу после сохранения; для поисковиков — после кнопки «Пересобрать сайт».
      </p>
    </Collapsible>
  );
}
