<template>
  <div class="inv-page">
    <div class="page-header">
      <div>
        <div class="page-header-top">
          <MobileMenuButton />
          <h2 class="page-title">Инвентаризация</h2>
        </div>
        <p class="page-subtitle">Проверка, что работы на месте: сканирование штрихкодов и фото-подтверждение</p>
      </div>
      <a-button type="primary" @click="openCreate">
        <template #icon><PlusOutlined /></template>
        Новая инвентаризация
      </a-button>
    </div>

    <a-spin :spinning="loading && !list.length">
      <div v-if="!loading && !list.length" class="inv-empty">
        <ScanOutlined class="inv-empty-icon" />
        <p>Проверок ещё нет. Создайте первую: выберите зал или склад — и сканируйте штрихкоды на этикетках работ.</p>
        <p class="inv-muted">Штрихкоды работам — в «Моих работах» → «Штрихкоды».</p>
      </div>

      <div class="inv-list">
        <router-link v-for="inv in list" :key="inv.id" :to="{ name: 'inventory', params: { id: inv.id } }" class="inv-card">
          <div class="inv-card-head">
            <span class="inv-card-name">{{ inv.name }}</span>
            <a-tag :color="inv.status === 'open' ? 'gold' : 'default'">{{ inv.status === 'open' ? 'идёт' : 'завершена' }}</a-tag>
          </div>
          <div class="inv-card-meta">
            {{ formatDate(inv.ctime) }}<template v-if="inv.created_by"> · {{ personName(inv.created_by) }}</template>
            <template v-if="filtersText(inv.filters)"> · {{ filtersText(inv.filters) }}</template>
          </div>
          <a-progress :percent="pct(inv.stats)" :show-info="false" size="small" stroke-color="#8a6d2f" />
          <div class="inv-card-stats">
            <span>Проверено <b>{{ inv.stats.checked }}</b> из {{ inv.stats.total }}</span>
            <span v-if="inv.stats.found" class="st-found">на месте {{ inv.stats.found }}</span>
            <span v-if="inv.stats.misplaced" class="st-misplaced">в другом месте {{ inv.stats.misplaced }}</span>
            <span v-if="inv.stats.missing" class="st-missing">не найдено {{ inv.stats.missing }}</span>
            <span v-if="inv.stats.extras" class="inv-muted">лишних {{ inv.stats.extras }}</span>
          </div>
        </router-link>
      </div>
    </a-spin>

    <!-- Новая инвентаризация -->
    <a-modal
      v-model:open="createOpen"
      title="Новая инвентаризация"
      ok-text="Создать"
      cancel-text="Отмена"
      :confirm-loading="creating"
      :ok-button-props="{ disabled: previewCount === 0 }"
      @ok="create"
    >
      <div class="inv-form">
        <label class="inv-field">
          <span>Название</span>
          <a-input v-model:value="form.name" :maxlength="200" :placeholder="defaultName" />
        </label>
        <p class="inv-muted">Какие работы проверяем. Пусто — все работы.</p>
        <label class="inv-field">
          <span>Локации</span>
          <a-select v-model:value="form.filters.locations" mode="multiple" :options="opts(locationsStore.listLocations)" placeholder="Все локации" option-filter-prop="label" allow-clear />
        </label>
        <label class="inv-field">
          <span>Статусы</span>
          <a-select v-model:value="form.filters.statuses" mode="multiple" :options="opts(statusesStore.listStatuses)" placeholder="Все статусы" option-filter-prop="label" allow-clear />
        </label>
        <label class="inv-field">
          <span>Художники</span>
          <a-select v-model:value="form.filters.artists" mode="multiple" :options="opts(artistStore.listArtists)" placeholder="Все художники" option-filter-prop="label" allow-clear />
        </label>
        <label class="inv-field">
          <span>Серии</span>
          <a-select v-model:value="form.filters.serias" mode="multiple" :options="opts(seriaStore.listSerias)" placeholder="Все серии" option-filter-prop="label" allow-clear />
        </label>
        <label class="inv-field">
          <span>Теги</span>
          <a-select v-model:value="form.filters.tags" mode="multiple" :options="opts(tagsStore.listTags)" placeholder="Все теги" option-filter-prop="label" allow-clear />
        </label>
        <p class="inv-preview">
          <template v-if="!network.online">Нет интернета — создать проверку можно только с сетью (сканировать и отмечать потом можно без неё).</template>
          <template v-else-if="previewCount === null">Считаю работы…</template>
          <template v-else-if="previewCount === 0">По этим условиям работ нет.</template>
          <template v-else>Будет проверено работ: <b>{{ previewCount }}</b></template>
        </p>
      </div>
    </a-modal>
  </div>
</template>

