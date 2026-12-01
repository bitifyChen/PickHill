import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(to) {
    if (/^#[A-Za-z][\w-]*$/.test(to.hash)) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/admin/login',
      name: 'admin-login',
      component: () => import('@/views/admin/LoginView.vue'),
    },
    {
      path: '/admin',
      component: () => import('@/layouts/AdminLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        { path: '', redirect: '/admin/calendar' },
        { path: 'calendar', name: 'admin-calendar', component: () => import('@/views/admin/CalendarView.vue') },
        { path: 'orders', name: 'admin-orders', component: () => import('@/views/admin/OrdersView.vue') },
        { path: 'members', name: 'admin-members', component: () => import('@/views/admin/MembersView.vue'), meta: { ownerOnly: true } },
        {
          path: 'venues',
          name: 'admin-venues',
          component: () => import('@/views/admin/CatalogView.vue'),
          props: { kind: 'venues' },
          meta: { adminOnly: true },
        },
        {
          path: 'add-ons',
          name: 'admin-add-ons',
          component: () => import('@/views/admin/CatalogView.vue'),
          props: { kind: 'addOns' },
          meta: { adminOnly: true },
        },
        {
          path: 'equipment',
          name: 'admin-equipment',
          component: () => import('@/views/admin/CatalogView.vue'),
          props: { kind: 'equipment' },
          meta: { adminOnly: true },
        },
        {
          path: 'holidays',
          name: 'admin-holidays',
          component: () => import('@/views/admin/HolidaysView.vue'),
          meta: { adminOnly: true },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  if (to.path === '/' && to.hash.startsWith('#/')) {
    return { path: to.hash.slice(1), replace: true }
  }
  if (!to.path.startsWith('/admin')) return true
  const { useAuthStore } = await import('@/stores/auth')
  const auth = useAuthStore()
  await auth.initialize()

  if (to.name === 'admin-login' && auth.isAuthenticated) return { name: 'admin-calendar' }
  if (to.matched.some((record) => record.meta.requiresAuth) && !auth.isAuthenticated) {
    return { name: 'admin-login', query: { redirect: to.fullPath } }
  }
  if (to.matched.some((record) => record.meta.adminOnly) && !auth.isAdmin) {
    return { name: 'admin-calendar' }
  }
  if (to.matched.some((record) => record.meta.ownerOnly) && !auth.canManageMembers) return { name: 'admin-calendar' }
  return true
})

export default router

