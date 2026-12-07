<template>
  <div class="ip">
    <div class="ip-header">
      <div class="ip-header-main">
        <div class="page-header-top">
          <MobileMenuButton />
          <a class="ip-back" @click="router.push({ name: 'inventories' })"><LeftOutlined /> Инвентаризация</a>
        </div>
        <h2 class="page-title">{{ inv?.name || 'Инвентаризация' }}</h2>
        <p v-if="inv" class="page-subtitle">
          {{ formatDate(inv.ctime) }}<template v-if="inv.created_by"> · {{ personName(inv.created_by) }}</template>
          · <a-tag :color="inv.status === 'open' ? 'gold' : 'default'">{{ inv.status === 'open' ? 'идёт' : `завершена ${formatDate(inv.closed_at)}` }}</a-tag>
        </p>
      </div>
      <div v-if="inv" class="ip-actions">
        <a-button v-if="inv.status === 'open'" type="primary" size="large" class="ip-scan" @click="scannerOpen = true">
          <ScanOutlined /> Сканировать
        </a-button>
        <a-button :loading="pdfBusy" @click="downloadPdf"><FilePdfOutlined /> PDF</a-button>
        <a-button :loading="xlsxBusy" @click="downloadXlsx"><DownloadOutlined /> Excel</a-button>
        <a-dropdown :trigger="['click']">
          <a-button><MoreOutlined /></a-button>
          <template #overlay>
            <a-menu>
              <a-menu-item v-if="inv.status === 'open'" key="close" @click="confirmClose">Завершить инвентаризацию</a-menu-item>
              <a-menu-item key="delete" danger @click="confirmDelete">Удалить</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </div>
    </div>

    <a-spin :spinning="loading && !inv">
      <a-alert v-if="loadError" type="error" show-icon :message="loadError" />
      <template v-if="inv">
        <!-- сводка -->
        <div class="ip-stats">
          <div class="ip-stat ip-stat-main">
            <span>Проверено</span>
            <b>{{ stats.checked }} <small>из {{ stats.total }}</small></b>
            <a-progress :percent="stats.total ? Math.round(stats.checked / stats.total * 100) : 0" :show-info="false" size="small" stroke-color="#8a6d2f" />
          </div>
          <button type="button" class="ip-stat st-found" :class="{ on: filter === 'found' }" @click="toggleFilter('found')"><span>На месте</span><b>{{ stats.found }}</b></button>
          <button type="button" class="ip-stat st-misplaced" :class="{ on: filter === 'misplaced' }" @click="toggleFilter('misplaced')"><span>В другом месте</span><b>{{ stats.misplaced }}</b></button>
          <button type="button" class="ip-stat st-missing" :class="{ on: filter === 'missing' }" @click="toggleFilter('missing')"><span>Не найдено</span><b>{{ stats.missing }}</b></button>
          <button type="button" class="ip-stat" :class="{ on: filter === 'pending' }" @click="toggleFilter('pending')"><span>Не проверено</span><b>{{ stats.pending }}</b></button>
          <button type="button" class="ip-stat" :class="{ on: filter === 'extras' }" @click="toggleFilter('extras')"><span>Лишние</span><b>{{ inv.extras.length }}</b></button>
        </div>

        <a-input v-model:value="search" class="ip-search" placeholder="Поиск по названию, художнику или штрихкоду" allow-clear>
          <template #prefix><SearchOutlined /></template>
        </a-input>

        <!-- лишние -->
        <div v-if="filter === 'extras'" class="ip-list">
          <p v-if="!inv.extras.length" class="ip-empty">Лишних нет — все отсканированные коды из этой проверки.</p>
          <div v-for="e in inv.extras" :key="e.id" class="ip-row">
            <div class="ip-row-thumb ip-thumb-empty"><QuestionOutlined /></div>
            <div class="ip-row-main">
              <div class="ip-row-name">{{ e.work?.name || 'Неизвестный код' }}</div>
              <div class="ip-row-meta">{{ e.code || '' }}<template v-if="e.comment"> · {{ e.comment }}</template></div>
            </div>
            <div class="ip-row-status">
              <span class="ip-chip">лишняя</span>
              <div class="ip-row-meta">{{ personName(e.scanned_by) }} {{ formatTime(e.scanned_at) }}</div>
            </div>
            <img v-if="e.photo" :src="e.photo.thumb_url || e.photo.url" class="ip-row-photo" alt="" />
          </div>
        </div>

        <!-- работы -->
        <div v-else class="ip-list">
          <p v-if="!shown.length" class="ip-empty">Нет работ по этому фильтру.</p>
          <button v-for="it in shown" :key="it.art_id" type="button" class="ip-row" @click="openItem(it)">
            <img v-if="it.work.avatar" :src="it.work.avatar.thumb_url || it.work.avatar.url" class="ip-row-thumb" alt="" loading="lazy" />
            <div v-else class="ip-row-thumb ip-thumb-empty"><PictureOutlined /></div>
            <div class="ip-row-main">
              <div class="ip-row-name">{{ it.work.name || 'Без названия' }}</div>
              <div class="ip-row-meta">{{ [it.work.artist?.name, it.work.barcode].filter(Boolean).join(' · ') }}</div>
              <div class="ip-row-meta">ожидается: {{ it.work.location?.name || '—' }}<template v-if="it.found_location"> · найдена: <b>{{ it.found_location }}</b></template></div>
            </div>
            <div class="ip-row-status">
              <span class="ip-chip" :class="`st-${it.status}`">{{ STATUS_LABELS[it.status] }}</span>
              <div v-if="it.checked_at" class="ip-row-meta">{{ personName(it.checked_by) }} {{ formatTime(it.checked_at) }}</div>
              <div v-if="it._pending" class="ip-row-meta">ждёт отправки</div>
            </div>
            <img v-if="it.photo" :src="it.photo.thumb_url || it.photo.url" class="ip-row-photo" alt="Фото-подтверждение" />
          </button>
        </div>
      </template>
    </a-spin>

    <!-- отметка по работе из списка -->
    <a-drawer v-model:open="itemOpen" :title="selected?.work?.name || 'Работа'" placement="right" :width="isMobile ? '100%' : 520" destroy-on-close>
      <InventoryItemCard
        v-if="selected && inv"
        :inventory-id="inv.id"
        :item="selected"
        :editable="inv.status === 'open'"
        :locations="locationsStore.listLocations"
        @saved="onItemSaved"
      />
    </a-drawer>

    <InventoryScanner
      v-if="inv"
      v-model:open="scannerOpen"
      :inventory="inv"
      :locations="locationsStore.listLocations"
      @item-saved="onItemSaved"
      @extra-saved="onExtraSaved"
    />
  </div>
