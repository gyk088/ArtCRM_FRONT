// Чтение таблицы из файла в браузере — для импорта работ из Excel.
// Форматы: .xlsx (+ картинки внутри файла), .xls (readXls.js), .csv.
//
// .xlsx — это zip с XML внутри: распаковываем fflate (уже есть в проекте для
// бекапа), читаем список листов, общие строки и ячейки. Формулы не считаем —
// берём сохранённое Excel значение. .csv — разделитель «;», «,» или табуляция
// (Excel в русской локали сохраняет через «;»).
//
// Результат: [{ name: 'Лист1', rows: [['Название', 'Год', ...], ...], images: { 3: [File] } }] —
// images — картинки по номеру строки (с 0, как в rows);
// строки как массивы текстов, пустые ячейки — ''.
import { unzipSync, strFromU8 } from 'fflate'

const MAX_ROWS = 20000

// "AB12" → 27 (номер колонки с 0)
function colIndex(ref) {
  const letters = String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase()
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const parseXml = (text) => new DOMParser().parseFromString(text, 'application/xml')

// элементы по локальному имени (у xlsx пространства имён с префиксами и без)
const byName = (node, name) => Array.from(node.getElementsByTagNameNS('*', name))

// текст ячейки с общими/встроенными строками: <si><t>..</t><r><t>..</t></r></si>
const richText = (node) => byName(node, 't').map(t => t.textContent).join('')

// Excel хранит число как 120000 или 0.1 + 0.2 = 0.30000000000000004 —
// приводим к короткой записи без хвоста
function numText(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  return String(Number.isInteger(n) ? n : Number(n.toPrecision(15)))
}

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const relId = (el, name = 'id') => el.getAttribute(`r:${name}`) || el.getAttributeNS(REL_NS, name)

// путь цели связи относительно файла-источника ("../media/image1.png" от xl/drawings/)
function resolvePath(fromFile, target) {
  if (target.startsWith('/')) return target.slice(1)
  const parts = fromFile.split('/').slice(0, -1)
  for (const p of target.split('/')) {
    if (p === '..') parts.pop()
    else if (p && p !== '.') parts.push(p)
  }
  return parts.join('/')
}

// файл связей для файла: xl/worksheets/sheet1.xml → xl/worksheets/_rels/sheet1.xml.rels
const relsPathFor = (file) => file.replace(/([^/]+)$/, '_rels/$1.rels')

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff' }

// высота строки по умолчанию в EMU (15 pt) — для привязки картинки к строке
const ROW_EMU = 190500

function readXlsx(buffer) {
  const bytes = new Uint8Array(buffer)
  let files
  try {
    // сначала только XML (картинки могут весить много — их потом, по списку)
    files = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/i.test(f.name) })
  } catch {
    throw new Error('Не удалось открыть файл. Сохраните его в Excel как «Книга Excel (.xlsx)» и загрузите снова')
  }
  const read = (path) => (files[path] ? strFromU8(files[path]) : null)
  const readRels = (file) => {
    const out = {}
    const xml = read(relsPathFor(file))
    if (xml) for (const r of byName(parseXml(xml), 'Relationship')) out[r.getAttribute('Id')] = resolvePath(file, r.getAttribute('Target') || '')
    return out
  }

  const workbook = read('xl/workbook.xml')
  if (!workbook) throw new Error('Это не файл Excel (.xlsx)')

  const shared = []
  const ss = read('xl/sharedStrings.xml')
  if (ss) for (const si of byName(parseXml(ss), 'si')) shared.push(richText(si))

  const wbRels = readRels('xl/workbook.xml')
  const inCell = readInCellImages(read, readRels)
  const wps = readWpsCellImages(read, readRels)
  const media = new Set() // какие картинки нужно распаковать

  const sheets = []
  for (const s of byName(parseXml(workbook), 'sheet')) {
    const sheetFile = wbRels[relId(s)]
    const xml = read(sheetFile || '')
    if (!xml) continue
    const doc = parseXml(xml)
    const rows = []
    const images = {} // номер строки (с 0) → [{ path, col }]
    const addImage = (row, col, path) => {
      if (!path || row < 0) return
      ;(images[row] ||= []).push({ path, col })
      media.add(path)
    }

    for (const row of byName(doc, 'row')) {
      if (rows.length >= MAX_ROWS) break
      const r = Number(row.getAttribute('r')) - 1
      const at = Number.isFinite(r) && r >= rows.length ? r : rows.length
      const cells = []
      for (const c of byName(row, 'c')) {
        const type = c.getAttribute('t')
        const ref = c.getAttribute('r')
        const idx = ref ? colIndex(ref) : cells.length
        const v = byName(c, 'v')[0]?.textContent
        const f = byName(c, 'f')[0]?.textContent || ''
        // картинка «в ячейке» (Excel 365) — значение ячейки #VALUE!, сама
        // картинка — в richData по номеру vm
        const vm = c.getAttribute('vm')
        if (vm && inCell[Number(vm)]) { addImage(at, idx, inCell[Number(vm)]); cells[idx] = ''; continue }
        // WPS Office: =DISPIMG("ID_…",1)
        const disp = f.match(/DISPIMG\(\s*"([^"]+)"/i)
        if (disp && wps[disp[1]]) { addImage(at, idx, wps[disp[1]]); cells[idx] = ''; continue }
        let value = ''
        if (type === 's') value = shared[Number(v)] ?? ''
        else if (type === 'inlineStr') value = richText(c)
        else if (type === 'b') value = v === '1' ? 'да' : 'нет'
        else if (type === 'e') value = ''
        else if (type === 'str') value = v ?? ''
        else if (v !== undefined) value = numText(v)
        cells[idx] = String(value).trim()
      }
      // пропуски строк (r="5" после r="2") сохраняем — номер строки как в Excel
      while (rows.length < at) rows.push([])
      rows.push(Array.from(cells, x => x ?? ''))
    }

    // картинки «поверх ячеек» — рисунки листа с привязкой к строке
    const sheetRels = readRels(sheetFile)
    for (const d of byName(doc, 'drawing')) {
      const drawingFile = sheetRels[relId(d)]
      const dxml = read(drawingFile || '')
      if (!dxml) continue
      const dRels = readRels(drawingFile)
      const ddoc = parseXml(dxml)
      for (const anchor of [...byName(ddoc, 'twoCellAnchor'), ...byName(ddoc, 'oneCellAnchor')]) {
        const blip = byName(anchor, 'blip')[0]
        if (!blip) continue
        const from = byName(anchor, 'from')[0]
        if (!from) continue
        const num = (el, name) => Number(byName(el, name)[0]?.textContent || 0)
        let row = num(from, 'row')
        const col = num(from, 'col')
        // картинка начинается у нижнего края строки и уходит в следующую —
        // относим её к следующей строке
        const to = byName(anchor, 'to')[0]
        if (to && num(to, 'row') > row && num(from, 'rowOff') > ROW_EMU * 0.6) row += 1
        addImage(row, col, dRels[relId(blip, 'embed')])
      }
    }

    sheets.push({ name: s.getAttribute('name') || `Лист ${sheets.length + 1}`, rows, images })
  }
  if (!sheets.length) throw new Error('В файле не найдено ни одного листа')

  // распаковываем только картинки, привязанные к строкам
  if (media.size) {
    let blobs = {}
    try { blobs = unzipSync(bytes, { filter: (f) => media.has(f.name) }) } catch { blobs = {} }
    for (const sheet of sheets) {
      for (const [row, list] of Object.entries(sheet.images)) {
        sheet.images[row] = list
          .sort((a, b) => a.col - b.col)
          .map(({ path, col }) => {
            const data = blobs[path]
            const ext = (path.split('.').pop() || '').toLowerCase()
            if (!data || !IMAGE_TYPES[ext]) return null
            const name = path.split('/').pop()
            // колонка, где лежит картинка — чтобы показать её в сопоставлении
            return Object.assign(new File([data], name, { type: IMAGE_TYPES[ext] }), { col })
          })
          .filter(Boolean)
        if (!sheet.images[row].length) delete sheet.images[row]
      }
    }
  }
  return sheets
}

