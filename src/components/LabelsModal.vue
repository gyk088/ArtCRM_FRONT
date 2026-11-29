<template>
  <!-- Печать этикеток со штрихкодом (Code 128) для выбранных работ -->
  <a-modal
    :open="open"
    title="Печать этикеток"
    :ok-text="okText"
    cancel-text="Отмена"
    :confirm-loading="busy"
    :ok-button-props="{ disabled: !printable.length && !missing.length }"
    @ok="print"
    @cancel="$emit('update:open', false)"
  >
    <p class="lm-summary">
      Выбрано работ: <b>{{ works.length }}</b> · со штрихкодом: <b>{{ printable.length }}</b>
      <template v-if="missing.length"> · без штрихкода: <b>{{ missing.length }}</b></template>
    </p>
    <a-checkbox v-if="missing.length" v-model:checked="createMissing" class="lm-create">
      Сначала создать номера работам без штрихкода (нужен интернет)
    </a-checkbox>

    <div class="lm-field">
      <span class="lm-label">Формат</span>
      <a-radio-group v-model:value="format" class="lm-formats">
        <a-radio v-for="(f, key) in LABEL_FORMATS" :key="key" :value="key">{{ f.label }}</a-radio>
      </a-radio-group>
    </div>
    <div class="lm-field">
      <span class="lm-label">Копий каждой этикетки</span>
      <a-input-number v-model:value="copies" :min="1" :max="50" :precision="0" style="width: 120px" />
    </div>

    <div v-if="sample" class="lm-sample">
      <span class="lm-label">Пример</span>
      <div class="lm-sample-card">
        <div class="lm-sample-name">{{ sample.name || 'Без названия' }}</div>
        <div class="lm-sample-meta">{{ [sample.artistName, [sample.size, sample.year].filter(Boolean).join(', ')].filter(Boolean).join(' · ') }}</div>
        <BarcodeSvg :value="sample.barcode" :height="40" />
      </div>
    </div>
  </a-modal>
</template>

<script setup>
// Этикетки: utils/labelsPdf.js (A4 24 шт. 70×37 мм или 58×40 мм)
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import apiClient from '@/services/api.js'
import BarcodeSvg from '@/components/BarcodeSvg.vue'
import { LABEL_FORMATS, downloadLabelsPdf } from '@/utils/labelsPdf.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  // [{ id, name, barcode, artistName, size, year }]
  works: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:open', 'created'])

const FORMAT_KEY = 'artcrm-labels-format'
const format = ref((() => { try { return localStorage.getItem(FORMAT_KEY) || 'a4' } catch { return 'a4' } })())
watch(format, (v) => { try { localStorage.setItem(FORMAT_KEY, v) } catch { /* не запомнится */ } })
const copies = ref(1)
const busy = ref(false)
const createMissing = ref(true)

const printable = computed(() => props.works.filter(w => w.barcode))
const missing = computed(() => props.works.filter(w => !w.barcode))
const sample = computed(() => printable.value[0] || null)
const okText = computed(() => (missing.value.length && createMissing.value ? 'Создать номера и скачать PDF' : 'Скачать PDF'))

async function print() {
  busy.value = true
  try {
    let list = printable.value
    if (missing.value.length && createMissing.value) {
      const { data } = await apiClient.post('/api/v1/art/art-objects/barcodes', { ids: missing.value.map(w => w.id) }, { offlineQueue: false })
      const codes = data?.codes || {}
      emit('created', codes)
      list = props.works.map(w => (codes[w.id] ? { ...w, barcode: codes[w.id] } : w)).filter(w => w.barcode)
    }
    if (!list.length) {
      message.warning('Нет работ со штрихкодом — создайте номера')
      return
    }
    const n = await downloadLabelsPdf(list, format.value, copies.value, `Этикетки — ${list.length} шт.`)
    message.success(`Этикеток в PDF: ${n}`)
    emit('update:open', false)
  } catch (e) {
    message.error(e?.isOfflineBlocked ? 'Нет интернета — номера выдаёт сервер. Снимите галочку, чтобы напечатать только работы с номером' : (e?.response?.data?.error || 'Не удалось создать этикетки'))
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.lm-summary {
  margin: 0 0 10px;
}

.lm-create {
  margin-bottom: 14px;
}

.lm-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}

.lm-label {
  font-size: 12px;
  font-weight: 500;
  color: #5a564c;
}

.lm-formats {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lm-sample-card {
  width: 264px;
  max-width: 100%;
  padding: 8px 10px;
  background: #fff;
  border: 1px dashed #c8bfa8;
  border-radius: 6px;
}

.lm-sample-name {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.lm-sample-meta {
  overflow: hidden;
  font-size: 11px;
  color: #5a564c;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