<script setup>
// Инвентаризация — список проверок (бэкенд: InventoryService)
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { message } from 'ant-design-vue'
import { PlusOutlined, ScanOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import apiClient from '@/services/api.js'
import MobileMenuButton from '@/components/MobileMenuButton.vue'
import { network } from '@/offline/network.js'
import { useLocations } from '@/stores/locations.js'
import { useStatuses } from '@/stores/statuses.js'
import { useArtist } from '@/stores/artist.js'
import { useSerias } from '@/stores/seria.js'
import { useTags } from '@/stores/tags.js'

const router = useRouter()
const locationsStore = useLocations()
const statusesStore = useStatuses()
const artistStore = useArtist()
const seriaStore = useSerias()
const tagsStore = useTags()

const list = ref([])
const loading = ref(false)

const formatDate = (t) => (t ? dayjs(t).format('DD.MM.YYYY HH:mm') : '')
const personName = (p) => [p?.name, p?.surname].filter(Boolean).join(' ')
const pct = (s) => (s.total ? Math.round((s.checked / s.total) * 100) : 0)
const opts = (items) => (items || []).map(i => ({ value: i.id, label: i.name }))

const nameOf = (items, id) => (items || []).find(i => i.id === id)?.name
function filtersText(f) {
  const parts = []
  if (f?.locations?.length) parts.push(f.locations.map(id => nameOf(locationsStore.listLocations, id)).filter(Boolean).join(', '))
  if (f?.statuses?.length) parts.push(f.statuses.map(id => nameOf(statusesStore.listStatuses, id)).filter(Boolean).join(', '))
  if (f?.artists?.length) parts.push(f.artists.map(id => nameOf(artistStore.listArtists, id)).filter(Boolean).join(', '))
  return parts.filter(Boolean).join(' · ')
}

async function load() {
  loading.value = true
  try {
    const { data } = await apiClient.get('/api/v1/inventories')
    list.value = Array.isArray(data) ? data : []
  } catch {
    message.error('Не удалось загрузить проверки')
  } finally {
    loading.value = false
  }
}

// === Новая проверка ===
const createOpen = ref(false)
const creating = ref(false)
const emptyFilters = () => ({ locations: [], statuses: [], artists: [], serias: [], tags: [] })
const form = reactive({ name: '', filters: emptyFilters() })
const defaultName = computed(() => {
  const loc = form.filters.locations.length === 1 ? nameOf(locationsStore.listLocations, form.filters.locations[0]) : ''
  return `Инвентаризация ${dayjs().format('DD.MM')}${loc ? ` — ${loc}` : ''}`
})
const previewCount = ref(null)

function openCreate() {
  form.name = ''
  form.filters = emptyFilters()
  createOpen.value = true
  for (const s of [locationsStore.getListLocations, statusesStore.getListStatuses, artistStore.getListArtists, seriaStore.getListSerias, tagsStore.getListTags]) {
    s().catch?.(() => {})
  }
  updatePreview()
}

let previewTimer = 0
function updatePreview() {
  clearTimeout(previewTimer)
  previewCount.value = null
  previewTimer = setTimeout(async () => {
    if (!network.online) return
    try {
      const { data } = await apiClient.post('/api/v1/inventories/preview', { filters: form.filters }, { offlineQueue: false })
      previewCount.value = data?.count ?? 0
    } catch {
      previewCount.value = null
    }
  }, 300)
}
watch(() => form.filters, updatePreview, { deep: true })

async function create() {
  creating.value = true
  try {
    const { data } = await apiClient.post('/api/v1/inventories', { name: form.name.trim() || defaultName.value, filters: form.filters }, { offlineQueue: false })
    createOpen.value = false
    message.success(`Инвентаризация создана — работ: ${data.count}`)
    router.push({ name: 'inventory', params: { id: data.id } })
  } catch (e) {
    message.error(e?.isOfflineBlocked ? 'Нет интернета — создать проверку можно только с сетью' : (e?.response?.data?.error || 'Не удалось создать'))
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  load()
  locationsStore.getListLocations()
  statusesStore.getListStatuses()
  artistStore.getListArtists()
})
</script>

<style scoped>
.inv-page {
  padding: 4px 0 40px;
}

.page-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 18px;
}

.page-header-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.page-title {
  margin: 0;
  font-size: 22px;
  color: #211f1a;
}

.page-subtitle {
  margin: 4px 0 0;
  color: #5a564c;
}

.inv-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 14px;
}

.inv-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  color: inherit;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 12px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.inv-card:hover {
  border-color: #8a6d2f;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
}

.inv-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.inv-card-name {
  overflow: hidden;
  font-size: 16px;
  font-weight: 600;
  color: #211f1a;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.inv-card-meta,
.inv-muted {
  font-size: 12px;
  color: #7c7669;
}

.inv-card-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 13px;
  color: #3d3a33;
}

.st-found { color: #2e7d4f; }
.st-misplaced { color: #b4690e; }
.st-missing { color: #b5482b; }

.inv-empty {
  max-width: 520px;
  margin: 40px auto;
  text-align: center;
  color: #4f4a40;
}

.inv-empty-icon {
  font-size: 44px;
  color: #8a6d2f;
}

.inv-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.inv-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: #3d3a33;
}

.inv-preview {
  margin: 4px 0 0;
  padding: 8px 10px;
  font-size: 13px;
  background: #fbf8f1;
  border-radius: 8px;
}

@media (max-width: 640px) {
  .inv-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
