// PDF-отчёт инвентаризации — как отчёт о продажах (reportPdf.js): страницы
// собираются в скрытом DOM-блоке и снимаются html2canvas (кириллица без
// встраивания шрифтов), строки не режутся между страницами.
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import { escapeHtml } from './textPdf.js'
import { sameOriginFileUrl } from '@/services/const.js'

const PAGE_W = 794 // A4 книжный при 96 dpi
const PAGE_H = 1123
const PAD = 36
const FOOTER_H = 22
const esc = (v) => escapeHtml(v == null ? '' : String(v))
const fmt = (t) => (t ? new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')
const who = (p) => (p ? [p.name, p.surname].filter(Boolean).join(' ') : '')

export const STATUS_LABELS = { pending: 'Не проверена', found: 'На месте', misplaced: 'В другом месте', missing: 'Не найдена' }
const STATUS_COLORS = { pending: '#7c7669', found: '#2e7d4f', misplaced: '#b4690e', missing: '#b5482b' }
const CONDITION = { ok: 'хорошее состояние', damaged: 'есть повреждения' }

const STYLE = `
  <style>
    .ip-page { box-sizing: border-box; width: ${PAGE_W}px; height: ${PAGE_H}px; padding: ${PAD}px ${PAD}px ${PAD + FOOTER_H}px;
      background: #fff; color: #2c2a25; font-family: 'Inter', -apple-system, sans-serif; position: relative; overflow: hidden; }
    .ip-title { font-family: 'Cormorant Garamond', serif; font-size: 26px; font-weight: 600; color: #211f1a; margin: 0 0 4px; }
    .ip-sub { font-size: 12px; color: #7c7669; margin-bottom: 12px; }
    .ip-kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 14px; }
    .ip-kpi { border: 1px solid #e6e1d6; border-radius: 8px; padding: 6px 8px; }
    .ip-kpi b { display: block; font-size: 17px; color: #211f1a; }
    .ip-kpi span { font-size: 10px; color: #7c7669; }
    .ip-h { font-size: 13px; font-weight: 700; margin: 12px 0 6px; color: #211f1a; }
    .ip-table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    .ip-table th { background: #efece4; color: #5a564c; font-weight: 600; text-align: left; padding: 5px; border-bottom: 1px solid #d9d4c7; }
    .ip-table td { padding: 4px 5px; border-bottom: 1px solid #eee9de; vertical-align: top; }
    .ip-thumb { width: 46px; height: 46px; object-fit: cover; border-radius: 4px; display: block; }
    .ip-muted { color: #7c7669; font-size: 9.5px; }
    .ip-status { font-weight: 700; white-space: nowrap; }
    .ip-footer { position: absolute; left: ${PAD}px; right: ${PAD}px; bottom: ${PAD - 14}px; display: flex; justify-content: space-between; font-size: 10px; color: #9c968a; }
  </style>`

// картинки — заранее в data URL: html2canvas не ждёт загрузку чужих <img>
async function toDataUrl(rawUrl) {
  const url = sameOriginFileUrl(rawUrl)
  if (!url) return ''
  try {
    const resp = await fetch(url)
    if (!resp.ok) return ''
    const blob = await resp.blob()
    return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(''); fr.readAsDataURL(blob) })
  } catch {
    return ''
  }
}

