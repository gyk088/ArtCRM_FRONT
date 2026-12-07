<template>
  <!-- Правка ячейки таблицы «Мои работы»: всплывающая карточка под ячейкой -->
  <Teleport to="body">
    <div v-if="state" ref="boxEl" class="wce" :style="boxStyle" role="dialog" :aria-label="`Изменить: ${cfg.label}`" @mousedown.stop @keydown.esc.stop.prevent="close">
      <div class="wce-head">
        <span class="wce-label">{{ cfg.label }}</span>
        <span class="wce-work">{{ state.record.name || 'Без названия' }}</span>
      </div>

      <!-- текст -->
      <template v-if="cfg.type === 'text'">
        <a-input ref="inputEl" v-model:value="text" :maxlength="cfg.max" :placeholder="cfg.placeholder" @keydown.enter.prevent="saveText" />
        <p v-if="error" class="wce-error">{{ error }}</p>
        <div class="wce-foot">
          <span class="wce-hint">Enter — сохранить · Esc — отмена</span>
          <a-button size="small" @click="close">Отмена</a-button>
          <a-button size="small" type="primary" :loading="saving" @click="saveText">Сохранить</a-button>
        </div>
      </template>

      <!-- число: год -->
      <template v-else-if="cfg.type === 'year'">
        <a-input-number ref="inputEl" v-model:value="num" :min="1000" :max="2100" :precision="0" placeholder="Например, 2024" class="wce-full" @keydown.enter.prevent="saveYear" />
        <div class="wce-foot">
          <span class="wce-hint">Пусто — год не указан</span>
          <a-button size="small" @click="close">Отмена</a-button>
          <a-button size="small" type="primary" :loading="saving" @click="saveYear">Сохранить</a-button>
        </div>
      </template>

      <!-- цена + валюта -->
      <template v-else-if="cfg.type === 'price'">
        <div class="wce-price">
          <a-input-number
            ref="inputEl"
            v-model:value="num"
            :min="0"
            :precision="2"
            placeholder="0"
            class="wce-full"
            :formatter="v => (v === '' || v == null ? '' : `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' '))"
            :parser="v => String(v).replace(/\s/g, '')"
            @keydown.enter.prevent="savePrice"
          />
          <a-select v-model:value="currency" :options="CURRENCY_OPTIONS" class="wce-currency" />
        </div>
        <div class="wce-foot">
          <span class="wce-hint">Enter — сохранить</span>
          <a-button size="small" @click="close">Отмена</a-button>
          <a-button size="small" type="primary" :loading="saving" @click="savePrice">Сохранить</a-button>
        </div>
      </template>

      <!-- список (один вариант или теги) -->
      <template v-else>
        <a-input ref="inputEl" v-model:value="query" :placeholder="cfg.creatable ? 'Найти или создать…' : 'Найти…'" allow-clear class="wce-search" @keydown="onListKey">
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <div ref="listEl" class="wce-list" role="listbox" :aria-multiselectable="cfg.type === 'tags'">
          <button
            v-if="cfg.type === 'select' && !query"
            type="button"
            class="wce-item wce-item-none"
            :class="{ active: activeIndex === -1, current: !currentValue }"
            @mouseenter="activeIndex = -1"
            @click="pick(null)"
          >
            <span class="wce-check"><CheckOutlined v-if="!currentValue" /></span>
            {{ cfg.empty }}
          </button>
          <button
            v-for="(o, i) in filtered"
            :key="o.value"
            type="button"
            class="wce-item"
            :class="{ active: activeIndex === i, current: isChecked(o.value) }"
            :data-i="i"
            @mouseenter="activeIndex = i"
            @click="pick(o.value)"
          >
            <span class="wce-check"><CheckOutlined v-if="isChecked(o.value)" /></span>
            <span v-if="o.color" class="wce-dot" :style="{ background: o.color }" />
            <span class="wce-item-label">{{ o.label }}</span>
          </button>
          <button
            v-if="canCreate"
            type="button"
            class="wce-item wce-create"
            :class="{ active: activeIndex === filtered.length }"
            :disabled="creating"
            @mouseenter="activeIndex = filtered.length"
            @click="create"
          >
            <span class="wce-check"><PlusOutlined /></span>
            Создать «{{ query.trim() }}»
          </button>
          <p v-if="!filtered.length && !canCreate" class="wce-empty">{{ query ? 'Ничего не найдено' : 'Список пуст — значения добавляются в «Справочнике»' }}</p>
        </div>
        <div v-if="cfg.type === 'tags'" class="wce-foot">
          <span class="wce-hint">Выбрано: {{ tagDraft.length }}</span>
          <a-button size="small" @click="close">Отмена</a-button>
          <a-button size="small" type="primary" :loading="saving" @click="saveTags">Готово</a-button>
        </div>
      </template>
    </div>
  </Teleport>
</template>

