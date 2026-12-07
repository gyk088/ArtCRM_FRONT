<template>
  <a-modal
    :open="open"
    :title="title"
    :width="step === 'review' || step === 'map' ? 960 : 720"
    :mask-closable="step === 'file' || step === 'done'"
    :closable="step !== 'progress'"
    :keyboard="step !== 'progress'"
    class="works-import-modal"
    destroy-on-close
    @cancel="close"
  >
    <!-- 1. Файл -->
    <div v-if="step === 'file'" class="wi-file">
      <a-upload-dragger
        :show-upload-list="false"
        :before-upload="onFile"
        accept=".xlsx,.xls,.csv,.txt"
        :disabled="reading"
      >
        <p class="wi-drop-icon">
          <LoadingOutlined v-if="reading" />
          <FileExcelOutlined v-else />
        </p>
        <p class="wi-drop-title">{{ reading ? 'Читаем файл…' : 'Перетащите сюда файл Excel или нажмите, чтобы выбрать' }}</p>
        <p class="wi-drop-hint">Форматы .xlsx, .xls и .csv. Одна строка — одна работа, в первой строке — названия колонок.</p>
      </a-upload-dragger>
      <a-alert v-if="fileError" type="error" show-icon :message="fileError" class="wi-alert" />
      <div class="wi-photo-help">
        <b><PictureOutlined /> Фото работ</b> можно перенести двумя способами:
        <ul>
          <li>вставить картинки прямо в таблицу Excel — в строку своей работы («Вставка → Рисунок» или «Поместить в ячейку»);</li>
          <li>или сделать колонку со ссылками на фото: прямые ссылки на картинки, Google Диск, Яндекс Диск или Dropbox
            с доступом «для всех». Несколько фото — через запятую или с новой строки, первое станет обложкой.</li>
        </ul>
      </div>
      <div class="wi-template">
        Нет готовой таблицы?
        <a href="#" @click.prevent="downloadTemplate"><DownloadOutlined /> Скачать шаблон</a>
        — заполните его и загрузите сюда.
      </div>
    </div>

    <!-- 2. Сопоставление колонок -->
    <div v-else-if="step === 'map'" class="wi-map">
      <div class="wi-map-top">
        <div class="wi-file-name"><FileExcelOutlined /> {{ fileName }}</div>
        <a-select v-if="sheets.length > 1" v-model:value="sheetIndex" class="wi-sheet" @change="autoMap">
          <a-select-option v-for="(s, i) in sheets" :key="i" :value="i">Лист «{{ s.name }}»</a-select-option>
        </a-select>
        <a-checkbox v-model:checked="hasHeader" @change="autoMap">Первая строка — заголовки</a-checkbox>
        <a-button size="small" type="link" @click="reset"><SwapOutlined /> Другой файл</a-button>
      </div>

      <p class="wi-help">
        Укажите, что лежит в каждой колонке. Колонки, для которых выбрано «Не загружать», пропускаются.
        Художники, серии, статусы, локации, медиа и теги ищутся по названию — если такого ещё нет, он будет создан.
      </p>

      <div class="wi-cols">
        <div class="wi-cols-head">
          <span>Колонка в файле</span>
          <span>Примеры значений</span>
          <span>Поле работы</span>
        </div>
        <div v-for="col in columns" :key="col.index" class="wi-col" :class="{ 'wi-col-on': mapping[col.index] }">
          <div class="wi-col-name">
            <span class="wi-col-letter">{{ col.letter }}</span>
            <b>{{ col.header || 'Без заголовка' }}</b>
          </div>
          <div class="wi-col-samples">
            <span v-for="(s, i) in col.samples" :key="i" class="wi-sample" :title="s">{{ s }}</span>
            <span v-if="!col.samples.length" class="wi-empty">{{ col.images ? `только картинки (${col.images})` : 'пусто' }}</span>
          </div>
          <a-select
            v-model:value="mapping[col.index]"
            class="wi-col-select"
            :options="fieldOptions(col.index)"
            placeholder="Не загружать"
            allow-clear
          />
        </div>
      </div>

      <div class="wi-options">
        <label class="wi-option">
          <span>Валюта, если в цене не указана</span>
          <a-select v-model:value="defaultCurrency" style="width: 150px">
            <a-select-option v-for="c in CURRENCY_OPTIONS" :key="c.value" :value="c.value">{{ c.label }}</a-select-option>
          </a-select>
        </label>
        <a-checkbox v-if="embeddedCount" v-model:checked="useEmbedded">
          Загрузить фото из файла ({{ embeddedCount }} шт.) — каждое к работе своей строки
        </a-checkbox>
      </div>

      <a-alert v-if="!nameMapped" type="warning" show-icon message="Выберите колонку с названием работы — без неё работы не загрузить" class="wi-alert" />
    </div>

    <!-- 3. Проверка: какие работы загружать -->
    <div v-else-if="step === 'review'" class="wi-review">
      <p class="wi-help">
        Работы, отмеченные меткой «Уже есть в каталоге», совпадают по названию и художнику с одной из ваших
        работ, а «Повтор в файле» — с работой выше в этом же файле. По умолчанию они не выбраны, чтобы не создавать
        дубликаты, но их можно выбрать вручную.
      </p>
      <div class="wi-review-bar">
        <span>Выбрано <b>{{ selectedKeys.length }}</b> из {{ candidates.length }}</span>
        <span v-if="dupCount" class="wi-review-dups">· уже есть в каталоге: {{ dupCount }}</span>
        <span v-if="fileDupCount" class="wi-review-dups">· повторов в файле: {{ fileDupCount }}</span>
        <span v-if="photoRows" class="wi-review-photos">· с фото: {{ photoRows }}</span>
        <span class="wi-review-actions">
          <a-button size="small" @click="selectAll">Выбрать все</a-button>
          <a-button size="small" @click="selectNew">Только новые</a-button>
          <a-button size="small" @click="selectedKeys = []">Снять все</a-button>
        </span>
      </div>
      <a-table
        class="wi-review-table"
        :columns="reviewColumns"
        :data-source="candidates"
        :row-selection="rowSelection"
        row-key="key"
        size="small"
        :pagination="candidates.length > 50 ? { pageSize: 50, showSizeChanger: false, size: 'small' } : false"
        :scroll="{ y: 380, x: 640 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'cover'">
            <img v-if="record.preview" :src="record.preview" class="wi-thumb" alt="" />
            <div v-else-if="record.photoUrls.length" class="wi-thumb wi-thumb-link" title="Фото по ссылке — скачается при загрузке">
              <LinkOutlined />
            </div>
            <div v-else class="wi-thumb wi-thumb-empty"><PictureOutlined /></div>
          </template>
          <template v-else-if="column.key === 'name'">
            <div class="wi-name">{{ record.data.name }}</div>
            <a-tag v-if="record.duplicate" color="gold" class="wi-tag">Уже есть в каталоге</a-tag>
            <a-tag v-else-if="record.fileDuplicate" color="orange" class="wi-tag">Повтор в файле (строка {{ record.fileDuplicate }})</a-tag>
            <span v-if="record.photoCount > 1" class="wi-photo-count">{{ record.photoCount }} фото</span>
          </template>
          <template v-else-if="column.key === 'artist'">{{ record.data.artist || '—' }}</template>
          <template v-else-if="column.key === 'year'">{{ record.data.year || '—' }}</template>
          <template v-else-if="column.key === 'price'">{{ record.data.price || '—' }}</template>
          <template v-else-if="column.key === 'row'"><span class="wi-rownum">{{ record.row }}</span></template>
        </template>
      </a-table>
    </div>

    <!-- 4. Загрузка -->
    <div v-else-if="step === 'progress'" class="wi-progress">
      <LoadingOutlined class="wi-progress-icon" spin />
      <div class="wi-progress-title">Загружаем работы…</div>
      <a-progress :percent="percent" :show-info="false" stroke-color="#8a6d2f" class="wi-bar" />
      <div class="wi-progress-count">Обработано <b>{{ done }}</b> из <b>{{ total }}</b></div>
      <div v-if="phase" class="wi-progress-phase">{{ phase }}</div>
      <div class="wi-stats">
        <span class="wi-stat wi-stat-ok"><CheckCircleOutlined /> Добавлено: {{ stats.added }}</span>
        <span v-if="stats.photos" class="wi-stat"><PictureOutlined /> Фото: {{ stats.photos }}</span>
        <span v-if="stats.skipped" class="wi-stat"><MinusCircleOutlined /> Уже были: {{ stats.skipped }}</span>
        <span v-if="stats.failed" class="wi-stat wi-stat-err"><CloseCircleOutlined /> Ошибок: {{ stats.failed }}</span>
      </div>
      <p class="wi-help">Не закрывайте страницу, пока идёт загрузка.</p>
    </div>

    <!-- 5. Итог -->
    <div v-else-if="step === 'done'" class="wi-done">
      <a-result
        :status="stats.added ? 'success' : (stats.failed ? 'warning' : 'info')"
        :title="doneTitle"
        :sub-title="doneSub"
      />
      <div class="wi-stats wi-stats-center">
        <span class="wi-stat wi-stat-ok"><CheckCircleOutlined /> Добавлено: {{ stats.added }}</span>
        <span v-if="stats.photos" class="wi-stat"><PictureOutlined /> Фото загружено: {{ stats.photos }}</span>
        <span v-if="stats.skipped" class="wi-stat"><MinusCircleOutlined /> Уже были в каталоге: {{ stats.skipped }}</span>
        <span v-if="stats.failed" class="wi-stat wi-stat-err"><CloseCircleOutlined /> С ошибками: {{ stats.failed }}</span>
      </div>
      <p v-if="createdText" class="wi-created">{{ createdText }}</p>
      <a-alert v-if="noSpace" type="warning" show-icon class="wi-alert"
        message="Закончилось место на диске — часть фото не загружена. Работы созданы без них; освободите место или увеличьте тариф и добавьте фото вручную." />
      <div v-if="errors.length" class="wi-errors">
        <div class="wi-errors-title">Не загружены:</div>
        <div v-for="(e, i) in errors.slice(0, 300)" :key="i" class="wi-error">
          <span class="wi-error-row">Строка {{ e.row }}</span>
          <span class="wi-error-name">{{ e.name || '—' }}</span>
          <span class="wi-error-text">{{ e.error }}</span>
        </div>
        <div v-if="errors.length > 300" class="wi-help">…и ещё {{ errors.length - 300 }}</div>
      </div>
      <div v-if="photoErrors.length" class="wi-errors wi-errors-warn">
        <div class="wi-errors-title">Работы добавлены, но без некоторых фото:</div>
        <div v-for="(e, i) in photoErrors.slice(0, 300)" :key="i" class="wi-error">
          <span class="wi-error-row">Строка {{ e.row }}</span>
          <span class="wi-error-name">{{ e.name || '—' }}</span>
          <span class="wi-error-text">{{ e.error }}</span>
        </div>
        <div v-if="photoErrors.length > 300" class="wi-help">…и ещё {{ photoErrors.length - 300 }}</div>
      </div>
    </div>

    <template #footer>
      <template v-if="step === 'file'">
        <a-button @click="close">Отмена</a-button>
      </template>
      <template v-else-if="step === 'map'">
        <span class="wi-footer-count">Строк с названием: <b>{{ rowsWithName.length }}</b></span>
        <a-button @click="close">Отмена</a-button>
        <a-button type="primary" :disabled="!nameMapped || !rowsWithName.length" @click="toReview">
          Далее — проверить работы <RightOutlined />
        </a-button>
      </template>
      <template v-else-if="step === 'review'">
        <a-button @click="step = 'map'"><LeftOutlined /> Назад</a-button>
        <a-button type="primary" :disabled="!selectedKeys.length" @click="startImport">
          <UploadOutlined /> Импортировать выбранное ({{ selectedKeys.length }})
        </a-button>
      </template>
      <template v-else-if="step === 'progress'">
        <a-button danger :loading="stopping" @click="stopping = true">Остановить</a-button>
      </template>
      <template v-else>
        <a-button type="primary" @click="close">Готово</a-button>
      </template>
    </template>
  </a-modal>
