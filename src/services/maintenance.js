// Режим обслуживания: сервер отвечает 503 с заголовком x-maintenance
// (см. бэкенд hooks/maintenance.js). Сообщает сюда src/offline/apiCache.js,
// экран «Ведутся работы» показывает components/SiteNotices.vue.
// Отдельный модуль без зависимостей — чтобы apiCache.js мог его импортировать
// без циклического импорта через api.js.
import { reactive } from 'vue'

export const maintenance = reactive({ active: false, text: '' })

export function reportMaintenance(text) {
  maintenance.text = text || maintenance.text || 'Ведутся технические работы.'
  maintenance.active = true
}

// Тело ответа: внутри адаптера axios (apiCache.js) оно ещё строкой JSON
function body(error) {
  const d = error?.response?.data
  if (typeof d !== 'string') return d || null
  try { return JSON.parse(d) } catch { return null }
}

/** Ошибка axios — это ответ «идут технические работы» */
export const isMaintenanceError = (error) =>
  error?.response?.status === 503 && !!(error.response.headers?.['x-maintenance'] || body(error)?.maintenance)

/** Текст для экрана «Ведутся работы» из ответа сервера */
export const maintenanceText = (error) => body(error)?.error || ''
