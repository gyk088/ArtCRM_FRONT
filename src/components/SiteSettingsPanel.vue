<template>
  <div class="ss-panel">
    <div class="ss-toolbar">
      <span v-if="anyDirty" class="ss-dirty-all"><ExclamationCircleOutlined /> Есть несохранённые изменения</span>
      <a class="ss-link" href="/landing" target="_blank" rel="noopener">Открыть лендинг ↗</a>
    </div>

    <a-spin :spinning="loading && !loaded">
      <a-alert v-if="loadError" type="error" show-icon :message="loadError" class="ss-block">
        <template #action><a-button size="small" @click="load">Ещё раз</a-button></template>
      </a-alert>

      <template v-if="loaded">
        <!-- ============ Лендинг и цены ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Лендинг и цены</h3>
            <a-tag v-if="dirty.landing" color="orange">не сохранено</a-tag>
          </header>

          <div class="ss-grid">
            <label class="ss-field">
              <span class="ss-label">Лендинг</span>
              <a-switch v-model:checked="draft.landing.enabled" checked-children="включён" un-checked-children="выключен" />
              <span class="ss-hint">Выключен — адрес /landing открывает вход (вам, супер-админу, лендинг остаётся виден).</span>
            </label>
            <label class="ss-field">
              <span class="ss-label">Что открывается на главной (artcrm…/) без входа</span>
              <a-radio-group v-model:value="draft.landing.home" :disabled="!draft.landing.enabled">
                <a-radio-button value="auth">Вход</a-radio-button>
                <a-radio-button value="landing">Лендинг</a-radio-button>
              </a-radio-group>
            </label>
          </div>

          <h4 class="ss-sub">Валюта</h4>
          <div class="ss-grid">
            <label class="ss-field">
              <span class="ss-label">Валюта цен</span>
              <a-select v-model:value="draft.pricing.currency" :options="currencyOptions" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Знак валюты</span>
              <a-radio-group v-model:value="draft.pricing.symbolPosition">
                <a-radio-button value="before">{{ symbol }}3 — перед числом</a-radio-button>
                <a-radio-button value="after">3 {{ symbol }} — после</a-radio-button>
              </a-radio-group>
            </label>
          </div>

          <h4 class="ss-sub">Цены за месяц</h4>
          <div class="ss-grid ss-grid-3">
            <label class="ss-field">
              <span class="ss-label">Художник</span>
              <a-input-number v-model:value="draft.pricing.artist" :min="0" :max="1000000" :precision="2" class="ss-num" :addon-after="symbol" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Менеджер, до N художников</span>
              <a-input-number v-model:value="draft.pricing.manager" :min="0" :max="1000000" :precision="2" class="ss-num" :addon-after="symbol" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Лимит художников (N)</span>
              <a-input-number v-model:value="draft.pricing.managerLimit" :min="1" :max="100000" :precision="0" class="ss-num" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Менеджер без ограничений</span>
              <a-input-number v-model:value="draft.pricing.managerUnlimited" :min="0" :max="1000000" :precision="2" class="ss-num" :addon-after="symbol" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Галерея</span>
              <a-input-number v-model:value="draft.pricing.gallery" :min="0" :max="1000000" :precision="2" class="ss-num" :addon-after="symbol" />
            </label>
            <label class="ss-field">
              <span class="ss-label">+ за каждого менеджера галереи</span>
              <a-input-number v-model:value="draft.pricing.galleryManager" :min="0" :max="1000000" :precision="2" class="ss-num" :addon-after="symbol" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Менеджеров в калькуляторе</span>
              <a-input-number v-model:value="draft.pricing.galleryManagersDefault" :min="0" :max="99" :precision="0" class="ss-num" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Коллекционер (своя валюта)</span>
              <a-input-group compact class="ss-collector">
                <a-input-number v-model:value="draft.pricing.collector" :min="0" :max="1000000" :precision="2" style="width: 60%" />
                <a-select v-model:value="draft.pricing.collectorCurrency" :options="currencyCodeOptions" style="width: 40%" />
              </a-input-group>
            </label>
          </div>
          <p class="ss-preview">
            На лендинге: художник <b>{{ fmt(draft.pricing.artist) }}</b> ·
            менеджер <b>{{ fmt(draft.pricing.manager) }}</b> (до {{ draft.pricing.managerLimit }}) / <b>{{ fmt(draft.pricing.managerUnlimited) }}</b> ·
            галерея <b>{{ fmt(draft.pricing.gallery) }}</b> + {{ fmt(draft.pricing.galleryManager) }} × менеджеры
            (при {{ draft.pricing.galleryManagersDefault }} — {{ fmt(galleryExample) }}) ·
            коллекционер <b>{{ fmtCollector }}</b>
          </p>

          <footer class="ss-card-foot">
            <a-button :disabled="!custom.landing && !custom.pricing" @click="resetSection('landing')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.landing" :loading="saving === 'landing'" @click="saveSection('landing')">Сохранить</a-button>
          </footer>
        </section>

        <!-- ============ Тексты лендинга ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Тексты лендинга</h3>
            <a-tag v-if="dirty.texts" color="orange">не сохранено</a-tag>
          </header>
          <p class="ss-hint ss-hint-block">
            Обычный текст, без оформления. В любом тексте можно писать подстановки — на лендинге они заменяются текущими ценами:
            <span v-for="[code, what] in PLACEHOLDERS" :key="code" class="ss-ph" :title="what"><code>{{ code }}</code> — {{ what }}</span>
          </p>

          <a-collapse v-model:active-key="textsOpen" class="ss-collapse">
            <a-collapse-panel key="hero" header="Первый экран">
              <div class="ss-stack">
                <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.hero.eyebrow" :maxlength="200" /></label>
                <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.hero.title" :maxlength="300" /></label>
                <label class="ss-field"><span class="ss-label">Подзаголовок</span><a-textarea v-model:value="tx.hero.lead" :auto-size="{ minRows: 3, maxRows: 8 }" :maxlength="1500" /></label>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Кнопка заявки</span><a-input v-model:value="tx.hero.cta" :maxlength="60" /></label>
                  <label class="ss-field"><span class="ss-label">Кнопка тарифов</span><a-input v-model:value="tx.hero.ctaPricing" :maxlength="60" /></label>
                </div>
              </div>
            </a-collapse-panel>

            <a-collapse-panel key="results" header="Пробный период и выгоды в цифрах (самый первый экран)">
              <div class="ss-stack">
                <label class="ss-field"><span class="ss-label">Пробный период — заголовок плашки (пусто — плашки нет)</span><a-input v-model:value="tx.results.trialTitle" :maxlength="120" /></label>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Пробный период — пояснение</span><a-input v-model:value="tx.results.trialText" :maxlength="300" /></label>
                  <label class="ss-field"><span class="ss-label">Пробный период — кнопка (пусто — без кнопки)</span><a-input v-model:value="tx.results.trialCta" :maxlength="60" /></label>
                </div>
              </div>
              <div class="ss-grid">
                <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.results.eyebrow" :maxlength="200" /></label>
                <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.results.title" :maxlength="300" /></label>
              </div>
              <div v-for="(r, i) in tx.results.items" :key="i" class="ss-item">
                <div class="ss-item-head">
                  <span class="ss-item-num">{{ i + 1 }}</span>
                  <b class="ss-item-title">{{ [r.value, r.title].filter(Boolean).join(' ') || 'Новая выгода' }}</b>
                  <a-button size="small" :disabled="i === 0" title="Выше" @click="move(tx.results.items, i, -1)"><ArrowUpOutlined /></a-button>
                  <a-button size="small" :disabled="i === tx.results.items.length - 1" title="Ниже" @click="move(tx.results.items, i, 1)"><ArrowDownOutlined /></a-button>
                  <a-button size="small" danger title="Убрать" @click="tx.results.items.splice(i, 1)"><DeleteOutlined /></a-button>
                </div>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Цифра (крупно)</span><a-input v-model:value="r.value" :maxlength="20" placeholder="+70%" /></label>
                  <label class="ss-field"><span class="ss-label">Что это</span><a-input v-model:value="r.title" :maxlength="80" placeholder="к скорости работы" /></label>
                </div>
                <label class="ss-field"><span class="ss-label">Пояснение</span><a-input v-model:value="r.text" :maxlength="250" /></label>
              </div>
              <a-button :disabled="tx.results.items.length >= 12" @click="tx.results.items.push({ value: '', title: '', text: '' })"><PlusOutlined /> Добавить выгоду</a-button>
              <p v-if="!tx.results.items.length" class="ss-hint">Нет выгод — блок на лендинге не показывается.</p>
            </a-collapse-panel>

            <a-collapse-panel key="benefits" header="Полоса преимуществ (4 пункта под первым экраном)">
              <div class="ss-grid">
                <div v-for="(b, i) in tx.benefits" :key="i" class="ss-pair">
                  <a-input v-model:value="b.title" :maxlength="80" :placeholder="`Пункт ${i + 1}`" />
                  <a-input v-model:value="b.text" :maxlength="120" placeholder="Пояснение" />
                </div>
              </div>
            </a-collapse-panel>

            <a-collapse-panel key="features" header="Возможности — разделы со скриншотами">
              <div class="ss-grid">
                <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.featuresHead.eyebrow" :maxlength="200" /></label>
                <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.featuresHead.title" :maxlength="300" /></label>
              </div>
              <div v-for="(feat, i) in tx.features" :key="feat.id || i" class="ss-item" :class="{ 'ss-item-off': feat.hidden }">
                <div class="ss-item-head">
                  <span class="ss-item-num">{{ i + 1 }}</span>
                  <b class="ss-item-title">{{ feat.title || 'Без названия' }}</b>
                  <a-switch :checked="!feat.hidden" size="small" @change="(v) => (feat.hidden = !v)" />
                  <span class="ss-item-state">{{ feat.hidden ? 'скрыт' : 'показан' }}</span>
                  <a-button size="small" :disabled="i === 0" title="Выше" @click="move(tx.features, i, -1)"><ArrowUpOutlined /></a-button>
                  <a-button size="small" :disabled="i === tx.features.length - 1" title="Ниже" @click="move(tx.features, i, 1)"><ArrowDownOutlined /></a-button>
                </div>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="feat.title" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">Скриншот</span><a-select v-model:value="feat.img" :options="LANDING_IMAGES" /></label>
                </div>
                <label class="ss-field"><span class="ss-label">Описание</span><a-textarea v-model:value="feat.text" :auto-size="{ minRows: 2, maxRows: 8 }" :maxlength="1500" /></label>
                <label class="ss-field"><span class="ss-label">Пункты — один на строку</span><LinesInput v-model:value="feat.items" /></label>
              </div>
            </a-collapse-panel>

            <a-collapse-panel key="mobile" header="Блок «Телефон и без интернета»">
              <div class="ss-stack">
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.mobile.eyebrow" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.mobile.title" :maxlength="300" /></label>
                </div>
                <label class="ss-field"><span class="ss-label">Текст</span><a-textarea v-model:value="tx.mobile.text" :auto-size="{ minRows: 3, maxRows: 8 }" :maxlength="1500" /></label>
                <label class="ss-field"><span class="ss-label">Пункты — один на строку</span><LinesInput v-model:value="tx.mobile.items" /></label>
              </div>
            </a-collapse-panel>

            <a-collapse-panel key="pricing" header="Тарифы — тексты карточек">
              <div class="ss-stack">
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.pricing.eyebrow" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.pricing.title" :maxlength="300" /></label>
                </div>
                <label class="ss-field"><span class="ss-label">Пояснение под заголовком</span><a-input v-model:value="tx.pricing.sub" :maxlength="500" /></label>

                <div class="ss-plans">
                  <div class="ss-plan">
                    <h5>Художник · {{ fmt(draft.pricing.artist) }}</h5>
                    <label class="ss-field"><span class="ss-label">Название</span><a-input v-model:value="tx.pricing.artist.name" :maxlength="60" /></label>
                    <label class="ss-field"><span class="ss-label">Для кого</span><a-input v-model:value="tx.pricing.artist.for" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Пункты</span><LinesInput v-model:value="tx.pricing.artist.items" /></label>
                  </div>
                  <div class="ss-plan">
                    <h5>Менеджер · {{ fmt(draft.pricing.manager) }} / {{ fmt(draft.pricing.managerUnlimited) }}</h5>
                    <label class="ss-field"><span class="ss-label">Название</span><a-input v-model:value="tx.pricing.manager.name" :maxlength="60" /></label>
                    <label class="ss-field"><span class="ss-label">Для кого</span><a-input v-model:value="tx.pricing.manager.for" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Плашка (пусто — без неё)</span><a-input v-model:value="tx.pricing.manager.badge" :maxlength="40" /></label>
                    <label class="ss-field"><span class="ss-label">Первый пункт — с лимитом</span><a-input v-model:value="tx.pricing.manager.limitedItem" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Первый пункт — без ограничений</span><a-input v-model:value="tx.pricing.manager.unlimitedItem" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Остальные пункты</span><LinesInput v-model:value="tx.pricing.manager.items" /></label>
                  </div>
                  <div class="ss-plan">
                    <h5>Коллекционер · {{ fmtCollector }}</h5>
                    <label class="ss-field"><span class="ss-label">Название</span><a-input v-model:value="tx.pricing.collector.name" :maxlength="60" /></label>
                    <label class="ss-field"><span class="ss-label">Для кого</span><a-input v-model:value="tx.pricing.collector.for" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Пункты</span><LinesInput v-model:value="tx.pricing.collector.items" /></label>
                  </div>
                  <div class="ss-plan">
                    <h5>Галерея · {{ fmt(draft.pricing.gallery) }}</h5>
                    <label class="ss-field"><span class="ss-label">Название</span><a-input v-model:value="tx.pricing.gallery.name" :maxlength="60" /></label>
                    <label class="ss-field"><span class="ss-label">Для кого</span><a-input v-model:value="tx.pricing.gallery.for" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Строка под ценой</span><a-input v-model:value="tx.pricing.gallery.extra" :maxlength="200" /></label>
                    <label class="ss-field"><span class="ss-label">Пункты</span><LinesInput v-model:value="tx.pricing.gallery.items" /></label>
                  </div>
                </div>
              </div>
            </a-collapse-panel>

            <a-collapse-panel key="faq" header="Частые вопросы">
              <label class="ss-field"><span class="ss-label">Заголовок блока</span><a-input v-model:value="tx.faqTitle" :maxlength="200" /></label>
              <div v-for="(q, i) in tx.faq" :key="i" class="ss-item">
                <div class="ss-item-head">
                  <span class="ss-item-num">{{ i + 1 }}</span>
                  <b class="ss-item-title">{{ q.q || 'Новый вопрос' }}</b>
                  <a-button size="small" :disabled="i === 0" title="Выше" @click="move(tx.faq, i, -1)"><ArrowUpOutlined /></a-button>
                  <a-button size="small" :disabled="i === tx.faq.length - 1" title="Ниже" @click="move(tx.faq, i, 1)"><ArrowDownOutlined /></a-button>
                  <a-button size="small" danger title="Убрать вопрос" @click="tx.faq.splice(i, 1)"><DeleteOutlined /></a-button>
                </div>
                <label class="ss-field"><span class="ss-label">Вопрос</span><a-input v-model:value="q.q" :maxlength="300" /></label>
                <label class="ss-field"><span class="ss-label">Ответ</span><a-textarea v-model:value="q.a" :auto-size="{ minRows: 2, maxRows: 8 }" :maxlength="2000" /></label>
              </div>
              <a-button :disabled="tx.faq.length >= 30" @click="tx.faq.push({ q: '', a: '' })"><PlusOutlined /> Добавить вопрос</a-button>
              <p v-if="!tx.faq.length" class="ss-hint">Нет вопросов — блок на лендинге не показывается.</p>
            </a-collapse-panel>

            <a-collapse-panel key="contact" header="Заявка и подвал">
              <div class="ss-stack">
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Надпись над заголовком</span><a-input v-model:value="tx.contact.eyebrow" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">Заголовок</span><a-input v-model:value="tx.contact.title" :maxlength="300" /></label>
                </div>
                <label class="ss-field"><span class="ss-label">Текст рядом с формой</span><a-textarea v-model:value="tx.contact.text" :auto-size="{ minRows: 2, maxRows: 6 }" :maxlength="1000" /></label>
                <label class="ss-field"><span class="ss-label">Мелкий текст под кнопкой (пусто — без него)</span><a-input v-model:value="tx.contact.note" :maxlength="400" /></label>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">После отправки — заголовок</span><a-input v-model:value="tx.contact.sentTitle" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">После отправки — текст ({name} — имя)</span><a-input v-model:value="tx.contact.sentText" :maxlength="400" /></label>
                </div>
                <div class="ss-grid">
                  <label class="ss-field"><span class="ss-label">Подвал: после «© {{ year }}»</span><a-input v-model:value="tx.footer.copyright" :maxlength="200" /></label>
                  <label class="ss-field"><span class="ss-label">Подвал: ссылка на вход</span><a-input v-model:value="tx.footer.login" :maxlength="60" /></label>
                </div>
              </div>
            </a-collapse-panel>
          </a-collapse>

          <footer class="ss-card-foot">
            <a-button :disabled="!custom.texts" @click="resetSection('texts')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.texts" :loading="saving === 'texts'" @click="saveSection('texts')">Сохранить</a-button>
          </footer>
        </section>

        <!-- ============ Контакты ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Контакты</h3>
            <a-tag v-if="dirty.contacts" color="orange">не сохранено</a-tag>
          </header>
          <p class="ss-hint ss-hint-block">Показываются на лендинге рядом с формой заявки и в подвале. Пустое поле — не показывается.</p>
          <div class="ss-grid ss-grid-3">
            <label class="ss-field"><span class="ss-label">Email</span><a-input v-model:value="draft.contacts.email" :maxlength="200" placeholder="hello@example.com" /></label>
            <label class="ss-field"><span class="ss-label">Telegram</span><a-input v-model:value="draft.contacts.telegram" :maxlength="100" placeholder="@username" /></label>
            <label class="ss-field"><span class="ss-label">Телефон</span><a-input v-model:value="draft.contacts.phone" :maxlength="40" placeholder="+7 900 000-00-00" /></label>
          </div>
          <footer class="ss-card-foot">
            <a-button :disabled="!custom.contacts" @click="resetSection('contacts')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.contacts" :loading="saving === 'contacts'" @click="saveSection('contacts')">Сохранить</a-button>
          </footer>
        </section>

        <!-- ============ Регистрация и доступ ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Регистрация и доступ</h3>
            <a-tag v-if="dirty.access" color="orange">не сохранено</a-tag>
          </header>

          <label class="ss-field">
            <span class="ss-label">Кто может создать аккаунт</span>
            <a-radio-group v-model:value="draft.registration.mode" class="ss-radios">
              <a-radio value="open">Все — кнопка «Создать аккаунт» на странице входа</a-radio>
              <a-radio value="invite">Только по пригласительной ссылке галереи</a-radio>
              <a-radio value="closed">Никто — регистрация закрыта (и по приглашениям тоже)</a-radio>
            </a-radio-group>
            <span class="ss-hint">Пользователей по-прежнему можно создавать во вкладке «Пользователи».</span>
          </label>

          <label v-if="draft.registration.mode === 'open'" class="ss-field">
            <span class="ss-label">Кем можно зарегистрироваться самому</span>
            <a-checkbox-group v-model:value="draft.registration.roles" :options="roleOptions" />
            <span v-if="draft.registration.roles.includes('manager')" class="ss-hint">
              Менеджеру после регистрации выставьте лимит художников во вкладке «Пользователи» — по умолчанию он 0.
            </span>
          </label>

          <h4 class="ss-sub">Технические работы</h4>
          <label class="ss-field">
            <a-switch v-model:checked="draft.maintenance.enabled" checked-children="идут работы" un-checked-children="выключено" />
            <span class="ss-hint">
              Пока включено, все, кроме вас, видят экран «Ведутся технические работы». Изменения пользователей не теряются:
              копятся на их устройствах и отправятся после. Лендинг, публичные ссылки для клиентов и вход работают.
            </span>
          </label>
          <label class="ss-field">
            <span class="ss-label">Текст на экране</span>
            <a-textarea v-model:value="draft.maintenance.text" :auto-size="{ minRows: 2, maxRows: 6 }" :maxlength="1000" />
          </label>

          <footer class="ss-card-foot">
            <a-button :disabled="!custom.registration && !custom.maintenance" @click="resetSection('access')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.access" :loading="saving === 'access'" @click="saveSection('access')">Сохранить</a-button>
          </footer>
        </section>

        <!-- ============ Объявление ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Объявление для всех пользователей</h3>
            <a-tag v-if="dirty.announcement" color="orange">не сохранено</a-tag>
          </header>
          <p class="ss-hint ss-hint-block">
            Плашка вверху приложения у всех, кто вошёл. Пользователь может закрыть её крестиком — после
            сохранения нового текста она покажется снова.
          </p>
          <div class="ss-grid">
            <label class="ss-field">
              <span class="ss-label">Показывать</span>
              <a-switch v-model:checked="draft.announcement.enabled" checked-children="да" un-checked-children="нет" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Вид</span>
              <a-radio-group v-model:value="draft.announcement.type">
                <a-radio-button value="info">Информация</a-radio-button>
                <a-radio-button value="warning">Важное</a-radio-button>
              </a-radio-group>
            </label>
          </div>
          <label class="ss-field">
            <span class="ss-label">Текст</span>
            <a-textarea v-model:value="draft.announcement.text" :auto-size="{ minRows: 2, maxRows: 5 }" :maxlength="500" show-count placeholder="Например: сегодня с 22:00 до 22:30 — обновление, приложение может быть недоступно" />
          </label>
          <footer class="ss-card-foot">
            <a-button :disabled="!custom.announcement" @click="resetSection('announcement')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.announcement" :loading="saving === 'announcement'" @click="saveSection('announcement')">Сохранить</a-button>
          </footer>
        </section>

        <!-- ============ Уведомления о заявках ============ -->
        <section class="ss-card">
          <header class="ss-card-head">
            <h3>Уведомления о заявках</h3>
            <a-tag v-if="dirty.notify" color="orange">не сохранено</a-tag>
          </header>
          <p class="ss-hint ss-hint-block">Куда сообщать о новой заявке с лендинга. Заявки в любом случае видны во вкладке «Заявки».</p>

          <h4 class="ss-sub">Email</h4>
          <label class="ss-field">
            <a-switch v-model:checked="draft.notify.emailEnabled" checked-children="включено" un-checked-children="выключено" />
          </label>
          <label class="ss-field">
            <span class="ss-label">Адреса через запятую</span>
            <a-input v-model:value="draft.notify.emails" :maxlength="1000" placeholder="sales@example.com, owner@example.com" />
          </label>
          <div class="ss-actions">
            <a-button :loading="testing === 'email'" @click="testEmail"><MailOutlined /> Отправить тестовое письмо</a-button>
            <span class="ss-hint">Придёт на адреса выше (или на ваш email, если поле пустое). Так же проверяется почта сайта (восстановление пароля).</span>
          </div>

          <h4 class="ss-sub">Telegram</h4>
          <label class="ss-field">
            <a-switch v-model:checked="draft.notify.telegramEnabled" checked-children="включено" un-checked-children="выключено" />
          </label>
          <div class="ss-grid">
            <label class="ss-field">
              <span class="ss-label">Токен бота</span>
              <a-input-password v-model:value="draft.notify.telegramToken" :maxlength="200" placeholder="123456789:AA…" autocomplete="off" />
            </label>
            <label class="ss-field">
              <span class="ss-label">Chat ID</span>
              <a-input v-model:value="draft.notify.telegramChatId" :maxlength="64" placeholder="123456789 или -100…" />
            </label>
          </div>
          <details class="ss-howto">
            <summary>Как получить токен и Chat ID</summary>
            <ol>
              <li>В Telegram откройте @BotFather → /newbot — он выдаст токен бота.</li>
              <li>Напишите своему боту любое сообщение (или добавьте его в группу и напишите там).</li>
              <li>Откройте в браузере api.telegram.org/bot<i>ТОКЕН</i>/getUpdates — число в "chat":{"id": …} и есть Chat ID.</li>
            </ol>
          </details>
          <div class="ss-actions">
            <a-button :loading="testing === 'telegram'" :disabled="!draft.notify.telegramToken || !draft.notify.telegramChatId" @click="testTelegram">
              <SendOutlined /> Проверить Telegram
            </a-button>
          </div>

          <footer class="ss-card-foot">
            <a-button :disabled="!custom.notify" @click="resetSection('notify')">Вернуть по умолчанию</a-button>
            <a-button type="primary" :disabled="!dirty.notify" :loading="saving === 'notify'" @click="saveSection('notify')">Сохранить</a-button>
          </footer>
        </section>
      </template>
    </a-spin>
  </div>
