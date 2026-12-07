<template>
  <div class="lp">
    <!-- Шапка -->
    <header class="lp-nav" :class="{ 'lp-nav-solid': scrolled }">
      <div class="lp-wrap lp-nav-inner">
        <a href="#top" class="lp-logo" aria-label="ArtCRM — наверх" @click.prevent="scrollTo('top')"><BrandLogo theme="light" :size="30" /></a>
        <nav class="lp-links">
          <a href="#features" @click.prevent="scrollTo('features')">Возможности</a>
          <a href="#pricing" @click.prevent="scrollTo('pricing')">Тарифы</a>
          <a href="#contact" @click.prevent="scrollTo('contact')">Связаться</a>
        </nav>
        <router-link to="/auth" class="lp-btn lp-btn-ghost lp-btn-sm">Войти</router-link>
      </div>
    </header>

    <!-- Выгоды в цифрах + пробный период — самый первый экран -->
    <section v-if="results.length || t.results.trialTitle" id="top" class="lp-results">
      <div class="lp-wrap">
        <div v-if="t.results.trialTitle" class="lp-trial">
          <GiftOutlined class="lp-trial-icon" />
          <div class="lp-trial-text">
            <b>{{ f(t.results.trialTitle) }}</b>
            <span v-if="t.results.trialText">{{ f(t.results.trialText) }}</span>
          </div>
          <button v-if="t.results.trialCta" type="button" class="lp-btn lp-btn-primary lp-trial-btn" @click="choosePlan(null)">{{ f(t.results.trialCta) }}</button>
        </div>

        <template v-if="results.length">
          <div class="lp-section-head">
            <span class="lp-eyebrow">{{ f(t.results.eyebrow) }}</span>
            <h2>{{ f(t.results.title) }}</h2>
          </div>
          <div class="lp-results-grid">
            <div v-for="(r, i) in results" :key="i" class="lp-result">
              <div class="lp-result-value">{{ f(r.value) }}</div>
              <div class="lp-result-title">{{ f(r.title) }}</div>
              <p v-if="r.text" class="lp-result-text">{{ f(r.text) }}</p>
            </div>
          </div>
        </template>
      </div>
    </section>

    <!-- Первый экран -->
    <section :id="results.length || t.results.trialTitle ? 'hero' : 'top'" class="lp-hero" :class="{ 'lp-hero-second': results.length || t.results.trialTitle }">
      <div class="lp-wrap lp-hero-inner">
        <div class="lp-hero-text">
          <span class="lp-eyebrow">{{ f(t.hero.eyebrow) }}</span>
          <h1>{{ f(t.hero.title) }}</h1>
          <p class="lp-lead">{{ f(t.hero.lead) }}</p>
          <div class="lp-cta">
            <button type="button" class="lp-btn lp-btn-primary" @click="choosePlan(null)">{{ f(t.hero.cta) }}</button>
            <button type="button" class="lp-btn lp-btn-ghost" @click="scrollTo('pricing')">{{ f(t.hero.ctaPricing) }}</button>
          </div>
        </div>
        <div class="lp-hero-shots">
          <div class="lp-browser">
            <div class="lp-browser-bar"><i /><i /><i /></div>
            <img src="/landing/works.webp" alt="Каталог работ в ArtCRM" width="1600" height="1000" />
          </div>
          <div class="lp-phone">
            <img src="/landing/mobile.webp" alt="ArtCRM на телефоне" width="640" height="1385" />
          </div>
        </div>
      </div>
    </section>

    <!-- Коротко о главном -->
    <section class="lp-strip">
      <div class="lp-wrap lp-strip-grid">
        <div v-for="(b, i) in t.benefits" :key="i" class="lp-benefit">
          <component :is="BENEFIT_ICONS[i]" class="lp-benefit-icon" />
          <div>
            <b>{{ f(b.title) }}</b>
            <span>{{ f(b.text) }}</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Возможности -->
    <section id="features" class="lp-section">
      <div class="lp-wrap">
        <div class="lp-section-head">
          <span class="lp-eyebrow">{{ f(t.featuresHead.eyebrow) }}</span>
          <h2>{{ f(t.featuresHead.title) }}</h2>
        </div>

        <div v-for="(feat, i) in features" :key="feat.id || i" class="lp-feature" :class="{ 'lp-feature-rev': i % 2 }">
          <div class="lp-feature-text">
            <span class="lp-feature-num">{{ String(i + 1).padStart(2, '0') }}</span>
            <h3>{{ f(feat.title) }}</h3>
            <p>{{ f(feat.text) }}</p>
            <ul v-if="feat.items.length">
              <li v-for="(item, j) in feat.items" :key="j">{{ f(item) }}</li>
            </ul>
          </div>
          <div class="lp-feature-shot">
            <div class="lp-browser">
              <div class="lp-browser-bar"><i /><i /><i /></div>
              <img :src="feat.img" :alt="f(feat.title)" loading="lazy" width="1600" height="1000" />
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Телефон и офлайн -->
    <section class="lp-section lp-dark">
      <div class="lp-wrap lp-mobile">
        <div class="lp-phone lp-phone-big">
          <img src="/landing/mobile.webp" alt="ArtCRM на телефоне" loading="lazy" width="640" height="1385" />
        </div>
        <div class="lp-mobile-text">
          <span class="lp-eyebrow">{{ f(t.mobile.eyebrow) }}</span>
          <h2>{{ f(t.mobile.title) }}</h2>
          <p>{{ f(t.mobile.text) }}</p>
          <ul v-if="t.mobile.items.length" class="lp-checks">
            <li v-for="(item, j) in t.mobile.items" :key="j">{{ f(item) }}</li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Тарифы -->
    <section id="pricing" class="lp-section">
      <div class="lp-wrap">
        <div class="lp-section-head">
          <span class="lp-eyebrow">{{ f(t.pricing.eyebrow) }}</span>
          <h2>{{ f(t.pricing.title) }}</h2>
          <p class="lp-section-sub">{{ f(t.pricing.sub) }}</p>
        </div>

        <div class="lp-plans">
          <!-- Художник -->
          <div class="lp-plan">
            <div class="lp-plan-name">{{ f(t.pricing.artist.name) }}</div>
            <div class="lp-plan-for">{{ f(t.pricing.artist.for) }}</div>
            <div class="lp-price"><b>{{ price(pricing.artist) }}</b><span>/ мес</span></div>
            <ul>
              <li v-for="(item, j) in t.pricing.artist.items" :key="j">{{ f(item) }}</li>
            </ul>
            <button type="button" class="lp-btn lp-btn-ghost lp-btn-block" @click="choosePlan('artist')">Выбрать</button>
          </div>

          <!-- Менеджер -->
          <div class="lp-plan lp-plan-accent">
            <div v-if="t.pricing.manager.badge" class="lp-plan-badge">{{ f(t.pricing.manager.badge) }}</div>
            <div class="lp-plan-name">{{ f(t.pricing.manager.name) }}</div>
            <div class="lp-plan-for">{{ f(t.pricing.manager.for) }}</div>
            <div class="lp-switch" role="tablist">
              <button type="button" :class="{ on: !managerUnlimited }" @click="managerUnlimited = false">До {{ pricing.managerLimit }} художников</button>
              <button type="button" :class="{ on: managerUnlimited }" @click="managerUnlimited = true">Без ограничений</button>
            </div>
            <div class="lp-price"><b>{{ price(managerUnlimited ? pricing.managerUnlimited : pricing.manager) }}</b><span>/ мес</span></div>
            <ul>
              <li>{{ f(managerUnlimited ? t.pricing.manager.unlimitedItem : t.pricing.manager.limitedItem) }}</li>
              <li v-for="(item, j) in t.pricing.manager.items" :key="j">{{ f(item) }}</li>
            </ul>
            <button type="button" class="lp-btn lp-btn-primary lp-btn-block" @click="choosePlan(managerUnlimited ? 'manager_unlimited' : 'manager')">Выбрать</button>
          </div>

          <!-- Галерея -->
          <div class="lp-plan">
            <div class="lp-plan-name">{{ f(t.pricing.gallery.name) }}</div>
            <div class="lp-plan-for">{{ f(t.pricing.gallery.for) }}</div>
            <div class="lp-price"><b>{{ price(pricing.gallery) }}</b><span>/ мес</span></div>
            <div class="lp-price-extra">{{ f(t.pricing.gallery.extra) }}</div>
            <div class="lp-calc">
              <label for="lp-managers">Менеджеров:</label>
              <div class="lp-stepper">
                <button type="button" aria-label="Меньше" :disabled="managers <= 0" @click="managers--">−</button>
                <input id="lp-managers" v-model.number="managers" type="number" min="0" max="99" />
                <button type="button" aria-label="Больше" :disabled="managers >= 99" @click="managers++">+</button>
              </div>
              <div class="lp-calc-total">Итого: <b>{{ price(galleryTotal) }}</b> / мес</div>
            </div>
            <ul>
              <li v-for="(item, j) in t.pricing.gallery.items" :key="j">{{ f(item) }}</li>
            </ul>
            <button type="button" class="lp-btn lp-btn-ghost lp-btn-block" @click="choosePlan('gallery')">Выбрать</button>
          </div>

          <!-- Коллекционер — своя валюта цены (pricing.collectorCurrency) -->
          <div class="lp-plan">
            <div class="lp-plan-name">{{ f(t.pricing.collector.name) }}</div>
            <div class="lp-plan-for">{{ f(t.pricing.collector.for) }}</div>
            <div class="lp-price"><b>{{ collectorPrice }}</b><span>/ мес</span></div>
            <ul>
              <li v-for="(item, j) in t.pricing.collector.items" :key="j">{{ f(item) }}</li>
            </ul>
            <button type="button" class="lp-btn lp-btn-ghost lp-btn-block" @click="choosePlan('collector')">Выбрать</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Вопросы -->
    <section v-if="t.faq.length" class="lp-section lp-section-tight">
      <div class="lp-wrap lp-faq">
        <h2>{{ f(t.faqTitle) }}</h2>
        <details v-for="(q, i) in t.faq" :key="i">
          <summary>{{ f(q.q) }}</summary>
          <p>{{ f(q.a) }}</p>
        </details>
      </div>
    </section>

    <!-- Заявка -->
    <section id="contact" class="lp-section lp-contact">
      <div class="lp-wrap lp-contact-inner">
        <div class="lp-contact-text">
          <span class="lp-eyebrow">{{ f(t.contact.eyebrow) }}</span>
          <h2>{{ f(t.contact.title) }}</h2>
          <p>{{ f(t.contact.text) }}</p>
          <!-- контакты из «Настроек сайта» (показываются, если заполнены) -->
          <ul v-if="contactLinks.length" class="lp-contacts">
            <li v-for="c in contactLinks" :key="c.href">
              <span>{{ c.label }}</span>
              <a :href="c.href" :target="c.external ? '_blank' : null" :rel="c.external ? 'noopener' : null">{{ c.text }}</a>
            </li>
          </ul>
        </div>

        <form v-if="!sent" class="lp-form" novalidate @submit.prevent="submit">
          <label>
            <span>Как вас зовут *</span>
            <input v-model.trim="form.name" type="text" maxlength="200" autocomplete="name" placeholder="Имя или название галереи" />
          </label>
          <label>
            <span>Телефон, email или Telegram *</span>
            <input v-model.trim="form.contact" type="text" maxlength="200" autocomplete="email" placeholder="+7 900 000-00-00 или @username" />
          </label>
          <label>
            <span>Тариф</span>
            <select v-model="form.plan">
              <option :value="null">Пока не знаю</option>
              <option v-for="(label, key) in PLAN_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label>
            <span>Сообщение</span>
            <textarea v-model.trim="form.message" rows="4" maxlength="3000" placeholder="Сколько у вас художников и работ, что важно наладить в первую очередь" />
          </label>
          <!-- ловушка для ботов: человек это поле не видит -->
          <input v-model="form.website" type="text" name="website" class="lp-hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
          <p v-if="error" class="lp-form-error">{{ error }}</p>
          <button type="submit" class="lp-btn lp-btn-primary lp-btn-block" :disabled="sending">
            {{ sending ? 'Отправляю…' : 'Отправить заявку' }}
          </button>
          <p v-if="t.contact.note" class="lp-form-note">{{ f(t.contact.note) }}</p>
        </form>

        <div v-else class="lp-form lp-sent">
          <div class="lp-sent-icon">✓</div>
          <h3>{{ f(t.contact.sentTitle) }}</h3>
          <p>{{ f(t.contact.sentText, { name: form.name }) }}</p>
        </div>
      </div>
    </section>

    <footer class="lp-footer">
      <div class="lp-wrap lp-footer-inner">
        <span class="lp-logo"><BrandLogo :size="26" /></span>
        <span>© {{ new Date().getFullYear() }} {{ f(t.footer.copyright) }}</span>
        <span v-if="contactLinks.length" class="lp-footer-contacts">
          <a v-for="c in contactLinks" :key="c.href" :href="c.href" :target="c.external ? '_blank' : null" :rel="c.external ? 'noopener' : null">{{ c.text }}</a>
        </span>
        <router-link to="/auth">{{ f(t.footer.login) }}</router-link>
      </div>
    </footer>
  </div>