</template>

<script setup>
// Импорт работ из Excel (как импорт ссылки): файл → какая колонка что значит
// → список работ с галочками (совпадающие с каталогом не выбраны) → загрузка
// с прогрессом → итог.
//
// Файл читается в браузере (utils/readSheet.js, .xls — utils/readXls.js).
// Фото: картинки из самого файла загружаются как обычные файлы, по ссылкам —
// скачивает сервер (POST /art-objects/import/photo). Работы уходят пачками —
// POST /api/v1/art/art-objects/import — с id загруженных фото.
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import {
  FileExcelOutlined, LoadingOutlined, DownloadOutlined, SwapOutlined, UploadOutlined,
  CheckCircleOutlined, CloseCircleOutlined, MinusCircleOutlined, PictureOutlined,
  LinkOutlined, LeftOutlined, RightOutlined,
} from '@ant-design/icons-vue'
import apiClient from '@/services/api.js'
import { readSheetFile, isEmptyRow } from '@/utils/readSheet.js'
import { shrinkPhoto } from '@/utils/photoUpload.js'
import { hasSales, priceLabel } from '@/services/roleFeatures.js'
import { useArtWork } from '@/stores/artWork.js'
import { useArtist } from '@/stores/artist.js'
import { MAX_FILE_SIZE } from '@/stores/file.js'

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['update:open', 'done'])