</template>

<script setup>
// Админ-панель → «Настройки сайта» (только супер-админ). Бэкенд — SettingService:
// GET/PUT /api/v1/admin/settings, null у группы — «Вернуть по умолчанию».
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { Modal, message } from 'ant-design-vue'
import {
  ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, ExclamationCircleOutlined,
  MailOutlined, PlusOutlined, SendOutlined,
} from '@ant-design/icons-vue'
import apiClient from '@/services/api.js'
import LinesInput from '@/components/LinesInput.vue'
import { CURRENCIES, PLACEHOLDERS, formatPrice, loadSiteSettings } from '@/services/siteSettings.js'
import { DEFAULT_TEXTS, LANDING_IMAGES, resolveTexts } from '@/services/siteTexts.js'

// раздел экрана → группы настроек на сервере
const SECTIONS = {
  landing: ['landing', 'pricing'],
  texts: ['texts'],
  contacts: ['contacts'],
  access: ['registration', 'maintenance'],
  announcement: ['announcement'],
  notify: ['notify'],
}
const SECTION_TITLES = {
  landing: 'Лендинг и цены',
  texts: 'Тексты лендинга',
  contacts: 'Контакты',
  access: 'Регистрация и доступ',
  announcement: 'Объявление',
  notify: 'Уведомления о заявках',
}

