// Полная синхронизация по кнопке «Синхронизация».
//
//   1. отправляем изменения, сделанные без интернета (sync.js);
//   2. загружаем на устройство ВСЕ данные: списки и карточки каждой работы,
//      ссылки, выставки, контакта, заметки, художника, отчёта, доски задач
//      (ответы сохраняет кеш API — apiCache.js);
//   3. считаем размер картинок (миниатюры / оригиналы) и спрашиваем, что
//      скачать;
//   4. скачиваем выбранное прямо в кеш service worker'а (те же кеши
//      artcrm-thumbs / artcrm-images, из которых он отдаёт картинки офлайн).
//      Положенные так файлы не вытесняются лимитом записей кеша.
import { canRequest } from '@/services/roleFeatures.js'
import { reactive } from 'vue'
import apiClient from '@/services/api.js'
import { getToken } from '@/services/auth.js'
import { idbGet, idbPut } from './db.js'
import { syncNow, syncState } from './sync.js'
import { LISTS } from './prefetch.js'

const THUMB_CACHE = 'artcrm-thumbs'
const IMAGE_CACHE = 'artcrm-images'
const DATA_CONCURRENCY = 6
const IMAGE_CONCURRENCY = 4
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'])

// дополнительные списки, которых нет в фоновой подготовке
const EXTRA_LISTS = [
  '/api/v1/art/artists/summary',
  '/api/v1/art/artists/byline-options',
  '/api/v1/reports/sold-works',
  '/api/v1/notifications',
]

// карточки: из какого списка брать id и какие адреса загрузить для каждой записи
const DETAILS = [
  { list: '/api/v1/art/art-objects', urls: id => [`/api/v1/art/art-objects/${id}`, `/api/v1/sales/art/${id}/list`] },
  { list: '/api/v1/collections', urls: id => [`/api/v1/collections/${id}`] },
  { list: '/api/v1/exhibitions', urls: id => [`/api/v1/exhibitions/${id}`] },
  { list: '/api/v1/contacts', urls: id => [`/api/v1/contacts/${id}`] },
  { list: '/api/v1/notes', urls: id => [`/api/v1/notes/${id}`] },
  { list: '/api/v1/art/artists', urls: id => [`/api/v1/art/artists/${id}`, `/api/v1/art/artists/${id}/overview`] },
  { list: '/api/v1/reports', urls: id => [`/api/v1/reports/${id}`, `/api/v1/reports/${id}/data`] },
  { list: '/api/v1/tasks/boards', urls: id => [`/api/v1/tasks/boards/${id}`] },
  // инвентаризации — чтобы сканировать и отмечать без сети
  { list: '/api/v1/inventories', urls: id => [`/api/v1/inventories/${id}`] },
]

export const fullSync = reactive({
  open: false,
  // idle | send | data | choose | images | done | error
  phase: 'idle',
  done: 0,
  total: 0,
  bytesDone: 0,
  bytesTotal: 0,
  failed: 0,
  // что нашлось для скачивания (см. countImages)
  images: null,
  // место на устройстве { usage, quota } (если браузер говорит)
  storage: null,
  problems: 0,
  error: '',
  lastAt: null,
  // время последней синхронизации прочитано с устройства (до этого lastAt
  // ещё не известно — подсказку «сделайте синхронизацию» не показываем)
  lastAtLoaded: false,
  cancelled: false,
})

idbGet('meta', 'fullSyncAt')
  .then(t => { fullSync.lastAt = t || null })
  .catch(() => {})
  .finally(() => { fullSync.lastAtLoaded = true })

const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d?.items) ? d.items : Array.isArray(d?.rows) ? d.rows : [])