<script setup>
// Один редактор на всю таблицу: открывается под ячейкой (state.rect),
// закрывается по Esc, клику мимо, прокрутке. Сохранение — emit('save', patch),
// таблица сама отправляет PUT /art-objects/:id (без сети — в очередь).
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CheckOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons-vue'
import { getUser } from '@/services/auth.js'
import { useArtist } from '@/stores/artist.js'
import { useSerias } from '@/stores/seria.js'
import { useMedia } from '@/stores/media.js'
import { useLocations } from '@/stores/locations.js'
import { useStatuses } from '@/stores/statuses.js'
import { useTags } from '@/stores/tags.js'

const props = defineProps({
  // { record, field, rect } | null
  state: { type: Object, default: null },
  priceLabel: { type: String, default: 'Стоимость' },
})
const emit = defineEmits(['save', 'close'])

const artistStore = useArtist()
const seriasStore = useSerias()
const mediaStore = useMedia()
const locationsStore = useLocations()
const statusesStore = useStatuses()
const tagsStore = useTags()

const CURRENCY_OPTIONS = ['RUB', 'USD', 'EUR', 'BYN'].map(v => ({ value: v, label: v }))

const FIELDS = computed(() => ({
  name: { type: 'text', label: 'Название', max: 300, required: true, placeholder: 'Название работы' },
  technique: { type: 'text', label: 'Техника', max: 300, placeholder: 'Например, холст, масло' },
  size: { type: 'text', label: 'Размер', max: 100, placeholder: 'Например, 80 × 60 см' },
  year: { type: 'year', label: 'Год' },
  price: { type: 'price', label: props.priceLabel },
  artist: { type: 'select', label: 'Художник', empty: 'Не указан', creatable: true, list: () => artistStore.listArtists, create: (name) => artistStore.createArtist({ user_id: getUser()?.id, name }) },
  seria: { type: 'select', label: 'Серия', empty: 'Не указана', creatable: true, list: () => seriasStore.listSerias, create: (name) => seriasStore.createSeria({ user_id: getUser()?.id, name }) },
  media: { type: 'select', label: 'Медиа', empty: 'Не указано', creatable: true, list: () => mediaStore.listMedia, create: (name) => mediaStore.createMedia({ user_id: getUser()?.id, name }) },
  location: { type: 'select', label: 'Локация', empty: 'Не указана', creatable: true, list: () => locationsStore.listLocations, create: (name) => locationsStore.createLocation({ user_id: getUser()?.id, name }) },
  status: { type: 'select', label: 'Статус', empty: 'Не указан', creatable: false, list: () => statusesStore.listStatuses },
  tags: { type: 'tags', label: 'Теги', creatable: false, list: () => tagsStore.listTags },
}))
const cfg = computed(() => (props.state ? FIELDS.value[props.state.field] || FIELDS.value.name : {}))

const boxEl = ref(null)
const inputEl = ref(null)
const listEl = ref(null)
const text = ref('')
const num = ref(null)
const currency = ref('RUB')
const query = ref('')
const tagDraft = ref([])
const activeIndex = ref(0)
const saving = ref(false)
const creating = ref(false)
const error = ref('')

const options = computed(() => (cfg.value.list ? cfg.value.list() : []).map(i => ({ value: i.id, label: i.name, color: i.color })))
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? options.value.filter(o => String(o.label).toLowerCase().includes(q)) : options.value
})
const currentValue = computed(() => props.state?.record?.[props.state.field] || null)
const isChecked = (v) => (cfg.value.type === 'tags' ? tagDraft.value.includes(v) : currentValue.value === v)
const canCreate = computed(() => cfg.value.creatable && query.value.trim()
  && !options.value.some(o => String(o.label).toLowerCase() === query.value.trim().toLowerCase()))

// === положение под ячейкой ===
const WIDTH = computed(() => Math.max(cfg.value.type === 'price' ? 320 : 280, Math.min(380, (props.state?.rect?.width || 0) + 24)))
const boxStyle = ref({})
function place() {
  const r = props.state?.rect
  if (!r) return
  const h = boxEl.value?.offsetHeight || 300
  const w = WIDTH.value
  const left = Math.min(Math.max(8, r.left - 12), window.innerWidth - w - 8)
  const below = r.bottom + 6
  const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : below
  boxStyle.value = { top: `${top}px`, left: `${left}px`, width: `${w}px` }
}

watch(() => props.state, async (s) => {
  if (!s) return
  const rec = s.record
  error.value = ''
  query.value = ''
  saving.value = false
  text.value = rec[s.field] ?? ''
  num.value = s.field === 'price' ? (rec.price ?? null) : (rec.year ?? null)
  currency.value = rec.currency || 'RUB'
  tagDraft.value = [...(rec.tags || [])]
  activeIndex.value = 0
  place()
  await nextTick()
  place()
  const el = inputEl.value
  el?.focus?.()
  el?.select?.()
  // текущее значение в длинном списке — сразу видно
  const cur = listEl.value?.querySelector('.wce-item.current')
  cur?.scrollIntoView?.({ block: 'nearest' })
}, { immediate: true })
watch([filtered, () => cfg.value.type], () => { activeIndex.value = cfg.value.type === 'select' && !query.value ? -1 : 0; nextTick(place) })