const loading = ref(false)
const loaded = ref(false)
const loadError = ref('')
const saving = ref('')
const testing = ref('')
const textsOpen = ref([])
const year = new Date().getFullYear()

const saved = ref({}) // значения с сервера
const custom = ref({}) // группа сохранена (не по умолчанию)
const draft = reactive({})
const tx = ref(resolveTexts(null)) // тексты: полный набор полей для редактирования

const clone = (v) => JSON.parse(JSON.stringify(v ?? null))

const currencyOptions = Object.entries(CURRENCIES).map(([value, c]) => ({ value, label: c.label }))
const roleOptions = [
  { value: 'artist', label: 'Художник' },
  { value: 'manager', label: 'Арт-менеджер' },
]
const symbol = computed(() => (CURRENCIES[draft.pricing?.currency] || CURRENCIES.USD).symbol)
const fmt = (n) => formatPrice(n ?? 0, draft.pricing)
const fmtCollector = computed(() => formatPrice(draft.pricing?.collector ?? 0, draft.pricing, draft.pricing?.collectorCurrency || 'RUB'))
const currencyCodeOptions = Object.entries(CURRENCIES).map(([value, c]) => ({ value, label: `${value} ${c.symbol}` }))
const galleryExample = computed(() =>
  (draft.pricing?.gallery || 0) + (draft.pricing?.galleryManager || 0) * (draft.pricing?.galleryManagersDefault || 0))

