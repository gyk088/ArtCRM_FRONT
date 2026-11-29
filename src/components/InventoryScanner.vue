<template>
  <Teleport to="body">
    <div v-if="open" class="isc" role="dialog" aria-modal="true" aria-label="Сканирование штрихкодов">
      <div class="isc-top">
        <button type="button" class="isc-close" aria-label="Закрыть" @click="close"><CloseOutlined /></button>
        <div class="isc-title">
          <b>{{ inventory.name }}</b>
          <span>Проверено {{ checked }} из {{ inventory.items.length }}</span>
        </div>
        <button v-if="torchSupported" type="button" class="isc-close" :class="{ on: torchOn }" aria-label="Фонарик" title="Фонарик" @click="toggleTorch">
          <ThunderboltOutlined />
        </button>
      </div>

      <div class="isc-body">
        <!-- камера -->
        <div class="isc-camera">
          <video ref="videoEl" class="isc-video" muted playsinline autoplay />
          <div class="isc-frame" />
          <div class="isc-camera-msg">{{ paused ? 'Отметьте работу — или «Сканировать дальше»' : cameraMsg }}</div>
        </div>
        <div v-if="paused" class="isc-resume">
          <a-button size="large" ghost @click="resume">Сканировать дальше</a-button>
        </div>

        <!-- ручной сканер (USB / Bluetooth «печатает» код и Enter) и ручной ввод -->
        <form class="isc-manual" @submit.prevent="submitManual">
          <a-input
            ref="manualEl"
            v-model:value="manual"
            size="large"
            placeholder="Код с этикетки или название работы"
            allow-clear
            autocomplete="off"
            @keydown.enter.prevent="submitManual"
          >
            <template #prefix><BarcodeOutlined /></template>
          </a-input>
          <a-button size="large" type="primary" html-type="submit">Найти</a-button>
        </form>
        <div v-if="nameMatches.length" class="isc-matches">
          <button v-for="it in nameMatches" :key="it.art_id" type="button" class="isc-match" @click="showItem(it)">
            {{ it.work.name }} <span>{{ it.work.barcode || '' }}</span>
          </button>
        </div>

        <!-- результат -->
        <div v-if="notice" class="isc-notice" :class="`isc-notice-${notice.type}`">{{ notice.text }}</div>
        <div v-if="current" class="isc-card">
          <InventoryItemCard
            :inventory-id="inventory.id"
            :item="current"
            :editable="inventory.status === 'open'"
            :locations="locations"
            @saved="onSaved"
          />
        </div>
        <div v-else-if="extra" class="isc-card">
          <div class="isc-extra-title">{{ extra.work ? `Лишняя работа — «${extra.work.name}»` : `Неизвестный код ${extra.code}` }}</div>
          <p class="isc-hint">
            {{ extra.work ? 'Эта работа есть в каталоге, но не входит в эту проверку (например, из другого зала).' : 'Такого штрихкода нет ни у одной работы.' }}
            Записана в «Лишние» отчёта.
          </p>
          <a-textarea v-model:value="extraComment" :auto-size="{ minRows: 1, maxRows: 3 }" :maxlength="1000" placeholder="Комментарий (по желанию)" />
          <div class="isc-extra-actions">
            <label class="isc-photo-btn">
              <CameraOutlined /> Фото
              <input type="file" accept="image/*" capture="environment" class="isc-file" @change="onExtraPhoto" />
            </label>
            <a-spin v-if="extraUploading" size="small" />
            <a-button :disabled="!extraComment.trim()" @click="saveExtra({ comment: extraComment.trim() })">Сохранить комментарий</a-button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
// Режим сканирования инвентаризации.
// Камера: встроенный BarcodeDetector (Chrome на Android/Mac), иначе ZXing
// (@zxing/browser — iPhone, Firefox, Chrome на Windows/Linux). Код ищется на
// устройстве среди работ проверки — работает и без интернета; работа не из
// проверки / неизвестный код — в «Лишние» (POST …/extras, без сети — в очередь).
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { BarcodeOutlined, CameraOutlined, CloseOutlined, ThunderboltOutlined } from '@ant-design/icons-vue'
import apiClient from '@/services/api.js'
import InventoryItemCard from '@/components/InventoryItemCard.vue'
import { uploadProofPhoto } from '@/utils/photoUpload.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  inventory: { type: Object, required: true },
  locations: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:open', 'item-saved', 'extra-saved'])

const videoEl = ref(null)
const manualEl = ref(null)
const manual = ref('')
const cameraMsg = ref('')
const current = ref(null)
const extra = ref(null)
const extraComment = ref('')
const extraUploading = ref(false)
const notice = ref(null)
const torchSupported = ref(false)
const torchOn = ref(false)
// после распознавания камера ждёт: работу отмечают — или «Сканировать дальше»
// (иначе этикетка, оставшаяся в кадре, снова и снова открывала бы карточку)
const paused = ref(false)