</template>

<script setup>
import BrandLogo from '@/components/BrandLogo.vue'
// Лендинг ArtCRM (/landing): возможности со скриншотами, тарифы, заявка.
// Заявки уходят в POST /api/v1/leads и видны супер-админу в Админ-панели → «Заявки».
// Скриншоты (public/landing/*.webp) сняты с демо-галереи с вымышленными данными.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  AppstoreOutlined, LinkOutlined, LineChartOutlined, CloudSyncOutlined, GiftOutlined,
} from '@ant-design/icons-vue'
import apiClient from '@/services/api.js'
import { site, loadSiteSettings, fillText, formatPrice, planLabels } from '@/services/siteSettings.js'
import { resolveTexts } from '@/services/siteTexts.js'

// иконки полосы преимуществ — по порядку (тексты — в настройках)
const BENEFIT_ICONS = [AppstoreOutlined, LinkOutlined, LineChartOutlined, CloudSyncOutlined]

// Тексты и цены — из «Настроек сайта» (супер-админ), пока не загрузились —
// значения по умолчанию (services/siteTexts.js, services/siteSettings.js)
const t = computed(() => resolveTexts(site.texts))
const pricing = computed(() => site.pricing)
const features = computed(() => t.value.features.filter(x => !x.hidden))
// выгоды без цифры и заголовка (пустые строки из настроек) не показываем
const results = computed(() => t.value.results.items.filter(r => (r.value || r.title).trim()))
const f = (text, extra) => fillText(text, extra, pricing.value)
const price = (n) => formatPrice(n, pricing.value)
const collectorPrice = computed(() =>
  formatPrice(pricing.value.collector ?? 1500, pricing.value, pricing.value.collectorCurrency || 'RUB'))
