<template>
  <div class="leads-panel">
    <div class="leads-toolbar">
      <a-segmented v-model:value="filter" :options="filterOptions" />
      <a-button :loading="loading" @click="load">Обновить</a-button>
      <a class="leads-link" href="/landing" target="_blank" rel="noopener">Открыть лендинг ↗</a>
    </div>

    <a-table
      :data-source="shown"
      :columns="columns"
      row-key="id"
      :loading="loading"
      :pagination="{ pageSize: 20, hideOnSinglePage: true }"
      :scroll="{ x: 800 }"
      :row-class-name="(r) => (r.handled ? 'lead-done' : '')"
      :locale="{ emptyText: filter === 'new' ? 'Новых заявок нет' : 'Заявок пока нет' }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'ctime'">{{ formatDate(record.ctime) }}</template>
        <template v-else-if="column.key === 'contact'">
          <a v-if="contactHref(record.contact)" :href="contactHref(record.contact)" target="_blank" rel="noopener">{{ record.contact }}</a>
          <span v-else>{{ record.contact }}</span>
        </template>
        <template v-else-if="column.key === 'plan'">{{ record.plan_label || '—' }}</template>
        <template v-else-if="column.key === 'message'"><span class="lead-msg">{{ record.message || '—' }}</span></template>
        <template v-else-if="column.key === 'handled'">
          <a-checkbox :checked="record.handled" @change="(e) => toggle(record, e.target.checked)">Обработана</a-checkbox>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup>
// Заявки с лендинга (/landing): форма обратной связи. Только супер-админ.
import { computed, onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import dayjs from 'dayjs'
import apiClient from '@/services/api.js'

const emit = defineEmits(['count'])

const leads = ref([])
const loading = ref(false)
const filter = ref('new')
const filterOptions = computed(() => [
  { label: `Новые (${leads.value.filter(l => !l.handled).length})`, value: 'new' },
  { label: `Все (${leads.value.length})`, value: 'all' },
])
const shown = computed(() => (filter.value === 'new' ? leads.value.filter(l => !l.handled) : leads.value))

const columns = [
  { title: 'Дата', key: 'ctime', width: 140 },
  { title: 'Имя', dataIndex: 'name', key: 'name', width: 160 },
  { title: 'Контакт', key: 'contact', width: 180 },
  { title: 'Тариф', key: 'plan', width: 200 },
  { title: 'Сообщение', key: 'message' },
  { title: '', key: 'handled', width: 140 },
]

const formatDate = (t) => dayjs(t).format('DD.MM.YYYY HH:mm')

// email / телефон / Telegram — сразу ссылкой
function contactHref(c) {
  const v = String(c || '').trim()
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`
  if (/^@[A-Za-z0-9_]{4,}$/.test(v)) return `https://t.me/${v.slice(1)}`
  const digits = v.replace(/[^\d+]/g, '')
  if (/^\+?\d{9,15}$/.test(digits)) return `tel:${digits}`
  return null
}

async function load() {
  loading.value = true
  try {
    const { data } = await apiClient.get('/api/v1/admin/leads')
    leads.value = Array.isArray(data) ? data : []
    emit('count', leads.value.filter(l => !l.handled).length)
  } catch {
    message.error('Не удалось загрузить заявки')
  } finally {
    loading.value = false
  }
}

async function toggle(lead, handled) {
  const prev = lead.handled
  lead.handled = handled
  try {
    await apiClient.patch(`/api/v1/admin/leads/${lead.id}`, { handled })
    emit('count', leads.value.filter(l => !l.handled).length)
  } catch {
    lead.handled = prev
    message.error('Не удалось сохранить')
  }
}

onMounted(load)
defineExpose({ load })
</script>

<style scoped>
.leads-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.leads-link {
  margin-left: auto;
  color: #8a6d2f;
}

.lead-msg {
  white-space: pre-wrap;
  word-break: break-word;
}

:deep(.lead-done td) {
  color: #9a958a;
}
</style>
