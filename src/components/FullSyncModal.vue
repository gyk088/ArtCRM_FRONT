<template>
  <a-modal
    :open="fullSync.open"
    title="Синхронизация"
    :footer="null"
    :closable="!busy"
    :mask-closable="false"
    :keyboard="!busy"
    :width="520"
    wrap-class-name="full-sync-modal"
    @cancel="onClose"
  >
    <!-- 1–2. отправка изменений и загрузка данных -->
    <template v-if="fullSync.phase === 'send' || fullSync.phase === 'data'">
      <div class="fs-loader">
        <a-spin size="large" />
        <div class="fs-step">
          {{ fullSync.phase === 'send' ? 'Отправляю изменения, сделанные без интернета…' : 'Загружаю данные на устройство…' }}
        </div>
        <template v-if="fullSync.phase === 'data' && fullSync.total">
          <a-progress :percent="percent(fullSync.done, fullSync.total)" :show-info="false" stroke-color="#8a6d2f" />
          <div class="fs-sub">{{ fullSync.done }} из {{ fullSync.total }} · работы, ссылки, выставки, контакты, заметки…</div>
        </template>
        <p class="fs-hint">Это может занять несколько минут. Не закрывайте приложение.</p>
      </div>
      <div class="fs-buttons">
        <a-button @click="cancelFullSync">Остановить</a-button>
      </div>
    </template>

    <!-- 3. какие картинки скачать -->
    <template v-else-if="fullSync.phase === 'choose' && fullSync.images">
      <p class="fs-ok">
        <CheckCircleFilled /> Данные загружены на устройство
        <span v-if="fullSync.failed" class="fs-muted">(не загрузилось: {{ fullSync.failed }})</span>
      </p>
      <p v-if="fullSync.problems" class="fs-warn">
        Не отправлено изменений: {{ fullSync.problems }} — их можно посмотреть в «Изменения без интернета».
      </p>
      <p class="fs-question">Скачать картинки работ, чтобы они открывались без интернета?</p>

      <div class="fs-options">
        <button type="button" class="fs-option" @click="chooseImages('thumbs')">
          <span class="fs-option-title">Только миниатюры</span>
          <span class="fs-option-size">{{ images.thumbs.todo.length ? sizeText(images.thumbs.todoBytes) : 'уже на устройстве' }}</span>
          <span class="fs-option-desc">
            {{ images.thumbs.count }} шт. · списки и карточки с картинками
            <template v-if="images.thumbs.todo.length < images.thumbs.count">· {{ images.thumbs.count - images.thumbs.todo.length }} уже на устройстве</template>
          </span>
        </button>
        <button type="button" class="fs-option" @click="chooseImages('all')">
          <span class="fs-option-title">Миниатюры и оригиналы</span>
          <span class="fs-option-size">{{ images.thumbs.todo.length + images.originals.todo.length ? sizeText(images.thumbs.todoBytes + images.originals.todoBytes) : 'уже на устройстве' }}</span>
          <span class="fs-option-desc">
            + {{ images.originals.count }} оригиналов в полном качестве
            <template v-if="images.originals.todo.length < images.originals.count">· {{ images.originals.count - images.originals.todo.length }} уже на устройстве</template>
          </span>
        </button>
        <button type="button" class="fs-option fs-option-plain" @click="chooseImages('none')">
          <span class="fs-option-title">Без картинок</span>
          <span class="fs-option-desc">только данные — уже загружены</span>
        </button>
      </div>
      <p v-if="freeText" class="fs-muted fs-free">Свободно для приложения на этом устройстве: {{ freeText }}</p>
    </template>

    <!-- 4. скачивание картинок -->
    <template v-else-if="fullSync.phase === 'images'">
      <div class="fs-loader">
        <a-spin size="large" />
        <div class="fs-step">Скачиваю картинки…</div>
        <a-progress :percent="imagePercent" :show-info="false" stroke-color="#8a6d2f" />
        <div class="fs-sub">
          {{ fullSync.done }} из {{ fullSync.total }}
          <template v-if="fullSync.bytesTotal"> · {{ sizeText(fullSync.bytesDone) }} из {{ sizeText(fullSync.bytesTotal) }}</template>
        </div>
        <p class="fs-hint">Можно продолжать работать — окно можно свернуть кнопкой ниже, загрузка продолжится.</p>
      </div>
      <div class="fs-buttons">
        <a-button @click="fullSync.open = false">Свернуть</a-button>
        <a-button danger @click="cancelFullSync">Остановить</a-button>
      </div>
    </template>

    <!-- готово -->
    <template v-else-if="fullSync.phase === 'done'">
      <div class="fs-loader">
        <CheckCircleFilled class="fs-big-ok" />
        <div class="fs-step">Готово — ArtCRM можно открывать без интернета</div>
        <div class="fs-sub">
          <template v-if="fullSync.total">Картинок сохранено: {{ fullSync.total - fullSync.failed }}<template v-if="fullSync.failed">, не удалось: {{ fullSync.failed }}</template>.</template>
          <template v-if="usedText"> Занято на устройстве: {{ usedText }}.</template>
        </div>
      </div>
      <!-- после синхронизации — бекап с устройства из только что загруженных данных -->
      <LocalBackupPanel compact class="fs-backup" />
      <div class="fs-buttons">
        <a-button type="primary" @click="cancelFullSync">Закрыть</a-button>
      </div>
    </template>

    <!-- ошибка -->
    <template v-else-if="fullSync.phase === 'error'">
      <a-alert type="warning" show-icon :message="fullSync.error" />
      <div class="fs-buttons">
        <a-button @click="cancelFullSync">Закрыть</a-button>
        <a-button type="primary" :disabled="!network.online" @click="restart">Ещё раз</a-button>
      </div>
    </template>
  </a-modal>

  <!-- окно свёрнуто, а картинки качаются -->
  <button v-if="!fullSync.open && fullSync.phase === 'images'" type="button" class="fs-mini" @click="fullSync.open = true">
    <a-spin size="small" /> Картинки: {{ imagePercent }}%
  </button>
