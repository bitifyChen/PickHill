<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { addMonths, addWeeks, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { zhTW } from 'date-fns/locale'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight, PhPlus as Plus } from '@phosphor-icons/vue'
import BookingCalendar from '@/components/admin/BookingCalendar.vue'
import BookingDrawer from '@/components/admin/BookingDrawer.vue'
import BookingRemoval from '@/components/admin/BookingRemoval.vue'
import BaseModal from '@/components/admin/BaseModal.vue'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { getSlot } from '@/domain/constants'
import { todayInTaipei } from '@/domain/bookingPayments'

const operations = useOperationsStore()
const auth = useAuthStore()
const focusDate = ref(parseISO(todayInTaipei()))
const viewMode = ref('month')
const venueId = ref('')
const drawerOpen = ref(false)
const selectedBooking = ref(null)
const selectedSlot = ref(null)
const saving = ref(false)
const saveError = ref('')
const savedMessage = ref('')
const loadedCalendar = ref('')
const closureOpen = ref(false)
const closureForm = reactive({ venueId: '', date: '', slotId: 'morning', reason: '' })
const selectedClosure = ref(null)
const placeholderOpen = ref(false)
const placeholderForm = reactive({ venueId: '', date: '', slotId: 'morning', reason: '' })
const selectedPlaceholder = ref(null)
const contextMenu = reactive({ open: false, x: 0, y: 0, slot: null })
const contextBooking = computed(() => operations.bookings.find(item => item.id === contextMenu.slot?.occupancy?.bookingId))

const periodTitle = computed(() => {
  if (viewMode.value === 'month') return format(focusDate.value, 'yyyy 年 M 月', { locale: zhTW })
  const start = startOfWeek(focusDate.value, { weekStartsOn: 0 })
  const end = endOfWeek(focusDate.value, { weekStartsOn: 0 })
  return `${format(start, 'yyyy 年 M 月 d 日')}－${format(end, 'M 月 d 日')}`
})
const activeVenues = computed(() => operations.venues.filter((venue) => venue.active))
const selectedVenue = computed(() => operations.venues.find((venue) => venue.id === venueId.value))
const range = computed(() => {
  const start = viewMode.value === 'week'
    ? startOfWeek(focusDate.value, { weekStartsOn: 0 })
    : startOfWeek(startOfMonth(focusDate.value), { weekStartsOn: 0 })
  const end = viewMode.value === 'week'
    ? endOfWeek(focusDate.value, { weekStartsOn: 0 })
    : endOfWeek(endOfMonth(focusDate.value), { weekStartsOn: 0 })
  return { startDate: format(start, 'yyyy-MM-dd'), endDate: format(end, 'yyyy-MM-dd') }
})
const calendarKey = computed(() => `${venueId.value}/${range.value.startDate}/${range.value.endDate}`)
const calendarReady = computed(() => loadedCalendar.value === calendarKey.value)

async function load() {
  if (!venueId.value) return
  const key = calendarKey.value
  if (loadedCalendar.value !== key) loadedCalendar.value = ''
  try {
    const loaded = await operations.loadCalendar({ venueId: venueId.value, ...range.value })
    if (loaded && key === calendarKey.value) loadedCalendar.value = key
  } catch {
    if (key === calendarKey.value) loadedCalendar.value = ''
  }
}

onMounted(async () => {
  document.addEventListener('pointerdown', closeContextMenu)
  document.addEventListener('keydown', onDocumentKeydown)
  await operations.loadCatalogs()
  venueId.value = activeVenues.value[0]?.id || operations.venues[0]?.id || ''
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeContextMenu)
  document.removeEventListener('keydown', onDocumentKeydown)
})

watch([venueId, focusDate, viewMode], load)

function movePeriod(amount) {
  focusDate.value = viewMode.value === 'week'
    ? addWeeks(focusDate.value, amount)
    : addMonths(focusDate.value, amount)
}

function goToday() {
  focusDate.value = parseISO(todayInTaipei())
}

