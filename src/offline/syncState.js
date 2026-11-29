// Работа с данными на устройстве: не ходить на сервер, если там ничего не
// изменилось.
//
// Сервер ведёт счётчики изменений по разделам (works, tasks, contacts…) —
// их увеличивают триггеры базы при любом изменении (бэкенд: SyncService,
// install/steps/58.sql). GET /api/v1/sync/state отдаёт их одним лёгким
// запросом.
//
// apiCache.js запоминает при каждом ответе сервера версии разделов, от
// которых этот ответ зависит (SECTION_RULES). Пока версии не изменились —
// экран берётся с устройства без запроса; изменился раздел — заново
// загружается только то, что от него зависит.
//
// Версии проверяются не чаще раза в CHECK_INTERVAL и сразу после своих
// изменений. Режим «Только с устройства» — версии не проверяются вовсе,
// всё сохранённое берётся с устройства до нажатия «Синхронизация».
import { reactive } from 'vue'
import { API_BASE_URL } from '@/services/const.js'
import { getToken, getUser } from '@/services/auth.js'

export const CHECK_INTERVAL = 60 * 1000
const CHECK_TIMEOUT = 4000
const STORE_KEY = 'artcrm-sync-state'
const DEVICE_ONLY_KEY = 'artcrm-device-only'

// Адрес API → разделы, от которых зависит ответ. Адреса без правила (админка,
// вход, бекап, история, публичные страницы…) — всегда с сервера, как раньше.
// Зависимости с запасом: лишняя перезагрузка безопаснее устаревших данных.
const W = 'works', A = 'artists', S = 'sales', C = 'collections', L = 'links', E = 'exhibitions'
const K = 'contacts', N = 'notes', T = 'tasks', R = 'reports', F = 'files', D = 'dicts'
const P = 'portfolios', X = 'texts', U = 'team', NF = 'notifications', I = 'inventory'
const SECTION_RULES = [
  [/^\/api\/v1\/(collections|exhibitions)\/public\//, null],
  [/^\/api\/v1\/art\/art-objects(\/|$)/, [W, S, A, D, C, E, K]],
  [/^\/api\/v1\/art\/artists(\/|$)/, [A, W, S, T, N, K, P, C, E, U]],
  [/^\/api\/v1\/art\/(locations|media|serias|statuses|tags)(\/|$)/, [D]],
  [/^\/api\/v1\/collections(\/|$)/, [C, L, W, A, S, D, F]],
  [/^\/api\/v1\/exhibitions(\/|$)/, [E, W, A, S, D, F]],
  [/^\/api\/v1\/contacts(\/|$)/, [K, S, W, A]],
  [/^\/api\/v1\/file\/(list|folder|storage)$/, [F]],
  [/^\/api\/v1\/notes(\/|$)/, [N, A, T, U]],
  [/^\/api\/v1\/notifications(\/|$)/, [NF]],
  [/^\/api\/v1\/portfolios(\/|$)/, [P, A, W, F, E]],
  [/^\/api\/v1\/reports\/(suggested-rates|[^/]+\/export)$/, null],
  [/^\/api\/v1\/reports(\/|$)/, [R, S, W, A, K, U, D]],
  [/^\/api\/v1\/sales(\/|$)/, [S, W, K, U, A]],
  [/^\/api\/v1\/tasks(\/|$)/, [T, A, U, F, N]],
  [/^\/api\/v1\/inventories\/[^/]+\/export$/, null],
  [/^\/api\/v1\/inventories(\/|$)/, [I, W, F, U, D]],
  [/^\/api\/v1\/users\/[^/]+$/, [U]],
  [/^\/api\/v1\/(bio|cv)(\/|$)/, [X, U]],
]

const ALL_SECTIONS = [W, A, S, C, L, E, K, N, T, R, F, D, P, X, U, NF, I]

/** Разделы, от которых зависит ответ по этому адресу (null — всегда с сервера) */
export function sectionsFor(path) {
  for (const [re, sections] of SECTION_RULES) if (re.test(path)) return sections
  return null
}

// === Версии с сервера ===
function readStored() {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

let state = readStored() // { userId, sections, checkedAt }
let pending = null

const currentUserId = () => getUser()?.id || null

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)) } catch { /* нет места — проверим заново */ }
}