</template>

<script setup>
// Окно кнопки «Синхронизация»: прогресс загрузки и выбор картинок (src/offline/fullSync.js)
import { computed } from 'vue'
import { CheckCircleFilled } from '@ant-design/icons-vue'
import { fullSync, startFullSync, chooseImages, cancelFullSync } from '@/offline/fullSync.js'
import { network } from '@/offline/network.js'
import LocalBackupPanel from '@/components/LocalBackupPanel.vue'

const busy = computed(() => ['send', 'data'].includes(fullSync.phase))
const images = computed(() => fullSync.images)

const percent = (done, total) => (total ? Math.min(100, Math.round((done / total) * 100)) : 0)
const imagePercent = computed(() =>
  fullSync.bytesTotal ? percent(fullSync.bytesDone, fullSync.bytesTotal) : percent(fullSync.done, fullSync.total))

function sizeText(bytes) {
  if (!bytes) return '0 МБ'
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} ГБ`
  const mb = bytes / 1024 ** 2
  return mb < 1 ? 'меньше 1 МБ' : `${Math.round(mb)} МБ`
}

const freeText = computed(() => {
  const s = fullSync.storage
  return s && s.quota ? sizeText(Math.max(s.quota - s.usage, 0)) : ''
})
const usedText = computed(() => (fullSync.storage?.usage ? sizeText(fullSync.storage.usage) : ''))

// крестик во время скачивания картинок — свернуть, а не остановить
const onClose = () => (fullSync.phase === 'images' ? (fullSync.open = false) : cancelFullSync())

function restart() {
  fullSync.phase = 'idle'
  startFullSync()
}
</script>

<style scoped>
.fs-loader {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 12px 0 4px;
  text-align: center;
}

.fs-step {
  font-size: 15px;
  font-weight: 600;
  color: #211f1a;
}

.fs-sub {
  font-size: 13px;
  color: #5a564c;
}

.fs-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: #7c7669;
}

.fs-loader :deep(.ant-progress) {
  width: 100%;
  margin: 0;
}

.fs-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}

.fs-ok {
  margin: 0 0 8px;
  font-weight: 600;
  color: #2e7d4f;
}

.fs-big-ok {
  font-size: 40px;
  color: #2e7d4f;
}

.fs-warn {
  margin: 0 0 8px;
  font-size: 13px;
  color: #9b2c1f;
}

.fs-muted {
  font-weight: 400;
  font-size: 12px;
  color: #7c7669;
}

.fs-question {
  margin: 4px 0 10px;
  font-size: 14px;
  color: #211f1a;
}

.fs-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.fs-option {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 12px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  background: #fbf8f1;
  border: 1px solid #d9cca7;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.fs-option:hover {
  background: #f6f1e4;
  border-color: #8a6d2f;
}

.fs-option-title {
  font-size: 14px;
  font-weight: 600;
  color: #211f1a;
}

.fs-option-size {
  font-size: 15px;
  font-weight: 700;
  color: #8a6d2f;
  white-space: nowrap;
}

.fs-option-desc {
  grid-column: 1 / -1;
  font-size: 12px;
  color: #5a564c;
}

.fs-option-plain {
  background: #fff;
  border-style: dashed;
}

.fs-backup {
  margin-top: 14px;
}

.fs-free {
  margin: 10px 0 0;
}

.fs-mini {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 2001;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  font-size: 13px;
  font-weight: 600;
  color: #6f581f;
  background: #f6f1e4;
  border: 1px solid #8a6d2f;
  border-radius: 999px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
  cursor: pointer;
}
</style>

<style>
/* модалка телепортируется в body */
.full-sync-modal .fs-buttons .ant-btn-primary,
.full-sync-modal .fs-buttons .ant-btn-primary:hover {
  color: #fff;
  background: #8a6d2f;
  border-color: #8a6d2f;
}
</style>
