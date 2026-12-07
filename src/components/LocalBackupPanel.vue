<template>
  <!-- Бекап с устройства: ZIP из данных, загруженных «Синхронизацией» (offline/localBackup.js) -->
  <section class="lbp" :class="{ 'lbp-compact': compact }">
    <div v-if="!compact" class="lbp-heading">Бекап с устройства</div>
    <p v-if="!allowed" class="lbp-muted">Ваши данные входят в бекап галереи — его делает галерея.</p>
    <template v-else-if="info">
      <p v-if="!info.syncedAt && !info.works" class="lbp-muted">
        Сначала нажмите «Синхронизация» — данные загрузятся на это устройство, и из них можно будет собрать бекап, даже без интернета.
      </p>
      <template v-else>
        <p v-if="!compact" class="lbp-muted">
          Архив собирается прямо на этом устройстве из данных последней синхронизации<template v-if="info.syncedAt"> ({{ syncedText }})</template> — без сервера и интернета.
          Работ: {{ info.works }}<template v-if="info.images"> · картинок на устройстве: {{ info.images }}</template>.
        </p>
        <a-checkbox v-model:checked="withImages" class="lbp-check">С картинками, сохранёнными на устройстве</a-checkbox>
        <div class="lbp-actions">
          <a-button :type="compact ? 'default' : 'primary'" :loading="busy" @click="download">
            <template #icon><DownloadOutlined /></template>
            Скачать бекап с устройства
          </a-button>
          <span v-if="busy" class="lbp-muted">{{ progress }}</span>
        </div>
      </template>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import { DownloadOutlined } from '@ant-design/icons-vue'
import dayjs from 'dayjs'
import { canLocalBackup, downloadLocalBackup, localBackupInfo } from '@/offline/localBackup.js'
import { fullSync } from '@/offline/fullSync.js'

defineProps({ compact: { type: Boolean, default: false } })

const allowed = canLocalBackup()
const info = ref(null)
const withImages = ref(true)
const busy = ref(false)
const progress = ref('')
const syncedText = computed(() => (info.value?.syncedAt ? dayjs(info.value.syncedAt).format('DD.MM.YYYY HH:mm') : ''))

const sizeText = (b) => (b >= 1024 ** 2 ? `${(b / 1024 ** 2).toFixed(1).replace('.', ',')} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`)

async function download() {
  busy.value = true
  try {
    const r = await downloadLocalBackup({ withImages: withImages.value, onProgress: (t) => { progress.value = t } })
    message.success(`Бекап скачан: ${sizeText(r.size)}, работ ${r.works}${withImages.value ? `, картинок ${r.images}` : ''}`)
  } catch (e) {
    message.error(e?.message || 'Не удалось собрать бекап')
  } finally {
    busy.value = false
    progress.value = ''
  }
}

async function refresh() {
  if (allowed) info.value = await localBackupInfo().catch(() => ({ syncedAt: null, works: 0, images: 0 }))
}
onMounted(refresh)
// синхронизация закончилась (в том числе запущенная прямо с этой страницы) — обновить
watch(() => [fullSync.lastAt, fullSync.phase], () => { if (fullSync.phase === 'done' || fullSync.phase === 'idle') refresh() })
</script>

<style scoped>
.lbp {
  padding: 16px 18px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, 0.1);
  border-radius: 12px;
}

.lbp-compact {
  padding: 12px 0 0;
  background: none;
  border: 0;
  border-top: 1px solid #efeadf;
  border-radius: 0;
}

.lbp-heading {
  margin-bottom: 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #8a6d2f;
}

.lbp-muted {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.5;
  color: #7c7669;
}

.lbp-check {
  margin-bottom: 10px;
}

.lbp-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.lbp-actions .lbp-muted {
  margin: 0;
}

.lbp :deep(.ant-btn-primary) {
  background: #8a6d2f;
  border-color: #8a6d2f;
}
</style>