export async function downloadInventoryPdf(inv) {
  const order = { missing: 0, misplaced: 1, pending: 2, found: 3 }
  const items = [...inv.items].sort((a, b) => order[a.status] - order[b.status] || String(a.work.name).localeCompare(String(b.work.name), 'ru'))
  const thumbs = {}
  await Promise.all(items.map(async (it) => {
    const src = it.photo?.thumb_url || it.photo?.url || it.work.avatar?.thumb_url || ''
    thumbs[it.art_id] = await toDataUrl(src)
  }))
  const count = (s) => inv.items.filter(i => i.status === s).length

  const host = document.createElement('div')
  host.style.cssText = 'position: fixed; left: -20000px; top: 0;'
  host.innerHTML = STYLE
  document.body.appendChild(host)
  const head = `<thead><tr><th style="width:52px"></th><th>Работа</th><th style="width:110px">Статус</th><th style="width:150px">Где / состояние</th><th style="width:120px">Проверил</th></tr></thead>`
  const rowHtml = (it) => `<tr>
      <td>${thumbs[it.art_id] ? `<img class="ip-thumb" src="${thumbs[it.art_id]}">` : ''}</td>
      <td><b>${esc(it.work.name || 'Без названия')}</b><div class="ip-muted">${esc([it.work.artist?.name, it.work.size, it.work.year].filter(Boolean).join(' · '))}</div>
        <div class="ip-muted">${esc(it.work.barcode || 'без штрихкода')} · ожидалась: ${esc(it.work.location?.name || '—')}</div>
        ${it.comment ? `<div>${esc(it.comment)}</div>` : ''}</td>
      <td><span class="ip-status" style="color:${STATUS_COLORS[it.status]}">${esc(STATUS_LABELS[it.status])}</span>${it.photo ? '<div class="ip-muted">фото-подтверждение</div>' : ''}</td>
      <td>${esc(it.found_location || '')}${it.condition ? `<div class="ip-muted">${esc(CONDITION[it.condition])}</div>` : ''}</td>
      <td>${esc(who(it.checked_by))}<div class="ip-muted">${esc(fmt(it.checked_at))}</div></td>
    </tr>`
  const pages = []
  const newPage = (first) => {
    const page = document.createElement('div')
    page.className = 'ip-page'
    page.innerHTML = (first ? `
      <div class="ip-title">${esc(inv.name)}</div>
      <div class="ip-sub">Начата ${esc(fmt(inv.ctime))}${inv.created_by ? ` · ${esc(who(inv.created_by))}` : ''}${inv.closed_at ? ` · завершена ${esc(fmt(inv.closed_at))}` : ' · идёт'}</div>
      <div class="ip-kpis">
        <div class="ip-kpi"><b>${inv.items.length}</b><span>работ в проверке</span></div>
        <div class="ip-kpi"><b style="color:#2e7d4f">${count('found')}</b><span>на месте</span></div>
        <div class="ip-kpi"><b style="color:#b4690e">${count('misplaced')}</b><span>в другом месте</span></div>
        <div class="ip-kpi"><b style="color:#b5482b">${count('missing')}</b><span>не найдено</span></div>
        <div class="ip-kpi"><b>${count('pending')}</b><span>не проверено</span></div>
      </div>` : '') + `<table class="ip-table">${head}<tbody></tbody></table>`
    host.appendChild(page)
    pages.push(page)
    return page.querySelector('tbody')
  }
  const fits = (page) => page.scrollHeight <= PAGE_H
  try {
    await document.fonts.ready
    let tbody = newPage(true)
    const rows = items.map(rowHtml)
    if (inv.extras?.length) {
      rows.push(`<tr><td colspan="5" class="ip-h">Лишние — отсканированы, но не входят в проверку (${inv.extras.length})</td></tr>`)
      for (const e of inv.extras) {
        rows.push(`<tr><td></td><td><b>${esc(e.work?.name || 'Неизвестный код')}</b><div class="ip-muted">${esc(e.code || '')}</div>${e.comment ? `<div>${esc(e.comment)}</div>` : ''}</td>
          <td class="ip-status">Лишняя</td><td></td><td>${esc(who(e.scanned_by))}<div class="ip-muted">${esc(fmt(e.scanned_at))}</div></td></tr>`)
      }
    }
    for (const html of rows) {
      tbody.insertAdjacentHTML('beforeend', html)
      const page = pages[pages.length - 1]
      if (!fits(page) && tbody.children.length > 1) {
        tbody.lastElementChild.remove()
        tbody = newPage(false)
        tbody.insertAdjacentHTML('beforeend', html)
      }
    }
    const printed = fmt(new Date())
    pages.forEach((page, i) => page.insertAdjacentHTML('beforeend', `<div class="ip-footer"><span>${esc(inv.name)} · сформирован ${esc(printed)}</span><span>Стр. ${i + 1} из ${pages.length}</span></div>`))
    const pdf = new jsPDF('p', 'mm', 'a4')
    const w = pdf.internal.pageSize.getWidth()
    const h = pdf.internal.pageSize.getHeight()
    for (const [i, page] of pages.entries()) {
      const canvas = await html2canvas(page, { scale: 2, backgroundColor: '#ffffff', width: PAGE_W, height: PAGE_H, windowWidth: PAGE_W })
      if (i > 0) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, w, h)
    }
    pdf.save(`${(inv.name || 'Инвентаризация').replace(/[\\/:*?"<>|]+/g, '_')}.pdf`)
    return pages.length
  } finally {
    document.body.removeChild(host)
  }
}