// === Тексты: на сервер — только разделы, отличающиеся от значений по умолчанию ===
function cleanList(arr) {
  return (arr || []).map(s => String(s ?? '').trim()).filter(Boolean)
}
function cleanTexts(t) {
  const c = clone(t)
  c.features.forEach(f => { f.items = cleanList(f.items) })
  c.mobile.items = cleanList(c.mobile.items)
  for (const k of ['artist', 'manager', 'gallery', 'collector']) c.pricing[k].items = cleanList(c.pricing[k].items)
  c.faq = c.faq.map(q => ({ q: String(q.q || '').trim(), a: String(q.a || '').trim() })).filter(q => q.q)
  return c
}
function textsPayload() {
  const c = cleanTexts(tx.value)
  const out = {}
  for (const k of Object.keys(DEFAULT_TEXTS)) {
    if (JSON.stringify(c[k]) !== JSON.stringify(DEFAULT_TEXTS[k])) out[k] = c[k]
  }
  return Object.keys(out).length ? out : null
}
const savedTextsJson = ref('null')

const dirty = computed(() => {
  const d = {}
  for (const [sec, keys] of Object.entries(SECTIONS)) {
    if (sec === 'texts') d.texts = JSON.stringify(textsPayload()) !== savedTextsJson.value
    else d[sec] = keys.some(k => JSON.stringify(draft[k]) !== JSON.stringify(saved.value[k]))
  }
  return d
})
const anyDirty = computed(() => Object.values(dirty.value).some(Boolean))

