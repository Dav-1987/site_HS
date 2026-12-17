import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { countdownSeconds, splitCountdown } from '../data/countdown.js';
import { sanitizeCountdown } from '../data/settings.js';
import GoldFrame from './GoldFrame.jsx';

/**
 * Seconds left on the countdown set in /admin, ticking on each whole second.
 * `null` until the page is live: the static HTML is built hours before anyone
 * reads it, so the first render (on the server and in the browser alike) shows
 * no numbers at all — numbers there would never match, and React would throw
 * the page away to repaint it. At 0 (a fixed date has passed) it stops.
 */
function useCountdownSeconds({ mode, time, until }) {
  const [seconds, setSeconds] = useState(null);
  useEffect(() => {
    const config = { mode, time, until };
    let timer;
    const tick = () => {
      const left = countdownSeconds(config);
      setSeconds(left);
      if (left <= 0) return;
      // Wake just after the next whole second, so the digits change together
      // with the clock instead of drifting a little every minute.
      timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
    };
    tick();
    return () => clearTimeout(timer);
  }, [mode, time, until]);
  return seconds;
}

/**
 * «¡Reserve su pedido hoy!» over hours : minutes : seconds to the time set in
 * /admin on Madrid's clock (midnight unless changed), the same for every
 * visitor: every day, starting over when it is reached, or once, until a fixed
 * date — past it, the timer renders nothing. A gold frame
 * with cut corners, a gold tab on its top edge and a slow glint on the corner.
 * Sized in em: the place it sits in sets its font-size.
 *
 * role="timer" keeps screen readers from reading out every second; the tab's
 * text is the timer's name.
 */
export default function Countdown({ className = '' }) {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const seconds = useCountdownSeconds(sanitizeCountdown(settings.countdown));
  const [h, m, s] = seconds == null ? ['--', '--', '--'] : splitCountdown(seconds);
  const label = t('hero.countdown');

  if (seconds === 0) return null;

  return (
    <div className={`countdown ${className}`} role="timer" aria-label={label}>
      <GoldFrame width={195} height={60} />
      <span className="gold-tab" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        {label}
      </span>
      <span className="countdown-digits">
        <span>{h}</span>
        <span className="countdown-sep">:</span>
        <span>{m}</span>
        <span className="countdown-sep">:</span>
        <span>{s}</span>
      </span>
    </div>
  );
}
