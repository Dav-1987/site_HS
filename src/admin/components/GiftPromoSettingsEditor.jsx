import { useId } from 'react';
import Collapsible from './Collapsible.jsx';
import Switch from './Switch.jsx';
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
 */
export default function GiftPromoSettingsEditor({ settings, onChange }) {
  const promo = sanitizeGiftPromo(settings.giftPromo);
  const set = (patch) =>
    onChange((s) => ({ ...s, giftPromo: { ...sanitizeGiftPromo(s.giftPromo), ...patch } }));
  const untilId = useId();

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
