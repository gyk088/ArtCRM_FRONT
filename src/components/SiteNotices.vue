<template>
  <!-- Объявление для всех пользователей («Настройки сайта» → «Объявление»).
       Стоит в начале содержимого страницы — под закреплённой шапкой на
       телефоне и под плашкой «Вы вошли как…», ничего не перекрывает. -->
  <div
    v-if="announcementShown"
    ref="annEl"
    class="site-announcement"
    :class="`site-announcement--${site.announcement.type === 'warning' ? 'warning' : 'info'}`"
    role="status"
  >
    <component :is="site.announcement.type === 'warning' ? WarningOutlined : NotificationOutlined" class="site-announcement-icon" />
    <span class="site-announcement-text">{{ site.announcement.text }}</span>
    <button type="button" class="site-announcement-close" aria-label="Закрыть" title="Закрыть" @click="closeAnnouncement">
      <CloseOutlined />
    </button>
  </div>

  <!-- Режим обслуживания: сервер отвечает «идут технические работы» -->
  <Teleport to="body">
    <div v-if="maintenance.active" class="site-maintenance" role="alertdialog" aria-modal="true">
      <div class="site-maintenance-card">
        <ToolOutlined class="site-maintenance-icon" />
        <h2>Ведутся технические работы</h2>
        <p class="site-maintenance-text">{{ maintenance.text }}</p>
        <p class="site-maintenance-hint">
          Изменения, сделанные сейчас, сохранятся на этом устройстве и отправятся, когда работы закончатся.
        </p>
        <div class="site-maintenance-buttons">
          <a-button type="primary" :loading="checking" @click="check">Проверить снова</a-button>
          <a-button @click="$emit('logout')">Выйти</a-button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
// Объявление для всех и экран «Ведутся работы» (services/siteSettings.js)
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CloseOutlined, NotificationOutlined, ToolOutlined, WarningOutlined } from '@ant-design/icons-vue'
import { site, loadSiteSettings, maintenance, recheckMaintenance } from '@/services/siteSettings.js'
import { syncNow } from '@/offline/sync.js'

defineEmits(['logout'])

// === Объявление ===
// закрытие запоминается до изменения объявления (version — время сохранения)
const CLOSED_KEY = 'artcrm-announcement-closed'
const annId = computed(() => `${site.announcement.version || 0}|${site.announcement.text}`)
const closedId = ref(readClosed())
function readClosed() {
  try { return localStorage.getItem(CLOSED_KEY) || '' } catch { return '' }
}
const announcementShown = computed(() =>
  site.announcement.enabled && !!site.announcement.text && closedId.value !== annId.value)

function closeAnnouncement() {
  closedId.value = annId.value
  try { localStorage.setItem(CLOSED_KEY, annId.value) } catch { /* не запомнится — не страшно */ }
}

// высота объявления — для анимации перехода страниц на телефоне (уходящая
// страница позиционируется под ним, а не поверх)
const annEl = ref(null)
let ro = null
function setAnnHeight() {
  const h = announcementShown.value && annEl.value ? annEl.value.offsetHeight + 12 : 0
  document.documentElement.style.setProperty('--site-ann-h', `${h}px`)
}
watch(announcementShown, () => nextTick(() => {
  ro?.disconnect()
  if (annEl.value && window.ResizeObserver) {
    ro = new ResizeObserver(setAnnHeight)
    ro.observe(annEl.value)
  }
  setAnnHeight()
}), { immediate: true })

// === Обслуживание ===
const checking = ref(false)
async function check() {
  checking.value = true
  try {
    const still = await recheckMaintenance()
    if (!still) {
      // работы закончились — отправить накопленное и обновить данные
      await syncNow().catch(() => {})
      location.reload()
    }
  } finally {
    checking.value = false
  }
}

// объявление — при открытии и раз в 10 минут; во время работ — проверка раз в минуту
let annTimer = 0
let mTimer = 0
watch(() => maintenance.active, (on) => {
  clearInterval(mTimer)
  if (on) mTimer = setInterval(check, 60000)
})
onMounted(() => {
  loadSiteSettings(true)
  annTimer = setInterval(() => loadSiteSettings(true), 10 * 60 * 1000)
})
onBeforeUnmount(() => {
  clearInterval(annTimer)
  clearInterval(mTimer)
  ro?.disconnect()
  document.documentElement.style.removeProperty('--site-ann-h')
})
</script>

<style scoped>
.site-announcement {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 12px;
  padding: 10px 12px 10px 14px;
  font-size: 14px;
  line-height: 1.45;
  border: 1px solid;
  border-radius: 10px;
}

.site-announcement--info {
  color: #4f3f17;
  background: #f6f1e4;
  border-color: #d9cca7;
}

.site-announcement--warning {
  color: #7a2318;
  background: #fbecea;
  border-color: #eab3ab;
}

.site-announcement-icon {
  flex: none;
  margin-top: 3px;
  font-size: 15px;
}

.site-announcement-text {
  flex: 1;
  min-width: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.site-announcement-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin: -4px -4px -4px 0;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 6px;
  opacity: 0.7;
  cursor: pointer;
}

.site-announcement-close:hover {
  background: rgba(0, 0, 0, 0.06);
  opacity: 1;
}

.site-maintenance {
  position: fixed;
  inset: 0;
  z-index: 3000; /* поверх меню, шапки и модалок */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(247, 245, 240, 0.97);
}

.site-maintenance-card {
  width: 100%;
  max-width: 440px;
  padding: 32px 28px 26px;
  text-align: center;
  background: #fff;
  border: 1px solid #e4dccb;
  border-radius: 16px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.08);
}

.site-maintenance-icon {
  font-size: 40px;
  color: #8a6d2f;
}

.site-maintenance-card h2 {
  margin: 14px 0 8px;
  font-family: 'Cormorant Garamond', serif;
  font-size: 26px;
  font-weight: 600;
  color: #211f1a;
}

.site-maintenance-text {
  margin: 0 0 10px;
  font-size: 15px;
  color: #3d3a33;
  white-space: pre-line;
}

.site-maintenance-hint {
  margin: 0;
  font-size: 13px;
  color: #7c7669;
}

.site-maintenance-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 20px;
}

.site-maintenance-buttons :deep(.ant-btn-primary),
.site-maintenance-buttons :deep(.ant-btn-primary:hover) {
  background: #8a6d2f;
  border-color: #8a6d2f;
}
</style>