// Картинки «в ячейке» (Excel 365): vm ячейки → metadata.xml → richData → media.
// Возвращает { vm (с 1): 'xl/media/imageN.png' }.
function readInCellImages(read, readRels) {
  const out = {}
  const meta = read('xl/metadata.xml')
  const rv = read('xl/richData/rdrichvalue.xml')
  const relXml = read('xl/richData/richValueRel.xml')
  if (!meta || !rv || !relXml) return out
  try {
    const mdoc = parseXml(meta)
    // futureMetadata XLRICHVALUE: bk[i] → индекс rich value
    const rvIndex = []
    for (const fm of byName(mdoc, 'futureMetadata')) {
      if (fm.getAttribute('name') !== 'XLRICHVALUE') continue
      for (const bk of byName(fm, 'bk')) rvIndex.push(Number(byName(bk, 'rvb')[0]?.getAttribute('i')))
    }
    // структуры: в какой позиции лежит номер картинки
    const keyPos = []
    const structs = read('xl/richData/rdrichvaluestructure.xml')
    if (structs) {
      for (const s of byName(parseXml(structs), 's')) {
        keyPos.push(byName(s, 'k').findIndex(k => k.getAttribute('n') === '_rvRel:LocalImageIdentifier'))
      }
    }
    const values = byName(parseXml(rv), 'rv').map(r => {
      const pos = keyPos[Number(r.getAttribute('s'))] ?? 0
      return Number(byName(r, 'v')[pos < 0 ? 0 : pos]?.textContent)
    })
    const relRels = readRels('xl/richData/richValueRel.xml')
    const relPaths = byName(parseXml(relXml), 'rel').map(r => relRels[relId(r)])
    // valueMetadata: vm (с 1) → bk → rc v → futureMetadata
    const vmList = byName(byName(mdoc, 'valueMetadata')[0] || mdoc, 'bk')
    vmList.forEach((bk, i) => {
      const v = Number(byName(bk, 'rc')[0]?.getAttribute('v'))
      const rich = rvIndex[v]
      const path = relPaths[values[rich]]
      if (path) out[i + 1] = path
    })
  } catch {
    // нестандартная разметка — без картинок «в ячейке»
  }
  return out
}

