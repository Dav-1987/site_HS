import { Field, TextArea } from './Field.jsx';
import Collapsible from './Collapsible.jsx';
import { translations } from '../../i18n/translations.js';

// The message the «Reservar por WhatsApp» button types into the chat. Same
// texts as «Тексты сайта» (settings.texts), shown here where the owner looks
// for them. Built by reservationMessage() in src/lib/whatsapp.js.
const MESSAGE = 'order.whatsapp.message';
const GIFTS = 'order.whatsapp.gifts';
const BULBS = 'order.whatsapp.bulbs';
const LINK = 'order.whatsapp.link';
const LANGS = [
  ['es', 'Испанский (ES)'],
  ['en', 'Английский (EN)'],
];

const EXAMPLES = {
  es: {
    message: '¡Hola! Quiero reservar: {item}',
    bulbs: 'bombillas LED',
    link: 'Aquí está el producto: {url}',
  },
  en: {
    message: 'Hi! I’d like to reserve: {item}',
    bulbs: 'LED bulbs',
    link: 'Here is the product: {url}',
  },
};

const Hint = ({ children }) => (
  <p className="mt-1 text-xs leading-relaxed text-primary/75">{children}</p>
);

/** One part of the message, switched on or off for both languages at once. */
function Switch({ label, checked, disabled, onChange }) {
  return (
    <label
      className={`flex items-center gap-2 text-sm text-primary ${disabled ? 'opacity-50' : ''}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-primary"
      />
      {label}
    </label>
  );
}

export default function WhatsAppMessageEditor({
  texts,
  onChange,
  whatsappMessage,
  onSwitchChange,
}) {
  // Every part is on unless /admin switched it off (same rule as mergeSettings).
  const prefillOn = whatsappMessage?.prefill !== false;
  const linkOn = whatsappMessage?.link !== false;
  const giftsOn = whatsappMessage?.gifts !== false;
  const bulbsOn = whatsappMessage?.bulbs !== false;
  const toggle = (key) => (on) => onSwitchChange((v) => ({ ...v, [key]: on }));
  const value = (lang, key) => texts?.[lang]?.[key] ?? '';
  const set = (lang, key, v) => onChange((t) => ({ ...t, [lang]: { ...t?.[lang], [key]: v } }));
  const edited =
    !prefillOn ||
    !linkOn ||
    !giftsOn ||
    !bulbsOn ||
    LANGS.some(([lang]) => [MESSAGE, GIFTS, BULBS, LINK].some((k) => value(lang, k)));

  return (
    <Collapsible title="Сообщение в WhatsApp" summary={edited ? 'изменено' : 'из кода'}>
      <p className="text-xs leading-relaxed text-primary/75">
        Текст, который появляется в чате после нажатия «Reservar por WhatsApp»: клиенту остаётся
        только отправить. Сообщение собирается из четырёх частей, по порядку ниже. Слова в фигурных
        скобках ({'{item}'}, {'{list}'}, {'{url}'}) сайт заменяет сам, их не стирайте. Пустое поле —
        текст по умолчанию (он виден в поле серым).
      </p>
      <Switch label="Заготовленное сообщение" checked={prefillOn} onChange={toggle('prefill')} />
      {!prefillOn && (
        <p className="text-xs leading-relaxed text-primary/75">
          Кнопка откроет пустой чат с магазином: клиент пишет сам. Из чата не будет видно, с какого
          товара он пришёл.
        </p>
      )}
      {prefillOn && (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium text-primary">Что добавлять в сообщение</p>
            <Switch label="Подарки" checked={giftsOn} onChange={toggle('gifts')} />
            <div className="pl-6">
              <Switch
                label="Лампочки в перечне подарков"
                checked={giftsOn && bulbsOn}
                disabled={!giftsOn}
                onChange={toggle('bulbs')}
              />
            </div>
            <Switch
              label="Добавлять в сообщение ссылку на товар"
              checked={linkOn}
              onChange={toggle('link')}
            />
          </div>
          {!linkOn && (
            <p className="text-xs leading-relaxed text-primary/75">
              Без ссылки сообщение не указывает, какой именно товар выбран: тип и размер совпадают у
              многих товаров, и фото в чате не покажется.
            </p>
          )}
          {LANGS.map(([lang, name]) => (
            <div key={lang} className="space-y-4">
              <h4 className="text-sm font-medium text-primary">{name}</h4>
              <div>
                <TextArea
                  label="1. Приветствие"
                  value={value(lang, MESSAGE)}
                  placeholder={translations[lang][MESSAGE]}
                  onChange={(v) => set(lang, MESSAGE, v)}
                />
                <Hint>
                  Первая строка сообщения. <b>{'{item}'}</b> заменяется на тип и размер товара,
                  например «Tocador 100 × 40 × 80 cm». Пример: {EXAMPLES[lang].message}
                </Hint>
              </div>
              {giftsOn && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Field
                      label="2. Подарки"
                      value={value(lang, GIFTS)}
                      placeholder={translations[lang][GIFTS]}
                      onChange={(v) => set(lang, GIFTS, v)}
                    />
                    <Hint>
                      Дописывается в скобках после приветствия, только если у товара есть подарок.{' '}
                      <b>{'{list}'}</b> заменяется на перечень, например «Estantería y bombillas
                      LED».
                    </Hint>
                  </div>
                  {bulbsOn && (
                    <div>
                      <Field
                        label="3. Название лампочек"
                        value={value(lang, BULBS)}
                        placeholder={translations[lang][BULBS]}
                        onChange={(v) => set(lang, BULBS, v)}
                      />
                      <Hint>
                        Как называются бесплатные лампочки в перечне подарков. Пример:{' '}
                        {EXAMPLES[lang].bulbs}
                      </Hint>
                    </div>
                  )}
                </div>
              )}
              {linkOn && (
                <div>
                  <Field
                    label="4. Строка со ссылкой"
                    value={value(lang, LINK)}
                    placeholder={translations[lang][LINK]}
                    onChange={(v) => set(lang, LINK, v)}
                  />
                  <Hint>
                    Отдельная строка под текстом. <b>{'{url}'}</b> заменяется на адрес страницы
                    товара. Оставьте только {'{url}'} или добавьте слова. Пример:{' '}
                    {EXAMPLES[lang].link}
                  </Hint>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </Collapsible>
  );
}
