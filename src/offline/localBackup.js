// Бекап с устройства: ZIP собирается прямо в браузере из того, что
// «Синхронизация» загрузила на устройство (IndexedDB + кеши картинок), — без
// сервера и без интернета.
//
// В архиве:
//   Работы.csv, Художники.csv, Контакты.csv, Ссылки.csv, Выставки.csv,
//   Заметки.csv — таблицы для Excel (UTF-8, разделитель «;»);
//   data.json   — все сохранённые на устройстве ответы сервера целиком;
//   files/      — картинки, сохранённые на устройстве (оригинал, если скачан,
//                 иначе миниатюра); какая к какой работе — в Работы.csv;
//   README.txt.
//
// Кому доступно — как серверный бекап: всем, кроме менеджеров галереи (их
// данные входят в бекап галереи).
import { zip } from 'fflate'
import { idbGet, idbGetAll, idbGetAllKeys } from './db.js'
import { getUser } from '@/services/auth.js'
import { ROLES } from '@/services/const.js'

export const canLocalBackup = () => {
  const u = getUser()
  return !!u && !(u.role === ROLES.MANAGER && u.managed_by_gallery_id)
}

const enc = new TextEncoder()
const parse = (d) => {
  if (typeof d !== 'string') return d
  try { return JSON.parse(d) } catch { return null }
}

/** Сохранённые ответы текущего пользователя: { адрес: данные } */
async function cachedResponses() {
  const uid = getUser()?.id || 'anon'
  const [keys, values] = await Promise.all([idbGetAllKeys('responses'), idbGetAll('responses')])
  const out = {}
  keys.forEach((k, i) => {
    const key = String(k)
    if (!key.startsWith(uid + '|')) return
    const data = parse(values[i]?.data)
    if (data !== null && data !== undefined) out[key.slice(uid.length + 1)] = data
  })
  return out
}

/** Что есть на устройстве: дата синхронизации, сколько данных и картинок */
export async function localBackupInfo() {
  const [syncedAt, responses] = await Promise.all([idbGet('meta', 'fullSyncAt').catch(() => null), cachedResponses().catch(() => ({}))])
  const works = Array.isArray(responses['/api/v1/art/art-objects']) ? responses['/api/v1/art/art-objects'].length : 0
  const images = await countCachedImages()
  return { syncedAt: syncedAt || null, responses: Object.keys(responses).length, works, images }
}

async function countCachedImages() {
  if (!('caches' in window)) return 0
  try {
    const keys = await (await caches.open('artcrm-images')).keys()
    return keys.length
  } catch {
    return 0
  }
}

// === CSV ===
const cell = (v) => {
  if (v === null || v === undefined) return ''
  const s = Array.isArray(v) ? v.join(', ') : String(v)
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csv = (head, rows) => '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n')
const byId = (list) => Object.fromEntries((Array.isArray(list) ? list : []).map(x => [x.id, x]))
const date = (t) => (t ? new Date(t).toLocaleDateString('ru-RU') : '')

