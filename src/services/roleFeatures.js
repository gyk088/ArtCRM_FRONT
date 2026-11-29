// Что доступно роли. Коллекционер (частная коллекция): нет продаж, отчётов,
// «Моих художников», портфолио, налогов и сертификатов; цена работы — «цена
// покупки». Сервер закрывает эти разделы и сам (hooks/denyRoles.js) — здесь
// только интерфейс.
import { getUser } from '@/services/auth.js'
import { ROLES } from '@/services/const.js'

export const isCollector = () => getUser()?.role === ROLES.COLLECTOR

/** Продажи, отчёты, комиссия, «кто продал», покупатели, сертификаты */
export const hasSales = () => !isCollector()

// Адреса API, закрытые для коллекционера на сервере (hooks/denyRoles.js):
// «Синхронизация» и предзагрузка их не запрашивают
const COLLECTOR_CLOSED = [
  /^\/api\/v1\/(reports|sales|portfolios)(\/|$)/,
  /^\/api\/v1\/art\/artists\/(summary|[^/]+\/overview)$/,
]

/** Можно ли этой роли запрашивать адрес (для синхронизации / предзагрузки) */
export const canRequest = (url) =>
  !isCollector() || !COLLECTOR_CLOSED.some(re => re.test(String(url).split('?')[0]))

/** Подпись цены работы */
export const priceLabel = () => (isCollector() ? 'Цена покупки' : 'Стоимость')
