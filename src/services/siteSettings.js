// Публичные настройки сайта (Админ-панель → «Настройки сайта»): цены и тексты
// лендинга, контакты, режим регистрации, обслуживание, объявление.
//
// GET /api/v1/settings/public — без входа. Пока ответа нет (или сервер
// недоступен) действуют значения по умолчанию — те же, что в коде до
// появления настроек, поэтому страницы не мигают и не ломаются. Последний
// ответ запоминается на устройстве (localStorage) — при следующем открытии
// он показывается сразу, а без сети ответ отдаёт офлайн-кеш API.
import { reactive } from 'vue'
import apiClient from '@/services/api.js'
import { maintenance, reportMaintenance } from '@/services/maintenance.js'

export const CURRENCIES = {
  USD: { symbol: '$', in: 'долларах США', label: 'Доллар США ($)' },
  EUR: { symbol: '€', in: 'евро', label: 'Евро (€)' },
  RUB: { symbol: '₽', in: 'рублях', label: 'Рубль (₽)' },
  BYN: { symbol: 'Br', in: 'белорусских рублях', label: 'Белорусский рубль (Br)' },
  KZT: { symbol: '₸', in: 'тенге', label: 'Тенге (₸)' },
}

export const DEFAULT_PUBLIC = {
  landing: { enabled: true, home: 'auth' },
  pricing: {
    currency: 'USD',
    symbolPosition: 'before',
    artist: 3,
    manager: 15,
    managerUnlimited: 25,
    managerLimit: 50,
    gallery: 30,
    galleryManager: 15,
    galleryManagersDefault: 2,
    // тариф «Коллекционер» — со своей валютой (остальные — в currency)
    collector: 1500,
    collectorCurrency: 'RUB',
  },
  texts: null,
  contacts: { email: '', telegram: '', phone: '' },
  registration: { mode: 'open', roles: ['artist'] },
  maintenance: { enabled: false, text: '' },
  announcement: { enabled: false, text: '', type: 'info', version: 0 },
}

const STORE_KEY = 'artcrm-site-settings'

function readStored() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

function merge(data) {
  const out = {}
  for (const [k, def] of Object.entries(DEFAULT_PUBLIC)) {
    const v = data?.[k]
    out[k] = def && typeof def === 'object' && v && typeof v === 'object' ? { ...def, ...v } : (v ?? def)
  }
  return out
}

export const site = reactive({
  loaded: false, // пришёл ответ сервера в этот раз
  ...merge(readStored()),
})

let pending = null

/** Загрузить настройки (один раз; force — заново) */
export function loadSiteSettings(force = false) {
  if (pending && !force) return pending
  pending = apiClient
    .get('/api/v1/settings/public')
    .then(({ data, headers }) => {
      Object.assign(site, merge(data))
      site.loaded = true
      // ответ из офлайн-кеша — не запоминаем как свежий
      if (!headers?.['x-offline']) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(data)) } catch { /* нет места — не страшно */ }
      }
      return site
    })
    .catch(() => site)
  return pending
}

// === Цены ===

// Цена в другой валюте, чем основная (тариф «Коллекционер»): знак — как
// принято для этой валюты, а не по настройке основной (₽ — после числа, $ — перед)
const SYMBOL_AFTER = new Set(['RUB', 'BYN', 'KZT'])

export function formatPrice(amount, pricing = site.pricing, currency = pricing.currency) {
  const cur = CURRENCIES[currency] || CURRENCIES.USD
  if (currency !== pricing.currency) pricing = { ...pricing, symbolPosition: SYMBOL_AFTER.has(currency) ? 'after' : 'before' }
  // 1 200 ₽, 2,5 € — с разделителем тысяч (неразрывный пробел)
  const n = (Math.round(Number(amount || 0) * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }).replace(/\s/g, '\u00a0')
  return pricing.symbolPosition === 'after' ? `${n} ${cur.symbol}` : `${cur.symbol}${n}`
}

/** Подстановки цен в текстах лендинга: «Тарифы от {min_price}» → «Тарифы от $3» */
export function fillText(text, extra = {}, pricing = site.pricing) {
  if (typeof text !== 'string' || !text.includes('{')) return text ?? ''
  const p = pricing
  const values = {
    artist: formatPrice(p.artist, p),
    manager: formatPrice(p.manager, p),
    manager_unlimited: formatPrice(p.managerUnlimited, p),
    gallery: formatPrice(p.gallery, p),
    gallery_manager: formatPrice(p.galleryManager, p),
    // самая низкая — среди тарифов основной валюты (коллекционер — в своей, не смешиваем)
    min_price: formatPrice(Math.min(p.artist, p.manager, p.managerUnlimited, p.gallery), p),
    collector: formatPrice(p.collector ?? 1500, p, p.collectorCurrency || 'RUB'),
    manager_limit: String(p.managerLimit),
    currency_in: (CURRENCIES[p.currency] || CURRENCIES.USD).in,
    ...extra,
  }
  return text.replace(/\{([a-z_]+)\}/g, (m, k) => (k in values ? values[k] : m))
}

export const PLACEHOLDERS = [
  ['{artist}', 'цена «Художник»'],
  ['{manager}', 'цена «Менеджер»'],
  ['{manager_unlimited}', 'цена «Менеджер без ограничений»'],
  ['{gallery}', 'цена «Галерея»'],
  ['{gallery_manager}', 'цена менеджера в галерее'],
  ['{collector}', 'цена «Коллекционер» (в своей валюте)'],
  ['{min_price}', 'самая низкая цена'],
  ['{manager_limit}', 'лимит художников у менеджера'],
  ['{currency_in}', '«долларах США», «рублях»…'],
  ['{name}', 'имя из заявки (только в тексте после отправки)'],
]

/** Подписи тарифов (форма заявки) */
export function planLabels(pricing = site.pricing) {
  const f = (n) => formatPrice(n, pricing)
  return {
    artist: `Художник — ${f(pricing.artist)}/мес`,
    manager: `Менеджер, до ${pricing.managerLimit} художников — ${f(pricing.manager)}/мес`,
    manager_unlimited: `Менеджер без ограничений — ${f(pricing.managerUnlimited)}/мес`,
    gallery: `Галерея — ${f(pricing.gallery)}/мес + ${f(pricing.galleryManager)} за менеджера`,
    collector: `Коллекционер — ${formatPrice(pricing.collector ?? 1500, pricing, pricing.collectorCurrency || 'RUB')}/мес`,
  }
}

// === Режим обслуживания === (состояние — services/maintenance.js)
export { maintenance, reportMaintenance }

/** Проверить, закончилось ли обслуживание */
export async function recheckMaintenance() {
  await loadSiteSettings(true)
  if (!site.loaded) return maintenance.active
  if (!site.maintenance.enabled) maintenance.active = false
  else maintenance.text = site.maintenance.text || maintenance.text
  return maintenance.active
}
