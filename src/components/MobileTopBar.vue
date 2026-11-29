<template>
  <!-- Телефон: закреплённая шапка — кнопка меню и название раздела -->
  <div v-show="!menuOpen" class="mobile-topbar" :class="{ 'mtb-above': navigating }">
    <MobileMenuButton />
    <button type="button" class="mtb-title" title="Наверх" @click="toTop">{{ title }}</button>
  </div>
</template>

<script setup>
// Закреплённая шапка мобильной версии. Название — по разделу (как в меню),
// а не со страницы: так оно всегда соответствует открытому экрану.
//
// Своя кнопка меню у страниц на телефоне скрыта (стили ниже); заголовок
// страницы, совпадающий с названием раздела («Мои Ссылки», «Справочник»),
// тоже скрываем — чтобы не дублировался. Заголовки вроде «Редактировать
// работу» или названия заметки/отчёта остаются на месте.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { storeToRefs } from 'pinia'
import MobileMenuButton from '@/components/MobileMenuButton.vue'
import { useMobileMenu } from '@/stores/mobileMenu.js'
import { isImpersonating } from '@/services/auth.js'

// вход администратора в чужой профиль: сверху его плашка (Home.vue, 44px) — шапка под ней
document.documentElement.classList.toggle('mtb-imp', isImpersonating())

const TITLES = {
  dashboard: 'Мои работы',
  'edit-work': 'Мои работы',
  collection: 'Мои Ссылки',
  'edit-collection': 'Мои Ссылки',
  exhibition: 'Мои Выставки',
  'edit-exhibition': 'Мои Выставки',
  artists: 'Мои художники',
  artist: 'Мои художники',
  portfolio: 'Мои художники',
  bio: 'Биография',
  'edit-bio': 'Биография',
  cv: 'Резюме',
  'edit-cv': 'Резюме',
  reference: 'Справочник',
  contacts: 'Контакты',
  'edit-contact': 'Контакты',
  reports: 'Отчёты',
  report: 'Отчёты',
  notifications: 'Уведомления',
  'task-boards': 'Задачи',
  'task-board': 'Задачи',
  notes: 'Заметки',
  note: 'Заметки',
  inventories: 'Инвентаризация',
  inventory: 'Инвентаризация',
  profile: 'Профиль',
  backup: 'Бекап',
  history: 'История изменений',
  'admin-panel': 'Админ-панель',
}

const route = useRoute()
const { open: menuOpen } = storeToRefs(useMobileMenu())
const title = computed(() => TITLES[route.name] || 'ArtCRM')

const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

// Пока новая страница въезжает (анимация перехода, z-index 1300), шапка
// должна оставаться поверх неё, иначе на мгновение пропадает
const navigating = ref(false)
let navTimer = 0

// Заголовок страницы, повторяющий название раздела, — скрыть
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase()
function hideDuplicateHeading() {
  const want = norm(title.value)
  for (const btn of document.querySelectorAll('.mobile-nav-page .mobile-menu-btn')) {
    if (btn.closest('.mobile-nav-leave-active')) continue
    const row = btn.parentElement
    const heading = row?.querySelector(':scope > h1, :scope > h2, :scope > h3')
    if (!heading || norm(heading.textContent) !== want) continue
    // в строке больше ничего нет (только кнопка меню и заголовок) — скрыть строку целиком
    const others = [...row.children].filter(el => el !== btn && el !== heading && el.offsetParent !== null)
    ;(others.length ? heading : row).setAttribute('data-mtb-hidden', '')
  }
}
let dupTimers = []
function scheduleDuplicateCheck() {
  dupTimers.forEach(clearTimeout)
  dupTimers = [0, 300, 800, 1600].map(ms => setTimeout(hideDuplicateHeading, ms))
}

watch(() => route.fullPath, () => {
  navigating.value = true
  clearTimeout(navTimer)
  navTimer = setTimeout(() => { navigating.value = false }, 600)
  nextTick(scheduleDuplicateCheck)
}, { immediate: true })

onBeforeUnmount(() => {
  clearTimeout(navTimer)
  dupTimers.forEach(clearTimeout)
})
</script>

<style scoped>
.mobile-topbar {
  display: none;
}

@media (max-width: 768px) {
  .mobile-topbar {
    position: fixed;
    top: var(--mtb-banner); /* под плашкой «Вы вошли как…» (вход администратора в чужой профиль) */
    left: 0;
    right: 0;
    z-index: 900; /* под модалками и шторками (1000+), над содержимым */
    display: flex;
    align-items: center;
    gap: 2px;
    height: var(--mtb-height);
    padding: env(safe-area-inset-top) 12px 0;
    background: rgba(247, 245, 240, 0.97);
    border-bottom: 1px solid rgba(138, 109, 47, 0.25);
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
  }

  .mobile-topbar.mtb-above {
    z-index: 1350;
  }

  .mtb-title {
    flex: 1;
    min-width: 0;
    padding: 0;
    overflow: hidden;
    font-family: 'Cormorant Garamond', serif;
    font-size: 22px;
    font-weight: 600;
    line-height: 1.2;
    color: #211f1a;
    text-align: left;
    white-space: nowrap;
    text-overflow: ellipsis;
    background: none;
    border: 0;
    cursor: pointer;
  }
}
</style>

<style>
/* Высота закреплённой шапки — для отступа содержимого и закреплённых сверху панелей */
:root {
  --mtb-banner: 0px; /* плашка «Вы вошли как…» */
  --mtb-height: 0px; /* сама шапка */
  --mtb-offset: 0px; /* обе вместе — отступ для закреплённых сверху панелей */
}

:root.mtb-imp {
  --mtb-banner: 44px;
}

@media (max-width: 768px) {
  :root {
    --mtb-height: calc(56px + env(safe-area-inset-top));
    --mtb-offset: calc(var(--mtb-banner) + var(--mtb-height));
  }

  :root.mtb-imp {
    --mtb-offset: calc(44px + var(--mtb-height));
  }

  /* своя кнопка меню у страниц не нужна — она в закреплённой шапке */
  .mobile-nav-page .mobile-menu-btn {
    display: none !important;
  }

  [data-mtb-hidden] {
    display: none !important;
  }
}
</style>
