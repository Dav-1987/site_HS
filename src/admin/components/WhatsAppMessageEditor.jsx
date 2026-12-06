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

export default function WhatsAppMessageEditor({ texts, onChange, whatsappMessage, onLinkChange }) {
  const linkOn = whatsappMessage?.link !== false;
  const value = (lang, key) => texts?.[lang]?.[key] ?? '';
  const set = (lang, key, v) => onChange((t) => ({ ...t, [lang]: { ...t?.[lang], [key]: v } }));
  const edited =
    !linkOn || LANGS.some(([lang]) => [MESSAGE, GIFTS, BULBS, LINK].some((k) => value(lang, k)));

  return (
    <Collapsible title="Сообщение в WhatsApp" summary={edited ? 'изменено' : 'из кода'}>
      <p className="text-xs leading-relaxed text-primary/75">
        Текст, который появляется в чате после нажатия «Reservar por WhatsApp». Клиенту остаётся
        только отправить. В тексте приветствия оставьте <b>{'{item}'}</b>: туда подставляются тип и
        размер товара. В «подарках» — <b>{'{list}'}</b>: туда подставляется перечень подарков.
        Пустое поле — текст по умолчанию.
      </p>
      <label className="flex items-center gap-2 text-sm text-primary">
        <input
          type="checkbox"
          checked={linkOn}
          onChange={(e) => {
            const link = e.target.checked;
            onLinkChange((v) => ({ ...v, link }));
          }}
          className="h-4 w-4 shrink-0 accent-primary"
        />
        Добавлять в сообщение ссылку на товар
      </label>
      {!linkOn && (
        <p className="text-xs leading-relaxed text-primary/75">
          Без ссылки сообщение не указывает, какой именно товар выбран: тип и размер совпадают у
          многих товаров, и фото в чате не покажется.
        </p>
      )}
      {LANGS.map(([lang, name]) => (
        <div key={lang} className="space-y-3">
          <h4 className="text-sm font-medium text-primary">{name}</h4>
          <TextArea
            label="Приветствие"
            value={value(lang, MESSAGE)}
            placeholder={translations[lang][MESSAGE]}
            onChange={(v) => set(lang, MESSAGE, v)}
          />
          {linkOn && (
            <Field
              label="Строка со ссылкой: {url} — адрес товара"
              value={value(lang, LINK)}
              placeholder={translations[lang][LINK]}
              onChange={(v) => set(lang, LINK, v)}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Подарки (если есть)"
              value={value(lang, GIFTS)}
              placeholder={translations[lang][GIFTS]}
              onChange={(v) => set(lang, GIFTS, v)}
            />
            <Field
              label="Название «лампочек»"
              value={value(lang, BULBS)}
              placeholder={translations[lang][BULBS]}
              onChange={(v) => set(lang, BULBS, v)}
            />
          </div>
        </div>
      ))}
    </Collapsible>
  );
}