</template>

<script setup>
// Проверка (инвентаризация): сводка, список работ, сканирование, отчёт.
// Бэкенд — InventoryService; без сети отметки и «лишние» — в очередь.
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import {
  DownloadOutlined, FilePdfOutlined, LeftOutlined, MoreOutlined, PictureOutlined,
  QuestionOutlined, ScanOutlined, SearchOutlined,
} from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import apiClient from '@/services/api.js'
import MobileMenuButton from '@/components/MobileMenuButton.vue'
import InventoryItemCard from '@/components/InventoryItemCard.vue'
import InventoryScanner from '@/components/InventoryScanner.vue'
import { STATUS_LABELS, downloadInventoryPdf } from '@/utils/inventoryPdf.js'
import { useLocations } from '@/stores/locations.js'
import { useIsMobile } from '@/composables/useIsMobile.js'

const route = useRoute()
const router = useRouter()
const locationsStore = useLocations()
const { isMobile } = useIsMobile()

const inv = ref(null)
const loading = ref(false)
const loadError = ref('')
const filter = ref('')
const search = ref('')
const scannerOpen = ref(false)
const itemOpen = ref(false)
const selected = ref(null)

const formatDate = (t) => (t ? dayjs(t).format('DD.MM.YYYY HH:mm') : '')
const formatTime = (t) => (!t ? '' : dayjs(t).isSame(dayjs(), 'day') ? dayjs(t).format('HH:mm') : dayjs(t).format('DD.MM HH:mm'))
const personName = (p) => [p?.name, p?.surname].filter(Boolean).join(' ')