const PLAN_LABELS = computed(() => planLabels(pricing.value))

const contactLinks = computed(() => {
  const c = site.contacts || {}
  const out = []
  if (c.phone) out.push({ label: 'Телефон', text: c.phone, href: `tel:${c.phone.replace(/[^\d+]/g, '')}` })
  if (c.email) out.push({ label: 'Email', text: c.email, href: `mailto:${c.email}` })
  if (c.telegram) out.push({ label: 'Telegram', text: c.telegram, href: `https://t.me/${c.telegram.replace(/^@/, '')}`, external: true })
  return out
})

const managerUnlimited = ref(false)
const managers = ref(site.pricing.galleryManagersDefault)
const galleryTotal = computed(() => pricing.value.gallery + pricing.value.galleryManager * Math.min(Math.max(Number(managers.value) || 0, 0), 99))

// настройки с сервера: число менеджеров в калькуляторе — если посетитель его ещё не трогал
let managersTouched = false
watch(managers, () => { managersTouched = true })
loadSiteSettings().then(() => {
  if (!managersTouched) { managers.value = site.pricing.galleryManagersDefault; managersTouched = false }
})

// === Шапка: фон при прокрутке, плавный переход к разделам ===
const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 20 }
onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

function scrollTo(id) {
  const el = document.getElementById(id)
  if (!el) return
  window.scrollTo({ top: id === 'top' ? 0 : el.getBoundingClientRect().top + window.scrollY - 64, behavior: 'smooth' })
}

