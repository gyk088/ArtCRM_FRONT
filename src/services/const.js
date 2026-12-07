// Значения должны совпадать с backend ROLES (src/bll/utils/const.js в ArtCRM_BACKEND)
export const ROLES = {
    SUPER_ADMIN: 'super_admin',
    GALLERY: 'gallery',
    MANAGER: 'manager',
    ARTIST: 'artist',
    COLLECTOR: 'collector'
}

export const TEXT_ROLES = {
    super_admin: "Супер-админ",
    gallery: "Галерея",
    manager: "Менеджер",
    artist: "Художник",
    collector: "Коллекционер"
}

// Адрес бэкенда (API и раздача загруженных файлов /files) — задаётся
// переменной ARTCRM_BASE_URL в .env.development / .env.production и
// подставляется Vite при сборке как __MY_BASE_URL__ (см. vite.config.js).
// Хвостовой "/" срезаем, чтобы склейка `${API_BASE_URL}/files/...` не давала "//".
// eslint-disable-next-line no-undef
export const API_BASE_URL = String(__MY_BASE_URL__ || '').replace(/\/+$/, '')

// Прямая ссылка на загруженный файл ({ id, ext } из my_file)
export const fileUrl = (file) => `${API_BASE_URL}/files/${file.id}.${file.ext}`

// Наши домены — все раздают одни и те же /files (artcrm.club и старый адрес)
const OWN_HOSTS = ['artcrm.club', 'www.artcrm.club', 'artcrm.myoffer.life']

// Адрес файла для fetch() при сборке PDF: /files с нашего другого домена
// (страница открыта на старом адресе, а бэкенд отдаёт ссылки на новый, или
// ссылки в офлайн-кеше от старого) — грузим с текущего домена. Иначе это
// кросс-доменный запрос без CORS-заголовков, браузер его блокирует и
// картинка в PDF пропадает.
export function sameOriginFileUrl(url) {
  if (!url || typeof window === 'undefined') return url
  try {
    const u = new URL(url, window.location.href)
    if (
      u.origin !== window.location.origin &&
      u.pathname.startsWith('/files/') &&
      OWN_HOSTS.includes(u.hostname) &&
      OWN_HOSTS.includes(window.location.hostname)
    ) {
      return window.location.origin + u.pathname + u.search
    }
  } catch {
    // не URL — отдаём как есть
  }
  return url
}

// Превью картинки для списков (создаётся бэкендом при загрузке, см.
// backend src/bll/utils/thumbs.js). null — если файл не картинка.
const THUMB_EXT = /^(jpe?g|png|webp|gif|avif|tiff?)$/i
export const thumbUrl = (file) =>
  file?.id && THUMB_EXT.test(file.ext || '') ? `${API_BASE_URL}/files/thumbs/${file.id}.webp` : null
