<script setup>
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { zhTW } from 'date-fns/locale'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight, PhPlus as Plus } from '@phosphor-icons/vue'
import BookingCalendar from '@/components/admin/BookingCalendar.vue'
import BookingDrawer from '@/components/admin/BookingDrawer.vue'
import BookingRemoval from '@/components/admin/BookingRemoval.vue'
import BaseModal from '@/components/admin/BaseModal.vue'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { listOccupancies } from '@/services/dataService'
import { adminMobileQuery, useMediaQuery } from '@/composables/useMediaQuery'
import { SLOTS, getSlot } from '@/domain/constants'
import { todayInTaipei } from '@/domain/bookingPayments'

const operations = useOperationsStore()
const auth = useAuthStore()
const focusDate = ref(parseISO(todayInTaipei()))
const mobile = useMediaQuery(adminMobileQuery)
const viewMode = ref('month')
const calendar = ref(null)
const newRequest = inject('newBookingRequest', ref(false))
const picking = ref(false)
const pickerDate = ref('')
const unavailable = ref([])
const loadingSlots = ref(false)
const slotsError = ref('')
watch(mobile, small => { viewMode.value = small ? 'day' : 'month' })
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
const selectedPlaceholder = ref(null)
const contextMenu = reactive({ open: false, x: 0, y: 0, slot: null })
const contextBooking = computed(() => operations.bookings.find(item => item.id === contextMenu.slot?.occupancy?.bookingId))

const periodTitle = computed(() => {
  if (viewMode.value === 'day') return format(focusDate.value, 'yyyy 年 M 月 d 日', { locale: zhTW })
  if (viewMode.value === 'month') return format(focusDate.value, 'yyyy 年 M 月', { locale: zhTW })
  const start = startOfWeek(focusDate.value, { weekStartsOn: 0 })
  const end = endOfWeek(focusDate.value, { weekStartsOn: 0 })
  if (mobile.value) return format(start, 'yyyy/M/d') + ' – ' + format(end, 'M/d')
  return `${format(start, 'yyyy 年 M 月 d 日')}－${format(end, 'M 月 d 日')}`
})
const activeVenues = computed(() => operations.venues.filter((venue) => venue.active))
const selectedVenue = computed(() => operations.venues.find((venue) => venue.id === venueId.value))
const range = computed(() => {
  const start = viewMode.value !== 'month'
    ? startOfWeek(focusDate.value, { weekStartsOn: 0 })
    : startOfWeek(startOfMonth(focusDate.value), { weekStartsOn: 0 })
  const end = viewMode.value !== 'month'
    ? endOfWeek(focusDate.value, { weekStartsOn: 0 })
    : endOfWeek(endOfMonth(focusDate.value), { weekStartsOn: 0 })
  return { startDate: format(start, 'yyyy-MM-dd'), endDate: format(end, 'yyyy-MM-dd') }
})
const calendarKey = computed(() => `${venueId.value}/${range.value.startDate}/${range.value.endDate}`)
const calendarReady = computed(() => Boolean(selectedVenue.value?.active) && loadedCalendar.value === calendarKey.value)
watch([newRequest, calendarReady], ([requested, ready]) => {
  if (!requested || !ready) return
  newRequest.value = false
  pickSlot()
})

function pickSlot() {
  pickerDate.value = format(focusDate.value, 'yyyy-MM-dd')
  picking.value = true
}

watch([picking, pickerDate, venueId], async ([open, date, venue], _, onCleanup) => {
  if (!open || !date || !venue) return
  let cancelled = false
  onCleanup(() => { cancelled = true })
  loadingSlots.value = true
  slotsError.value = ''
  try {
    const rows = await listOccupancies({ venueId: venue, startDate: date, endDate: date })
    if (!cancelled) unavailable.value = rows.map(row => row.slotId)
  } catch {
    if (!cancelled) slotsError.value = '無法取得當日場次，請關閉後重試。'
  } finally {
    if (!cancelled) loadingSlots.value = false
  }
})

