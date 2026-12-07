// Чтение старого формата Excel (.xls, Excel 97–2003, BIFF8) в браузере —
// без сторонних библиотек.
//
// .xls — это «составной документ» Microsoft (CFB: свой маленький файловый
// формат внутри файла), в котором лежит поток Workbook: последовательность
// записей BIFF. Нам нужны только значения ячеек: общие строки (SST), текст,
// числа (NUMBER/RK/MULRK), результаты формул и логические значения.
// Картинки, форматирование и формулы как таковые не читаем.
//
// Результат — как у readSheet.js: [{ name, rows: [['A1', 'B1'], ...] }].

const MAX_ROWS = 20000

function fail(message) {
  return new Error(message)
}

// ===================== Составной документ (CFB) =====================

function readCfbStream(buf, names) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
  if (!sig.every((b, i) => buf[i] === b)) throw fail('Это не файл Excel (.xls)')

  const u32 = (o) => dv.getUint32(o, true)
  const sectorSize = 1 << dv.getUint16(0x1e, true)
  const miniSectorSize = 1 << dv.getUint16(0x20, true)
  const firstDirSector = u32(0x30)
  const miniCutoff = u32(0x38)
  const firstMiniFat = u32(0x3c)
  const firstDifat = u32(0x44)
  const numDifat = u32(0x48)

  const sectorOffset = (id) => (id + 1) * sectorSize
  const ENDOFCHAIN = 0xfffffffe
  const FREESECT = 0xffffffff

  // список секторов таблицы размещения (FAT): 109 в заголовке + цепочка DIFAT
  const fatSectors = []
  for (let i = 0; i < 109; i++) {
    const s = u32(0x4c + i * 4)
    if (s !== FREESECT && s !== ENDOFCHAIN) fatSectors.push(s)
  }
  let difat = firstDifat
  for (let n = 0; n < numDifat && difat !== ENDOFCHAIN && difat !== FREESECT; n++) {
    const off = sectorOffset(difat)
    const per = sectorSize / 4 - 1
    for (let i = 0; i < per; i++) {
      const s = u32(off + i * 4)
      if (s !== FREESECT && s !== ENDOFCHAIN) fatSectors.push(s)
    }
    difat = u32(off + per * 4)
  }

  const fat = []
  for (const s of fatSectors) {
    const off = sectorOffset(s)
    if (off + sectorSize > buf.length) break
    for (let i = 0; i < sectorSize / 4; i++) fat.push(u32(off + i * 4))
  }

  const chain = (start, table) => {
    const out = []
    const seen = new Set()
    for (let s = start; s !== ENDOFCHAIN && s !== FREESECT && s < table.length; s = table[s]) {
      if (seen.has(s)) throw fail('Файл повреждён')
      seen.add(s)
      out.push(s)
    }
    return out
  }

  const readChain = (start, size) => {
    const sectors = chain(start, fat)
    const out = new Uint8Array(sectors.length * sectorSize)
    sectors.forEach((s, i) => {
      const off = sectorOffset(s)
      out.set(buf.subarray(off, Math.min(off + sectorSize, buf.length)), i * sectorSize)
    })
    return size !== undefined ? out.subarray(0, size) : out
  }

  // каталог: записи по 128 байт
  const dir = readChain(firstDirSector)
  const ddv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength)
  const entries = []
  for (let off = 0; off + 128 <= dir.length; off += 128) {
    const nameLen = ddv.getUint16(off + 0x40, true)
    let name = ''
    for (let i = 0; i < Math.max(0, nameLen / 2 - 1); i++) name += String.fromCharCode(ddv.getUint16(off + i * 2, true))
    entries.push({
      name,
      type: dir[off + 0x42],
      start: ddv.getUint32(off + 0x74, true),
      size: ddv.getUint32(off + 0x78, true),
    })
  }

  const root = entries.find(e => e.type === 5)
  const entry = entries.find(e => e.type === 2 && names.includes(e.name))
  if (!entry) throw fail('В файле нет таблицы Excel — возможно, это файл другой программы')

  if (entry.size >= miniCutoff) return readChain(entry.start, entry.size)

  // маленькие потоки лежат в «мини-потоке» корневой записи
  const miniStream = readChain(root.start, root.size)
  const miniFatBytes = readChain(firstMiniFat)
  const mdv = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength)
  const miniFat = []
  for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) miniFat.push(mdv.getUint32(i, true))
  const sectors = chain(entry.start, miniFat)
  const out = new Uint8Array(sectors.length * miniSectorSize)
  sectors.forEach((s, i) => out.set(miniStream.subarray(s * miniSectorSize, (s + 1) * miniSectorSize), i * miniSectorSize))
  return out.subarray(0, entry.size)
}