function apply(data, onlyKeys = null) {
  const keys = onlyKeys || Object.keys(data.values)
  for (const k of keys) {
    saved.value[k] = clone(data.values[k])
    if (k === 'texts') {
      tx.value = resolveTexts(data.values.texts)
      savedTextsJson.value = JSON.stringify(textsPayload())
    } else {
      draft[k] = clone(data.values[k])
    }
  }
  custom.value = data.custom
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await apiClient.get('/api/v1/admin/settings', { offlineCache: false })
    apply(data)
    loaded.value = true
  } catch (e) {
    loadError.value = e?.response?.data?.error || 'Не удалось загрузить настройки'
  } finally {
    loading.value = false
  }
}

async function put(section, body) {
  saving.value = section
  try {
    const { data } = await apiClient.put('/api/v1/admin/settings', body, { offlineQueue: false })
    apply(data, SECTIONS[section])
    loadSiteSettings(true) // лендинг и объявление в этой вкладке — сразу с новыми значениями
    return true
  } catch (e) {
    message.error(e?.response?.data?.error || 'Не удалось сохранить')
    return false
  } finally {
    saving.value = ''
  }
}

async function saveSection(section) {
  const body = {}
  for (const k of SECTIONS[section]) body[k] = k === 'texts' ? textsPayload() : clone(draft[k])
  if (await put(section, body)) message.success(`«${SECTION_TITLES[section]}» сохранено`)
}