// WPS Office: картинки в ячейках — xl/cellimages.xml, ячейка =DISPIMG("ID_…").
// Возвращает { 'ID_…': 'xl/media/imageN.png' }.
function readWpsCellImages(read, readRels) {
  const out = {}
  const xml = read('xl/cellimages.xml')
  if (!xml) return out
  try {
    const rels = readRels('xl/cellimages.xml')
    for (const pic of byName(parseXml(xml), 'pic')) {
      const name = byName(pic, 'cNvPr')[0]?.getAttribute('name')
      const blip = byName(pic, 'blip')[0]
      if (name && blip) out[name] = rels[relId(blip, 'embed')]
    }
  } catch {
    // без картинок WPS
  }
  return out
}

// CSV: кавычки, переносы внутри кавычек, разделитель — что чаще в первой строке
function readCsv(text) {
  const body = text.replace(/^﻿/, '')
  const firstLine = body.split(/\r?\n/, 1)[0] || ''
  const sep = [';', '\t', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell.trim()); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && body[i + 1] === '\n') i++
      row.push(cell.trim()); rows.push(row); row = []; cell = ''
      if (rows.length >= MAX_ROWS) break
    } else cell += ch
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row) }
  return [{ name: 'CSV', rows, images: {} }]
}

/** Прочитать файл таблицы (.xlsx или .csv) */
export async function readSheetFile(file) {
  const name = (file?.name || '').toLowerCase()
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const buf = await file.arrayBuffer()
    // Excel под Windows сохраняет CSV в cp1251 — если в UTF-8 вышла каша, пробуем её
    let text = new TextDecoder('utf-8').decode(buf)
    if (text.includes('�')) {
      try { text = new TextDecoder('windows-1251').decode(buf) } catch { /* оставим как есть */ }
    }
    return readCsv(text)
  }
  if (name.endsWith('.xls')) {
    const { readXls } = await import('./readXls.js')
    const buf = await file.arrayBuffer()
    // бывает .xls, который на самом деле .xlsx (переименовали) — смотрим по содержимому
    const head = new Uint8Array(buf, 0, 2)
    if (head[0] === 0x50 && head[1] === 0x4b) return readXlsx(buf)
    return readXls(buf)
  }
  const buf = await file.arrayBuffer()
  // .xlsx, который на самом деле старый .xls — тоже читаем
  const head = new Uint8Array(buf, 0, 2)
  if (head[0] === 0xd0 && head[1] === 0xcf) {
    const { readXls } = await import('./readXls.js')
    return readXls(buf)
  }
  return readXlsx(buf)
}

/** Пустая ли строка таблицы */
export const isEmptyRow = (row) => !row || row.every(c => !String(c ?? '').trim())
