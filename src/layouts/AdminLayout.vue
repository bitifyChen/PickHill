<script setup>
import { computed, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  PhArrowSquareOut as ArrowSquareOut,
  PhCalendarBlank as CalendarBlank,
  PhClipboardText as ClipboardText,
  PhForkKnife as ForkKnife,
  PhList as List,
  PhPlus as Plus,
  PhSidebarSimple as SidebarSimple,
  PhSignOut as SignOut,
  PhSlidersHorizontal as SlidersHorizontal,
  PhSquaresFour as SquaresFour,
  PhTennisBall as TennisBall,
  PhUser as User,
  PhUsers as Users,
  PhX as X,
} from '@phosphor-icons/vue'
import { adminMobileQuery, useMediaQuery } from '@/composables/useMediaQuery'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { siteConfig } from '@/config/site'

const auth = useAuthStore()
const operations = useOperationsStore()
const noVenue = computed(() => route.name === 'admin-calendar' && !operations.venues.some(venue => venue.active))
const route = useRoute()
const router = useRouter()
const mobileOpen = ref(false)
const newRequest = ref(false)
provide('newBookingRequest', newRequest)

async function requestBooking() {
  if (route.name !== 'admin-calendar' && await router.push('/admin/calendar')) return
  newRequest.value = true
}

const sidebarCollapsed = ref(window.matchMedia('(max-width: 1450px)').matches)
try {
  const saved = localStorage.getItem('pickhill-sidebar')
  if (saved) sidebarCollapsed.value = saved === 'compact'
} catch { /* 私密瀏覽沿用螢幕寬度 */ }
watch(sidebarCollapsed, compact => {
  try { localStorage.setItem('pickhill-sidebar', compact ? 'compact' : 'full') } catch { /* 略過偏好儲存 */ }
})

const mobileLayout = useMediaQuery(adminMobileQuery)
watch(mobileLayout, () => { mobileOpen.value = false })
const links = computed(() => [
  { to: '/admin/calendar', label: '預約月曆', icon: CalendarBlank, show: true },
  { to: '/admin/orders', label: '訂單管理', icon: ClipboardText, show: true },
  { to: '/admin/venues', label: '場地管理', icon: SquaresFour, show: auth.isAdmin },
  { to: '/admin/add-ons', label: '附加項目', icon: ForkKnife, show: auth.isAdmin },
  { to: '/admin/equipment', label: '器材租借', icon: TennisBall, show: auth.isAdmin },
  { to: '/admin/holidays', label: '特殊日期', icon: SlidersHorizontal, show: auth.isAdmin },
  { to: '/admin/members', label: '後台成員', icon: Users, show: auth.canManageMembers },
].filter((link) => link.show))

const pageTitle = computed(() => {
  const active = links.value
    .filter((link) => route.path.startsWith(link.to))
    .sort((left, right) => right.to.length - left.to.length)[0]
  return active?.label || '場務管理'
})

const displayName = computed(() => auth.profile?.displayName || auth.user?.email || '管理員')

watch(() => [auth.isAuthenticated, auth.canManageMembers, auth.isAdmin], ([authenticated, owner, admin]) => {
  if (!authenticated) router.replace({ name: 'admin-login', query: { redirect: route.fullPath } })
  else if ((route.meta.ownerOnly && !owner) || (route.meta.adminOnly && !admin)) router.replace({ name: 'admin-calendar' })
})

async function logout() {
  await auth.logout()
}
</script>