async function fetchState() {
  const token = getToken()
  if (!token) return null
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), CHECK_TIMEOUT)
  try {
    const resp = await fetch(`${API_BASE_URL}/api/v1/sync/state`, {
      headers: { Authorization: `Bearer ${token}`, 'x-type': 'desktop' },
      signal: ctrl.signal,
      cache: 'no-store',
    })
    if (!resp.ok) return null
    const data = await resp.json()
    state = { userId: currentUserId(), sections: data?.sections || {}, checkedAt: Date.now() }
    save()
    return state.sections
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Версии разделов: свежие (не старше CHECK_INTERVAL) или null, если узнать
 * не удалось (нет сети, старый сервер) — тогда apiCache работает как раньше.
 */
export async function getVersions() {
  const uid = currentUserId()
  const known = state && state.userId === uid ? state : null
  if (isDeviceOnly()) return known?.sections || null
  if (known && Date.now() - known.checkedAt < CHECK_INTERVAL) return known.sections
  if (!navigator.onLine) return null
  if (!pending) pending = fetchState().finally(() => { pending = null })
  return pending
}

// === Свои изменения ===
// Счётчик своих изменений по разделам — часть версии («серверная.своя»):
// своё изменение сразу делает устаревшими сохранённые ответы, которые от
// него зависят, даже в режиме «Только с устройства» (сервер не спрашиваем).
const LOCAL_KEY = 'artcrm-sync-local'
function readLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')
    return v && v.userId === currentUserId() ? v : { userId: currentUserId(), bumps: {} }
  } catch {
    return { userId: currentUserId(), bumps: {} }
  }
}

/** Изменение по адресу path ушло на сервер — зависящие разделы устарели */
export function markChanged(path) {
  const local = readLocal()
  // изменения по адресам без правила (загрузка файлов и т.п.) — устарело всё
  for (const s of sectionsFor(path) || ALL_SECTIONS) local.bumps[s] = (local.bumps[s] || 0) + 1
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(local)) } catch { /* перезагрузим по серверной версии */ }
}

/** Версии для ответа: { раздел: «серверная.своя» } по нужным разделам */
export function pickVersions(versions, sections) {
  const bumps = readLocal().bumps
  const out = {}
  for (const s of sections) out[s] = `${versions?.[s] ?? '0'}.${bumps[s] || 0}`
  return out
}

/** Последние известные версии (без запроса) — для режима «Только с устройства» */
export function knownVersions() {
  return state && state.userId === currentUserId() ? state.sections : {}
}

export const sameVersions = (a, b) =>
  !!a && !!b && Object.keys(b).every(k => a[k] === b[k])

// «Только с устройства»: серверную часть не сравниваем (сервер не спрашиваем),
// только свои изменения — после них зависящее загружается заново
const localPart = (v) => String(v ?? '').split('.')[1] ?? ''
export const sameLocalVersions = (a, b) =>
  !a || !b || Object.keys(b).every(k => a[k] === undefined || localPart(a[k]) === localPart(b[k]))

/** Свои изменения ушли на сервер — при следующем экране проверить версии заново */
export function invalidateVersions() {
  if (state) {
    state.checkedAt = 0
    save()
  }
}

// вернулись в приложение — проверить, что изменилось, пока его не было
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') invalidateVersions()
  })
}

// === Режим «Только с устройства» ===
function readDeviceOnly() {
  try { return localStorage.getItem(DEVICE_ONLY_KEY) === '1' } catch { return false }
}

// реактивно — для переключателя в профиле и пометки у кнопки «Синхронизация»
export const deviceMode = reactive({ only: readDeviceOnly() })

export const isDeviceOnly = () => deviceMode.only

export function setDeviceOnly(on) {
  deviceMode.only = !!on
  try {
    if (on) localStorage.setItem(DEVICE_ONLY_KEY, '1')
    else localStorage.removeItem(DEVICE_ONLY_KEY)
  } catch { /* не запомнится */ }
  if (!on) invalidateVersions()
}
