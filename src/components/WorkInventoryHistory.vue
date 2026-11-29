<template>
  <!-- Карточка работы: последняя инвентаризация и история проверок -->
  <section v-if="history.length" class="form-section wih">
    <div class="section-heading">Инвентаризация</div>
    <div class="wih-last" :class="`st-${history[0].status}`">
      <b>{{ STATUS_LABELS[history[0].status] }}</b>
      <span>· {{ formatDate(history[0].checked_at || history[0].inventory.ctime) }}</span>
      <span v-if="history[0].checked_by">· {{ personName(history[0].checked_by) }}</span>
      <span v-if="history[0].found_location">· найдена: {{ history[0].found_location }}</span>
      <img v-if="history[0].photo" :src="history[0].photo.thumb_url || history[0].photo.url" class="wih-photo" alt="Фото-подтверждение" />
    </div>
    <details v-if="history.length > 1" class="wih-more">
      <summary>История проверок ({{ history.length }})</summary>
      <div v-for="(h, i) in history" :key="i" class="wih-row">
        <router-link :to="{ name: 'inventory', params: { id: h.inventory.id } }">{{ h.inventory.name }}</router-link>
        <span :class="`st-${h.status}`">{{ STATUS_LABELS[h.status] }}</span>
        <span class="wih-muted">{{ formatDate(h.checked_at) }} {{ personName(h.checked_by) }}</span>
        <span v-if="h.comment" class="wih-muted">«{{ h.comment }}»</span>
      </div>
    </details>
  </section>
</template>

<script setup>
// GET /api/v1/inventories/by-art/:artId
import { onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import apiClient from '@/services/api.js'
import { STATUS_LABELS } from '@/utils/inventoryPdf.js'

const props = defineProps({ artId: { type: String, required: true } })
const history = ref([])
const formatDate = (t) => (t ? dayjs(t).format('DD.MM.YYYY HH:mm') : '')
const personName = (p) => [p?.name, p?.surname].filter(Boolean).join(' ')

async function load() {
  try {
    const { data } = await apiClient.get(`/api/v1/inventories/by-art/${props.artId}`)
    history.value = Array.isArray(data) ? data : []
  } catch {
    history.value = []
  }
}
watch(() => props.artId, load)
onMounted(load)
</script>

<style scoped>
.wih-last {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  font-size: 13px;
  color: #3d3a33;
}

.wih-last.st-found b { color: #2e7d4f; }
.wih-last.st-misplaced b { color: #b4690e; }
.wih-last.st-missing b { color: #b5482b; }

.wih-photo {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 6px;
}

.wih-more {
  margin-top: 8px;
  font-size: 13px;
}

.wih-more summary {
  color: #8a6d2f;
  cursor: pointer;
}

.wih-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 6px 0;
  border-bottom: 1px solid #efeadf;
}

.wih-muted {
  color: #7c7669;
}

.st-found { color: #2e7d4f; }
.st-misplaced { color: #b4690e; }
.st-missing { color: #b5482b; }
</style>