// === Заявка ===
const form = reactive({ name: '', contact: '', plan: null, message: '', website: '' })
const sending = ref(false)
const sent = ref(false)
const error = ref('')

function choosePlan(plan) {
  if (plan) form.plan = plan
  scrollTo('contact')
}

async function submit() {
  error.value = ''
  if (!form.name) { error.value = 'Укажите, как вас зовут'; return }
  if (!form.contact) { error.value = 'Укажите телефон, email или Telegram'; return }
  sending.value = true
  try {
    await apiClient.post('/api/v1/leads', { ...form }, { offlineQueue: false })
    sent.value = true
  } catch (e) {
    error.value = !navigator.onLine
      ? 'Нет интернета. Проверьте подключение и отправьте ещё раз.'
      : e?.response?.data?.error || 'Не удалось отправить. Попробуйте ещё раз.'
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.lp {
  --lp-bg: #f7f5f0;
  --lp-card: #ffffff;
  --lp-ink: #1d1b17;
  --lp-text: #4f4a40;
  --lp-muted: #8a8476;
  --lp-gold: #8a6d2f;
  --lp-gold-light: #c8b789;
  --lp-dark: #16151a;
  --lp-line: rgba(29, 27, 23, 0.1);
  /* пустой макет центрирует содержимое flex'ом — растягиваемся на всю ширину */
  width: 100%;
  align-self: stretch;
  min-height: 100vh;
  color: var(--lp-text);
  background: var(--lp-bg);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  font-size: 16px;
  line-height: 1.6;
  overflow-x: hidden;
}

.lp-wrap {
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

h1, h2, h3, .lp-logo, .lp-plan-name, .lp-price b {
  font-family: 'Cormorant Garamond', Georgia, serif;
  color: var(--lp-ink);
}

h1 {
  margin: 14px 0 18px;
  font-size: clamp(40px, 5.4vw, 64px);
  font-weight: 600;
  line-height: 1.04;
  letter-spacing: -0.01em;
}

h2 {
  margin: 10px 0 0;
  font-size: clamp(32px, 4vw, 46px);
  font-weight: 600;
  line-height: 1.1;
}

h3 {
  margin: 4px 0 12px;
  font-size: 32px;
  font-weight: 600;
  line-height: 1.15;
}

.lp-eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--lp-gold);
}

/* === Кнопки === */
.lp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 50px;
  padding: 0 26px;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  border-radius: 999px;
  border: 1px solid transparent;
  cursor: pointer;
  text-decoration: none;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease, color 0.2s ease;
}