function selectSlot(payload) {
  saveError.value = ''
  savedMessage.value = ''
  if (payload.occupancy?.kind === 'booking') {
    selectedBooking.value = operations.bookings.find((booking) => booking.id === payload.occupancy.bookingId) || null
    if (!selectedBooking.value) {
      operations.error = '找不到該場次的訂單，請更新月曆後再試。'
      return
    }
    selectedSlot.value = null
    drawerOpen.value = true
    return
  }
  if (payload.occupancy?.kind === 'closure') {
    selectedClosure.value = payload.occupancy
    Object.assign(closureForm, payload.occupancy)
    closureOpen.value = true
    return
  }
  if (payload.occupancy?.kind === 'placeholder') {
    selectedPlaceholder.value = payload.occupancy
    Object.assign(placeholderForm, payload.occupancy)
    placeholderOpen.value = true
    return
  }
  selectedBooking.value = null
  selectedSlot.value = { ...payload, venueId: venueId.value }
  drawerOpen.value = true
}

function closeContextMenu(event) {
  if (event?.target?.closest('.el-message-box')) return
  contextMenu.open = false
}

function onDocumentKeydown(event) {
  if (event.key === 'Escape') closeContextMenu()
}

function openContextMenu(payload) {
  const menuWidth = 190
  const menuHeight = payload.occupancy?.kind === 'booking' ? 100 : payload.occupancy ? 54 : auth.isAdmin ? 146 : 54
  contextMenu.x = Math.max(8, Math.min(payload.clientX || window.innerWidth / 2, window.innerWidth - menuWidth - 8))
  contextMenu.y = Math.max(8, Math.min(payload.clientY || window.innerHeight / 2, window.innerHeight - menuHeight - 8))
  contextMenu.slot = { date: payload.date, slotId: payload.slotId, venueId: venueId.value, occupancy: payload.occupancy }
  contextMenu.open = true
}

function openSlotActions(event) {
  if (!selectedSlot.value) return
  const bounds = event.currentTarget.getBoundingClientRect()
  drawerOpen.value = false
  openContextMenu({ ...selectedSlot.value, clientX: bounds.left, clientY: bounds.bottom })
}

function chooseContextAction(action) {
  const slot = contextMenu.slot
  closeContextMenu()
  if (!slot) return
  if (action === 'open') {
    selectSlot(slot)
    return
  }
  if (action === 'booking') {
    saveError.value = ''
    savedMessage.value = ''
    selectedBooking.value = null
    selectedSlot.value = { ...slot, status: 'confirmed' }
    drawerOpen.value = true
    return
  }
  if (action === 'closure') {
    selectedClosure.value = null
    Object.assign(closureForm, slot, { reason: '' })
    closureOpen.value = true
    return
  }
  selectedPlaceholder.value = null
  Object.assign(placeholderForm, slot, { reason: '' })
  placeholderOpen.value = true
}

async function saveBooking(payload) {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  savedMessage.value = ''
  try {
    selectedBooking.value = await operations.persistBooking(payload, auth.user, auth.profile.role)
    selectedSlot.value = null
    savedMessage.value = '訂單已儲存。'
  } catch (error) {
    saveError.value = error.code === 'permission-denied' ? '無法儲存此訂單，請確認權限後再試。' : error.message || '無法儲存訂單，請稍後再試。'
  } finally {
    saving.value = false
  }
  await load()
}

async function saveClosure() {
  await operations.addClosure({ ...closureForm, reason: closureForm.reason.trim() }, auth.user)
  closureOpen.value = false
  await load()
}

async function savePlaceholder() {
  await operations.addPlaceholder({ ...placeholderForm, reason: placeholderForm.reason.trim() }, auth.user)
  placeholderOpen.value = false
  await load()
}

async function removePlaceholder() {
  if (!selectedPlaceholder.value) return
  await operations.removePlaceholder(selectedPlaceholder.value.id)
  placeholderOpen.value = false
  selectedPlaceholder.value = null
  await load()
}

async function removeClosure() {
  if (!selectedClosure.value) return
  await operations.removeClosure(selectedClosure.value.id)
  closureOpen.value = false
  selectedClosure.value = null
  await load()
}
</script>