// === сохранение ===
function close() {
  emit('close')
}
function save(patch) {
  saving.value = true
  emit('save', patch)
}

function saveText() {
  const v = String(text.value || '').trim()
  if (cfg.value.required && !v) {
    error.value = 'Название не может быть пустым'
    return
  }
  if (v === (props.state.record[props.state.field] || '')) return close()
  save({ [props.state.field]: v || null })
}
function saveYear() {
  const v = num.value === null || num.value === undefined || num.value === '' ? null : Math.round(Number(num.value))
  if (v === (props.state.record.year ?? null)) return close()
  save({ year: v })
}
function savePrice() {
  const v = num.value === null || num.value === undefined || num.value === '' ? null : Number(num.value)
  const rec = props.state.record
  if (v === (rec.price ?? null) && currency.value === (rec.currency || 'RUB')) return close()
  save({ price: v, currency: currency.value })
}
function pick(value) {
  if (cfg.value.type === 'tags') {
    tagDraft.value = tagDraft.value.includes(value) ? tagDraft.value.filter(v => v !== value) : [...tagDraft.value, value]
    return
  }
  if (value === currentValue.value) return close()
  save({ [props.state.field]: value })
}
function saveTags() {
  const before = [...(props.state.record.tags || [])].sort().join()
  if ([...tagDraft.value].sort().join() === before) return close()
  save({ tags: [...tagDraft.value] })
}
async function create() {
  const name = query.value.trim()
  if (!name || creating.value) return
  creating.value = true
  try {
    const created = await cfg.value.create(name)
    if (created?.id) pick(created.id)
    else message.error('Не удалось создать')
  } finally {
    creating.value = false
  }
}

// стрелки и Enter в списке
function onListKey(e) {
  const max = filtered.value.length + (canCreate.value ? 1 : 0) - 1
  const min = cfg.value.type === 'select' && !query.value ? -1 : 0
  if (e.key === 'ArrowDown') { e.preventDefault(); activeIndex.value = Math.min(max, activeIndex.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); activeIndex.value = Math.max(min, activeIndex.value - 1) }
  else if (e.key === 'Enter') {
    e.preventDefault()
    if (activeIndex.value === -1) pick(null)
    else if (activeIndex.value < filtered.value.length) pick(filtered.value[activeIndex.value]?.value)
    else if (canCreate.value) create()
    return
  } else return
  nextTick(() => listEl.value?.querySelector(`[data-i="${activeIndex.value}"]`)?.scrollIntoView({ block: 'nearest' }))
}

// клик мимо, прокрутка, смена размера — закрыть
function onDocDown(e) {
  if (!props.state) return
  if (boxEl.value?.contains(e.target)) return
  if (e.target.closest?.('.ant-select-dropdown')) return // список валют
  close()
}
const onScroll = (e) => {
  if (props.state && !boxEl.value?.contains(e.target) && !e.target?.closest?.('.ant-select-dropdown')) close()
}
watch(() => !!props.state, (on) => {
  if (on) {
    document.addEventListener('mousedown', onDocDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
  } else {
    document.removeEventListener('mousedown', onDocDown, true)
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', close)
  }
}, { immediate: true })
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocDown, true)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', close)
})
</script>

<style scoped>
.wce {
  position: fixed;
  z-index: 1060;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 14px;
  box-shadow: 0 12px 32px rgba(29, 27, 23, 0.16), 0 2px 6px rgba(29, 27, 23, 0.06);
  animation: wce-in 0.12s ease-out;
}

@keyframes wce-in {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}

.wce-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.wce-label {
  flex: none;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #8a6d2f;
}

.wce-work {
  overflow: hidden;
  font-size: 12px;
  color: #7c7669;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.wce-full {
  width: 100%;
}

.wce-price {
  display: flex;
  gap: 6px;
}

.wce-currency {
  flex: none;
  width: 92px;
}

.wce-list {
  display: flex;
  flex-direction: column;
  max-height: 280px;
  margin: 0 -6px;
  padding: 0 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.wce-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 34px;
  padding: 6px 8px;
  font: inherit;
  font-size: 14px;
  text-align: left;
  color: #2c2a25;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.wce-item.active {
  background: #f6f1e4;
}

.wce-item.current {
  font-weight: 600;
}

.wce-item-none {
  color: #7c7669;
}

.wce-check {
  display: inline-flex;
  flex: none;
  justify-content: center;
  width: 16px;
  color: #8a6d2f;
}

.wce-dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.wce-item-label {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.wce-create {
  color: #8a6d2f;
}

.wce-empty {
  margin: 6px 8px;
  font-size: 13px;
  color: #7c7669;
}

.wce-error {
  margin: -4px 0 0;
  font-size: 12px;
  color: #b5482b;
}

.wce-foot {
  display: flex;
  align-items: center;
  gap: 6px;
}

.wce-hint {
  flex: 1;
  font-size: 11px;
  color: #a39d90;
}

.wce-foot :deep(.ant-btn-primary) {
  background: #8a6d2f;
  border-color: #8a6d2f;
}
</style>