.lp-btn:hover {
  transform: translateY(-1px);
}

.lp-btn-primary {
  color: #fff;
  background: var(--lp-gold);
  box-shadow: 0 8px 22px rgba(138, 109, 47, 0.28);
}

.lp-btn-primary:hover {
  background: #77601f;
  color: #fff;
}

.lp-btn-primary:disabled {
  opacity: 0.6;
  cursor: default;
  transform: none;
}

.lp-btn-ghost {
  color: var(--lp-gold);
  background: transparent;
  border-color: var(--lp-gold);
}

.lp-btn-ghost:hover {
  color: #fff;
  background: var(--lp-gold);
}

.lp-btn-sm {
  height: 40px;
  padding: 0 20px;
}

.lp-btn-block {
  width: 100%;
}

/* === Шапка === */
.lp-nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 50;
  transition: background 0.25s ease, box-shadow 0.25s ease;
}

.lp-nav-solid {
  background: rgba(247, 245, 240, 0.92);
  box-shadow: 0 1px 0 var(--lp-line), 0 6px 20px rgba(0, 0, 0, 0.04);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.lp-nav-inner {
  display: flex;
  align-items: center;
  gap: 32px;
  height: 72px;
}

.lp-logo {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  white-space: nowrap;
}

.lp-links {
  display: flex;
  gap: 28px;
  margin-left: auto;
}

.lp-links a {
  color: var(--lp-text);
  text-decoration: none;
  font-size: 15px;
}

.lp-links a:hover {
  color: var(--lp-gold);
}

/* === Первый экран === */
.lp-hero {
  position: relative;
  padding: 132px 0 80px;
  background:
    radial-gradient(900px 500px at 85% 10%, rgba(200, 183, 137, 0.28), transparent 60%),
    radial-gradient(700px 500px at 0% 90%, rgba(181, 72, 43, 0.08), transparent 60%);
}

.lp-hero-inner {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 56px;
  align-items: center;
}

.lp-lead {
  max-width: 520px;
  margin: 0 0 30px;
  font-size: 18px;
}

.lp-cta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.lp-hero-shots {
  position: relative;
  padding-bottom: 40px;
}

.lp-browser {
  overflow: hidden;
  background: var(--lp-card);
  border: 1px solid var(--lp-line);
  border-radius: 14px;
  box-shadow: 0 30px 70px rgba(29, 27, 23, 0.16), 0 4px 14px rgba(29, 27, 23, 0.06);
}

.lp-browser-bar {
  display: flex;
  gap: 6px;
  padding: 10px 14px;
  background: #efebe2;
  border-bottom: 1px solid var(--lp-line);
}

.lp-browser-bar i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #d9d2c2;
}

.lp-browser img,
.lp-phone img {
  display: block;
  width: 100%;
  height: auto;
}

.lp-hero .lp-browser {
  transform: perspective(1600px) rotateY(-6deg) rotateX(2deg);
  transform-origin: left center;
}

.lp-phone {
  overflow: hidden;
  background: #111;
  border: 8px solid #111;
  border-radius: 34px;
  box-shadow: 0 30px 60px rgba(29, 27, 23, 0.3);
}

.lp-hero .lp-phone {
  position: absolute;
  right: -10px;
  bottom: 0;
  width: 30%;
  max-width: 200px;
}

/* === Выгоды в цифрах + пробный период (самый первый экран) === */
.lp-results {
  position: relative;
  padding: 116px 0 90px;
  background:
    radial-gradient(900px 520px at 85% 0%, rgba(200, 183, 137, 0.34), transparent 60%),
    radial-gradient(700px 500px at 0% 100%, rgba(181, 72, 43, 0.08), transparent 60%);
}

/* герой идёт вторым — шапка над ним уже не висит */
.lp-hero.lp-hero-second {
  padding-top: 40px;
  background: none;
}

