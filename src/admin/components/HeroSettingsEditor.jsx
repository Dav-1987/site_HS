import ImageField from './ImageField.jsx';
import { IMAGE_SPECS } from '../imageSpecs.js';
import VideoField from './VideoField.jsx';
import Collapsible from './Collapsible.jsx';

export default function HeroSettingsEditor({ settings, onChange }) {
  // Into the settings as they are when the change lands — the photo and video
  // here upload for seconds (see ../update.js).
  const setHero = (patch) => onChange((s) => ({ ...s, hero: { ...s.hero, ...patch } }));
  const setBlackFridayHero = (patch) =>
    onChange((s) => ({
      ...s,
      blackFridayHero: { ...s.blackFridayHero, ...patch },
    }));
  const setNavidadHero = (patch) =>
    onChange((s) => ({ ...s, navidadHero: { ...s.navidadHero, ...patch } }));
  const { hero } = settings;
  const navidadHero = settings.navidadHero ?? { image: '', imageMobile: '' };
  const imageOnly = hero.imageOnly === true;
  const summary = imageOnly
    ? 'только картинка'
    : hero.video
      ? 'видео'
      : hero.image
        ? 'фото'
        : 'не задан';

  return (
    <>
      <Collapsible title="Главный экран" summary={summary}>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={imageOnly}
            onChange={(e) => setHero({ imageOnly: e.target.checked })}
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
          />
          <span>
            <span className="block text-sm">Только картинка</span>
            <span className="block text-xs leading-relaxed text-primary/75">
              Весь первый экран — одна ваша картинка, по нажатию открывается каталог. Заголовок,
              текст, таймер, кнопка и светлая вуаль не выводятся. Заменяет и праздничный экран
              (Рождество, Black Friday). Видео в этом режиме не показывается.
            </span>
          </span>
        </label>
        <ImageField
          label={imageOnly ? 'Картинка для ПК' : 'Фоновое изображение (ПК)'}
          value={hero.image}
          onChange={(v) => setHero({ image: v })}
          frames={[['16 / 9', 'Десктоп']]}
          spec={IMAGE_SPECS.hero}
          hint={
            imageOnly
              ? 'JPG/WebP, до 5 МБ.'
              : 'Минимум 1920 × 1080 px. JPG/WebP, до 5 МБ.'
          }
        />
        <ImageField
          label={imageOnly ? 'Картинка для мобильных' : 'Фоновое изображение (мобильные)'}
          value={hero.imageMobile}
          onChange={(v) => setHero({ imageMobile: v })}
          frames={[imageOnly ? ['9 / 16', 'Мобильный'] : ['3 / 4', 'Мобильный']]}
          spec={imageOnly ? IMAGE_SPECS.heroImageOnlyMobile : IMAGE_SPECS.heroMobile}
          hint={
            imageOnly
              ? 'JPG/WebP, до 5 МБ.'
              : 'Минимум 1080 × 1440 px. JPG/WebP, до 5 МБ.'
          }
        />
        <p className="text-xs leading-relaxed text-primary/75">
          {imageOnly
            ? 'Картинка стоит под шапкой сайта целиком, без обрезки, если пропорция совпадает. Пусто в поле «мобильные» — на телефоне будет картинка для ПК.'
            : 'Фото на весь первый экран, заголовок выводится по центру поверх него. Пусто в поле «мобильные» — используется то же фото, что для ПК.'}
        </p>
        {!imageOnly && (
          <VideoField
            label="Фоновое видео (заменяет фото если загружено)"
            value={hero.video}
            onChange={(v) => setHero({ video: v })}
          />
        )}
      </Collapsible>
      <Collapsible
        title="Рождество — фото стола на главном экране"
        summary={navidadHero.image ? 'своё фото' : 'исходное фото'}
      >
        <p className="mb-4 text-xs leading-relaxed text-primary/75">
          Меняется только фото комнаты со столом. Зелёная панель с текстом, ёлка, подарки и гирлянды
          остаются поверх него. Пустое поле — исходная рождественская картинка.
        </p>
        <ImageField
          label="Фото стола для ПК"
          value={navidadHero.image}
          onChange={(v) => setNavidadHero({ image: v })}
          frames={[['16 / 9', 'ПК']]}
          spec={IMAGE_SPECS.navidadHero}
          hint="Рекомендуем 1920 × 1080 px (16:9), JPG/WebP, до 5 МБ. Стол держите в центре кадра: правую пятую часть закроет ёлка, левый нижний угол — край зелёной панели."
        />
        <ImageField
          label="Фото стола для мобильных"
          value={navidadHero.imageMobile}
          onChange={(v) => setNavidadHero({ imageMobile: v })}
          frames={[['8 / 7', 'Телефон']]}
          spec={IMAGE_SPECS.navidadHeroMobile}
          hint="Рекомендуем 1200 × 1050 px (8:7), JPG/WebP, до 5 МБ. Стол держите в левой и центральной части: правую треть закроет ёлка. Пустое поле — берётся фото для ПК."
        />
      </Collapsible>
      <Collapsible title="Black Friday — главный экран" summary="до 30 ноября">
        <p className="mb-4 text-xs leading-relaxed text-primary/75">
          Показывается до 30 ноября включительно. Обычное оформление вернётся 1 декабря в 00:00 по
          Мадриду.
        </p>
        <ImageField
          label="Фото Black Friday для ПК"
          value={settings.blackFridayHero?.image ?? ''}
          onChange={(v) => setBlackFridayHero({ image: v })}
          frames={[['3 / 2', 'ПК — правая часть']]}
          spec={IMAGE_SPECS.blackFridayHero}
          hint="Рекомендуем 1600 × 1067 px, JPG/WebP, до 5 МБ. Предмет держите ближе к центру кадра."
        />
        <ImageField
          label="Фото Black Friday для мобильных"
          value={settings.blackFridayHero?.imageMobile ?? ''}
          onChange={(v) => setBlackFridayHero({ imageMobile: v })}
          frames={[['9 / 16', 'Телефон — правая часть']]}
          spec={IMAGE_SPECS.blackFridayHeroMobile}
          hint="Рекомендуем 900 × 1600 px, JPG/WebP, до 5 МБ. Пустое поле использует фото для ПК."
        />
      </Collapsible>
    </>
  );
}
