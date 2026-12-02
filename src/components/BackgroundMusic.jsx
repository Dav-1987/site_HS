import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { NAVIDAD_END, isNavidadActive } from '../data/navidad.js';

/** Remembers a visitor who switched the music off, across pages and visits. */
export const MUSIC_PREF_KEY = 'mm-music';

// setTimeout fires at once past ~24.8 days, so a far deadline is left to the
// next page load (the schedule in index.html works the same way).
const MAX_TIMER = 2147483647;

// Events that may carry the user activation the autoplay rule asks for. Which
// one does depends on the device: a mouse press counts at pointerdown, but a
// finger only when it lifts (pointerup / touchend / click) — a phone's
// pointerdown comes too early and its play() is refused. So every one of them
// gets a try until the music actually starts. Scrolling counts in no browser.
const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

function readPref() {
  try {
    return window.localStorage.getItem(MUSIC_PREF_KEY);
  } catch {
    return null;
  }
}

function writePref(value) {
  try {
    window.localStorage.setItem(MUSIC_PREF_KEY, value);
  } catch {
    // Private mode: the choice simply lasts for this page.
  }
}

/**
 * Background music while the Christmas look is up (until 7 January 2027).
 *
 * Browsers refuse audible autoplay until the visitor has interacted with the
 * page, so it first tries to start on its own (allowed on some returning
 * visits) and otherwise starts on the first click, tap or key press anywhere
 * that the browser accepts (on a phone, the lifting of the finger).
 * The round button in the corner mutes and unmutes it; muting is remembered.
 * Rendered only after hydration — the static HTML never carries it.
 */
export default function BackgroundMusic() {
  const { t } = useLanguage();
  const { settings } = useSettings();
  const music = settings?.music;
  const audioRef = useRef(null);
  const buttonRef = useRef(null);
  const [mounted, setMounted] = useState(false);
  const [season, setSeason] = useState(() => isNavidadActive());
  const [playing, setPlaying] = useState(false);

  useEffect(() => setMounted(true), []);

  // Stop exactly at the deadline in a tab left open across it.
  useEffect(() => {
    if (!season) return undefined;
    const left = NAVIDAD_END - Date.now();
    if (left >= MAX_TIMER) return undefined;
    const id = window.setTimeout(() => setSeason(false), Math.max(0, left));
    return () => window.clearTimeout(id);
  }, [season]);

  const active = mounted && season && music?.enabled !== false && Boolean(music?.src);
  const volume = Math.min(1, Math.max(0, (music?.volume ?? 40) / 100));

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return Promise.resolve(false);
    audio.volume = volume;
    return Promise.resolve(audio.play()).then(
      () => true,
      () => false,
    );
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume, active]);

  // Start: right away if the browser allows it, else on the first gesture the
  // browser accepts. A refused try leaves the listeners in place for the next.
  useEffect(() => {
    if (!active || readPref() === 'off') return undefined;
    let cancelled = false;
    function detach() {
      GESTURES.forEach((type) => window.removeEventListener(type, onGesture, true));
    }
    function onGesture(event) {
      // The music button handles its own click; starting here as well would
      // make that click switch the music straight back off.
      if (buttonRef.current?.contains(event.target)) return;
      const audio = audioRef.current;
      // Muted by the visitor, or already playing (the button started it).
      if (readPref() === 'off' || (audio && !audio.paused)) {
        detach();
        return;
      }
      // No guard against overlapping tries: one tap sends its events within
      // milliseconds, before a refusal comes back, and the one the browser
      // accepts may be the last of them. A second play() is harmless.
      play().then((ok) => {
        if (ok || cancelled) detach();
      });
    }
    play().then((ok) => {
      if (!ok && !cancelled) {
        GESTURES.forEach((type) => window.addEventListener(type, onGesture, true));
      }
    });
    return () => {
      cancelled = true;
      detach();
    };
  }, [active, music?.src, play]);

  // Pause in a background tab, carry on when the visitor comes back.
  useEffect(() => {
    if (!active) return undefined;
    let resume = false;
    const onVisibility = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (document.hidden) {
        resume = !audio.paused;
        audio.pause();
      } else if (resume) {
        resume = false;
        play();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [active, play]);

  if (!active) return null;

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      writePref('on');
      play();
    } else {
      writePref('off');
      audio.pause();
    }
  };

  const label = playing ? t('navidad.music.off') : t('navidad.music.on');

  return (
    <>
      <audio
        ref={audioRef}
        src={music.src}
        loop={music.loop !== false}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-pressed={playing}
        title={label}
        className="music-toggle fixed bottom-4 left-4 z-[80] flex h-12 w-12 items-center justify-center rounded-full border border-accent/60 bg-[#1c3527] text-[#e9c98c] shadow-floating transition-transform duration-300 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 md:bottom-6 md:left-6"
      >
        {playing ? <IconPlaying /> : <IconMuted />}
      </button>
    </>
  );
}

/** Three bars that bounce while the music plays (still with reduced motion). */
function IconPlaying() {
  return (
    <span aria-hidden="true" className="music-bars flex h-5 items-end gap-[3px]">
      <span />
      <span />
      <span />
    </span>
  );
}

/** A note with a slash: the music is off. */
function IconMuted() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
      <path d="M3 3l18 18" />
    </svg>
  );
}
