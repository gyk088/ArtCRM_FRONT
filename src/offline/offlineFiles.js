// Файлы (фото работ, обложки ссылок), загруженные без интернета.
//
// Файл встаёт в очередь (outbox.js, вместе с самим содержимым — IndexedDB
// хранит File/Blob) и получает временный id. Чтобы его было видно сразу и
// после перезагрузки, содержимое кладётся в кеши картинок service worker'а
// по тем же адресам, по которым приложение показывает обычные файлы:
// /files/<id>.<ext> и /files/thumbs/<id>.webp (стратегия CacheFirst — см.
// vite.config.js). Экраны ничего об этом не знают. После синхронизации
// временный id заменяется настоящим, и картинки грузятся с сервера.
import { idbGet, idbPut, idbGetAll } from './db.js'
import { fileUrl, thumbUrl } from '@/services/const.js'

const META_PREFIX = 'offline-file:'

const fileExt = (name) => {
  const m = /\.([a-z0-9]{1,8})$/i.exec(String(name || ''))
  return m ? m[1].toLowerCase() : ''
}

/** Описание файла «как от сервера» для файла, выбранного без сети */
export function describeOfflineFile(tempId, file, { name, comment, userId }) {
  return {
    id: tempId,
    filename: file.name || 'file',
    comment: comment || '',
    name: name || file.name || 'file',
    encoding: '7bit',
    mimetype: file.type || 'application/octet-stream',
    ext: fileExt(file.name),
    size: file.size || 0,
    ctime: new Date().toISOString(),
    user_id: userId ?? null,
    folder_id: null,
    order_num: null,
    _pending: true,
  }
}

/** Положить содержимое в кеши картинок и запомнить описание файла */
export async function storeOfflineFile(meta, file) {
  await idbPut('meta', meta, META_PREFIX + meta.id).catch(() => {})
  if (!('caches' in window) || !String(meta.mimetype).startsWith('image/')) return
  const headers = { 'Content-Type': meta.mimetype, 'Content-Length': String(meta.size) }
  try {
    const images = await caches.open('artcrm-images')
    await images.put(fileUrl(meta), new Response(file, { headers }))
    const thumb = thumbUrl(meta)
    if (thumb) {
      const thumbs = await caches.open('artcrm-thumbs')
      await thumbs.put(thumb, new Response(file, { headers }))
    }
  } catch {
    // нет места — картинку увидят после синхронизации
  }
}

/** Файл ушёл на сервер — описание по временному id больше не нужно */
export async function forgetOfflineFile(tempId) {
  await idbPut('meta', null, META_PREFIX + tempId).catch(() => {})
}

const asFileRef = (f) => ({
  id: f.id,
  ext: f.ext,
  name: f.name ?? null,
  url: fileUrl(f),
  thumb_url: thumbUrl(f),
  ...(f._pending ? { _pending: true } : {}),
})

/**
 * Описание файла по id — для записей, созданных без сети (обложка работы
 * приходит только как avatar_id): файл, загруженный без сети, иначе из
 * сохранённых на устройстве ответов (списки файлов, работ).
 */
export async function findFileRef(id, hints = []) {
  if (!id) return null
  for (const h of hints) if (h && h.id === id && h.ext) return asFileRef(h)
  const pending = await idbGet('meta', META_PREFIX + id).catch(() => null)
  if (pending) return asFileRef(pending)
  const responses = await idbGetAll('responses').catch(() => [])
  for (const r of responses) {
    const raw = typeof r?.data === 'string' ? r.data : JSON.stringify(r?.data ?? '')
    if (!raw.includes(id)) continue
    const found = findInTree(typeof r.data === 'string' ? safeParse(r.data) : r.data, id)
    if (found) return asFileRef(found)
  }
  return null
}

function safeParse(s) {
  try { return JSON.parse(s) } catch { return null }
}

function findInTree(node, id, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 6) return null
  if (!Array.isArray(node) && node.id === id && typeof node.ext === 'string' && node.ext) return node
  for (const v of Object.values(node)) {
    const hit = v && typeof v === 'object' ? findInTree(v, id, depth + 1) : null
    if (hit) return hit
  }
  return null
}
