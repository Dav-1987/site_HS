import { useId } from 'react';
import Collapsible from './Collapsible.jsx';
import Switch from './Switch.jsx';
import ProductSelect from './ProductSelect.jsx';
import ImageField from './ImageField.jsx';
import { IMAGE_SPECS } from '../imageSpecs.js';
import { INPUT, LABEL } from '../ui.js';
import { sanitizeGiftPromo } from '../../data/settings.js';
import { giftPromoDate, giftPromoLeft } from '../../data/giftPromo.js';
import { formatLeft, formatUntil } from '../formatUntil.js';

const HINT = 'text-xs leading-relaxed text-primary/75';

/**
 * «Акция с подарком в первом экране»: on/off and the last moment of the offer
 * on Madrid's clock (settings.giftPromo). The day of that moment is what the
 * gold frame on the site prints, and past it the offer leaves the page by
 * itself and the Christmas title comes back.
 *
 * While it runs, the chosen piece also comes free with every listed product of
 * the chosen section, on top of the gift each product has of its own (see
 * productGift) — the hero's promise kept on the product pages and in the order.
 */
export default function GiftPromoSettingsEditor({
  settings,
  onChange,
  categories = [],
  allProducts = [],
}) {
  const promo = sanitizeGiftPromo(settings.giftPromo);
  const set = (patch) =>
    onChange((s) => ({ ...s, giftPromo: { ...sanitizeGiftPromo(s.giftPromo), ...patch } }));
  const untilId = useId();
  const categoryId = useId();

  const untilText = formatUntil(promo.until);
  // Read once per render: the admin is never prerendered, and the line below
  // only needs to be right when the owner looks at it.
  const left = untilText ? Math.ceil(giftPromoLeft(promo.until) / 1000) : null;
  const over = untilText && left === 0;

  let status;
  if (!untilText) {
    status = 'Дата не выбрана — акция висит, пока её не выключить, а рамки с датой на сайте нет.';
  } else if (!over) {
    status = `В рамке на сайте: «${giftPromoDate(promo.until)}». До ${untilText} по Мадриду осталось ${formatLeft(left)}, потом акция сама уйдёт с сайта и вернётся рождественский заголовок.`;
  } else {
    status = `${untilText} уже прошло — на сайте акции нет. Чтобы продлить, выберите новую дату.`;
  }

  const summary = !promo.enabled
    ? 'выключена'
    : over
      ? 'срок прошёл'
      : untilText
        ? `до ${untilText}`
        : 'без даты';

  return (
    <Collapsible title="Акция с подарком в первом экране" summary={summary}>
      <Switch checked={promo.enabled} onChange={(on) => set({ enabled: on })}>
        Показывать акцию вместо рождественского заголовка
      </Switch>

      <div>
        <label htmlFor={untilId} className={LABEL}>
          До какого момента (время Мадрида)
        </label>
        <input
          id={untilId}
          type="datetime-local"
          value={promo.until}
          onChange={(e) => set({ until: e.target.value })}
          className={`${INPUT} !w-60`}
        />
      </div>

      <ProductSelect
        label="Что дарим к каждому товару раздела"
        value={promo.productId}
        onChange={(id) => set({ productId: id || '' })}
        products={allProducts}
        placeholder="— без подарка, только надпись —"
      />
      <div>
        <label htmlFor={categoryId} className={LABEL}>
          Раздел
        </label>
        <select
          id={categoryId}
          value={promo.category}
          onChange={(e) => set({ category: e.target.value })}
          className={`${INPUT} !w-60`}
        >
          <option value="">— не выбран —</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name?.es || c.slug}
            </option>
          ))}
        </select>
      </div>
      <ImageField
        label="Картинка для плашки на фото"
        value={promo.badgeImage}
        onChange={(badgeImage) => set({ badgeImage })}
        frames={[['4 / 5', 'Плашка 4:5']]}
        spec={IMAGE_SPECS.giftBadge}
        clearable
        hint="Её покажет плашка в углу фото у всех товаров раздела, пока идёт акция, — и у тех, где к подарку добавлены полки. Пусто — плашка возьмёт первое фото подарка (или картинку плашки самого товара, если она есть)."
      />
      <p className={HINT}>
        Пока акция идёт, этот подарок добавляется ко всем товарам раздела — поверх их собственного
        подарка (полки остаются). Карточки товаров править не нужно: после окончания акции подарок
        уйдёт сам.
      </p>

      <p
        role="status"
        className={promo.enabled && over ? 'text-sm text-danger' : 'text-sm text-primary'}
      >
        {status}
      </p>

      <p className={HINT}>
        Ставьте 23:59 последнего дня: в рамке печатается день этой даты («20 DE DICIEMBRE»). Тексты
        акции — в «Тексты сайта» → «Рождество», ключи navidad.gift.*. Пока акция на сайте, таймер в
        первом экране не показывается.
      </p>
      <p className={HINT}>
        На сайте видно сразу после сохранения; для поисковиков — после кнопки «Пересобрать сайт».
      </p>
    </Collapsible>
  );
}