function resetSection(section) {
  Modal.confirm({
    title: `Вернуть «${SECTION_TITLES[section]}» по умолчанию?`,
    content: 'Сохранённые значения этого раздела будут заменены исходными.',
    okText: 'Вернуть',
    cancelText: 'Отмена',
    onOk: async () => {
      const body = Object.fromEntries(SECTIONS[section].map(k => [k, null]))
      if (await put(section, body)) message.success('Возвращено по умолчанию')
    },
  })
}

function move(list, i, dir) {
  const j = i + dir
  if (j < 0 || j >= list.length) return
  const [x] = list.splice(i, 1)
  list.splice(j, 0, x)
}

// === Проверка почты и Telegram ===
async function testEmail() {
  testing.value = 'email'
  try {
    const { data } = await apiClient.post('/api/v1/admin/settings/test-email', { to: draft.notify.emails || undefined }, { offlineQueue: false })
    message.success(`Письмо отправлено: ${data.to}`)
  } catch (e) {
    message.error(e?.response?.data?.error || 'Не удалось отправить письмо', 6)
  } finally {
    testing.value = ''
  }
}

async function testTelegram() {
  testing.value = 'telegram'
  try {
    await apiClient.post('/api/v1/admin/settings/test-telegram', {
      telegramToken: draft.notify.telegramToken,
      telegramChatId: draft.notify.telegramChatId,
    }, { offlineQueue: false })
    message.success('Сообщение отправлено в Telegram')
  } catch (e) {
    message.error(e?.response?.data?.error || 'Не удалось отправить в Telegram', 6)
  } finally {
    testing.value = ''
  }
}