.lp-trial {
  display: flex;
  align-items: center;
  gap: 20px;
  margin: 0 0 64px;
  padding: 22px 26px;
  color: #e9e4d8;
  background:
    radial-gradient(500px 200px at 100% 0%, rgba(200, 183, 137, 0.28), transparent 70%),
    var(--lp-dark);
  border-radius: 22px;
  box-shadow: 0 18px 44px rgba(22, 21, 26, 0.22);
}

.lp-trial-icon {
  flex-shrink: 0;
  padding: 14px;
  font-size: 26px;
  color: var(--lp-dark);
  background: var(--lp-gold-light);
  border-radius: 16px;
}

.lp-trial-text {
  flex: 1;
  min-width: 0;
}

.lp-trial-text b {
  display: block;
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(26px, 3vw, 34px);
  font-weight: 600;
  line-height: 1.1;
  color: #fff;
}

.lp-trial-text span {
  display: block;
  margin-top: 6px;
  font-size: 15px;
  color: #b9b3a5;
}

.lp-trial-btn {
  flex-shrink: 0;
}

.lp-results .lp-section-head {
  margin-bottom: 44px;
}

.lp-results-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}

.lp-result {
  position: relative;
  padding: 28px 24px 24px;
  background: var(--lp-card);
  border: 1px solid var(--lp-line);
  border-radius: 20px;
  overflow: hidden;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

/* золотая полоска сверху карточки */
.lp-result::before {
  content: '';
  position: absolute;
  top: 0;
  left: 24px;
  right: 24px;
  height: 3px;
  background: linear-gradient(90deg, var(--lp-gold), var(--lp-gold-light));
  border-radius: 0 0 3px 3px;
}

.lp-result:hover {
  transform: translateY(-3px);
  box-shadow: 0 14px 34px rgba(29, 27, 23, 0.08);
}

.lp-result-value {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: clamp(42px, 4.4vw, 56px);
  font-weight: 600;
  line-height: 1;
  color: var(--lp-gold);
  letter-spacing: -0.01em;
  font-variant-numeric: lining-nums;
  font-feature-settings: "lnum" 1;
}

.lp-result-title {
  margin-top: 10px;
  font-size: 16px;
  font-weight: 600;
  color: var(--lp-ink);
}

.lp-result-text {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--lp-muted);
}

@media (max-width: 1100px) {
  .lp-results-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .lp-trial {
    flex-wrap: wrap;
    margin-bottom: 48px;
    padding: 20px;
  }

  .lp-trial-text {
    flex-basis: calc(100% - 80px);
  }

  .lp-trial-btn {
    width: 100%;
  }
}

@media (max-width: 640px) {
  .lp-results {
    padding: 96px 0 56px;
  }

  .lp-results-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .lp-result {
    padding: 20px 14px 16px;
    border-radius: 16px;
  }

  .lp-result::before {
    left: 14px;
    right: 14px;
  }

  .lp-result-value {
    font-size: 36px;
  }

  .lp-result-title {
    font-size: 14px;
  }

  .lp-result-text {
    display: none;
  }
}

/* === Полоса преимуществ === */
.lp-strip {
  padding: 28px 0;
  background: var(--lp-card);
  border-top: 1px solid var(--lp-line);
  border-bottom: 1px solid var(--lp-line);
}

.lp-strip-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}

