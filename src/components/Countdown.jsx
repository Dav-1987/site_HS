import { useEffect, useId, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { secondsToMadridMidnight, splitCountdown } from '../data/countdown.js';

/**
 * Seconds left until midnight in Madrid, ticking on each whole second. `null`
 * until the page is live: the static HTML is built hours before anyone reads
 * it, so the first render (on the server and in the browser alike) shows no
 * numbers at all — numbers there would never match, and React would throw the
 * page away to repaint it.
 */
function useSecondsToMidnight() {
  const [seconds, setSeconds] = useState(null);
  useEffect(() => {
    let timer;
    const tick = () => {
      setSeconds(secondsToMadridMidnight());
      // Wake just after the next whole second, so the digits change together
      // with the clock instead of drifting a little every minute.
      timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return seconds;
}

/**
 * «¡Reserve su pedido hoy!» over hours : minutes : seconds to midnight in
 * Madrid, the same for every visitor, starting over at 00:00. A gold frame
 * with cut corners, a gold tab on its top edge and a slow glint on the corner.
 * Sized in em: the place it sits in sets its font-size.
 *
 * role="timer" keeps screen readers from reading out every second; the tab's
 * text is the timer's name.
 */
export default function Countdown({ className = '' }) {
  const { t } = useLanguage();
  const seconds = useSecondsToMidnight();
  const [h, m, s] = seconds == null ? ['--', '--', '--'] : splitCountdown(seconds);
  // Both home heroes are always in the page, so each frame needs its own id.
  const uid = useId().replace(/[^\w-]/g, '');
  const gold = `countdown-gold-${uid}`;
  const label = t('hero.countdown');

  return (
    <div className={`countdown ${className}`} role="timer" aria-label={label}>
      <svg className="countdown-frame" viewBox="0 0 195 60" aria-hidden="true">
        <defs>
          <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6e3b6" />
            <stop offset="0.3" stopColor="#c9a15e" />
            <stop offset="0.55" stopColor="#f3d9a4" />
            <stop offset="0.8" stopColor="#a7803f" />
            <stop offset="1" stopColor="#e8cf98" />
          </linearGradient>
        </defs>
        <path
          className="countdown-fill"
          d="M8,1 H187 A7,7 0 0 0 194,8 V52 A7,7 0 0 0 187,59 H8 A7,7 0 0 0 1,52 V8 A7,7 0 0 0 8,1 Z"
          stroke={`url(#${gold})`}
          strokeWidth="1.5"
        />
        <path
          d="M12,5 H183 A7,7 0 0 0 190,12 V48 A7,7 0 0 0 183,55 H12 A7,7 0 0 0 5,48 V12 A7,7 0 0 0 12,5 Z"
          fill="none"
          stroke={`url(#${gold})`}
          strokeWidth="0.6"
          opacity="0.75"
        />
        <path
          d="M1,25.5 L4.5,30 L1,34.5 L-2.5,30 Z M194,25.5 L197.5,30 L194,34.5 L190.5,30 Z"
          fill={`url(#${gold})`}
        />
      </svg>
      <span className="countdown-glint" aria-hidden="true">
        <i />
      </span>
      <span className="countdown-tab" aria-hidden="true">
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