function createAt(slotId) {
  picking.value = false
  focusDate.value = parseISO(pickerDate.value)
  selectSlot({ date: pickerDate.value, slotId })
}

async function load() {
  if (!venueId.value) return
  const key = calendarKey.value
  const changed = loadedCalendar.value !== key
  if (changed) loadedCalendar.value = ''
  try {
    const loaded = await operations.loadCalendar({ venueId: venueId.value, ...range.value })
    if (loaded && key === calendarKey.value) {
      loadedCalendar.value = key
      await nextTick()
      if (changed) calendar.value?.revealDate()
    }
  } catch {
    if (key === calendarKey.value) loadedCalendar.value = ''
  }
}

onMounted(async () => {
  document.addEventListener('pointerdown', closeContextMenu)
  document.addEventListener('keydown', onDocumentKeydown)
  try {
    await operations.loadCatalogs()
    venueId.value = activeVenues.value[0]?.id || ''
  } catch {
    // 載入錯誤由月曆上方的提示顯示。
    newRequest.value = false
  }
})

onBeforeUnmount(() => {
  newRequest.value = false
  document.removeEventListener('pointerdown', closeContextMenu)
  document.removeEventListener('keydown', onDocumentKeydown)
})

watch(calendarKey, load)
watch(viewMode, () => calendar.value?.revealDate(), { flush: 'post' })

function movePeriod(amount) {
  if (viewMode.value === 'day') {
    focusDate.value = addDays(focusDate.value, amount)
    return
  }
  focusDate.value = viewMode.value === 'week'
    ? addWeeks(focusDate.value, amount)
    : addMonths(focusDate.value, amount)
}

async function goToday() {
  focusDate.value = parseISO(todayInTaipei())
  await nextTick()
  calendar.value?.revealDate()
}

async function focusDay(day) {
  focusDate.value = day
  await nextTick()
  if (mobile.value && viewMode.value === 'month') calendar.value?.revealDate(true)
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
  const menuHeight = payload.occupancy?.kind === 'booking' ? 100 : payload.occupancy ? 54 : auth.isAdmin ? 100 : 54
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
  }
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