// ===================== Записи BIFF8 =====================

const R = {
  BOF: 0x0809, EOF: 0x000a, BOUNDSHEET: 0x0085, SST: 0x00fc, CONTINUE: 0x003c,
  LABELSST: 0x00fd, LABEL: 0x0204, RSTRING: 0x00d6, NUMBER: 0x0203, RK: 0x027e,
  MULRK: 0x00bd, FORMULA: 0x0006, STRING: 0x0207, BOOLERR: 0x0205, FILEPASS: 0x002f,
}

function readRecords(stream) {
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength)
  const records = []
  for (let off = 0; off + 4 <= stream.length;) {
    const type = dv.getUint16(off, true)
    const len = dv.getUint16(off + 2, true)
    records.push({ type, offset: off, data: stream.subarray(off + 4, off + 4 + len) })
    off += 4 + len
  }
  return records
}

// Чтение строки, которая может продолжаться в следующих записях CONTINUE:
// на границе записи символы продолжаются с новым байтом флагов (8/16 бит).
class SegReader {
  constructor(segments) {
    this.segs = segments
    this.si = 0
    this.pos = 0
  }

  get seg() { return this.segs[this.si] }

  ensure() {
    while (this.si < this.segs.length && this.pos >= this.seg.length) { this.si++; this.pos = 0 }
    if (this.si >= this.segs.length) throw fail('Файл повреждён (строки)')
  }

  u8() { this.ensure(); return this.seg[this.pos++] }
  u16() { return this.u8() | (this.u8() << 8) }
  u32() { return (this.u16() | (this.u16() << 16)) >>> 0 }

  skip(n) {
    while (n > 0) {
      this.ensure()
      const take = Math.min(n, this.seg.length - this.pos)
      this.pos += take
      n -= take
    }
  }

  // XLUnicodeRichExtendedString (элемент SST)
  string() {
    const cch = this.u16()
    const flags = this.u8()
    let high = flags & 0x01
    const runs = flags & 0x08 ? this.u16() : 0
    const ext = flags & 0x04 ? this.u32() : 0
    let s = ''
    let left = cch
    while (left > 0) {
      if (this.pos >= this.seg.length) {
        // символы продолжаются в CONTINUE — в её начале новый байт флагов
        this.si++
        this.pos = 0
        if (this.si >= this.segs.length) break
        high = this.seg[this.pos++] & 0x01
      }
      const seg = this.seg
      if (high) {
        while (left > 0 && this.pos + 1 < seg.length + 1 && this.pos < seg.length) {
          s += String.fromCharCode(seg[this.pos] | (seg[this.pos + 1] << 8))
          this.pos += 2
          left--
        }
      } else {
        while (left > 0 && this.pos < seg.length) {
          s += String.fromCharCode(seg[this.pos++])
          left--
        }
      }
    }
    this.skip(runs * 4 + ext)
    return s
  }
}

// строка внутри одной записи: cch (2 байта или 1), флаги, символы
function inlineString(data, offset, cchBytes = 2) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const cch = cchBytes === 2 ? dv.getUint16(offset, true) : data[offset]
  let pos = offset + cchBytes
  const flags = data[pos++]
  if (flags & 0x08) pos += 2
  if (flags & 0x04) pos += 4
  let s = ''
  if (flags & 0x01) {
    for (let i = 0; i < cch && pos + 1 < data.length; i++, pos += 2) s += String.fromCharCode(dv.getUint16(pos, true))
  } else {
    for (let i = 0; i < cch && pos < data.length; i++) s += String.fromCharCode(data[pos++])
  }
  return s
}

function rkValue(rk) {
  let v
  if (rk & 0x02) {
    v = rk >> 2 // целое со знаком
  } else {
    const b = new DataView(new ArrayBuffer(8))
    b.setUint32(4, rk & 0xfffffffc, true)
    b.setUint32(0, 0, true)
    v = b.getFloat64(0, true)
  }
  return rk & 0x01 ? v / 100 : v
}

function numText(n) {
  if (!Number.isFinite(n)) return String(n)
  return String(Number.isInteger(n) ? n : Number(n.toPrecision(15)))
}

