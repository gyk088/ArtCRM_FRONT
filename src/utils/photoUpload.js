// Фото-подтверждение (инвентаризация): уменьшаем до 1600 px по длинной
// стороне, JPEG ~0,8 — чтобы не занимать место на диске и в очереди без
// сети, — и загружаем как обычный файл. Без интернета файл встаёт в очередь
// (offline/offlineFiles.js) и сразу виден по временному id.
import apiClient from '@/services/api.js'

const MAX_SIDE = 1600

async function loadImage(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* ниже — через <img> */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}

/** Уменьшенная копия фото (File, JPEG); не картинка — как есть */
export async function shrinkPhoto(file) {
  if (!file?.type?.startsWith('image/')) return file
  try {
    const img = await loadImage(file)
    const w = img.width
    const h = img.height
    const k = Math.min(1, MAX_SIDE / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * k)
    canvas.height = Math.round(h * k)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.8))
    if (!blob || blob.size >= file.size) return file
    const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg' })
  } catch {
    return file
  }
}

/** Загрузить фото-подтверждение; возвращает описание файла (id, ext…) */
export async function uploadProofPhoto(file, name = 'Фото-подтверждение') {
  const photo = await shrinkPhoto(file)
  const fd = new FormData()
  fd.append('name', name)
  fd.append('comment', 'Инвентаризация')
  fd.append('file', photo, photo.name || 'photo.jpg')
  const { data } = await apiClient.post('/api/v1/file/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  return data
}
