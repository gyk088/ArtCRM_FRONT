// Этикетки со штрихкодом (Code 128) для работ — PDF во фронтенде (jsPDF).
//
// Каждая этикетка рисуется на canvas (300 dpi) и вставляется в PDF
// картинкой: так кириллица в названиях выводится без встраивания шрифтов.
// Форматы:
//   a4    — лист A4 с наклейками 70×37 мм, 3 × 8 = 24 шт. (типовые листы);
//   58x40 — одна этикетка на страницу 58×40 мм (принтер этикеток).
import jsPDF from 'jspdf'
import JsBarcode from 'jsbarcode'

export const LABEL_FORMATS = {
  a4: { label: 'Лист A4 — 24 наклейки 70×37 мм', w: 70, h: 37, cols: 3, rows: 8, page: 'a4' },
  '58x40': { label: 'Принтер этикеток — 58×40 мм', w: 58, h: 40, cols: 1, rows: 1, page: [58, 40] },
}

const DPI_MM = 300 / 25.4 // пикселей на мм при 300 dpi

function barcodeCanvas(code) {
  const c = document.createElement('canvas')
  JsBarcode(c, code, { format: 'CODE128', displayValue: false, margin: 0, height: 120, width: 3, background: '#ffffff' })
  return c
}

// текст в одну строку с «…», если не помещается
function fitText(ctx, text, maxW) {
  let t = String(text || '')
  if (ctx.measureText(t).width <= maxW) return t
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

function drawLabel(work, fmt) {
  const W = Math.round(fmt.w * DPI_MM)
  const H = Math.round(fmt.h * DPI_MM)
  const pad = Math.round(2.5 * DPI_MM)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#111111'
  ctx.textBaseline = 'top'
  const font = (px, weight = 400) => `${weight} ${Math.round(px)}px Inter, Arial, sans-serif`
  const inner = W - pad * 2
  let y = pad

  // название и художник
  ctx.font = font(H * 0.085, 600)
  ctx.fillText(fitText(ctx, work.name || 'Без названия', inner), pad, y)
  y += H * 0.105
  const meta = [work.artistName, [work.size, work.year].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
  if (meta) {
    ctx.font = font(H * 0.07)
    ctx.fillStyle = '#444444'
    ctx.fillText(fitText(ctx, meta, inner), pad, y)
    ctx.fillStyle = '#111111'
  }
  y += H * 0.1

  // штрихкод и номер под ним
  const textH = H * 0.1
  const bcH = H - y - pad - textH
  const bc = barcodeCanvas(work.barcode)
  const bcW = Math.min(inner, bc.width * (bcH / bc.height) * 1.6)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(bc, pad + (inner - bcW) / 2, y, bcW, bcH)
  ctx.font = font(textH * 0.85, 600)
  ctx.textAlign = 'center'
  ctx.fillText(work.barcode, W / 2, y + bcH + textH * 0.1)
  return c
}

/**
 * @param {Array<{name, barcode, artistName?, size?, year?}>} works — только с штрихкодом
 * @param {'a4'|'58x40'} format
 * @param {number} copies — сколько этикеток на каждую работу
 */
export async function downloadLabelsPdf(works, format = 'a4', copies = 1, fileName = 'Этикетки') {
  const fmt = LABEL_FORMATS[format] || LABEL_FORMATS.a4
  const items = []
  for (const w of works) if (w.barcode) for (let i = 0; i < Math.max(1, copies); i++) items.push(w)
  if (!items.length) return 0

  const pdf = format === '58x40'
    ? new jsPDF({ orientation: 'landscape', unit: 'mm', format: fmt.page })
    : new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const perPage = fmt.cols * fmt.rows
  // поля листа A4 (210×297): 3 × 70 = 210 по ширине, 8 × 37 = 296 по высоте
  const offX = format === 'a4' ? (210 - fmt.cols * fmt.w) / 2 : 0
  const offY = format === 'a4' ? (297 - fmt.rows * fmt.h) / 2 : 0

  items.forEach((w, i) => {
    if (i > 0 && i % perPage === 0) pdf.addPage(fmt.page, format === '58x40' ? 'landscape' : 'portrait')
    const n = i % perPage
    const x = offX + (n % fmt.cols) * fmt.w
    const y = offY + Math.floor(n / fmt.cols) * fmt.h
    const img = drawLabel(w, fmt).toDataURL('image/png')
    pdf.addImage(img, 'PNG', x, y, fmt.w, fmt.h, undefined, 'FAST')
  })
  pdf.save(`${fileName}.pdf`)
  return items.length
}