.lp-benefit {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.lp-benefit-icon {
  flex-shrink: 0;
  margin-top: 2px;
  padding: 10px;
  font-size: 20px;
  color: var(--lp-gold);
  background: #f4eedf;
  border-radius: 12px;
}

.lp-benefit b {
  display: block;
  color: var(--lp-ink);
  font-size: 15px;
}

.lp-benefit span {
  font-size: 14px;
  color: var(--lp-muted);
}

/* === Разделы === */
.lp-section {
  padding: 110px 0;
}

.lp-section-tight {
  padding: 40px 0 90px;
}

.lp-section-head {
  max-width: 700px;
  margin: 0 auto 64px;
  text-align: center;
}

.lp-section-sub {
  margin: 16px 0 0;
  color: var(--lp-muted);
}

/* === Возможности === */
.lp-feature {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 64px;
  align-items: center;
  margin-bottom: 110px;
}

.lp-feature:last-child {
  margin-bottom: 0;
}

.lp-feature-rev .lp-feature-text {
  order: 2;
}

.lp-feature-num {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  color: var(--lp-gold-light);
}

.lp-feature p {
  margin: 0 0 18px;
}

.lp-feature ul,
.lp-plan ul,
.lp-checks {
  margin: 0;
  padding: 0;
  list-style: none;
}

.lp-feature li,
.lp-plan li,
.lp-checks li {
  position: relative;
  padding-left: 26px;
  margin-bottom: 9px;
  font-size: 15px;
}

.lp-feature li::before,
.lp-plan li::before,
.lp-checks li::before {
  content: '';
  position: absolute;
  left: 2px;
  top: 8px;
  width: 12px;
  height: 7px;
  border-left: 2px solid var(--lp-gold);
  border-bottom: 2px solid var(--lp-gold);
  transform: rotate(-45deg);
}

/* === Телефон и офлайн === */
.lp-dark {
  color: #cfcabf;
  background: var(--lp-dark);
}

.lp-dark h2 {
  color: #fbfaf7;
}

.lp-dark .lp-eyebrow {
  color: var(--lp-gold-light);
}

.lp-dark .lp-checks li::before {
  border-color: var(--lp-gold-light);
}

.lp-mobile {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 80px;
  align-items: center;
}

.lp-mobile-text p {
  margin: 18px 0 24px;
  font-size: 17px;
}

.lp-phone-big {
  border-color: #2a2830;
  box-shadow: 0 40px 80px rgba(0, 0, 0, 0.5);
}

/* === Тарифы === */
.lp-plans {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  align-items: stretch;
}

/* 4 тарифа: на средних экранах — по два в ряд */
@media (max-width: 1200px) {
  .lp-plans {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.lp-plan {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 36px 30px 30px;
  background: var(--lp-card);
  border: 1px solid var(--lp-line);
  border-radius: 20px;
  box-shadow: 0 10px 30px rgba(29, 27, 23, 0.05);
}

.lp-plan ul {
  flex: 1;
  margin: 22px 0 26px;
}

.lp-plan-accent {
  border-color: var(--lp-gold);
  box-shadow: 0 20px 50px rgba(138, 109, 47, 0.18);
}

.lp-plan-badge {
  position: absolute;
  top: -13px;
  left: 30px;
  padding: 3px 14px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #fff;
  background: var(--lp-gold);
  border-radius: 999px;
}

.lp-plan-name {
  font-size: 30px;
  font-weight: 600;
}

.lp-plan-for {
  min-height: 48px;
  font-size: 14px;
  color: var(--lp-muted);
}

.lp-price {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-top: 14px;
}

.lp-price b {
  font-size: 58px;
  font-weight: 600;
  line-height: 1;
}

.lp-price span {
  color: var(--lp-muted);
}

.lp-price-extra {
  margin-top: 6px;
  font-size: 15px;
  font-weight: 600;
  color: var(--lp-gold);
}

.lp-switch {
  display: inline-flex;
  margin-top: 14px;
  padding: 3px;
  background: #f1ece0;
  border-radius: 999px;
}

.lp-switch button {
  padding: 6px 12px;
  font: inherit;
  font-size: 13px;
  color: var(--lp-text);
  background: none;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.lp-switch button.on {
  color: #fff;
  background: var(--lp-gold);
}

.lp-calc {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 16px;
  padding: 12px 14px;
  font-size: 14px;
  background: #f8f5ee;
  border-radius: 12px;
}

.lp-stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--lp-line);
  border-radius: 999px;
  background: #fff;
}

.lp-stepper button {
  width: 30px;
  height: 30px;
  font-size: 18px;
  line-height: 1;
  color: var(--lp-gold);
  background: none;
  border: 0;
  cursor: pointer;
}

.lp-stepper button:disabled {
  color: #cfc9bb;
  cursor: default;
}

.lp-stepper input {
  width: 36px;
  font: inherit;
  text-align: center;
  border: 0;
  background: none;
  -moz-appearance: textfield;
}

.lp-stepper input::-webkit-outer-spin-button,
.lp-stepper input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.lp-calc-total {
  margin-left: auto;
  color: var(--lp-ink);
}

/* === Вопросы === */
.lp-faq {
  max-width: 820px;
}

.lp-faq h2 {
  margin-bottom: 26px;
  text-align: center;
}

.lp-faq details {
  padding: 18px 4px;
  border-bottom: 1px solid var(--lp-line);
}

.lp-faq summary {
  position: relative;
  padding-right: 32px;
  font-size: 17px;
  font-weight: 600;
  color: var(--lp-ink);
  cursor: pointer;
  list-style: none;
}

.lp-faq summary::-webkit-details-marker {
  display: none;
}

.lp-faq summary::after {
  content: '+';
  position: absolute;
  right: 4px;
  top: -4px;
  font-size: 24px;
  font-weight: 400;
  color: var(--lp-gold);
}

.lp-faq details[open] summary::after {
  content: '−';
}

.lp-faq p {
  margin: 10px 0 0;
}

/* === Заявка === */
.lp-contact {
  background:
    radial-gradient(800px 400px at 100% 0%, rgba(200, 183, 137, 0.25), transparent 60%),
    #efeadf;
}

.lp-contact-inner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 64px;
  align-items: start;
}

.lp-contact-text p {
  margin: 18px 0 0;
  font-size: 17px;
}

.lp-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 34px;
  background: var(--lp-card);
  border-radius: 20px;
  box-shadow: 0 20px 50px rgba(29, 27, 23, 0.1);
}