const artWorkStore = useArtWork()
const artistStore = useArtist()

// поля работы и слова, по которым колонка узнаётся по заголовку
const FIELDS = [
  { value: 'name', label: 'Название', words: ['название', 'наименование', 'имя работы', 'работа', 'name', 'title'] },
  { value: 'artist', label: 'Художник', words: ['художник', 'автор', 'artist', 'author'] },
  { value: 'technique', label: 'Техника', words: ['техника', 'материал', 'technique', 'medium'] },
  { value: 'media', label: 'Медиа', words: ['медиа', 'вид', 'тип', 'категория', 'media', 'type'] },
  { value: 'size', label: 'Размер', words: ['размер', 'габарит', 'size', 'dimension'] },
  { value: 'year', label: 'Год', words: ['год', 'year', 'дата создания'] },
  { value: 'price', label: () => priceLabel(), words: ['цена', 'стоимость', 'price', 'cost'] },
  { value: 'currency', label: 'Валюта', words: ['валюта', 'currency'] },
  { value: 'status', label: 'Статус', words: ['статус', 'наличие', 'status'] },
  { value: 'seria', label: 'Серия', words: ['серия', 'цикл', 'series', 'serie'] },
  { value: 'location', label: 'Локация', words: ['локация', 'место', 'хранение', 'склад', 'location'] },
  { value: 'edition', label: 'Тираж', words: ['тираж', 'edition'] },
  { value: 'quantity', label: 'Экземпляров на продажу', words: ['количество', 'кол-во', 'экземпляр', 'quantity', 'qty'], sales: true },
  { value: 'barcode', label: 'Штрихкод / инв. номер', words: ['штрихкод', 'штрих-код', 'инв', 'артикул', 'barcode', 'sku'] },
  { value: 'description', label: 'Описание', words: ['описание', 'комментарий', 'примечание', 'description', 'note'] },
  { value: 'tags', label: 'Теги (через запятую)', words: ['тег', 'метк', 'tag'] },
  { value: 'photos', label: 'Фото — ссылки', words: ['фото', 'изображ', 'картин', 'photo', 'image', 'picture', 'url'] },
]
const fieldLabel = (f) => (typeof f.label === 'function' ? f.label() : f.label)
const availableFields = computed(() => FIELDS.filter(f => !f.sales || hasSales()))

