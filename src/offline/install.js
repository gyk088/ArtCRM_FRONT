// Установка ArtCRM как приложения (иконка на рабочем столе / экране «Домой»).
//
// Chrome, Edge, Яндекс и Android дают событие beforeinstallprompt — по нему
// показываем системное окно установки по нашей кнопке. Safari (iPhone, iPad,
// Mac) такого события не даёт — показываем короткую инструкцию.
import { h, reactive } from 'vue'
import { Modal, notification, Button } from 'ant-design-vue'

const ua = navigator.userAgent
const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isMacSafari = !isIos && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|YaBrowser|OPR|Firefox/.test(ua)

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true

let deferredPrompt = null

export const installState = reactive({
  // уже открыто как приложение
  installed: isStandalone(),
  // браузер готов показать системное окно установки
  canPrompt: false,
  // установить можно только вручную (Safari)
  manual: isIos || isMacSafari,
})

// показывать ли кнопку «Установить приложение»
export const canInstall = () => !installState.installed && (installState.canPrompt || installState.manual)

export function listenInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // своё окно браузера не показываем — установка по нашей кнопке
    deferredPrompt = e
    installState.canPrompt = true
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installState.canPrompt = false
    installState.installed = true
    notification.close(SUGGEST_KEY)
  })
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', () => {
    installState.installed = isStandalone()
  })
}

function showManualGuide() {
  const steps = isIos
    ? [
        h('li', ['Нажмите кнопку ', h('b', '«Поделиться»'), ' (квадрат со стрелкой вверх) внизу экрана Safari на iPhone или вверху на iPad.']),
        h('li', ['Выберите ', h('b', '«На экран „Домой“»'), '.']),
        h('li', ['Нажмите ', h('b', '«Добавить»'), '.']),
      ]
    : [
        h('li', ['В меню Safari выберите ', h('b', 'Файл → «Добавить в Dock»'), '.']),
        h('li', ['Нажмите ', h('b', '«Добавить»'), '.']),
      ]
  Modal.info({
    title: 'Как установить ArtCRM',
    okText: 'Понятно',
    content: h('div', [
      h('ol', { style: 'padding-left: 18px; margin: 8px 0' }, steps),
      h('p', { style: 'margin: 0; color: #7c7669; font-size: 13px' },
        isIos
          ? 'Установить можно только из Safari. ArtCRM появится иконкой на экране и будет открываться как приложение — в том числе без интернета.'
          : 'ArtCRM появится в Dock и будет открываться отдельным окном — в том числе без интернета.'),
    ]),
  })
}

/** Кнопка «Установить приложение» */
export async function installApp() {
  if (deferredPrompt) {
    const prompt = deferredPrompt
    deferredPrompt = null
    installState.canPrompt = false
    prompt.prompt()
    const { outcome } = await prompt.userChoice.catch(() => ({ outcome: 'dismissed' }))
    if (outcome === 'accepted') installState.installed = true
    return
  }
  if (installState.manual) showManualGuide()
}

// === Предложение установить (уведомление), не чаще раза в 30 дней ===
const SUGGEST_KEY = 'pwa-install'
const DISMISS_KEY = 'artcrm-install-dismissed'
const DISMISS_DAYS = 30

function dismissedRecently() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY))
    return t && Date.now() - t < DISMISS_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

function rememberDismiss() {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* приватный режим */ }
}

let suggested = false

/** Через паузу после входа предложить установку (один раз за сеанс) */
export function suggestInstall(delayMs = 30000) {
  if (suggested) return
  suggested = true
  setTimeout(() => {
    if (!canInstall() || dismissedRecently()) return
    notification.open({
      key: SUGGEST_KEY,
      message: 'Установите ArtCRM как приложение',
      description: 'Иконка на рабочем столе или экране телефона, отдельное окно и работа без интернета.',
      duration: 0,
      placement: 'bottomRight',
      onClose: rememberDismiss,
      btn: () => h('div', { style: 'display: flex; gap: 8px' }, [
        h(Button, { size: 'small', onClick: () => { rememberDismiss(); notification.close(SUGGEST_KEY) } }, () => 'Не сейчас'),
        h(Button, {
          size: 'small',
          type: 'primary',
          onClick: () => { notification.close(SUGGEST_KEY); installApp() },
        }, () => 'Установить'),
      ]),
    })
  }, delayMs)
}
