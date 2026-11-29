<template>
  <!-- Отметка по работе в инвентаризации: на месте / в другом месте / не найдена -->
  <div class="iic">
    <div class="iic-head">
      <img v-if="item.work.avatar?.thumb_url || item.work.avatar?.url" :src="item.work.avatar.thumb_url || item.work.avatar.url" class="iic-thumb" alt="" />
      <div v-else class="iic-thumb iic-thumb-empty"><PictureOutlined /></div>
      <div class="iic-info">
        <div class="iic-name">{{ item.work.name || 'Без названия' }}</div>
        <div class="iic-meta">{{ [item.work.artist?.name, item.work.size, item.work.year].filter(Boolean).join(' · ') }}</div>
        <div class="iic-meta">
          <span class="iic-code">{{ item.work.barcode || 'без штрихкода' }}</span>
          · ожидается: <b>{{ item.work.location?.name || 'локация не указана' }}</b>
        </div>
      </div>
    </div>

    <div v-if="item.status !== 'pending'" class="iic-already" :class="`st-${item.status}`">
      {{ STATUS_LABELS[item.status] }}<template v-if="item.checked_at"> · {{ formatTime(item.checked_at) }}</template>
      <template v-if="item.checked_by"> ({{ personName(item.checked_by) }})</template>
      <template v-if="item.found_location"> · найдена: {{ item.found_location }}</template>
      <span v-if="item._pending" class="iic-pending">ждёт отправки</span>
    </div>

    <template v-if="editable">
      <div class="iic-actions">
        <a-button type="primary" size="large" class="iic-btn iic-found" :loading="saving === 'found'" @click="save('found')">
          <CheckOutlined /> На месте
        </a-button>
        <a-button size="large" class="iic-btn" :class="{ 'iic-active': showElsewhere }" @click="showElsewhere = !showElsewhere">
          <EnvironmentOutlined /> В другом месте
        </a-button>
        <a-button size="large" danger class="iic-btn" :loading="saving === 'missing'" @click="save('missing')">
          <CloseOutlined /> Не найдена
        </a-button>
      </div>

      <div v-if="showElsewhere" class="iic-elsewhere">
        <a-auto-complete
          v-model:value="foundLocation"
          :options="locationOptions"
          :filter-option="(input, o) => String(o.value).toLowerCase().includes(input.toLowerCase())"
          placeholder="Где найдена: выберите локацию или впишите"
          class="iic-full"
        />
        <a-button type="primary" :disabled="!foundLocation.trim()" :loading="saving === 'misplaced'" @click="save('misplaced')">Отметить</a-button>
        <p class="iic-hint">Только для отчёта — локацию работы это не меняет.</p>
      </div>

      <div class="iic-extra">
        <a-radio-group v-model:value="condition" :options="CONDITION_OPTIONS" option-type="button" class="iic-condition" />
        <a-textarea v-model:value="comment" :auto-size="{ minRows: 1, maxRows: 4 }" :maxlength="1000" placeholder="Комментарий (по желанию)" />
        <div class="iic-photo-row">
          <label class="iic-photo-btn">
            <CameraOutlined /> {{ photo ? 'Заменить фото' : 'Фото-подтверждение' }}
            <input type="file" accept="image/*" capture="environment" class="iic-file" @change="onPhoto" />
          </label>
          <a-spin v-if="uploading" size="small" />
          <img v-if="photo?.thumb_url || photo?.url" :src="photo.thumb_url || photo.url" class="iic-photo" alt="Фото-подтверждение" />
          <a-button v-if="photo" size="small" type="link" danger @click="removePhoto">убрать</a-button>
        </div>
        <a-button v-if="item.status !== 'pending' && dirty" :loading="saving === 'details'" @click="save(null)">Сохранить комментарий и фото</a-button>
        <a-button v-if="item.status !== 'pending'" type="link" size="small" class="iic-reset" :loading="saving === 'pending'" @click="save('pending')">
          Снять отметку
        </a-button>
      </div>
    </template>
    <p v-else class="iic-hint">Инвентаризация завершена — отметки не меняются.</p>
  </div>
</template>