const checked = computed(() => props.inventory.items.filter(i => i.status !== 'pending').length)

// === поиск по коду / названию ===
const norm = (s) => String(s || '').trim().toLowerCase()
const byCode = (code) => props.inventory.items.find(i => i.work.barcode && norm(i.work.barcode) === norm(code))
const nameMatches = computed(() => {
  const q = norm(manual.value)
  if (q.length < 2 || byCode(q)) return []
  return props.inventory.items.filter(i => norm(i.work.name).includes(q)).slice(0, 6)
})

function showItem(item) {
  paused.value = true
  current.value = item
  extra.value = null
  notice.value = item.status !== 'pending'
    ? { type: 'info', text: 'Эта работа уже проверена — можно изменить отметку' }
    : null
  manual.value = ''
}

function submitManual() {
  const v = manual.value.trim()
  if (!v) return
  if (byCode(v)) return handleCode(v)
  if (nameMatches.value.length === 1) return showItem(nameMatches.value[0])
  if (nameMatches.value.length > 1) return
  handleCode(v)
}

let lastCode = ''
let lastAt = 0
// fromCamera — код с камеры: пока открыта карточка (paused), камера ждёт;
// тот же код подряд (этикетка всё ещё в кадре) не срабатывает 6 секунд
async function handleCode(raw, fromCamera = false) {
  const code = String(raw || '').trim()
  if (!code) return
  const now = Date.now()
  if (fromCamera && (paused.value || (norm(code) === norm(lastCode) && now - lastAt < 6000))) return
  lastCode = code
  lastAt = now
  paused.value = true
  feedback()
  manual.value = ''
  const item = byCode(code)
  if (item) {
    showItem(item)
    return
  }
  // не из этой проверки — в «Лишние»
  current.value = null
  extraComment.value = ''
  await saveExtra({ code })
}

async function saveExtra(patch) {
  const code = extra.value?.code ?? patch.code
  try {
    const { data } = await apiClient.post(`/api/v1/inventories/${props.inventory.id}/extras`, { code, art_id: extra.value?.art_id || undefined, ...patch })
    extra.value = data
    emit('extra-saved', data)
    notice.value = { type: 'warn', text: data.work ? `«${data.work.name}» не входит в эту проверку` : `Код ${code} не найден среди работ` }
    if (patch.comment || patch.photo_file_id) message.success('Сохранено')
  } catch (err) {
    message.error(err?.response?.data?.error || 'Не удалось записать лишний код')
  }
}

async function onExtraPhoto(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  extraUploading.value = true
  try {
    const f = await uploadProofPhoto(file, 'Инвентаризация — лишняя работа')
    await saveExtra({ photo_file_id: f.id })
  } catch (err) {
    message.error(err?.response?.data?.error || 'Не удалось загрузить фото')
  } finally {
    extraUploading.value = false
  }
}

function onSaved(item) {
  current.value = item
  notice.value = null
  emit('item-saved', item)
  // отметили — можно сканировать следующую (эта этикетка ещё может быть в кадре — она не сработает повторно)
  if (item.status !== 'pending') resume()
}

function resume() {
  paused.value = false
  lastAt = Date.now()
}

// звук и вибрация при распознавании
let audioCtx = null
function feedback() {
  try { navigator.vibrate?.(60) } catch { /* нет вибрации */ }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = 1046
    g.gain.value = 0.08
    o.connect(g).connect(audioCtx.destination)
    o.start()
    o.stop(audioCtx.currentTime + 0.09)
  } catch { /* без звука */ }
}

// === камера ===
let stream = null
let zxingControls = null
let detectTimer = 0
let stopped = true

async function startCamera() {
  stopped = false
  cameraMsg.value = 'Включаю камеру…'
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraMsg.value = 'Камера недоступна в этом браузере — вводите код вручную или сканером'
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
  } catch {
    cameraMsg.value = 'Нет доступа к камере — разрешите его в настройках браузера или вводите код вручную'
    return
  }
  if (stopped) return stopCamera()
  const video = videoEl.value
  video.srcObject = stream
  await video.play().catch(() => {})
  const track = stream.getVideoTracks()[0]
  torchSupported.value = !!track?.getCapabilities?.().torch
  cameraMsg.value = 'Наведите камеру на штрихкод'

  let detector = null
  if ('BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats()
      if (formats.includes('code_128')) detector = new window.BarcodeDetector({ formats: ['code_128', 'qr_code', 'ean_13'].filter(f => formats.includes(f)) })
    } catch { detector = null }
  }
  if (detector) {
    const tick = async () => {
      if (stopped) return
      try {
        const codes = await detector.detect(video)
        if (codes[0]?.rawValue) handleCode(codes[0].rawValue, true)
      } catch { /* кадр не готов */ }
      detectTimer = setTimeout(tick, 180)
    }
    tick()
    return
  }
  // запасной путь — ZXing (загружается только когда нужен)
  try {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE, BarcodeFormat.EAN_13]]])
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 })
    zxingControls = await reader.decodeFromStream(stream, video, (result) => {
      if (result) handleCode(result.getText(), true)
    })
  } catch {
    cameraMsg.value = 'Не удалось запустить распознавание — вводите код вручную'
  }
}

