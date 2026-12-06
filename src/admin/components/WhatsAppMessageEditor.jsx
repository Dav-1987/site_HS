import { Field, TextArea } from './Field.jsx';
import Collapsible from './Collapsible.jsx';
import { translations } from '../../i18n/translations.js';

// The message the «Reservar por WhatsApp» button types into the chat. Same
// texts as «Тексты сайта» (settings.texts), shown here where the owner looks
// for them. Built by reservationMessage() in src/lib/whatsapp.js.
const MESSAGE = 'order.whatsapp.message';
const GIFTS = 'order.whatsapp.gifts';
const BULBS = 'order.whatsapp.bulbs';
const LANGS = [
  ['es', 'Испанский (ES)'],
  ['en', 'Английский (EN)'],
];

export default function WhatsAppMessageEditor({ texts, onChange }) {
  const value = (lang, key) => texts?.[lang]?.[key] ?? '';
  const set = (lang, key, v) => onChange((t) => ({ ...t, [lang]: { ...t?.[lang], [key]: v } }));
  const edited = LANGS.some(([lang]) => [MESSAGE, GIFTS, BULBS].some((k) => value(lang, k)));

  return (
    <Collapsible title="Сообщение в WhatsApp" summary={edited ? 'изменено' : 'из кода'}>
      <p className="text-xs leading-relaxed text-primary/75">
        Текст, который появляется в чате после нажатия «Reservar por WhatsApp». Клиенту остаётся
        только отправить. В тексте приветствия оставьте <b>{'{item}'}</b>: туда подставляются тип и
        размер товара. В «подарках» — <b>{'{list}'}</b>: туда подставляется перечень подарков.
        Ссылка на товар добавляется в конец сама. Пустое поле — текст по умолчанию.
      </p>
      {LANGS.map(([lang, name]) => (
        <div key={lang} className="space-y-3">
          <h4 className="text-sm font-medium text-primary">{name}</h4>
          <TextArea
            label="Приветствие"
            value={value(lang, MESSAGE)}
            placeholder={translations[lang][MESSAGE]}
            onChange={(v) => set(lang, MESSAGE, v)}
          />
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