<template>
  <main class="admin-page">
    <section class="calendar-filter">
      <div class="field venue-field"><label class="sr-only" for="calendar-venue">場地</label><el-select id="calendar-venue" v-model="venueId" placeholder="選擇場地"><el-option v-for="venue in activeVenues" :key="venue.id" :label="venue.name" :value="venue.id" /></el-select></div>
    </section>

    <section class="calendar-toolbar" aria-label="日曆操作">
      <el-radio-group v-model="viewMode" class="view-switch" aria-label="日曆顯示模式">
        <el-radio-button value="week">週</el-radio-button>
        <el-radio-button value="month">月</el-radio-button>
      </el-radio-group>
      <div class="period-control"><button type="button" :aria-label="viewMode === 'week' ? '上一週' : '上個月'" @click="movePeriod(-1)"><CaretLeft :size="19" /></button><button class="today-button" type="button" @click="goToday">今天</button><strong>{{ periodTitle }}</strong><button type="button" :aria-label="viewMode === 'week' ? '下一週' : '下個月'" @click="movePeriod(1)"><CaretRight :size="19" /></button></div>
      <button class="button-primary add-booking" type="button" :disabled="!venueId" @click="selectSlot({ date: todayInTaipei(), slotId: 'morning' })"><Plus :size="18" /> 新增預約</button>
    </section>

    <p v-if="operations.error" class="page-error" role="alert">{{ operations.error }}</p>
    <div v-if="operations.loading && !calendarReady" class="calendar-skeleton skeleton"></div>
    <BookingCalendar v-else-if="calendarReady" :focus-date="focusDate" :view-mode="viewMode" :bookings="operations.bookings" :occupancies="operations.occupancies" :overrides="operations.calendarOverrides" :standard-price="Number(selectedVenue?.standardPrice || 0)" @select="selectSlot" @context="openContextMenu" />

    <div v-if="contextMenu.open" class="slot-context-menu" role="menu" aria-label="場次快速操作" :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }" @pointerdown.stop>
      <template v-if="contextMenu.slot?.occupancy">
        <button type="button" role="menuitem" @click="chooseContextAction('open')">
          {{ contextMenu.slot.occupancy.kind === 'booking' ? '查看／編輯訂單' : contextMenu.slot.occupancy.kind === 'placeholder' ? '查看假訂單' : '查看封鎖場次' }}
        </button>
        <BookingRemoval v-if="contextBooking" role="menuitem" :booking="contextBooking" @done="closeContextMenu(); load()" />
      </template>
      <template v-else>
        <button type="button" role="menuitem" @click="chooseContextAction('booking')">成立訂單</button>
        <button v-if="auth.isAdmin" type="button" role="menuitem" @click="chooseContextAction('placeholder')">假訂單</button>
        <button v-if="auth.isAdmin" type="button" role="menuitem" @click="chooseContextAction('closure')">封鎖場次</button>
      </template>
    </div>

    <BookingDrawer
      :open="drawerOpen"
      :booking="selectedBooking"
      :initial-slot="selectedSlot"
      :venues="operations.venues"
      :add-ons="operations.addOns"
      :equipment="operations.equipment"
      :overrides="operations.calendarOverrides"
      :role="auth.profile?.role"
      :saving="saving"
      :save-error="saveError"
      :saved-message="savedMessage"
      :allow-slot-actions="auth.isAdmin && Boolean(selectedSlot?.fromCalendar)"
      @close="drawerOpen = false"
      @save="saveBooking"
      @removed="load"
      @slot-actions="openSlotActions"
    />

    <BaseModal :open="closureOpen" :title="selectedClosure ? '封鎖場次' : '新增封鎖'" @close="closureOpen = false">
      <div class="closure-summary"><strong>{{ closureForm.date }}</strong><span>{{ getSlot(closureForm.slotId).label }} {{ getSlot(closureForm.slotId).time }}</span></div>
      <div class="field"><label for="closure-reason">封鎖原因（選填）</label><el-input id="closure-reason" v-model="closureForm.reason" type="textarea" :rows="3" :readonly="Boolean(selectedClosure)" placeholder="可留空" /></div>
      <template #footer>
        <button v-if="selectedClosure && auth.isAdmin" class="button-ghost danger" type="button" @click="removeClosure">解除封鎖</button>
        <button class="button-secondary" type="button" @click="closureOpen = false">取消</button>
        <button v-if="!selectedClosure" class="button-primary" type="button" :disabled="operations.loading" @click="saveClosure">確認封鎖</button>
      </template>
    </BaseModal>

    <BaseModal :open="placeholderOpen" :title="selectedPlaceholder ? '假訂單' : '新增假訂單'" @close="placeholderOpen = false">
      <div class="closure-summary"><strong>{{ placeholderForm.date }}</strong><span>{{ getSlot(placeholderForm.slotId).label }} {{ getSlot(placeholderForm.slotId).time }}</span></div>
      <div class="field"><label for="placeholder-reason">備註（選填）</label><el-input id="placeholder-reason" v-model="placeholderForm.reason" type="textarea" :rows="3" :readonly="Boolean(selectedPlaceholder)" placeholder="例如：保留來客量" /></div>
      <template #footer>
        <button v-if="selectedPlaceholder && auth.isAdmin" class="button-ghost danger" type="button" @click="removePlaceholder">移除假訂單</button>
        <button class="button-secondary" type="button" @click="placeholderOpen = false">取消</button>
        <button v-if="!selectedPlaceholder" class="button-primary" type="button" :disabled="operations.loading" @click="savePlaceholder">建立假訂單</button>
      </template>
    </BaseModal>
  </main>