function stopCamera() {
  stopped = true
  clearTimeout(detectTimer)
  try { zxingControls?.stop() } catch { /* уже остановлено */ }
  zxingControls = null
  stream?.getTracks().forEach(t => t.stop())
  stream = null
  torchOn.value = false
}

async function toggleTorch() {
  const track = stream?.getVideoTracks()[0]
  if (!track) return
  torchOn.value = !torchOn.value
  try { await track.applyConstraints({ advanced: [{ torch: torchOn.value }] }) } catch { torchOn.value = false }
}

function close() {
  emit('update:open', false)
}

watch(() => props.open, async (on) => {
  if (on) {
    current.value = null
    extra.value = null
    notice.value = null
    paused.value = false
    await nextTick()
    startCamera()
    // ручной сканер «печатает» в поле — на компьютере держим фокус в нём
    if (!('ontouchstart' in window)) manualEl.value?.focus?.()
  } else {
    stopCamera()
  }
}, { immediate: true })

// карточка открыта, а отметку изменили (другой экран / синхронизация) — обновить
watch(() => props.inventory.items, (items) => {
  if (current.value) current.value = items.find(i => i.art_id === current.value.art_id) || current.value
}, { deep: true })

onBeforeUnmount(stopCamera)
</script>

<style scoped>
.isc {
  position: fixed;
  inset: 0;
  z-index: 2500;
  display: flex;
  flex-direction: column;
  background: #16151a;
  color: #f4efe2;
}

.isc-top {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: calc(8px + env(safe-area-inset-top)) 12px 8px;
}

.isc-title {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-size: 13px;
  line-height: 1.3;
}

.isc-title b {
  overflow: hidden;
  font-size: 15px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.isc-close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  font-size: 18px;
  color: #f4efe2;
  background: rgba(255, 255, 255, 0.08);
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}

.isc-close.on {
  color: #16151a;
  background: #e2c67f;
}

.isc-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px calc(16px + env(safe-area-inset-bottom));
}

.isc-camera {
  position: relative;
  max-width: 640px;
  margin: 0 auto;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  max-height: 42vh;
  background: #000;
  border-radius: 12px;
}

.isc-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.isc-frame {
  position: absolute;
  inset: 30% 10%;
  border: 2px solid rgba(226, 198, 127, 0.9);
  border-radius: 10px;
  box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}

.isc-camera-msg {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 8px;
  padding: 0 12px;
  font-size: 13px;
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
}

.isc-resume {
  display: flex;
  justify-content: center;
  margin-top: 8px;
}

.isc-manual {
  display: flex;
  gap: 8px;
  max-width: 640px;
  margin: 12px auto 0;
}

.isc-manual :deep(.ant-input-affix-wrapper) {
  flex: 1;
}

.isc-matches {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 640px;
  margin: 6px auto 0;
}

.isc-match {
  padding: 8px 12px;
  color: #f4efe2;
  text-align: left;
  background: rgba(255, 255, 255, 0.08);
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.isc-match span {
  margin-left: 6px;
  font-size: 12px;
  opacity: 0.7;
}

.isc-notice {
  max-width: 640px;
  margin: 12px auto 0;
  padding: 8px 12px;
  font-size: 13px;
  border-radius: 8px;
}

.isc-notice-info { background: rgba(59, 110, 165, 0.35); }
.isc-notice-warn { background: rgba(217, 139, 43, 0.35); }

.isc-card {
  max-width: 640px;
  margin: 12px auto 0;
  padding: 14px;
  color: #2c2a25;
  background: #fff;
  border-radius: 12px;
}

.isc-extra-title {
  font-size: 16px;
  font-weight: 600;
  color: #211f1a;
}

.isc-hint {
  margin: 6px 0 10px;
  font-size: 13px;
  color: #5a564c;
}

.isc-extra-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.isc-photo-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  color: #6f581f;
  background: #f6f1e4;
  border: 1px solid #d9cca7;
  border-radius: 8px;
  cursor: pointer;
}

.isc-file {
  display: none;
}
</style>
