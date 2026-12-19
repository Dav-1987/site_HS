import { useId, useState } from 'react';
import { resolveImage } from '../../data/catalog.js';
import { uploadImage } from '../api.js';
import { INPUT, LABEL, BTN_GHOST } from '../ui.js';
import { imageSpecText } from '../imageSpecs.js';

// One crop frame: shows exactly how the image is cropped (object-cover) for a
// given aspect ratio used somewhere on the site — or, with `contain`, how it
// sits whole in that frame, margins and all, where the site never crops it.
function CropPreview({ src, ratio, caption, contain }) {
  return (
    <div className="shrink-0">
      <div
        className="w-24 overflow-hidden border border-primary/15 bg-surface"
        style={{ aspectRatio: ratio }}
      >
        {src ? (
          <img
            src={src}
            alt=""
            className={`h-full w-full ${contain ? 'object-contain' : 'object-cover'}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span aria-hidden="true" className="font-serif text-xl font-light text-primary/20">
              M
            </span>
          </div>
        )}
      </div>
      <p className="mt-1 text-center text-[11px] uppercase tracking-[0.12em] text-primary/75">
        {caption}
      </p>
    </div>
  );
}

export default function ImageField({
  label,
  value,
  onChange,
  frames = [['4 / 5', 'Карточка 4:5']],
  spec,
  hint = '',
  // Кнопка «Убрать» — для полей, где пусто тоже ответ (плашка подарка: пусто —
  // берётся фото самого подарка). Без неё очистить поле можно было только
  // стерев адрес руками, и об этом никто не догадывался.
  clearable = false,
  // The site shows this picture whole (the «Только картинка» banner), not cropped.
  contain = false,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = resolveImage(value, 320);
  // Подпись — настоящий <label>, а не просто строчка сверху: поле ввода адреса
  // лежит в другой колонке, обернуть его вместе с подписью нельзя (внутри уже
  // есть свой <label> у кнопки загрузки, а label в label — невалидная разметка),
  // поэтому связываем их по id.
  const inputId = useId();

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const { url } = await uploadImage(file);
      onChange(url);
    } catch (err) {
      setError(err.message || 'Ошибка загрузки');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {label && (
        <label htmlFor={inputId} className={LABEL}>
          {label}
        </label>
      )}
      <div className="mt-1 flex flex-wrap items-start gap-4">
        {/* Crop previews — same object-cover the site uses, one per aspect ratio */}
        <div className="flex gap-3">
          {frames.map(([ratio, caption]) => (
            <CropPreview
              key={caption}
              src={preview}
              ratio={ratio}
              caption={caption}
              contain={contain}
            />
          ))}
        </div>

        {/* Under the crop frames on a phone, rather than squeezed beside them. */}
        <div className="min-w-0 flex-1 basis-56">
          <input
            id={inputId}
            className={INPUT}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Загрузите картинку или вставьте ссылку на неё"
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className={`${BTN_GHOST} cursor-pointer`}>
              {busy ? 'Загрузка…' : 'Загрузить изображение'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onFile}
                disabled={busy}
              />
            </label>
            {clearable && value && (
              <button
                type="button"
                className={BTN_GHOST}
                onClick={() => onChange('')}
                disabled={busy}
                aria-label={label ? `Убрать: ${label}` : 'Убрать картинку'}
              >
                Убрать
              </button>
            )}
            {error && <span className="text-xs text-danger">{error}</span>}
          </div>
          {hint && <p className="mt-2 text-xs leading-relaxed text-primary/75">{hint}</p>}
          {/* Соотношение и размер — первым, ещё до объяснения про обрезку:
              это то, что нужно знать до того, как открыл файл, а не после. */}
          <p className="mt-2 text-xs leading-relaxed text-primary/75">
            {imageSpecText(spec)}{' '}
            {contain ? (
              'На витрине картинка видна целиком, без обрезки.'
            ) : (
              <>
                На витрине фото обрезается по {frames.length > 1 ? 'этим рамкам' : 'этой рамке'} (по
                центру). Держите главный объект в центре кадра.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
