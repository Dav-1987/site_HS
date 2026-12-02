import { useId, useState } from 'react';
import Collapsible from './Collapsible.jsx';
import Switch from './Switch.jsx';
import { uploadAudio } from '../api.js';
import { BTN_GHOST, LABEL } from '../ui.js';
import { sanitizeMusic } from '../../data/settings.js';

/**
 * «Музыка на сайте»: the track, its volume and whether it loops. The site plays
 * it only while the Christmas look is up (until 7 January 2027) — the switch
 * here is for turning it off sooner.
 */
export default function MusicSettingsEditor({ settings, onChange }) {
  const music = sanitizeMusic(settings.music);
  // Into the settings as they are when the change lands — a track uploads for
  // seconds (see ../update.js).
  const set = (patch) =>
    onChange((s) => ({ ...s, music: { ...sanitizeMusic(s.music), ...patch } }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const volumeId = useId();

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { url } = await uploadAudio(file);
      set({ src: url });
    } catch (err) {
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setBusy(false);
    }
  };

  const summary = !music.src ? 'трек не загружен' : music.enabled ? 'включена' : 'выключена';

  return (
    <Collapsible title="Музыка на сайте" summary={summary}>
      <p className="text-xs leading-relaxed text-primary/75">
        Играет вместе с рождественским оформлением до 7 января включительно. Браузеры не дают сайту
        включить звук сам по себе: музыка начинается с первого нажатия посетителя на странице. В
        левом нижнем углу у посетителя кнопка ♪ — ею он выключает музыку, выбор запоминается.
      </p>

      <Switch checked={music.enabled} onChange={(enabled) => set({ enabled })}>
        Музыка на сайте
      </Switch>

      <div>
        <span className={LABEL}>Трек</span>
        {music.src ? (
          // Preview the track as visitors will hear it.
          <audio controls src={music.src} preload="none" className="mt-2 w-full max-w-md">
            <track kind="captions" />
          </audio>
        ) : (
          <p className="mt-1 text-sm text-primary/75">Трек не загружен — музыка не играет.</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label className={`${BTN_GHOST} cursor-pointer`}>
            {busy ? 'Загрузка…' : music.src ? 'Заменить трек' : 'Загрузить трек'}
            <input
              type="file"
              accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,.mp3,.m4a,.ogg"
              className="hidden"
              onChange={onFile}
              disabled={busy}
            />
          </label>
          {music.src && (
            <button
              type="button"
              onClick={() => set({ src: '' })}
              className="text-xs uppercase tracking-[0.18em] text-danger hover:underline"
            >
              Удалить
            </button>
          )}
          {error && (
            <span role="alert" className="text-xs text-danger">
              {error}
            </span>
          )}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-primary/75">
          MP3, M4A или OGG, до 30 МБ. Лучше лёгкий файл до 3–5 МБ — он быстрее начнёт играть на
          телефоне.
        </p>
      </div>

      <div>
        <label htmlFor={volumeId} className={LABEL}>
          Громкость: {music.volume}%
        </label>
        <input
          id={volumeId}
          type="range"
          min="0"
          max="100"
          step="5"
          value={music.volume}
          onChange={(e) => set({ volume: Number(e.target.value) })}
          className="mt-2 w-full max-w-md accent-primary"
        />
        <p className="mt-1 text-xs leading-relaxed text-primary/75">
          На iPhone и iPad громкость задаёт только сам телефон — там этот ползунок не действует.
        </p>
      </div>

      <Switch checked={music.loop} onChange={(loop) => set({ loop })}>
        Повторять по кругу
      </Switch>
      <p className="-mt-2 text-xs leading-relaxed text-primary/75">
        Выключено — трек сыграет один раз и замолчит; посетитель может включить его снова кнопкой ♪.
      </p>
    </Collapsible>
  );
}