const CURRENCY_OPTIONS = [
  { value: 'RUB', label: '₽ Рубли' },
  { value: 'USD', label: '$ Доллары' },
  { value: 'EUR', label: '€ Евро' },
  { value: 'BYN', label: 'Br Бел. рубли' },
]

const readStored = (k, def) => { try { return localStorage.getItem(k) || def } catch { return def } }

const step = ref('file')
const reading = ref(false)
const fileError = ref('')
const fileName = ref('')
const sheets = ref([])
const sheetIndex = ref(0)
const hasHeader = ref(true)
const mapping = reactive({})
const defaultCurrency = ref(readStored('artcrm-import-currency', 'RUB'))
const useEmbedded = ref(true)

const candidates = ref([])
const selectedKeys = ref([])

const total = ref(0)
const done = ref(0)
const phase = ref('')
const stopping = ref(false)
const noSpace = ref(false)
const stats = reactive({ added: 0, skipped: 0, failed: 0, photos: 0 })
const created = reactive({ artist: 0, seria: 0, media: 0, status: 0, location: 0, tags: 0 })
const errors = ref([])
const photoErrors = ref([])

const title = computed(() => ({
  file: 'Импорт работ из Excel',
  map: 'Импорт работ — что в каких колонках',
  review: 'Выберите работы для импорта',
  progress: 'Импорт работ',
  done: 'Импорт завершён',
}[step.value]))

const sheet = computed(() => sheets.value[sheetIndex.value] || { rows: [], images: {} })

// таблица текущего листа без пустых строк в начале
const sheetRows = computed(() => {
  const rows = sheet.value.rows || []
  const first = rows.findIndex((r, i) => !isEmptyRow(r) || sheet.value.images?.[i])
  return first < 0 ? { rows: [], offset: 0 } : { rows: rows.slice(first), offset: first }
})

const headerRow = computed(() => (hasHeader.value ? sheetRows.value.rows[0] || [] : []))
const dataRows = computed(() => {
  const start = hasHeader.value ? 1 : 0
  const images = sheet.value.images || {}
  // номер строки — как в Excel (с 1), чтобы в ошибках было понятно, где искать
  return sheetRows.value.rows.slice(start)
    .map((cells, i) => {
      const idx = sheetRows.value.offset + start + i
      return { cells, row: idx + 1, images: images[idx] || [] }
    })
    .filter(r => !isEmptyRow(r.cells) || r.images.length)
})