.lp-form label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lp-form label span {
  font-size: 13px;
  font-weight: 600;
  color: var(--lp-ink);
}

.lp-form input,
.lp-form select,
.lp-form textarea {
  width: 100%;
  padding: 12px 14px;
  font: inherit;
  font-size: 16px;
  color: var(--lp-ink);
  background: #faf8f3;
  border: 1px solid #e2dccd;
  border-radius: 12px;
  outline: none;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.lp-form textarea {
  resize: vertical;
}

.lp-form input:focus,
.lp-form select:focus,
.lp-form textarea:focus {
  border-color: var(--lp-gold);
  box-shadow: 0 0 0 3px rgba(138, 109, 47, 0.15);
}

.lp-hp {
  position: absolute !important;
  left: -9999px !important;
  width: 1px !important;
  height: 1px !important;
  opacity: 0;
}

.lp-form-error {
  margin: 0;
  color: #b42318;
  font-size: 14px;
}

.lp-form-note {
  margin: 0;
  font-size: 12px;
  color: var(--lp-muted);
  text-align: center;
}

.lp-sent {
  align-items: center;
  padding: 56px 34px;
  text-align: center;
}

.lp-sent-icon {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  font-size: 30px;
  color: #fff;
  background: #2e7d4f;
  border-radius: 50%;
}

.lp-sent h3 {
  margin: 6px 0 0;
}

.lp-sent p {
  margin: 0;
}

/* === Подвал === */
.lp-footer {
  padding: 30px 0;
  color: #8f8c84;
  background: var(--lp-dark);
}

.lp-footer-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 32px;
  font-size: 14px;
}

.lp-footer .lp-logo {
  color: #fbfaf7;
  font-size: 20px;
}

.lp-footer a {
  color: var(--lp-gold-light);
}

.lp-footer-inner > a {
  margin-left: auto;
}

/* контакты из «Настроек сайта» — справа, перед «Вход для клиентов» */
.lp-footer-contacts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-left: auto;
}

.lp-footer-contacts + a {
  margin-left: 0;
}

.lp-contacts {
  display: grid;
  gap: 10px;
  margin: 26px 0 0;
  padding: 0;
  list-style: none;
}

.lp-contacts li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.lp-contacts span {
  min-width: 80px;
  font-size: 13px;
  color: var(--lp-muted);
}

.lp-contacts a {
  font-size: 17px;
  font-weight: 600;
  color: var(--lp-gold);
  overflow-wrap: anywhere;
}

/* === Планшет === */
@media (max-width: 1000px) {
  .lp-hero-inner,
  .lp-feature,
  .lp-contact-inner {
    grid-template-columns: 1fr;
    gap: 40px;
  }

  .lp-feature-rev .lp-feature-text {
    order: 0;
  }

  .lp-plans {
    grid-template-columns: 1fr;
    max-width: 520px;
    margin: 0 auto;
  }

  .lp-plan-for {
    min-height: 0;
  }

  .lp-strip-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .lp-mobile {
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 40px;
  }

  .lp-hero .lp-browser {
    transform: none;
  }
}

/* === Телефон === */
@media (max-width: 640px) {
  .lp-wrap {
    padding: 0 16px;
  }

  .lp-links {
    display: none;
  }

  .lp-nav-inner {
    justify-content: space-between;
    height: 60px;
  }

  .lp-hero {
    padding: 96px 0 56px;
  }

  .lp-lead {
    font-size: 16px;
  }

  .lp-cta .lp-btn {
    flex: 1 1 100%;
  }

  .lp-hero .lp-phone {
    right: -4px;
    width: 34%;
    border-width: 5px;
    border-radius: 22px;
  }

  .lp-strip-grid {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .lp-section {
    padding: 72px 0;
  }

  .lp-section-head {
    margin-bottom: 40px;
  }

  .lp-feature {
    margin-bottom: 72px;
  }

  h3 {
    font-size: 28px;
  }

  .lp-mobile {
    grid-template-columns: 1fr;
  }

  .lp-phone-big {
    width: 220px;
    margin: 0 auto;
  }

  .lp-plan {
    padding: 30px 20px 22px;
  }

  .lp-form {
    padding: 22px 18px;
  }

  .lp-footer a,
  .lp-footer-inner > a,
  .lp-footer-contacts {
    margin-left: 0;
  }
}
</style>