/** Прочитать .xls (ArrayBuffer) → [{ name, rows }] */
export function readXls(arrayBuffer) {
  const buf = new Uint8Array(arrayBuffer)
  const stream = readCfbStream(buf, ['Workbook', 'Book'])
  const records = readRecords(stream)
  if (!records.length || records[0].type !== R.BOF) throw fail('Файл повреждён')

  const bofVersion = new DataView(records[0].data.buffer, records[0].data.byteOffset).getUint16(0, true)
  if (bofVersion !== 0x0600) {
    throw fail('Это очень старый формат Excel (до 97). Откройте файл в Excel и сохраните как .xlsx')
  }

  // книга: листы и общие строки
  const sheetsMeta = []
  let sst = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    if (r.type === R.FILEPASS) throw fail('Файл защищён паролем — снимите защиту в Excel и сохраните заново')
    if (r.type === R.BOUNDSHEET) {
      const dv = new DataView(r.data.buffer, r.data.byteOffset, r.data.byteLength)
      const pos = dv.getUint32(0, true)
      const kind = r.data[5] // 0 — обычный лист, 2 — диаграмма, 6 — VBA
      if (kind === 0) sheetsMeta.push({ name: inlineString(r.data, 6, 1), pos })
    } else if (r.type === R.SST) {
      const segs = [r.data.subarray(8)]
      for (let j = i + 1; j < records.length && records[j].type === R.CONTINUE; j++) segs.push(records[j].data)
      const count = new DataView(r.data.buffer, r.data.byteOffset).getUint32(4, true)
      const reader = new SegReader(segs)
      sst = []
      try {
        for (let k = 0; k < count; k++) sst.push(reader.string())
      } catch {
        // повреждённый хвост — берём, что прочиталось
      }
    } else if (r.type === R.EOF) {
      break // конец глобальной части книги
    }
  }

  const byOffset = new Map(records.map((r, idx) => [r.offset, idx]))
  const sheets = []
  for (const meta of sheetsMeta) {
    const start = byOffset.get(meta.pos)
    if (start === undefined) continue
    const rows = []
    const put = (row, col, value) => {
      if (row >= MAX_ROWS) return
      while (rows.length <= row) rows.push([])
      const cells = rows[row]
      while (cells.length < col) cells.push('')
      cells[col] = String(value ?? '').trim()
    }
    let pendingFormula = null
    for (let i = start + 1; i < records.length; i++) {
      const r = records[i]
      if (r.type === R.EOF) break
      const d = r.data
      if (d.length < 6 && r.type !== R.STRING) continue
      const dv = new DataView(d.buffer, d.byteOffset, d.byteLength)
      switch (r.type) {
        case R.LABELSST:
          put(dv.getUint16(0, true), dv.getUint16(2, true), sst[dv.getUint32(6, true)] ?? '')
          break
        case R.LABEL:
        case R.RSTRING:
          put(dv.getUint16(0, true), dv.getUint16(2, true), inlineString(d, 6, 2))
          break
        case R.NUMBER:
          put(dv.getUint16(0, true), dv.getUint16(2, true), numText(dv.getFloat64(6, true)))
          break
        case R.RK:
          put(dv.getUint16(0, true), dv.getUint16(2, true), numText(rkValue(dv.getUint32(6, true))))
          break
        case R.MULRK: {
          const row = dv.getUint16(0, true)
          const first = dv.getUint16(2, true)
          const n = (d.length - 6) / 6
          for (let k = 0; k < n; k++) put(row, first + k, numText(rkValue(dv.getUint32(4 + k * 6 + 2, true))))
          break
        }
        case R.BOOLERR:
          if (d[7] === 0) put(dv.getUint16(0, true), dv.getUint16(2, true), d[6] ? 'да' : 'нет')
          break
        case R.FORMULA: {
          const row = dv.getUint16(0, true)
          const col = dv.getUint16(2, true)
          if (dv.getUint16(12, true) === 0xffff) {
            const kind = d[6]
            if (kind === 0) pendingFormula = { row, col } // текст — в следующей записи STRING
            else if (kind === 1) put(row, col, d[8] ? 'да' : 'нет')
          } else {
            put(row, col, numText(dv.getFloat64(6, true)))
          }
          break
        }
        case R.STRING:
          if (pendingFormula) {
            put(pendingFormula.row, pendingFormula.col, inlineString(d, 0, 2))
            pendingFormula = null
          }
          break
        default:
          break
      }
    }
    sheets.push({ name: meta.name, rows, images: {} })
  }
  if (!sheets.length) throw fail('В файле не найдено ни одного листа')
  return sheets
}