const stats = computed(() => {
  const items = inv.value?.items || []
  const c = (s) => items.filter(i => i.status === s).length
  return { total: items.length, checked: items.length - c('pending'), found: c('found'), misplaced: c('misplaced'), missing: c('missing'), pending: c('pending') }
})

const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (inv.value?.items || []).filter(it =>
    (!filter.value || it.status === filter.value)
    && (!q || [it.work.name, it.work.artist?.name, it.work.barcode].some(v => String(v || '').toLowerCase().includes(q))))
})

const toggleFilter = (f) => { filter.value = filter.value === f ? '' : f }

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await apiClient.get(`/api/v1/inventories/${route.params.id}`)
    inv.value = data
  } catch (e) {
    loadError.value = e?.response?.status === 404 ? 'Инвентаризация не найдена' : 'Не удалось загрузить — нет сети и проверка ещё не сохранена на устройстве'
  } finally {
    loading.value = false
  }
}

function openItem(it) {
  selected.value = it
  itemOpen.value = true
}

function onItemSaved(item) {
  const items = inv.value.items
  const i = items.findIndex(x => x.art_id === item.art_id)
  if (i >= 0) items[i] = { ...items[i], ...item, work: items[i].work }
  if (selected.value?.art_id === item.art_id) selected.value = items[i]
}

function onExtraSaved(extra) {
  const list = inv.value.extras
  const i = list.findIndex(e => e.id === extra.id || (extra.art_id && e.art_id === extra.art_id) || (extra.code && e.code && e.code.toLowerCase() === extra.code.toLowerCase()))
  if (i >= 0) list[i] = { ...list[i], ...extra }
  else list.unshift(extra)
}

// === отчёты ===
const pdfBusy = ref(false)
async function downloadPdf() {
  pdfBusy.value = true
  try {
    await downloadInventoryPdf(inv.value)
  } catch {
    message.error('Не удалось создать PDF')
  } finally {
    pdfBusy.value = false
  }
}

const xlsxBusy = ref(false)
async function downloadXlsx() {
  xlsxBusy.value = true
  try {
    const resp = await apiClient.get(`/api/v1/inventories/${inv.value.id}/export`, { responseType: 'blob' })
    const url = URL.createObjectURL(resp.data)
    const a = document.createElement('a')
    a.href = url
    a.download = `${inv.value.name}.xlsx`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch {
    message.error(navigator.onLine ? 'Не удалось выгрузить Excel' : 'Excel выгружается с сервера — нужен интернет. PDF работает и без него')
  } finally {
    xlsxBusy.value = false
  }
}

// === завершить / удалить (с сетью) ===
function confirmClose() {
  Modal.confirm({
    title: 'Завершить инвентаризацию?',
    content: `Непроверенные работы (${stats.value.pending}) будут отмечены как «не найдена». После завершения отметки не меняются.`,
    okText: 'Завершить',
    cancelText: 'Отмена',
    onOk: async () => {
      try {
        const { data } = await apiClient.post(`/api/v1/inventories/${inv.value.id}/close`, {}, { offlineQueue: false })
        inv.value = data
        message.success('Инвентаризация завершена')
      } catch (e) {
        message.error(e?.isOfflineBlocked ? 'Нет интернета — завершить можно только с сетью' : (e?.response?.data?.error || 'Не удалось завершить'))
      }
    },
  })
}

function confirmDelete() {
  Modal.confirm({
    title: 'Удалить инвентаризацию?',
    content: 'Отметки и «лишние» этой проверки будут удалены. Работы и фото останутся.',
    okText: 'Удалить',
    okType: 'danger',
    cancelText: 'Отмена',
    onOk: async () => {
      try {
        await apiClient.delete(`/api/v1/inventories/${inv.value.id}`, { offlineQueue: false })
        message.success('Удалено')
        router.push({ name: 'inventories' })
      } catch (e) {
        message.error(e?.isOfflineBlocked ? 'Нет интернета — удалить можно только с сетью' : (e?.response?.data?.error || 'Не удалось удалить'))
      }
    },
  })
}

watch(() => route.params.id, (id) => { if (id && route.name === 'inventory') load() })
onMounted(() => {
  load()
  locationsStore.getListLocations()
})
</script>

<style scoped>
.ip {
  padding: 4px 0 40px;
}

.ip-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.page-header-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ip-back {
  font-size: 13px;
  color: #8a6d2f;
}

.page-title {
  margin: 6px 0 0;
  font-size: 22px;
  color: #211f1a;
}

.page-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: #5a564c;
}