async function removePlaceholder() {
  if (!selectedPlaceholder.value) return
  await operations.removePlaceholder(selectedPlaceholder.value.id)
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
  <main class="admin-page calendar-page">
    <section class="calendar-toolbar" aria-label="日曆操作">
      <div class="calendar-filter">
        <label class="sr-only" for="calendar-venue">場地</label>
        <el-select id="calendar-venue" v-model="venueId" class="venue-field" size="small" placeholder="選擇場地">
          <el-option v-for="venue in activeVenues" :key="venue.id" :label="venue.name" :value="venue.id" />
        </el-select>
        <el-radio-group v-model="viewMode" class="view-switch" size="small" aria-label="日曆顯示模式">
          <el-radio-button v-if="mobile" value="day">日</el-radio-button>
          <el-radio-button value="week">週</el-radio-button>
          <el-radio-button value="month">月</el-radio-button>
        </el-radio-group>
      </div>
      <div class="period-control">
        <button type="button" :aria-label="viewMode === 'day' ? '前一天' : viewMode === 'week' ? '上一週' : '上個月'" @click="movePeriod(-1)"><CaretLeft :size="14" /></button>
        <button class="today-button" type="button" @click="goToday">今天</button>
        <strong>{{ periodTitle }}</strong>
        <button type="button" :aria-label="viewMode === 'day' ? '後一天' : viewMode === 'week' ? '下一週' : '下個月'" @click="movePeriod(1)"><CaretRight :size="14" /></button>
      </div>
      <button class="button-primary add-booking" type="button" :disabled="!calendarReady" @click="pickSlot"><Plus :size="14" /> 新增預約</button>
    </section>

    <p v-if="operations.error" class="page-error" role="alert">{{ operations.error }}</p>
    <div v-if="operations.loading && !calendarReady" class="calendar-skeleton skeleton"></div>
    <div v-else-if="!activeVenues.length && !operations.error" class="no-venues">目前沒有可預約場地。<RouterLink to="/admin/orders">查看既有訂單</RouterLink></div>
    <BookingCalendar v-else-if="calendarReady" ref="calendar" :mobile="mobile" :focus-date="focusDate" :view-mode="viewMode" :bookings="operations.bookings" :occupancies="operations.occupancies" :overrides="operations.calendarOverrides" :standard-price="Number(selectedVenue?.standardPrice || 0)" @focus-day="focusDay" @select="selectSlot" @context="openContextMenu" />

    <div v-if="contextMenu.open" class="slot-context-menu" role="menu" aria-label="場次快速操作" :style="{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }" @pointerdown.stop>
      <template v-if="contextMenu.slot?.occupancy">
        <button type="button" role="menuitem" @click="chooseContextAction('open')">
          {{ contextMenu.slot.occupancy.kind === 'booking' ? '查看／編輯訂單' : contextMenu.slot.occupancy.kind === 'placeholder' ? '查看保留場次' : '查看封鎖場次' }}
        </button>
        <BookingRemoval v-if="contextBooking" role="menuitem" :booking="contextBooking" @done="closeContextMenu(); load()" />
      </template>
      <template v-else>
        <button type="button" role="menuitem" @click="chooseContextAction('booking')">成立訂單</button>
        <button v-if="auth.isAdmin" type="button" role="menuitem" @click="chooseContextAction('closure')">封鎖場次</button>
      </template>
    </div>

    <BaseModal :open="picking" title="選擇預約場次" @close="picking = false">
      <div class="field">
        <label for="pick-date">{{ selectedVenue?.name }} · 預約日期</label>
        <el-date-picker id="pick-date" v-model="pickerDate" type="date" :clearable="false" value-format="YYYY-MM-DD" format="YYYY/MM/DD" />
      </div>
      <p v-if="slotsError" role="alert">{{ slotsError }}</p>
      <div v-else class="pick-slots">
        <button v-for="slot in SLOTS" :key="slot.id" type="button" :disabled="!pickerDate || loadingSlots || unavailable.includes(slot.id)" @click="createAt(slot.id)">
          <span>{{ slot.label }} {{ slot.time }}</span>{{ loadingSlots ? '查詢中' : unavailable.includes(slot.id) ? '已占用' : '可預約' }}
        </button>
      </div>
    </BaseModal>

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
        <el-button v-if="selectedClosure && auth.isAdmin" type="danger" @click="removeClosure">解除封鎖</el-button>
        <button class="button-secondary" type="button" @click="closureOpen = false">取消</button>
        <button v-if="!selectedClosure" class="button-primary" type="button" :disabled="operations.loading" @click="saveClosure">確認封鎖</button>
      </template>
    </BaseModal>

    <BaseModal :open="Boolean(selectedPlaceholder)" title="舊保留場次" @close="selectedPlaceholder = null">
      <template v-if="selectedPlaceholder">
        <div class="closure-summary"><strong>{{ selectedPlaceholder.date }}</strong><span>{{ getSlot(selectedPlaceholder.slotId).label }} {{ getSlot(selectedPlaceholder.slotId).time }}</span></div>
        <p v-if="selectedPlaceholder.reason">{{ selectedPlaceholder.reason }}</p>
      </template>
      <template #footer>
        <el-button v-if="auth.isAdmin" type="danger" :disabled="operations.loading" @click="removePlaceholder">解除保留</el-button>
        <button class="button-secondary" type="button" @click="selectedPlaceholder = null">關閉</button>
      </template>
    </BaseModal>
  </main>
</template>

<style scoped>
.admin-page.calendar-page { container-type: inline-size; padding-top: 0; }
.calendar-toolbar {
  --el-component-size: var(--el-component-size-small);
  --el-border-radius-base: 6px;
  position: sticky;
  top: 0;
  z-index: var(--layer-sticky);
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  margin-bottom: 10px;
  border: 1px solid #eef2f7;
  border-radius: 10px;
  padding: 6px 10px;
  background: #fff;
  box-shadow: 0 4px 8px rgb(15 23 42 / .04);
}
.calendar-filter { display: flex; min-width: 0; align-items: center; gap: 8px; }
.calendar-filter .venue-field { width: 112px; min-width: 0; }
.view-switch { flex: none; }
.period-control { display: flex; min-width: 0; align-items: center; justify-content: center; gap: 6px; }
.period-control button { display: grid; min-width: 24px; height: 24px; place-items: center; border: 1px solid var(--line); border-radius: 6px; padding: 0; background: #fff; color: var(--text); }
.period-control button:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
.period-control .today-button { padding-inline: 8px; font-size: 12px; font-weight: 700; }
.period-control strong { min-width: 110px; font-size: 13px; text-align: center; white-space: nowrap; }
.calendar-toolbar .add-booking { justify-self: end; min-height: 24px; gap: 4px; padding: 0 9px; border-radius: 6px; font-size: 12px; box-shadow: none; }
.calendar-skeleton { height: 660px; }
.page-error { border: 1px solid #fecaca; border-radius: 12px; padding: 12px 14px; background: #fef2f2; color: var(--danger); }
.closure-summary { display: grid; margin-bottom: 18px; border-radius: var(--radius-control); padding: 14px; background: var(--surface-soft); }
.closure-summary span { color: var(--text-soft); }
.slot-context-menu { position: fixed; z-index: calc(var(--layer-modal) - 1); display: grid; width: 182px; overflow: hidden; border: 1px solid #dbe3ed; border-radius: 12px; padding: 6px; background: #fff; box-shadow: 0 18px 46px rgb(15 23 42 / .18); }
.slot-context-menu button { min-height: 40px; border: 0; border-radius: 8px; padding: 0 12px; font-size: .84rem; font-weight: 700; text-align: left; }
.slot-context-menu button:not(.booking-removal) { background: transparent; color: #334155; }
.slot-context-menu button:not(.booking-removal):is(:hover, :focus-visible) { background: #eff6ff; color: #1d4ed8; outline: none; }
@container (max-width: 680px) {
  .calendar-toolbar { grid-template-columns: minmax(0, 1fr) auto; }
  .period-control { grid-column: 1 / -1; grid-row: 2; }
  .add-booking { grid-column: 2; grid-row: 1; }
}
.no-venues { padding: 40px 16px; background: white; border-radius: 12px; text-align: center; }
.no-venues a { color: var(--accent); }
.pick-slots { display: grid; gap: 10px; margin-top: 16px; }
.pick-slots button { display: flex; justify-content: space-between; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; padding: 14px; font-size: 14px; border-radius: 10px; }
.pick-slots button:disabled { color: #64748b; background: #f1f5f9; border-color: transparent; }
@media(max-width:900px) {
  .calendar-toolbar { grid-template-columns: 1fr; gap: 8px; padding: 8px; }
  .calendar-filter, .period-control { justify-content: space-between; }
  .calendar-toolbar .add-booking { display: none; }
  .calendar-toolbar .venue-field { flex: 1; }
  .calendar-toolbar :deep(.el-select__wrapper), .calendar-toolbar :deep(.el-radio-button__inner) { min-height: 36px; height: 36px; display: flex; align-items: center; font-size: 14px; }
  .calendar-toolbar :deep(.el-radio-button__inner) { padding-inline: 14px; }
  .period-control button { min-width: 36px; height: 36px; }
  .period-control strong { flex: 1; min-width: 0; font-size: clamp(12px,3.7vw,15px); }
  .period-control .today-button { font-size: 14px; }
}
@media(max-width:900px) and (max-height:500px) {
  .calendar-toolbar { grid-template-columns: 1fr 1.25fr; }
  .period-control { grid-column: 2; grid-row: 1; }
}
</style>