const embeddedCount = computed(() => dataRows.value.reduce((n, r) => n + r.images.length, 0))

const letter = (i) => {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

const columns = computed(() => {
  const width = Math.max(headerRow.value.length, ...dataRows.value.slice(0, 200).map(r => r.cells.length), 0)
  const cols = []
  for (let i = 0; i < width; i++) {
    const samples = []
    for (const r of dataRows.value) {
      const v = String(r.cells[i] ?? '').trim()
      if (v && !samples.includes(v)) samples.push(v)
      if (samples.length >= 3) break
    }
    const header = String(headerRow.value[i] ?? '').trim()
    const images = dataRows.value.reduce((n, r) => n + r.images.filter(f => f.col === i).length, 0)
    if (!header && !samples.length && !images) continue
    cols.push({ index: i, letter: letter(i), header, samples, images })
  }
  return cols
})

// одно поле — одна колонка: занятые в других колонках поля недоступны
function fieldOptions(colIndex) {
  const used = new Set(Object.entries(mapping).filter(([k, v]) => v && Number(k) !== colIndex).map(([, v]) => v))
  return availableFields.value.map(f => ({ value: f.value, label: fieldLabel(f), disabled: used.has(f.value) }))
}

function guessField(header, used) {
  const h = header.toLowerCase().replace(/ё/g, 'е')
  if (!h) return undefined
  for (const f of availableFields.value) {
    if (used.has(f.value)) continue
    if (f.words.some(w => h.includes(w))) return f.value
  }
  return undefined
}

function autoMap() {
  for (const k of Object.keys(mapping)) delete mapping[k]
  if (!hasHeader.value) return
  const used = new Set()
  for (const col of columns.value) {
    let f = guessField(col.header, used)
    // «Фото» без адресов (например, с картинками внутри) — не колонка ссылок
    if (f === 'photos' && !col.samples.some(s => /https?:\/\//i.test(s))) f = undefined
    if (f) { mapping[col.index] = f; used.add(f) }
  }
}

const nameMapped = computed(() => Object.values(mapping).includes('name'))

// ссылки на фото из ячейки: через запятую, пробел, «;» или с новой строки
const splitUrls = (v) => String(v || '').split(/[\s,;]+/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s))

const rowsWithName = computed(() => {
  const pairs = Object.entries(mapping).filter(([, f]) => f)
  if (!pairs.length) return []
  return dataRows.value
    .map(({ cells, row, images }) => {
      const data = {}
      let photoUrls = []
      for (const [col, field] of pairs) {
        const v = String(cells[Number(col)] ?? '').trim()
        if (!v) continue
        if (field === 'photos') photoUrls = splitUrls(v)
        else data[field] = v
      }
      return { row, data, photoUrls, images: useEmbedded.value ? images : [] }
    })
    .filter(r => r.data.name)
})

// === Проверка: дубликаты ===
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/ё/g, 'е')
const dupKey = (name, artist) => `${norm(name)}|${norm(artist)}`

const ownKeys = computed(() => {
  const artistName = new Map(artistStore.listArtists.map(a => [a.id, a.name]))
  return new Set(artWorkStore.listArtWorks.map(w => dupKey(w.name, artistName.get(w.artist) || '')))
})

let previews = []
function revokePreviews() {
  previews.forEach(u => URL.revokeObjectURL(u))
  previews = []
}

function toReview() {
  revokePreviews()
  const seen = new Map()
  candidates.value = rowsWithName.value.map((r, i) => {
    const key = dupKey(r.data.name, r.data.artist)
    const fileDuplicate = seen.get(key) || 0
    if (!seen.has(key)) seen.set(key, r.row)
    let preview = ''
    if (r.images[0]) {
      preview = URL.createObjectURL(r.images[0])
      previews.push(preview)
    }
    return {
      ...r,
      key: i,
      duplicate: ownKeys.value.has(key),
      fileDuplicate,
      preview,
      photoCount: r.images.length + r.photoUrls.length,
    }
  })
  selectNew()
  step.value = 'review'
}

const dupCount = computed(() => candidates.value.filter(c => c.duplicate).length)
const fileDupCount = computed(() => candidates.value.filter(c => !c.duplicate && c.fileDuplicate).length)
const photoRows = computed(() => candidates.value.filter(c => c.photoCount).length)

const selectAll = () => { selectedKeys.value = candidates.value.map(c => c.key) }
const selectNew = () => { selectedKeys.value = candidates.value.filter(c => !c.duplicate && !c.fileDuplicate).map(c => c.key) }

const rowSelection = computed(() => ({
  selectedRowKeys: selectedKeys.value,
  onChange: (keys) => { selectedKeys.value = keys },
}))

const reviewColumns = computed(() => [
  { title: '', key: 'cover', width: 58 },
  { title: 'Название', key: 'name' },
  { title: 'Художник', key: 'artist', width: 170 },
  { title: 'Год', key: 'year', width: 70 },
  { title: priceLabel(), key: 'price', width: 120 },
  { title: 'Строка', key: 'row', width: 72, align: 'right' },
])

const percent = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0))

