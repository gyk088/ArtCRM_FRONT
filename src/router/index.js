import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import { ROLES } from '@/services/const'
import { Layout } from 'ant-design-vue'
import Home from '@/layouts/Home.vue';
import { getToken, getUser } from '@/services/auth'
import { FEATURES } from '@/services/features.js'
import { site, loadSiteSettings } from '@/services/siteSettings.js'

// Настройки сайта для перехода — но не ждать сервер дольше 2,5 с
// (тогда — последние сохранённые на устройстве или значения по умолчанию)
const siteSettingsReady = () => Promise.race([loadSiteSettings(), new Promise(r => setTimeout(r, 2500))])

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      // Вошли — в кабинет; нет — на вход или на лендинг («Настройки сайта» →
      // «Лендинг» → «Что открывается на главной»). Страница сама не
      // показывается: beforeEnter всегда перенаправляет.
      path: '/',
      component: () => import('@/pages/Landing/index.vue'),
      beforeEnter: async () => {
        if (getToken()) return '/home'
        await siteSettingsReady()
        return site.landing.enabled && site.landing.home === 'landing' ? '/landing' : '/auth'
      },
    },
    {
      // Лендинг: возможности, тарифы, заявка (доступен без входа).
      // Выключен в «Настройках сайта» — открывается вход (супер-админу
      // по-прежнему виден — чтобы проверить перед включением).
      path: '/landing',
      name: 'landing',
      component: () => import('@/pages/Landing/index.vue'),
      beforeEnter: async () => {
        await siteSettingsReady()
        if (site.landing.enabled || getUser()?.role === ROLES.SUPER_ADMIN) return true
        return getToken() ? '/home' : '/auth'
      },
      meta: {
        title: 'CRM для галерей, арт-менеджеров и художников',
        layout: 'empty',
      }
    },
    {
      path: '/auth',
      name: 'auth',
      component: () => import('@/pages/Auth/index.vue'),
      meta: {
        title: 'Вход в личный кабинет',
        layout: 'empty',
      }
    },
    {
      path: '/home',
      name: 'home',
      component: Home,
      redirect: '/home/dashboard',
      children: [
      {
        // Инвентаризация: проверки и сканирование штрихкодов (все роли)
        path: 'inventory',
        name: 'inventories',
        component: () => import('@/pages/Inventories/index.vue'),
        meta: { title: 'Инвентаризация' },
      },
      {
        path: 'inventory/:id',
        name: 'inventory',
        component: () => import('@/pages/Inventory/index.vue'),
        meta: { title: 'Инвентаризация' },
      },
      {
        path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/pages/UserPictures/index.vue'),
          meta: {
            title: 'Мои работы',
          },
        }, {
          path: '/home/edit/:id',
          name: 'edit-work',
          component: () => import('@/pages/EditWork/index.vue'),
          meta: { title: 'Редактировать работу' },
        }, {
          path: 'bio',
          name: 'bio',
          component: () => import('@/pages/Bio/index.vue'),
        meta: {
            feature: 'bioCv',
            title: '<Биография>',
          },
      }, {
          path: '/home/bio/:id',
          name: 'edit-bio',
          component: () => import('@/pages/EditBio/index.vue'),
          meta: { title: 'Редактировать биографию', feature: 'bioCv' },
        },{
        path: 'cv',
        name: 'cv',
        component: () => import('@/pages/CV/index.vue'),
        meta: {
            feature: 'bioCv',
            title: '<Резюме>',
          },
      }, {
          path: '/home/cv/:id',
          name: 'edit-cv',
          component: () => import('@/pages/EditCV/index.vue'),
          meta: { title: 'Редактировать резюме', feature: 'bioCv' },
        },{
        path: 'collection',
        name: 'collection',
        component: () => import('@/pages/CollectionList/index.vue'),
        meta: {
            title: '<Мои ссылки>',
          },
      }, {
          path: '/home/collection/:id',
          name: 'edit-collection',
          component: () => import('@/pages/Collection/index.vue'),
          meta: { title: 'Редактировать ссылку' },
        }, {
        path: 'exhibition',
        name: 'exhibition',
        component: () => import('@/pages/ExhibitionList/index.vue'),
        meta: {
            title: '<Мои выставки>',
          },
      }, {
          path: '/home/exhibition/:id',
          name: 'edit-exhibition',
          component: () => import('@/pages/Exhibition/index.vue'),
          meta: { title: 'Редактировать выставку' },
        }, {
        path: 'reference',
        name: 'reference',
        component: () => import('@/pages/Reference/index.vue'),
        meta: {
            title: 'Справочник',
          },
      }, {
        path: 'contacts',
        name: 'contacts',
        component: () => import('@/pages/Contacts/index.vue'),
        meta: {
            title: 'Контакты',
          },
      }, {
        path: 'contacts/:id',
        name: 'edit-contact',
        component: () => import('@/pages/EditContact/index.vue'),
        meta: {
            title: 'Редактировать контакт',
          },
      }, {
        path: 'notifications',
        name: 'notifications',
        component: () => import('@/pages/Notifications/index.vue'),
        meta: {
            title: 'Уведомления',
          },
      }, {
        path: 'tasks',
        name: 'task-boards',
        component: () => import('@/pages/TaskBoards/index.vue'),
        meta: {
            title: 'Задачи',
          },
      }, {
        path: 'tasks/:id',
        name: 'task-board',
        component: () => import('@/pages/TaskBoard/index.vue'),
        meta: {
            title: 'Доска задач',
          },
      }, {
        path: 'notes',
        name: 'notes',
        component: () => import('@/pages/Notes/index.vue'),
        meta: {
            title: 'Заметки',
          },
      }, {
        path: 'notes/:id',
        name: 'note',
        component: () => import('@/pages/Note/index.vue'),
        meta: {
            title: 'Заметка',
          },
      }, {
        path: 'reports',
        name: 'reports',
        component: () => import('@/pages/Reports/index.vue'),
        meta: {
          hiddenRoles: [ROLES.COLLECTOR],
            title: 'Отчёты',
          },
      }, {
        path: 'reports/:id',
        name: 'report',
        component: () => import('@/pages/Report/index.vue'),
        meta: {
          hiddenRoles: [ROLES.COLLECTOR],
            title: 'Отчёт',
          },
      }, {
        path: 'artists',
        name: 'artists',
        component: () => import('@/pages/Artists/index.vue'),
        meta: {
            title: 'Мои художники',
            // у художника с личным кабинетом нет своего каталога художников
            hiddenRoles: [ROLES.ARTIST, ROLES.COLLECTOR],
          },
      }, {
        path: 'artists/:id',
        name: 'artist',
        component: () => import('@/pages/Artist/index.vue'),
        meta: {
            title: 'Художник',
            hiddenRoles: [ROLES.ARTIST, ROLES.COLLECTOR],
          },
      }, {
        // Портфолио художника (создаётся во вкладке «Портфолио» карточки художника)
        path: 'portfolio/:id',
        name: 'portfolio',
        component: () => import('@/pages/Portfolio/index.vue'),
        meta: {
            title: 'Портфолио',
            hiddenRoles: [ROLES.ARTIST, ROLES.COLLECTOR],
          },
      }, {
        path: 'profile',
        name: 'profile',
        component: () => import('@/pages/UserConfig/index.vue'),
        meta: {
            title: 'Профиль',
          },
      }, {
        path: 'backup',
        name: 'backup',
        component: () => import('@/pages/Backup/index.vue'),
        meta: {
            title: 'Бекап',
          },
      }, {
        // Журнал изменений галереи — только галерея и Super Admin
        path: 'history',
        name: 'history',
        component: () => import('@/pages/History/index.vue'),
        meta: {
            title: 'История изменений',
            hiddenRoles: [ROLES.MANAGER, ROLES.ARTIST],
          },
      }, {
        path: 'admin',
        name: 'admin-panel',
        component: () => import('@/pages/AdminPanel/index.vue'),
        meta: {
            title: 'Админ-панель',
            hiddenRoles: [ROLES.MANAGER, ROLES.ARTIST, ROLES.COLLECTOR],
          },
      },
    ],
    },
    {
      path: '/about',
      name: 'about',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/AboutView.vue'),
    },
  ],
})

// Заголовок вкладки браузера: «Название страницы · ArtCRM»
router.afterEach((to) => {
  const title = String(to.meta?.title || '').replace(/[<>]/g, '').trim()
  document.title = title ? `${title} · ArtCRM` : 'ArtCRM'
})

router.beforeEach((to) => {
  const isAuthenticated = !!getToken()

  if (to.path.startsWith('/home') && !isAuthenticated) {
    return '/auth'
  }

  if (to.path === '/auth' && isAuthenticated && !to.query.token) {
    return '/home'
  }

  // Временно скрытые разделы (services/features.js)
  if (to.meta?.feature && !FEATURES[to.meta.feature]) {
    return '/home'
  }

  if (to.meta?.hiddenRoles?.length && isAuthenticated) {
    const role = getUser()?.role
    if (to.meta.hiddenRoles.includes(role)) {
      return '/home'
    }
  }
})

export default router
