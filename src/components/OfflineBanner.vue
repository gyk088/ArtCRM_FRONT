<template>
  <transition name="ob-fade" mode="out-in">
    <!-- полная плашка -->
    <div v-if="!network.online && !collapsed" key="full" class="offline-banner" role="status">
      <WifiOutlined class="ob-icon" />
      <span class="ob-text">
        <b>Нет интернета.</b>{{ ' ' }}
        <template v-if="network.fromCache">
          Показаны сохранённые данные<template v-if="cachedText"> (обновлены {{ cachedText }})</template>.
        </template>
        <template v-else>Открываются только сохранённые на этом устройстве данные.</template>
        Новые и изменённые работы (с фото), ссылки, контакты, заметки и продажи сохранятся
        на этом устройстве и отправятся, когда появится интернет.
        <template v-if="neverSynced">
          <br /><b class="ob-tip">Совет:</b> чтобы в следующий раз без интернета были доступны все работы, клиенты
          и картинки, заранее, пока есть сеть, нажмите в меню «Синхронизация».
        </template>
      </span>
      <button type="button" class="ob-close" aria-label="Скрыть" title="Скрыть" @click="collapse">
        <CloseOutlined />
      </button>
    </div>

    <!-- свёрнуто: маленький значок, нажатие — развернуть снова -->
    <button
      v-else-if="!network.online"
      key="mini"
      type="button"
      class="offline-mini"
      title="Нет интернета — подробнее"
      @click="expand"
    >
      <WifiOutlined class="ob-icon" /> Нет интернета
    </button>
  </transition>
</template>

<script setup>
// Плашка «нет интернета»: что показано и почему нельзя сохранить.
// Крестик сворачивает её в маленький значок (до закрытия вкладки).
import { computed, ref } from 'vue'
import { CloseOutlined, WifiOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import { network } from '@/offline/network.js'
import { fullSync } from '@/offline/fullSync.js'

const KEY = 'artcrm-offline-banner-collapsed'
const read = () => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } }
const write = (v) => { try { v ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY) } catch { /* не запомнится */ } }

const collapsed = ref(read())
const collapse = () => { collapsed.value = true; write(true) }
const expand = () => { collapsed.value = false; write(false) }

// на этом устройстве ещё ни разу не нажимали «Синхронизацию»
const neverSynced = computed(() => fullSync.lastAtLoaded && !fullSync.lastAt)

const cachedText = computed(() => {
  if (!network.cachedAt) return ''
  const d = dayjs(network.cachedAt)
  return d.isSame(dayjs(), 'day') ? `сегодня в ${d.format('HH:mm')}` : d.format('DD.MM.YYYY HH:mm')
})
</script>

<style scoped>
.offline-banner {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 2000;
  transform: translateX(-50%);
  display: flex;
  align-items: flex-start;
  gap: 8px;
  max-width: calc(100vw - 32px);
  width: max-content;
  padding: 10px 8px 10px 14px;
  font-size: 13px;
  line-height: 1.45;
  color: #f4efe2;
  background: #2b2924;
  border: 1px solid #8a6d2f;
  border-radius: 10px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
}

.ob-text {
  min-width: 0;
}

.ob-tip {
  color: #c8b789;
}

.ob-icon {
  margin-top: 3px;
  color: #e2c67f;
}

.ob-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin: -4px 0 -4px 2px;
  padding: 0;
  color: #f4efe2;
  background: none;
  border: 0;
  border-radius: 6px;
  opacity: 0.75;
  cursor: pointer;
}

.ob-close:hover {
  background: rgba(255, 255, 255, 0.1);
  opacity: 1;
}

/* свёрнуто — слева внизу, не мешает значку синхронизации (справа) */
.offline-mini {
  position: fixed;
  left: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 2000;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #f4efe2;
  background: #2b2924;
  border: 1px solid #8a6d2f;
  border-radius: 999px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  cursor: pointer;
}

.offline-mini .ob-icon {
  margin-top: 0;
}

/* телефон: над закреплёнными внизу «Сохранить / Отмена» (main.css .buttons-wrapper) */
@media (max-width: 768px) {
  .offline-mini {
    bottom: calc(76px + env(safe-area-inset-bottom));
  }
}

.ob-fade-enter-active,
.ob-fade-leave-active {
  transition: opacity 0.2s ease;
}

.ob-fade-enter-from,
.ob-fade-leave-to {
  opacity: 0;
}
</style>