.ip-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ip-scan,
.ip-scan:hover {
  background: #8a6d2f !important;
  border-color: #8a6d2f !important;
}

.ip-stats {
  display: grid;
  grid-template-columns: 2fr repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}

.ip-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  font: inherit;
  text-align: left;
  color: #3d3a33;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 10px;
  cursor: pointer;
}

.ip-stat span {
  font-size: 12px;
  color: #7c7669;
}

.ip-stat b {
  font-size: 20px;
  color: #211f1a;
}

.ip-stat small {
  font-size: 13px;
  font-weight: 400;
  color: #7c7669;
}

.ip-stat.on {
  border-color: #8a6d2f;
  box-shadow: inset 0 0 0 1px #8a6d2f;
}

.ip-stat-main {
  cursor: default;
}

.ip-stat.st-found b { color: #2e7d4f; }
.ip-stat.st-misplaced b { color: #b4690e; }
.ip-stat.st-missing b { color: #b5482b; }

.ip-search {
  margin-bottom: 12px;
}

.ip-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ip-row {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 12px 14px;
  font: inherit;
  text-align: left;
  color: inherit;
  background: #fff;
  border: 1px solid #ece6d8;
  border-radius: 10px;
  cursor: pointer;
}

.ip-row:hover {
  border-color: #c8b789;
}

.ip-row-thumb {
  flex: none;
  width: 52px;
  height: 52px;
  object-fit: cover;
  border-radius: 6px;
  background: #efece4;
}

.ip-thumb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #a39d90;
}

.ip-row-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ip-row-name {
  overflow: hidden;
  line-height: 1.35;
  font-weight: 600;
  color: #211f1a;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.ip-row-meta {
  overflow: hidden;
  line-height: 1.4;
  font-size: 12px;
  color: #7c7669;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.ip-row-status {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  text-align: right;
}

.ip-chip {
  display: inline-block;
  padding: 1px 8px;
  font-size: 12px;
  font-weight: 600;
  color: #5a564c;
  background: #efece4;
  border-radius: 10px;
  white-space: nowrap;
}

.ip-chip.st-found { color: #2e7d4f; background: #eaf5ee; }
.ip-chip.st-misplaced { color: #8a540a; background: #fbf1e1; }
.ip-chip.st-missing { color: #9b2c1f; background: #fbecea; }

.ip-row-photo {
  flex: none;
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 6px;
  border: 2px solid #eaf5ee;
}

.ip-empty {
  padding: 20px;
  text-align: center;
  color: #7c7669;
}

@media (max-width: 900px) {
  .ip-stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ip-stat-main {
    grid-column: 1 / -1;
  }
}

@media (max-width: 640px) {
  .ip-actions {
    width: 100%;
  }

  .ip-scan {
    flex: 1 1 100%;
  }

  .ip-row-status {
    max-width: 38%;
  }
}
</style>