<template>
  <div v-if="auth.isAuthenticated" :class="['admin-shell', { 'sidebar-collapsed': sidebarCollapsed }]">
    <aside :aria-hidden="mobileLayout && !mobileOpen" :inert="mobileLayout && !mobileOpen" :class="['admin-sidebar', { open: mobileOpen }]">
      <div class="sidebar-glow" aria-hidden="true"></div>
      <div class="sidebar-brand">
        <span class="brand-mark" aria-hidden="true">PH</span>
        <div class="brand-copy"><strong>{{ siteConfig.name }} {{ siteConfig.englishName }}</strong><span>場務管理系統</span></div>
      </div>
      <button class="mobile-close" type="button" aria-label="關閉選單" @click="mobileOpen = false"><X :size="20" /></button>

      <nav aria-label="後台功能">
        <RouterLink v-for="link in links" :key="link.to" :to="link.to" :title="sidebarCollapsed ? link.label : undefined" @click="mobileOpen = false">
          <component :is="link.icon" :size="20" weight="regular" />
          <span>{{ link.label }}</span>
        </RouterLink>
      </nav>

      <div class="sidebar-footer">
        <button class="logout-button" type="button" :title="sidebarCollapsed ? '系統登出' : undefined" @click="logout">
          <SignOut :size="20" />
          <span>系統登出</span>
        </button>
      </div>
    </aside>

    <div v-if="mobileOpen" class="sidebar-backdrop" @click="mobileOpen = false"></div>

    <div class="admin-main" :inert="mobileOpen">
      <header class="admin-topbar">
        <div class="topbar-leading">
          <button class="mobile-menu" type="button" aria-label="開啟選單" @click="mobileOpen = true"><List :size="21" /></button>
          <button class="desktop-menu" type="button" :aria-label="sidebarCollapsed ? '展開側欄' : '收合側欄'" @click="sidebarCollapsed = !sidebarCollapsed"><SidebarSimple :size="21" /></button>
          <span class="topbar-divider" aria-hidden="true"></span>
          <div><small>管理工作台</small><strong>{{ pageTitle }}</strong></div>
        </div>

        <div class="topbar-actions">
          <RouterLink class="frontend-link" to="/" target="_blank" title="查看前台">
            <ArrowSquareOut :size="19" />
            <span>查看前台</span>
          </RouterLink>
          <div class="topbar-profile">
            <div><strong>{{ displayName }}</strong><span>{{ auth.canManageMembers ? '專案擁有者' : auth.isAdmin ? '管理員' : '工作人員' }}</span></div>
            <span class="profile-avatar"><User :size="19" /></span>
          </div>
        </div>
      </header>

      <div class="admin-content">
        <RouterView v-slot="{ Component }">
          <Transition name="admin-page" mode="out-in">
            <component :is="Component" :key="$route.fullPath" />
          </Transition>
        </RouterView>
      </div>
      <nav class="mobile-tabs" aria-label="快速操作">
        <RouterLink to="/admin/calendar"><CalendarBlank :size="21" />預約月曆</RouterLink>
        <RouterLink to="/admin/orders"><ClipboardText :size="21" />訂單管理</RouterLink>
        <button type="button" class="quick-create" :disabled="noVenue" @click="requestBooking"><Plus :size="21" />新增預約</button>
        <button type="button" :class="{ active: route.meta.adminOnly || route.meta.ownerOnly }" @click="mobileOpen = true"><List :size="21" />更多</button>
      </nav>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  color-scheme: light;
  --surface: #f8fafc;
  --surface-raised: #ffffff;
  --surface-soft: #f1f5f9;
  --surface-strong: #e2e8f0;
  --text: #1e293b;
  --text-soft: #64748b;
  --line: #e2e8f0;
  --accent: #2563eb;
  --accent-strong: #1d4ed8;
  --accent-soft: #eff6ff;
  --slate: #475569;
  --danger: #dc2626;
  --warning: #d97706;
  --focus: #2563eb;
  --shadow: 0 24px 60px rgb(15 23 42 / .1);
  position: relative;
  display: flex;
  min-height: 100dvh;
  overflow: hidden;
  background: var(--surface);
  color: var(--text);
}
.admin-shell::before { position: fixed; inset: 0; background-image: radial-gradient(#94a3b8 1px, transparent 1px); background-size: 32px 32px; content: ''; opacity: .18; pointer-events: none; }
.admin-sidebar { position: relative; z-index: var(--layer-sticky); display: flex; width: 264px; height: 100dvh; flex: 0 0 auto; flex-direction: column; overflow: hidden; background: #0f172a; color: #fff; transition: width .26s cubic-bezier(.16,1,.3,1), transform .26s cubic-bezier(.16,1,.3,1); }
.sidebar-glow { position: absolute; inset: 0; background: radial-gradient(circle at 18% 12%, rgb(37 99 235 / .4), transparent 34%), radial-gradient(circle at 90% 85%, rgb(99 102 241 / .16), transparent 35%); pointer-events: none; }
.sidebar-brand { position: relative; z-index: 1; display: flex; height: 80px; align-items: center; gap: 12px; padding: 0 22px; border-bottom: 1px solid rgb(255 255 255 / .07); white-space: nowrap; }
.brand-mark { display: grid; width: 38px; height: 38px; flex: 0 0 auto; place-items: center; border-radius: 11px; background: #2563eb; box-shadow: 0 10px 26px rgb(37 99 235 / .32); font-family: var(--font-body); font-size: .76rem; font-weight: 800; letter-spacing: .04em; }
.brand-copy { display: grid; line-height: 1.2; transition: opacity .16s ease; }
.brand-copy strong { font-size: .98rem; letter-spacing: .04em; }
.brand-copy span { margin-top: 4px; color: #94a3b8; font-size: .68rem; letter-spacing: .1em; }
.admin-sidebar nav { position: relative; z-index: 1; display: grid; gap: 5px; overflow-y: auto; padding: 24px 13px; }
.admin-sidebar nav a { display: flex; min-height: 46px; align-items: center; gap: 12px; border: 1px solid transparent; border-radius: 11px; padding: 10px 12px; color: #94a3b8; font-size: .88rem; font-weight: 650; white-space: nowrap; }
.admin-sidebar nav a svg { flex: 0 0 auto; }
.admin-sidebar nav a:hover { background: rgb(255 255 255 / .06); color: #e2e8f0; }
.admin-sidebar nav a.router-link-active { border-color: rgb(96 165 250 / .2); background: rgb(37 99 235 / .18); color: #fff; }
.sidebar-footer { position: relative; z-index: 1; margin-top: auto; border-top: 1px solid rgb(255 255 255 / .08); padding: 14px 13px; }
.logout-button { display: flex; width: 100%; min-height: 46px; align-items: center; gap: 12px; border: 0; border-radius: 11px; padding: 10px 12px; background: transparent; color: #94a3b8; font-size: .88rem; font-weight: 650; white-space: nowrap; }
.logout-button:hover { background: rgb(239 68 68 / .1); color: #fca5a5; }
.mobile-close { display: none; }
.admin-main { position: relative; z-index: 1; display: flex; min-width: 0; height: 100dvh; flex: 1; flex-direction: column; overflow: hidden; }
.admin-topbar { display: flex; height: 80px; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 24px; padding: 0 30px; }
.topbar-leading, .topbar-actions { display: flex; align-items: center; gap: 14px; }
.desktop-menu, .mobile-menu, .frontend-link { display: inline-flex; min-width: 42px; height: 42px; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--line); border-radius: 11px; background: #fff; color: var(--text-soft); box-shadow: 0 2px 8px rgb(15 23 42 / .04); }
.desktop-menu:hover, .mobile-menu:hover, .frontend-link:hover { border-color: #bfdbfe; background: #eff6ff; color: #1d4ed8; }
.mobile-menu { display: none; }
.topbar-divider { width: 1px; height: 28px; margin-inline: 3px; background: #cbd5e1; }
.topbar-leading > div { display: grid; line-height: 1.25; }
.topbar-leading small { color: var(--text-soft); font-size: .66rem; font-weight: 700; letter-spacing: .12em; }
.topbar-leading strong { font-size: 1.08rem; }
.frontend-link { padding: 0 13px; font-size: .8rem; font-weight: 700; }
.topbar-profile { display: flex; align-items: center; gap: 12px; border-left: 1px solid #cbd5e1; padding-left: 18px; }
.topbar-profile > div { display: grid; max-width: 180px; justify-items: end; line-height: 1.2; }
.topbar-profile strong { overflow: hidden; max-width: 100%; font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; }
.topbar-profile span { margin-top: 4px; color: var(--text-soft); font-size: .65rem; font-weight: 700; letter-spacing: .08em; }
.profile-avatar { display: grid; width: 42px; height: 42px; place-items: center; border-radius: 12px; background: linear-gradient(145deg, #334155, #0f172a); color: #fff !important; box-shadow: 0 8px 20px rgb(15 23 42 / .18); }
.admin-content { flex: 1; overflow: auto; padding: 0 30px 28px; }
.admin-content > * { min-height: 100%; }
.sidebar-collapsed .admin-sidebar { width: 82px; }
.sidebar-collapsed .brand-copy, .sidebar-collapsed .admin-sidebar nav a span, .sidebar-collapsed .logout-button span { width: 0; opacity: 0; pointer-events: none; }
.sidebar-collapsed .sidebar-brand { padding-inline: 22px; }
.sidebar-collapsed .admin-sidebar nav a, .sidebar-collapsed .logout-button { justify-content: center; padding-inline: 0; }
:deep(.admin-page) { padding: 18px 0 30px; }
:deep(.admin-page.table-page) { display: flex; height: 100%; min-height: 0; flex-direction: column; overflow: hidden; padding-block: 0; }
:deep(.button-primary), :deep(.button-secondary), :deep(.button-ghost) { min-height: 42px; border-radius: 10px; padding: 9px 16px; }
:deep(.button-primary) { background: #0f172a; box-shadow: 0 8px 18px rgb(15 23 42 / .15); }
:deep(.button-primary:hover) { background: #1e293b; }
.admin-page-enter-active, .admin-page-leave-active { transition: opacity .16s ease, transform .16s ease; }
.admin-page-enter-from { opacity: 0; transform: translateY(5px); }
.admin-page-leave-to { opacity: 0; transform: translateY(-3px); }
.sidebar-backdrop { display: none; }
@media (max-width: 900px) {
  .admin-sidebar { position: fixed; inset: 0 auto 0 0; z-index: var(--layer-modal); width: 288px; transform: translateX(-102%); }
  .admin-sidebar.open { transform: translateX(0); }
  .sidebar-collapsed .admin-sidebar { width: 288px; }
  .sidebar-collapsed .brand-copy, .sidebar-collapsed .admin-sidebar nav a span, .sidebar-collapsed .logout-button span { width: auto; opacity: 1; pointer-events: auto; }
  .sidebar-collapsed .admin-sidebar nav a, .sidebar-collapsed .logout-button { justify-content: flex-start; padding-inline: 12px; }
  .mobile-close { position: absolute; top: 19px; right: 13px; z-index: 2; display: grid; width: 40px; height: 40px; place-items: center; border: 0; border-radius: 10px; background: rgb(255 255 255 / .07); color: #cbd5e1; }
  .sidebar-backdrop { position: fixed; inset: 0; z-index: calc(var(--layer-modal) - 1); display: block; background: rgb(15 23 42 / .62); backdrop-filter: blur(3px); }
  .admin-topbar { height: 68px; padding-inline: 18px; }
  .mobile-menu { display: inline-flex; }
  .desktop-menu, .topbar-divider, .topbar-leading small { display: none; }
  .admin-content { padding: 0 18px 22px; }
  .frontend-link span, .topbar-profile > div { display: none; }
  .topbar-profile { border-left: 0; padding-left: 0; }
}
@media (max-width: 520px) {
  .admin-topbar { gap: 10px; padding-inline: 14px; }
  .topbar-leading, .topbar-actions { gap: 9px; }
  .topbar-leading strong { font-size: .95rem; }
  .frontend-link { padding: 0; }
  .admin-content { padding: 0 14px 18px; }
  :deep(.admin-page) { padding-top: 14px; }
}

.mobile-tabs { display: none; }
@media (max-width: 900px) {
  .admin-topbar { height: 56px; }
  .admin-content { padding: 0 12px 10px; }
  .mobile-tabs { display: grid; flex: none; grid-template-columns: repeat(4,1fr); background: white; border-top: 1px solid var(--line); padding-bottom: env(safe-area-inset-bottom); }
  .mobile-tabs > * { display: flex; gap: 2px; flex-direction: column; align-items: center; justify-content: center; height: 58px; font-size: 12px; font-weight: 650; color: #56657d; background: transparent; border: 0; }
  .mobile-tabs .router-link-active, .mobile-tabs .active { color: #1d4ed8; background: #eff6ff; }
  .mobile-tabs .quick-create { color: #1d4ed8; }
  .quick-create:disabled { opacity: .45; }
  .quick-create svg { border-radius: 6px; color: white; background: #2563eb; }
}
@media (max-height: 500px) {
  .admin-topbar { height: 46px; }
  .mobile-tabs > * { flex-direction: row; height: 42px; gap: 6px; }
}
</style>