// все файлы-картинки в ответе: объекты вида { id, ext, url, thumb_url }
function collectFiles(data, out, depth = 0) {
  if (!data || typeof data !== 'object' || depth > 8) return
  if (Array.isArray(data)) {
    for (const x of data) collectFiles(x, out, depth + 1)
    return
  }
  if (typeof data.id === 'string' && typeof data.url === 'string' && (data.thumb_url || data.ext)) {
    if (!out.has(data.id)) out.set(data.id, { id: data.id, url: data.url, thumb: data.thumb_url || null, ext: String(data.ext || '').toLowerCase() })
  }
  for (const v of Object.values(data)) if (v && typeof v === 'object') collectFiles(v, out, depth + 1)
}

async function pool(items, n, fn) {
  const queue = [...items]
  const worker = async () => {
    while (queue.length && !fullSync.cancelled) await fn(queue.shift())
  }
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, worker))
}

// GET с сервера (ответ сохранит кеш API). Ответ «из сохранённого» — не успех.
async function load(url, files) {
  try {
    // «Синхронизация» — всё заново с сервера, даже если версии разделов не менялись
    const resp = await apiClient.get(url, { forceNetwork: true })
    if (resp.headers?.['x-offline']) throw new Error('offline')
    collectFiles(resp.data, files)
    return resp.data
  } catch {
    fullSync.failed++
    return null
  } finally {
    fullSync.done++
  }
}

async function cachedUrls(name) {
  try {
    const cache = await caches.open(name)
    return new Set((await cache.keys()).map(r => r.url))
  } catch {
    return new Set()
  }
}

async function readStorage() {
  try {
    const est = await navigator.storage?.estimate?.()
    fullSync.storage = est ? { usage: est.usage || 0, quota: est.quota || 0 } : null
  } catch {
    fullSync.storage = null
  }
}

// Размеры картинок: сколько всего и сколько ещё не на устройстве
async function countImages(files) {
  const list = [...files.values()]
  const sizes = new Map()
  for (let i = 0; i < list.length; i += 5000) {
    try {
      const { data } = await apiClient.post('/api/v1/file/sizes', { ids: list.slice(i, i + 5000).map(f => f.id) }, { offlineQueue: false })
      for (const f of data?.files || []) sizes.set(f.id, f)
    } catch {
      // размеры неизвестны — покажем только количество
    }
  }
  const haveThumbs = await cachedUrls(THUMB_CACHE)
  const haveImages = await cachedUrls(IMAGE_CACHE)
  const abs = (u) => new URL(u, window.location.href).href

  const thumbs = { count: 0, bytes: 0, todo: [], todoBytes: 0 }
  const originals = { count: 0, bytes: 0, todo: [], todoBytes: 0 }
  for (const f of list) {
    const s = sizes.get(f.id)
    if (f.thumb) {
      const size = s?.thumb_size ?? 0
      thumbs.count++
      thumbs.bytes += size
      if (!haveThumbs.has(abs(f.thumb))) { thumbs.todo.push({ url: f.thumb, size, cache: THUMB_CACHE }); thumbs.todoBytes += size }
    }
    if (IMAGE_EXTS.has(f.ext)) {
      const size = s?.size ?? 0
      originals.count++
      originals.bytes += size
      if (!haveImages.has(abs(f.url))) { originals.todo.push({ url: f.url, size, cache: IMAGE_CACHE }); originals.todoBytes += size }
    }
  }
  return { thumbs, originals }
}