<script setup>
// Отметка работы: PUT /api/v1/inventories/:id/items/:artId (без сети — в
// очередь, см. offline/outbox.js). Фото — utils/photoUpload.js.
import { computed, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { CameraOutlined, CheckOutlined, CloseOutlined, EnvironmentOutlined, PictureOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import apiClient from '@/services/api.js'
import { uploadProofPhoto } from '@/utils/photoUpload.js'
import { STATUS_LABELS } from '@/utils/inventoryPdf.js'
import { fileUrl, thumbUrl } from '@/services/const.js'

const props = defineProps({
  inventoryId: { type: String, required: true },
  item: { type: Object, required: true },
  editable: { type: Boolean, default: true },
  locations: { type: Array, default: () => [] },
})
const emit = defineEmits(['saved'])

const CONDITION_OPTIONS = [
  { label: 'Состояние не указано', value: '' },
  { label: 'Хорошее', value: 'ok' },
  { label: 'Есть повреждения', value: 'damaged' },
]

const condition = ref('')
const comment = ref('')
const foundLocation = ref('')
const photo = ref(null)
const showElsewhere = ref(false)
const saving = ref('')
const uploading = ref(false)

function reset() {
  condition.value = props.item.condition || ''
  comment.value = props.item.comment || ''
  foundLocation.value = props.item.found_location || ''
  photo.value = props.item.photo || null
  showElsewhere.value = props.item.status === 'misplaced'
}
watch(() => [props.item.art_id, props.item.utime, props.item.checked_at], reset, { immediate: true })

const dirty = computed(() =>
  (condition.value || '') !== (props.item.condition || '')
  || (comment.value || '') !== (props.item.comment || '')
  || (photo.value?.id || null) !== (props.item.photo?.id || props.item.photo_file_id || null))

const locationOptions = computed(() => props.locations.map(l => ({ value: l.name })))
const formatTime = (t) => (dayjs(t).isSame(dayjs(), 'day') ? dayjs(t).format('HH:mm') : dayjs(t).format('DD.MM HH:mm'))
const personName = (p) => [p?.name, p?.surname].filter(Boolean).join(' ')

async function onPhoto(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  uploading.value = true
  try {
    const f = await uploadProofPhoto(file, `${props.item.work.name || 'Работа'} — инвентаризация`)
    photo.value = { id: f.id, ext: f.ext, url: fileUrl(f), thumb_url: thumbUrl(f) || fileUrl(f) }
    // работа уже отмечена — фото сразу к отметке
    if (props.item.status !== 'pending') await save(null)
  } catch (err) {
    message.error(err?.response?.data?.error || 'Не удалось загрузить фото')
  } finally {
    uploading.value = false
  }
}

function removePhoto() {
  photo.value = null
}

async function save(status) {
  saving.value = status || 'details'
  const body = {
    condition: condition.value || null,
    comment: comment.value?.trim() || null,
    photo_file_id: photo.value?.id || null,
  }
  if (status) body.status = status
  if (status === 'misplaced') body.found_location = foundLocation.value.trim()
  if (status && status !== 'misplaced') body.found_location = null
  try {
    const { data } = await apiClient.put(`/api/v1/inventories/${props.inventoryId}/items/${props.item.art_id}`, body)
    const saved = { ...props.item, ...data, work: props.item.work, photo: data?.photo ?? photo.value }
    emit('saved', saved)
    if (status === 'found') message.success(`«${props.item.work.name}» — на месте`)
    else if (status === 'missing') message.warning(`«${props.item.work.name}» — не найдена`)
    else if (status === 'misplaced') message.info(`«${props.item.work.name}» — в другом месте`)
  } catch (err) {
    message.error(err?.response?.data?.error || 'Не удалось сохранить')
  } finally {
    saving.value = ''
  }
}
</script>

<style scoped>
.iic {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.iic-head {
  display: flex;
  gap: 12px;
}

.iic-thumb {
  flex: none;
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: 8px;
  background: #efece4;
}

.iic-thumb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: #a39d90;
}

.iic-info {
  min-width: 0;
}

.iic-name {
  font-size: 17px;
  font-weight: 600;
  color: #211f1a;
}

.iic-meta {
  font-size: 13px;
  color: #5a564c;
}

.iic-code {
  font-family: ui-monospace, monospace;
}

.iic-already {
  padding: 8px 10px;
  font-size: 13px;
  font-weight: 500;
  background: #f6f1e4;
  border-radius: 8px;
}

.iic-already.st-found { color: #2e7d4f; background: #eaf5ee; }
.iic-already.st-misplaced { color: #8a540a; background: #fbf1e1; }
.iic-already.st-missing { color: #9b2c1f; background: #fbecea; }

.iic-pending {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 400;
  color: #7c7669;
}

.iic-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.iic-btn {
  height: 52px !important;
  white-space: normal;
  line-height: 1.2;
}

.iic-found,
.iic-found:hover {
  background: #2e7d4f !important;
  border-color: #2e7d4f !important;
}

.iic-active {
  color: #8a540a !important;
  border-color: #d98b2b !important;
  background: #fbf1e1 !important;
}

.iic-elsewhere {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
}

.iic-full {
  width: 100%;
}

.iic-elsewhere .iic-hint {
  grid-column: 1 / -1;
}

.iic-hint {
  margin: 0;
  font-size: 12px;
  color: #7c7669;
}

.iic-extra {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.iic-condition {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* кнопки состояния — отдельными «таблетками», переносятся на узком экране */
.iic-condition :deep(.ant-radio-button-wrapper) {
  border-radius: 8px !important;
  border-inline-start-width: 1px;
}

.iic-condition :deep(.ant-radio-button-wrapper::before) {
  display: none;
}

.iic-photo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.iic-photo-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 14px;
  color: #6f581f;
  background: #f6f1e4;
  border: 1px solid #d9cca7;
  border-radius: 8px;
  cursor: pointer;
}

.iic-file {
  display: none;
}

.iic-photo {
  width: 56px;
  height: 56px;
  object-fit: cover;
  border-radius: 6px;
}

.iic-reset {
  align-self: flex-start;
  padding: 0;
}

@media (max-width: 480px) {
  .iic-actions {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