function tables(r) {
  const artists = byId(r['/api/v1/art/artists'])
  const statuses = byId(r['/api/v1/art/statuses'])
  const locations = byId(r['/api/v1/art/locations'])
  const serias = byId(r['/api/v1/art/serias'])
  const media = byId(r['/api/v1/art/media'])
  const tags = byId(r['/api/v1/art/tags'])
  const name = (map, id) => map[id]?.name || ''
  const works = Array.isArray(r['/api/v1/art/art-objects']) ? r['/api/v1/art/art-objects'] : []
  const fileName = (f) => (f?.id ? `files/${f.id}.${f.ext}` : '')
  const out = {}
  out['Работы.csv'] = csv(
    ['Название', 'Художник', 'Техника', 'Размер', 'Год', 'Медиа', 'Серия', 'Статус', 'Локация', 'Теги', 'Цена', 'Валюта', 'Тираж', 'Штрихкод', 'Описание', 'Обложка', 'Доп. изображения', 'Создана', 'ID'],
    works.map(w => {
      const detail = r[`/api/v1/art/art-objects/${w.id}`]
      return [w.name, name(artists, w.artist), w.technique, w.size, w.year, name(media, w.media), name(serias, w.seria), name(statuses, w.status),
        name(locations, w.location), (w.tags || []).map(t => tags[t]?.name || t), w.price, w.currency, w.edition, w.barcode, w.description,
        fileName(w.avatar), (detail?.images || []).map(fileName).filter(Boolean), date(w.ctime), w.id]
    }),
  )
  out['Художники.csv'] = csv(['Имя', 'Город', 'Год рождения', 'Телефон', 'Email', 'Мессенджер', 'О художнике', 'ID'],
    Object.values(artists).map(a => [a.name, a.city, a.birth_year, a.phone, a.email, a.messenger, a.bio, a.id]))
  out['Контакты.csv'] = csv(['Имя', 'Компания', 'Город', 'Телефон', 'Email', 'Мессенджер', 'День рождения', 'Заметки', 'ID'],
    (r['/api/v1/contacts'] || []).map(c => [c.name, c.company, c.city, c.phone, c.email, c.messenger, c.birthday, c.notes, c.id]))
  const workName = (id) => byId(works)[id]?.name || id
  out['Ссылки.csv'] = csv(['Название', 'Подзаголовок', 'Описание', 'Работы', 'Просмотров', 'Создана', 'ID'],
    (r['/api/v1/collections'] || []).map(c => [c.name, c.subtitle, c.description, (c.works || []).map(workName), c.viewStats?.total, date(c.ctime), c.id]))
  out['Выставки.csv'] = csv(['Название', 'Подзаголовок', 'Место', 'Начало', 'Окончание', 'Описание', 'Работы', 'ID'],
    (r['/api/v1/exhibitions'] || []).map(e => [e.name, e.subtitle, e.venue, e.startDate, e.endDate, e.description, (e.works || []).map(workName), e.id]))
  out['Заметки.csv'] = csv(['Заголовок', 'Текст', 'Изменена', 'ID'],
    (r['/api/v1/notes'] || []).map(n => {
      const full = r[`/api/v1/notes/${n.id}`]
      const text = String(full?.content || n.preview || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      return [n.title, text, date(n.utime), n.id]
    }))
  return { out, works }
}

// все файлы-картинки, упомянутые в данных: { id → { id, ext } }
function referencedFiles(data, out = new Map(), depth = 0) {
  if (!data || typeof data !== 'object' || depth > 8) return out
  if (Array.isArray(data)) {
    for (const x of data) referencedFiles(x, out, depth + 1)
    return out
  }
  if (typeof data.id === 'string' && typeof data.ext === 'string' && data.ext && (data.url || data.thumb_url)) {
    out.set(data.id, { id: data.id, ext: data.ext.toLowerCase(), url: data.url, thumb: data.thumb_url })
  }
  for (const v of Object.values(data)) if (v && typeof v === 'object') referencedFiles(v, out, depth + 1)
  return out
}

/**
 * Собрать и скачать ZIP.
 * @param {{ withImages?: boolean, onProgress?: (text: string, pct: number) => void }} opts
 * @return {Promise<{ size: number, images: number, works: number }>}
 */
export async function downloadLocalBackup({ withImages = true, onProgress = () => {} } = {}) {
  if (!canLocalBackup()) throw new Error('Ваши данные входят в бекап галереи — его делает галерея')
  onProgress('Читаю данные с устройства…', 5)
  const responses = await cachedResponses()
  if (!Object.keys(responses).length) throw new Error('На устройстве ещё нет данных — сначала нажмите «Синхронизация»')
  const syncedAt = await idbGet('meta', 'fullSyncAt').catch(() => null)
  const user = getUser()
  const { out, works } = tables(responses)

  const files = {}
  for (const [fname, text] of Object.entries(out)) files[fname] = enc.encode(text)
  files['data.json'] = enc.encode(JSON.stringify({
    created_at: new Date().toISOString(),
    source: 'device',
    synced_at: syncedAt ? new Date(syncedAt).toISOString() : null,
    account: user ? { id: user.id, name: [user.name, user.surname].filter(Boolean).join(' '), role: user.role } : null,
    responses,
  }, null, 1))

  let images = 0
  if (withImages && 'caches' in window) {
    const refs = [...referencedFiles(responses).values()]
    const [orig, thumbs] = await Promise.all([caches.open('artcrm-images'), caches.open('artcrm-thumbs')])
    for (let i = 0; i < refs.length; i++) {
      const f = refs[i]
      if (i % 10 === 0) onProgress(`Картинки: ${i} из ${refs.length}`, 10 + Math.round((i / Math.max(refs.length, 1)) * 70))
      const hit = (f.url && await orig.match(f.url)) || (f.thumb && await thumbs.match(f.thumb))
      if (!hit) continue
      try {
        const isThumb = !(f.url && (await orig.match(f.url)))
        const buf = new Uint8Array(await hit.arrayBuffer())
        files[`files/${f.id}.${isThumb ? 'webp' : f.ext}`] = [buf, { level: 0 }] // картинки уже сжаты
        images++
      } catch { /* пропускаем */ }
    }
  }

  const synced = syncedAt ? new Date(syncedAt).toLocaleString('ru-RU') : 'неизвестно'
  files['README.txt'] = enc.encode([
    'Бекап ArtCRM с устройства',
    '',
    `Собран: ${new Date().toLocaleString('ru-RU')}`,
    `Данные на устройстве — по состоянию на последнюю синхронизацию: ${synced}.`,
    'Изменения коллег после этой синхронизации в бекап не вошли.',
    '',
    'Работы.csv, Художники.csv, Контакты.csv, Ссылки.csv, Выставки.csv, Заметки.csv — таблицы для Excel.',
    'data.json — все данные, сохранённые на устройстве, целиком.',
    withImages
      ? `files/ — картинки, сохранённые на устройстве (${images} шт.): оригинал, если скачан при синхронизации, иначе миниатюра (.webp). Какой файл к какой работе — в Работы.csv, колонки «Обложка» и «Доп. изображения».`
      : 'Картинки в этот бекап не включены.',
    '',
    'Полный бекап с сервера (все файлы в оригинале) — раздел «Бекап» → «Файлы».',
  ].join('\r\n'))

  onProgress('Упаковываю архив…', 85)
  const zipped = await new Promise((resolve, reject) => zip(files, { level: 6 }, (err, data) => (err ? reject(err) : resolve(data))))
  const blob = new Blob([zipped], { type: 'application/zip' })
  const stamp = new Date().toISOString().slice(0, 10)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `ArtCRM — бекап с устройства ${stamp}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  onProgress('Готово', 100)
  return { size: blob.size, images, works: works.length }
}