/** Кнопка «Синхронизация»: шаги 1–3, дальше ждём выбора (chooseImages) */
export async function startFullSync() {
  fullSync.open = true
  if (['send', 'data', 'images'].includes(fullSync.phase)) return // уже идёт
  Object.assign(fullSync, { done: 0, total: 0, bytesDone: 0, bytesTotal: 0, failed: 0, images: null, error: '', problems: 0, cancelled: false })

  if (!navigator.onLine || !getToken()) {
    fullSync.phase = 'error'
    fullSync.error = 'Нет интернета. Синхронизация возможна только при подключении к сети.'
    return
  }
  // попросить браузер не стирать сохранённое при нехватке места
  navigator.storage?.persist?.().catch(() => {})

  try {
    // 1. изменения, сделанные без интернета
    fullSync.phase = 'send'
    await syncNow()
    fullSync.problems = syncState.items.filter(i => i.status !== 'pending').length

    // 2. все данные
    fullSync.phase = 'data'
    const files = new Map()
    // разделы, закрытые для роли (коллекционер: отчёты, продажи…), не запрашиваем
    const lists = [...LISTS, ...EXTRA_LISTS].filter(canRequest)
    fullSync.total = lists.length
    const listData = {}
    await pool(lists, DATA_CONCURRENCY, async (url) => { listData[url] = await load(url, files) })
    if (fullSync.cancelled) return cancelled()

    const detailUrls = []
    for (const d of DETAILS) {
      for (const item of asList(listData[d.list])) if (item?.id) detailUrls.push(...d.urls(item.id).filter(canRequest))
    }
    fullSync.total += detailUrls.length
    await pool(detailUrls, DATA_CONCURRENCY, (url) => load(url, files))
    if (fullSync.cancelled) return cancelled()
    await idbPut('meta', Date.now(), 'prefetchedAt').catch(() => {})

    // 3. картинки: сколько займут — спрашиваем
    fullSync.images = await countImages(files)
    await readStorage()
    fullSync.phase = 'choose'
  } catch (e) {
    fullSync.phase = 'error'
    fullSync.error = e?.message || 'Не удалось синхронизировать'
  }
}

function cancelled() {
  fullSync.phase = 'idle'
  fullSync.open = false
}

/**
 * Скачать картинки на устройство
 * @param {'none'|'thumbs'|'all'} what
 */
export async function chooseImages(what) {
  const { thumbs, originals } = fullSync.images || { thumbs: { todo: [] }, originals: { todo: [] } }
  const todo = what === 'none' ? [] : what === 'thumbs' ? thumbs.todo : [...thumbs.todo, ...originals.todo]
  Object.assign(fullSync, { phase: 'images', done: 0, total: todo.length, bytesDone: 0, bytesTotal: todo.reduce((s, f) => s + f.size, 0), failed: 0, cancelled: false })

  const opened = {}
  const cacheFor = async (name) => (opened[name] ||= await caches.open(name))
  let quotaHit = false
  try {
    await pool(todo, IMAGE_CONCURRENCY, async (f) => {
      if (quotaHit || !navigator.onLine) { fullSync.cancelled = true; return }
      try {
        const resp = await fetch(f.url, { credentials: 'same-origin' })
        if (!resp.ok) throw new Error(String(resp.status))
        await (await cacheFor(f.cache)).put(f.url, resp)
      } catch (e) {
        if (e?.name === 'QuotaExceededError') quotaHit = true
        fullSync.failed++
      } finally {
        fullSync.done++
        fullSync.bytesDone += f.size
      }
    })
  } catch {
    // caches недоступен (приватный режим и т.п.)
    fullSync.failed = todo.length
  }

  await readStorage()
  if (quotaHit) {
    fullSync.phase = 'error'
    fullSync.error = 'На устройстве закончилось место. Часть картинок не сохранена — освободите место или выберите только миниатюры.'
    return
  }
  if (!navigator.onLine) {
    fullSync.phase = 'error'
    fullSync.error = 'Пропал интернет. Загруженное сохранено — нажмите «Синхронизация» ещё раз, чтобы докачать остальное.'
    return
  }
  if (fullSync.cancelled) return cancelled()
  fullSync.lastAt = Date.now()
  await idbPut('meta', fullSync.lastAt, 'fullSyncAt').catch(() => {})
  fullSync.phase = 'done'
}

export function cancelFullSync() {
  fullSync.cancelled = true
  if (fullSync.phase === 'choose' || fullSync.phase === 'done' || fullSync.phase === 'error') {
    fullSync.phase = 'idle'
    fullSync.open = false
  }
}