async function onFile(file) {
  fileError.value = ''
  reading.value = true
  try {
    const list = await readSheetFile(file)
    const withData = list.filter(s => s.rows.some(r => !isEmptyRow(r)))
    if (!withData.length) throw new Error('В файле нет данных')
    sheets.value = withData
    sheetIndex.value = 0
    fileName.value = file.name
    hasHeader.value = true
    useEmbedded.value = true
    autoMap()
    step.value = 'map'
  } catch (e) {
    fileError.value = e?.message || 'Не удалось прочитать файл'
  } finally {
    reading.value = false
  }
  return false // не загружать файл на сервер — читаем сами
}

function reset() {
  revokePreviews()
  step.value = 'file'
  sheets.value = []
  candidates.value = []
  selectedKeys.value = []
  fileName.value = ''
  fileError.value = ''
}

// === Загрузка ===

const errText = (e, fallback) => e?.response?.data?.error || e?.response?.data?.message || fallback

// одно фото → id файла (или null; причина — в photoErrors)
async function uploadEmbedded(file, item) {
  let photo = file
  if (photo.size > MAX_FILE_SIZE * 0.9) photo = await shrinkPhoto(photo)
  if (photo.size > MAX_FILE_SIZE) throw new Error(`фото «${file.name}» больше 5 МБ`)
  const fd = new FormData()
  fd.append('name', item.data.name)
  fd.append('comment', 'Импорт из Excel')
  fd.append('file', photo, photo.name || 'photo.jpg')
  const { data } = await apiClient.post('/api/v1/file/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  return data?.id
}

async function uploadByUrl(url, item) {
  const { data } = await apiClient.post('/api/v1/art/art-objects/import/photo', { url, name: item.data.name })
  return data?.id
}

async function uploadPhotos(item) {
  const ids = []
  const jobs = [
    ...item.images.map(f => ({ run: () => uploadEmbedded(f, item), label: f.name })),
    ...item.photoUrls.map(u => ({ run: () => uploadByUrl(u, item), label: u })),
  ]
  for (const job of jobs) {
    if (noSpace.value || stopping.value) break
    try {
      const id = await job.run()
      if (id) { ids.push(id); stats.photos++ }
    } catch (e) {
      if (e?.response?.data?.code === 'STORAGE_LIMIT_EXCEEDED') { noSpace.value = true; break }
      const short = job.label.length > 60 ? job.label.slice(0, 57) + '…' : job.label
      photoErrors.value.push({ row: item.row, name: item.data.name, error: `${short}: ${errText(e, e?.message || 'не удалось загрузить')}` })
    }
  }
  return ids
}

async function startImport() {
  const picked = new Set(selectedKeys.value)
  const rows = candidates.value.filter(c => picked.has(c.key))
  if (!rows.length) return
  try { localStorage.setItem('artcrm-import-currency', defaultCurrency.value) } catch { /* не запомним */ }

  step.value = 'progress'
  total.value = rows.length
  done.value = 0
  phase.value = ''
  stopping.value = false
  noSpace.value = false
  Object.assign(stats, { added: 0, skipped: 0, failed: 0, photos: 0 })
  for (const k of Object.keys(created)) created[k] = 0
  errors.value = []
  photoErrors.value = []

  const withPhotos = rows.some(r => r.photoCount)
  const BATCH = withPhotos ? 20 : 50

  let i = 0
  for (; i < rows.length && !stopping.value; i += BATCH) {
    const batch = rows.slice(i, i + BATCH)

    // сначала фото этой пачки — чтобы работы сразу создались с обложкой
    const payload = []
    for (let j = 0; j < batch.length; j++) {
      const item = batch[j]
      const photos = item.photoCount && !noSpace.value ? (phase.value = `Загружаем фото: ${item.data.name}`, await uploadPhotos(item)) : []
      payload.push({ ...item.data, photos })
    }
    phase.value = 'Сохраняем работы…'

    try {
      const { data } = await apiClient.post('/api/v1/art/art-objects/import', {
        rows: payload,
        // дубликаты пользователь уже отметил сам на шаге проверки
        options: { skipDuplicates: false, defaultCurrency: defaultCurrency.value },
      })
      data.results.forEach((res, j) => {
        if (res.ok) stats.added++
        else if (res.skipped) stats.skipped++
        else {
          stats.failed++
          errors.value.push({ row: batch[j].row, name: batch[j].data.name, error: res.error })
        }
      })
      for (const [k, n] of Object.entries(data.created || {})) created[k] = (created[k] || 0) + n
      done.value += batch.length
    } catch (e) {
      // пачка не дошла (нет сети, сервер недоступен) — останавливаемся, а не
      // помечаем все оставшиеся строки ошибками
      const reason = e?.isOfflineBlocked ? 'нет интернета' : errText(e, 'сервер не ответил')
      batch.forEach(r => errors.value.push({ row: r.row, name: r.data.name, error: reason }))
      stats.failed += batch.length
      done.value += batch.length
      i += BATCH
      break
    }
  }
  // остановлено вручную или из-за ошибки — оставшиеся строки не загружены
  for (const r of rows.slice(i)) {
    errors.value.push({ row: r.row, name: r.data.name, error: 'не загружено — импорт остановлен' })
    stats.failed++
  }
  done.value = total.value
  phase.value = ''
  step.value = 'done'
  if (stats.added) emit('done', { added: stats.added })
}

const doneTitle = computed(() => {
  if (stats.added) return `Добавлено работ: ${stats.added}`
  if (stats.skipped) return 'Новых работ нет — они уже есть в каталоге'
  return 'Работы не добавлены'
})
const doneSub = computed(() => (stats.failed ? 'Строки с ошибками перечислены ниже — исправьте их в файле и загрузите его снова: уже добавленные работы будут отмечены как «Уже есть в каталоге».' : ''))

const CREATED_LABELS = { artist: 'художников', seria: 'серий', media: 'медиа', status: 'статусов', location: 'локаций', tags: 'тегов' }
const createdText = computed(() => {
  const parts = Object.entries(created).filter(([, n]) => n).map(([k, n]) => `${CREATED_LABELS[k]} — ${n}`)
  return parts.length ? `Новых записей в справочниках: ${parts.join(', ')}.` : ''
})

// шаблон: CSV с «;» и BOM — Excel открывает его сразу с русскими буквами
function downloadTemplate() {
  const head = availableFields.value.map(fieldLabel)
  const example = {
    name: 'Утро в саду', artist: 'Анна Иванова', technique: 'Холст, масло', media: 'Живопись',
    size: '80 × 60 см', year: '2023', price: '120000', currency: 'RUB', status: 'В наличии',
    seria: 'Сады', location: 'Склад', edition: '', quantity: '', barcode: '', description: '', tags: 'пейзаж, цветы',
    photos: 'https://example.com/photo.jpg',
  }
  const line = availableFields.value.map(f => example[f.value] ?? '')
  const esc = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const csv = '﻿' + [head, line].map(r => r.map(esc).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'Шаблон импорта работ.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function close() {
  if (step.value === 'progress') return
  emit('update:open', false)
  // следующее открытие — с начала
  setTimeout(reset, 300)
}

onBeforeUnmount(revokePreviews)

defineExpose({ reset })
void props
</script>

<style scoped>
.wi-file {
  padding: 4px 0;
}

.wi-drop-icon {
  margin: 6px 0 10px;
  font-size: 40px;
  color: #8a6d2f;
}

.wi-drop-title {
  font-size: 16px;
  font-weight: 500;
}

.wi-drop-hint {
  margin-top: 4px;
  color: #8a8476;
  font-size: 13px;
}

.wi-alert {
  margin-top: 14px;
}

.wi-photo-help {
  margin-top: 14px;
  padding: 10px 14px;
  font-size: 13px;
  line-height: 1.5;
  color: #5a564c;
  background: rgba(200, 183, 137, 0.12);
  border-radius: 10px;
}

.wi-photo-help ul {
  margin: 4px 0 0;
  padding-left: 18px;
}

.wi-photo-help .anticon {
  color: #8a6d2f;
}

.wi-template {
  margin-top: 12px;
  font-size: 13px;
  color: #8a8476;
}

.wi-map-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  margin-bottom: 10px;
}

.wi-file-name {
  font-weight: 600;
  word-break: break-all;
}

.wi-file-name .anticon {
  color: #1f7a43;
}

.wi-sheet {
  min-width: 180px;
}

.wi-help {
  margin: 0 0 12px;
  font-size: 13px;
  color: #8a8476;
}

.wi-cols {
  border: 1px solid rgba(29, 27, 23, 0.12);
  border-radius: 10px;
  overflow: hidden;
  max-height: 46vh;
  overflow-y: auto;
}

.wi-cols-head,
.wi-col {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 230px;
  gap: 12px;
  align-items: center;
  padding: 8px 12px;
}

.wi-cols-head {
  position: sticky;
  top: 0;
  z-index: 1;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #8a8476;
  background: #f7f5f0;
}

.wi-col {
  border-top: 1px solid rgba(29, 27, 23, 0.08);
}

.wi-col-on {
  background: rgba(200, 183, 137, 0.1);
}

.wi-col-name {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.wi-col-name b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wi-col-letter {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 22px;
  padding: 0 4px;
  font-size: 11px;
  font-weight: 700;
  color: #6b6456;
  background: rgba(29, 27, 23, 0.07);
  border-radius: 5px;
}

.wi-col-samples {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}

.wi-sample {
  max-width: 100%;
  padding: 1px 7px;
  font-size: 12px;
  color: #4f4a40;
  background: rgba(29, 27, 23, 0.05);
  border-radius: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wi-empty {
  font-size: 12px;
  color: #b3ad9f;
}

.wi-col-select {
  width: 100%;
}

.wi-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 24px;
  margin-top: 14px;
}

.wi-option {
  display: flex;
  align-items: center;
  gap: 10px;
}

.wi-footer-count {
  float: left;
  line-height: 32px;
  color: #8a8476;
}

/* === Проверка === */
.wi-review-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-bottom: 10px;
  font-size: 13px;
}

.wi-review-dups,
.wi-review-photos {
  color: #8a8476;
}

.wi-review-actions {
  display: inline-flex;
  gap: 6px;
  margin-left: auto;
}

.wi-thumb {
  width: 40px;
  height: 40px;
  object-fit: cover;
  border-radius: 6px;
  background: #f3f0e8;
}

.wi-thumb-empty,
.wi-thumb-link {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #b3ad9f;
  font-size: 16px;
}

.wi-thumb-link {
  color: #8a6d2f;
  background: rgba(200, 183, 137, 0.16);
}

.wi-name {
  font-weight: 500;
  overflow-wrap: anywhere;
}

.wi-tag {
  margin-top: 4px;
}

.wi-photo-count {
  display: inline-block;
  margin-top: 4px;
  font-size: 12px;
  color: #8a8476;
}

.wi-rownum {
  color: #8a8476;
  font-variant-numeric: tabular-nums;
}

/* === Загрузка и итог === */
.wi-progress {
  padding: 24px 8px 8px;
  text-align: center;
}

.wi-progress-icon {
  font-size: 36px;
  color: #8a6d2f;
}

.wi-progress-title {
  margin: 12px 0 14px;
  font-size: 18px;
  font-weight: 600;
}

.wi-bar {
  max-width: 520px;
  margin: 0 auto;
}

.wi-progress-count {
  margin-top: 8px;
  font-size: 15px;
}

.wi-progress-phase {
  margin-top: 4px;
  font-size: 13px;
  color: #8a8476;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wi-stats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 18px;
  margin: 14px 0;
  font-size: 14px;
}

.wi-stat {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #8a8476;
}

.wi-stat-ok {
  color: #1f7a43;
}

.wi-stat-err {
  color: #c0392b;
}

.wi-done :deep(.ant-result) {
  padding: 8px 0 0;
}

.wi-created {
  text-align: center;
  color: #8a8476;
  font-size: 13px;
}

.wi-errors {
  max-height: 30vh;
  overflow-y: auto;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid rgba(192, 57, 43, 0.25);
  border-radius: 10px;
  background: rgba(192, 57, 43, 0.04);
}

.wi-errors-warn {
  border-color: rgba(201, 142, 28, 0.35);
  background: rgba(201, 142, 28, 0.06);
}

.wi-errors-title {
  margin-bottom: 6px;
  font-weight: 600;
}

.wi-error {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr) minmax(0, 1.3fr);
  gap: 10px;
  padding: 4px 0;
  font-size: 13px;
  border-top: 1px dashed rgba(29, 27, 23, 0.08);
}

.wi-error:first-of-type {
  border-top: none;
}

.wi-error-row {
  color: #8a8476;
}

.wi-error-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wi-error-text {
  color: #c0392b;
  overflow-wrap: anywhere;
}

.wi-errors-warn .wi-error-text {
  color: #9a6a10;
}

@media (max-width: 700px) {
  .wi-cols-head {
    display: none;
  }

  .wi-col {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding: 10px 12px;
  }

  .wi-footer-count {
    float: none;
    display: block;
    margin-bottom: 8px;
    text-align: left;
  }

  .wi-review-actions {
    margin-left: 0;
  }

  .wi-error {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }
}
</style>