</template>

<style scoped>
.calendar-filter { display: flex; min-height: 62px; align-items: center; margin-bottom: 10px; border: 1px solid var(--line); border-radius: 16px; padding: 12px 18px; background: #fff; box-shadow: 0 8px 24px rgb(15 23 42 / .04); }
.venue-field { width: 160px; }
.venue-field :deep(.el-select) { width: 100%; }
.venue-field :deep(.el-select__wrapper) { height: 36px; min-height: 36px; }
.calendar-toolbar { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 14px; margin-bottom: 18px; border: 1px solid transparent; border-radius: 16px; padding: 10px 18px; background: var(--surface); }
.view-switch { justify-self: start; }
.view-switch :deep(.el-radio-button:not(.is-active) .el-radio-button__inner) { background: var(--surface); }
.period-control { display: flex; grid-column: 2; min-width: 0; align-items: center; justify-content: center; gap: 8px; }
.period-control button { display: grid; min-width: 40px; height: 40px; place-items: center; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--text); }
.period-control button:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
.period-control .today-button { width: auto; padding-inline: 11px; font-size: .76rem; font-weight: 750; }
.period-control strong { overflow: hidden; min-width: 160px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.add-booking { grid-column: 3; justify-self: end; }
.calendar-skeleton { height: 660px; }
.page-error { border: 1px solid #fecaca; border-radius: 12px; padding: 12px 14px; background: #fef2f2; color: var(--danger); }
.closure-summary { display: grid; margin-bottom: 18px; border-radius: var(--radius-control); padding: 14px; background: var(--surface-soft); }
.closure-summary span { color: var(--text-soft); }
.danger { margin-right: auto; color: var(--danger); }
.slot-context-menu { position: fixed; z-index: calc(var(--layer-modal) - 1); display: grid; width: 182px; overflow: hidden; border: 1px solid #dbe3ed; border-radius: 12px; padding: 6px; background: #fff; box-shadow: 0 18px 46px rgb(15 23 42 / .18); }
.slot-context-menu button { min-height: 40px; border: 0; border-radius: 8px; padding: 0 12px; font-size: .84rem; font-weight: 700; text-align: left; }
.slot-context-menu button:not(.booking-removal) { background: transparent; color: #334155; }
.slot-context-menu button:not(.booking-removal):is(:hover, :focus-visible) { background: #eff6ff; color: #1d4ed8; outline: none; }
@media (max-width: 1100px) {
  .calendar-toolbar { grid-template-columns: 1fr auto; }
  .period-control { grid-column: 1 / -1; grid-row: 2; justify-content: center; }
  .add-booking { grid-column: 2; grid-row: 1; }
}
@media (max-width: 640px) {
  .calendar-filter { padding-inline: 12px; }
  .calendar-toolbar { grid-template-columns: 1fr auto; align-items: center; gap: 10px; padding: 10px 12px; }
  .venue-field { width: 100%; }
  .view-switch { grid-column: 1; grid-row: 1; }
  .view-switch :deep(.el-radio-button) { flex: 1; }
  .view-switch :deep(.el-radio-button__inner) { width: 100%; }
  .period-control { grid-column: 1 / -1; grid-row: 2; justify-content: space-between; }
  .period-control strong { min-width: 0; font-size: .82rem; }
  .period-control .today-button { display: none; }
  .add-booking { grid-column: 2; grid-row: 1; justify-self: end; }
}
</style>