// === Несохранённые изменения ===
const onBeforeUnload = (e) => {
  if (!anyDirty.value) return
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => {
  load()
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
onBeforeRouteLeave(() => {
  if (!anyDirty.value) return true
  return new Promise((resolve) => {
    Modal.confirm({
      title: 'Уйти без сохранения?',
      content: 'В «Настройках сайта» есть несохранённые изменения — они пропадут.',
      okText: 'Уйти',
      cancelText: 'Остаться',
      zIndex: 1300,
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    })
  })
})

defineExpose({ anyDirty })
</script>

<style scoped>
.ss-panel {
  max-width: 980px;
}

.ss-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.ss-dirty-all {
  font-size: 13px;
  color: #b4690e;
}

.ss-link {
  margin-left: auto;
  color: #8a6d2f;
}

.ss-block {
  margin-bottom: 14px;
}

.ss-card {
  margin-bottom: 18px;
  padding: 18px 20px 16px;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 12px;
}

.ss-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.ss-card-head h3 {
  margin: 0;
  font-family: 'Cormorant Garamond', serif;
  font-size: 22px;
  font-weight: 600;
  color: #211f1a;
}

.ss-sub {
  margin: 18px 0 10px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #8a6d2f;
}

.ss-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
  margin-bottom: 12px;
}

.ss-grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.ss-stack {
  display: flex;
  flex-direction: column;
}

.ss-field {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  margin-bottom: 12px;
}

.ss-grid > .ss-field {
  margin-bottom: 0;
}

.ss-field > :deep(.ant-input),
.ss-field > :deep(.ant-input-affix-wrapper),
.ss-field > :deep(textarea.ant-input),
.ss-field > :deep(.ant-select),
.ss-field > :deep(.ant-input-number),
.ss-field > :deep(.ant-input-number-group-wrapper) {
  width: 100%;
}

.ss-num {
  width: 100%;
}

.ss-label {
  font-size: 13px;
  font-weight: 500;
  color: #3d3a33;
}

.ss-hint {
  font-size: 12px;
  line-height: 1.5;
  color: #7c7669;
}

.ss-hint-block {
  display: block;
  margin: -4px 0 12px;
}

.ss-ph {
  display: inline-block;
  margin: 2px 10px 0 0;
}

.ss-ph code {
  padding: 0 4px;
  font-size: 12px;
  color: #6f581f;
  background: #f6f1e4;
  border-radius: 4px;
}

.ss-preview {
  margin: 4px 0 0;
  padding: 10px 12px;
  font-size: 13px;
  color: #4f4a40;
  background: #fbf8f1;
  border-radius: 8px;
}

.ss-preview b {
  color: #211f1a;
}

.ss-radios {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ss-pair {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ss-collapse {
  background: #fbf8f1;
}

.ss-item {
  margin: 12px 0;
  padding: 12px 14px 2px;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 10px;
}

.ss-item-off {
  background: #f7f6f3;
  border-style: dashed;
}

.ss-item-off .ss-item-title {
  color: #9a958a;
}

.ss-item-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.ss-item-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  font-size: 12px;
  font-weight: 700;
  color: #8a6d2f;
  background: #f6f1e4;
  border-radius: 50%;
}

.ss-item-title {
  flex: 1;
  min-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ss-item-state {
  font-size: 12px;
  color: #7c7669;
}

.ss-plans {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.ss-plan {
  padding: 12px 12px 0;
  background: #fff;
  border: 1px solid #e6e0d2;
  border-radius: 10px;
}

.ss-plan h5 {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: #211f1a;
}

.ss-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 8px;
}

.ss-howto {
  margin: 0 0 12px;
  font-size: 13px;
  color: #4f4a40;
}

.ss-howto summary {
  color: #8a6d2f;
  cursor: pointer;
}

.ss-howto ol {
  margin: 8px 0 0;
  padding-left: 20px;
}

.ss-card-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #efeadf;
}

.ss-card-foot > :deep(.ant-btn) {
  flex: 0 0 auto;
  width: auto;
}

.ss-card-foot :deep(.ant-btn-primary:not(:disabled)),
.ss-card-foot :deep(.ant-btn-primary:not(:disabled):hover) {
  background: #8a6d2f;
  border-color: #8a6d2f;
}

/* нечего сохранять — кнопка явно неактивна */
.ss-card-foot :deep(.ant-btn:disabled) {
  color: #a39d90;
  background: #f1ede4;
  border-color: #e3dccb;
}

/* поле с счётчиком символов, группа галочек — по ширине/слева */
.ss-field > :deep(.ant-input-textarea),
.ss-field > :deep(.ant-input-textarea-show-count) {
  width: 100%;
}

.ss-field > :deep(.ant-checkbox-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  justify-content: flex-start;
  align-self: stretch;
}

@media (max-width: 900px) {
  .ss-plans,
  .ss-grid-3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .ss-card {
    padding: 14px 14px 12px;
  }

  .ss-grid,
  .ss-grid-3,
  .ss-plans {
    grid-template-columns: minmax(0, 1fr);
  }

  .ss-link {
    margin-left: 0;
  }

  .ss-card-foot > :deep(.ant-btn) {
    flex: 1 1 auto;
  }
}
</style>
