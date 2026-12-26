<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import { collection, documentId, getDocsFromServer, limit, query, where } from 'firebase/firestore'
import { zhTW } from 'date-fns/locale'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight } from '@phosphor-icons/vue'
import PublicInquiry from './PublicInquiry.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { SLOTS, occupancyKey } from '@/domain/constants'
import { todayInTaipei } from '@/domain/bookingPayments'
import { publicSlotState } from '@/domain/publicCalendar'
import { db, firebaseReady } from '@/lib/firebase'
import { readDemoData } from '@/services/demoData'

const props = defineProps({
  lineUrl: { type: String, required: true },
  venueId: { type: String, required: true },
  contactLabel: { type: String, default: '立即預約' },
})
const emit = defineEmits(['contact'])

const today = ref(todayInTaipei())
const focusMonth = ref(startOfMonth(parseISO(today.value)))
const selectedDate = ref(today.value)
const selectedSlot = ref(null)
const compactDates = useMediaQuery('(max-width: 379px)')
const statusMap = ref(null)
const failed = ref(false)
let requestId = 0

async function refreshMonth() {
  const id = ++requestId
  today.value = todayInTaipei()
  if (selectedDate.value < today.value) {
    selectedDate.value = today.value
    selectedSlot.value = null
    if (format(focusMonth.value, 'yyyy-MM') !== today.value.slice(0, 7)) {
      focusMonth.value = startOfMonth(parseISO(today.value))
      return
    }
  }
  failed.value = false
  if (!firebaseReady) {
    statusMap.value = new Map(readDemoData().occupancies.map(entry => [entry.id, publicSlotState(entry)]))
    return
  }
  const prefix = `${props.venueId}--${format(focusMonth.value, 'yyyy-MM')}-`
  try {
    const result = await getDocsFromServer(query(collection(db, 'publicCalendar'),
      where(documentId(), '>=', prefix), where(documentId(), '<', prefix + '32'), limit(94)))
    if (id === requestId) statusMap.value = new Map(result.docs.map(item => [item.id, item.data().state]))
  } catch {
    if (id === requestId) {
      failed.value = true
      statusMap.value = null
    }
  }
}

watch([focusMonth, () => props.venueId], () => {
  selectedSlot.value = null
  statusMap.value = null
  refreshMonth()
}, { immediate: true })
window.addEventListener('focus', refreshMonth)
onUnmounted(() => {
  requestId++
  window.removeEventListener('focus', refreshMonth)
})
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

const dateLabel = computed(() => format(parseISO(selectedDate.value), 'M 月 d 日（EEEEEE）', { locale: zhTW }))
const days = computed(() => eachDayOfInterval({
  start: focusMonth.value, end: endOfMonth(focusMonth.value),
}).map(day => {
  const date = format(day, 'yyyy-MM-dd')
  const slots = SLOTS.map(slot => {
    const state = statusFor(date, slot.id)
    return { ...slot, state, labelText: statusLabel(state) }
  })
  return {
    date, day: day.getDate(), weekday: weekdays[getDay(day)], slots,
    summary: slots.map(slot => slot.label + slot.labelText).join('，'),
  }
}))
const selectedDay = computed(() => days.value.find(day => day.date === selectedDate.value))
const pageStart = computed(() => Math.floor((parseISO(selectedDate.value).getDate() - 1) / 4) * 4)
const visibleDays = computed(() => compactDates.value
  ? days.value.slice(pageStart.value, pageStart.value + 4) : days.value)
const inquiry = computed(() => {
  const slot = selectedDay.value?.slots.find(item => item.id === selectedSlot.value)
  if (!slot || !canSelect(slot)) return ''
  return `您好，想詢問森丘 ${selectedDate.value.replaceAll('-', '/')} ${slot.label}（${slot.time.replace('-', '–')}），請問還能預約嗎？`
})

// 視窗回到前景時若場次已被占用，不再提供上一筆詢問。
watch(inquiry, value => {
  if (!value) selectedSlot.value = null
})

function canSelect(slot) {
  return slot.state === 'available' || slot.state === 'contact'
}

function statusFor(date, slotId) {
  if (date < today.value) return 'past'
  if (!statusMap.value) return 'inquiry'
  return statusMap.value.get(occupancyKey(props.venueId, date, slotId)) || 'available'
}

function statusLabel(status) {
  if (status === 'booked') return '已出租'
  if (status === 'contact') return '需確認'
  if (status === 'past') return '已過期'
  if (status === 'inquiry') return failed.value ? '請洽 LINE' : '查詢中'
  return '可詢問'
}

function selectDate(date) {
  if (date === selectedDate.value) return
  selectedSlot.value = null
  selectedDate.value = date
}

function moveMonth(amount) {
  focusMonth.value = addMonths(focusMonth.value, amount)
  const first = format(focusMonth.value, 'yyyy-MM-dd')
  selectDate(first < today.value ? today.value : first)
}

function pageDates(amount) {
  const date = days.value[pageStart.value + amount * 4]?.date
  if (date) selectDate(date < today.value ? today.value : date)
}
</script>

<template>
  <section class="availability-panel" aria-labelledby="availability-title">
    <header class="availability-copy">
      <h2 id="availability-title">查看可預約場次</h2>
      <p>選擇日期與時段，再透過 LINE 向管家確認預約。</p>
    </header>
    <div class="availability-month">
      <div class="month-heading">
        <button type="button" aria-label="上個月" :disabled="format(focusMonth, 'yyyy-MM') === today.slice(0, 7)" @click="moveMonth(-1)"><CaretLeft :size="20" /></button>
        <h3 aria-live="polite">{{ format(focusMonth, 'yyyy 年 M 月') }}</h3>
        <button type="button" aria-label="下個月" @click="moveMonth(1)"><CaretRight :size="20" /></button>
      </div>
      <div v-if="statusMap" class="availability-legend" aria-label="場次狀態說明">
        <span><i class="mark available"></i>可詢問</span>
        <span><i class="mark booked"></i>已出租</span>
        <span><i class="mark contact"></i>需確認</span>
      </div>
      <div v-else class="availability-legend" role="status">{{ failed ? '暫時無法取得場次，請透過 LINE 確認。' : '正在更新場次…' }}</div>
      <div v-if="!compactDates" class="weekday-row" aria-hidden="true"><span v-for="weekday in weekdays" :key="weekday">{{ weekday }}</span></div>
      <div class="date-grid" role="group" aria-label="選擇日期">
        <template v-if="!compactDates">
          <span v-for="index in getDay(focusMonth)" :key="index" aria-hidden="true"></span>
        </template>
        <button v-else type="button" aria-label="前四天" :disabled="pageStart === 0 || days[pageStart - 1].date < today" @click="pageDates(-1)"><CaretLeft /></button>
        <button
          v-for="day in visibleDays" :key="day.date" type="button" class="date-cell"
          :disabled="day.date < today" :aria-current="day.date === today ? 'date' : undefined"
          :aria-pressed="selectedDate === day.date" :aria-label="day.date + '，' + day.summary"
          @click="selectDate(day.date)"
        >
          <span v-if="compactDates" class="weekday">{{ day.weekday }}</span>
          <time :datetime="day.date">{{ day.day }}</time>
          <span class="public-slots" aria-hidden="true">
            <span v-for="slot in day.slots" :key="slot.id" :class="['mark', slot.state]">{{ slot.label[0] }}</span>
          </span>
        </button>
        <button v-if="compactDates" type="button" aria-label="後四天" :disabled="pageStart + 4 >= days.length" @click="pageDates(1)"><CaretRight /></button>
      </div>
      <p class="calendar-key">每日由左至右依序為早、午、晚場</p>
    </div>
    <div class="availability-contact">
      <h3 aria-live="polite">{{ dateLabel }}</h3>
      <div class="day-slots" role="group" aria-label="選擇時段">
        <button
          v-for="slot in selectedDay?.slots" :key="slot.id" type="button" :class="slot.state"
          :disabled="!canSelect(slot)" :aria-pressed="selectedSlot === slot.id"
          @click="selectedSlot = slot.id"
        >
          <span>{{ slot.label }}</span><b>{{ slot.time.replace('-', '–') }}</b>
          <span>{{ selectedSlot === slot.id ? '已選擇' : slot.labelText }}</span>
        </button>
      </div>
      <PublicInquiry v-if="inquiry" :message="inquiry" />
      <p v-else>也可以直接告訴管家預計人數、餐飲與器材需求。</p>
      <a v-if="inquiry && lineUrl" class="button-primary" :href="lineUrl" target="_blank" rel="noreferrer">開啟 LINE</a>
      <button v-else class="button-primary" type="button" @click="emit('contact')">{{ contactLabel }}</button>
    </div>
  </section>
</template>

<style scoped>
.availability-panel { display: grid; grid-template-columns: minmax(0, 1.26fr) minmax(310px, 1fr); grid-template-rows: auto 1fr; gap: 24px clamp(28px, 4vw, 62px); padding: clamp(24px, 3.8vw, 52px); background: var(--accent-strong); color: #fff; border-radius: 16px; }
.availability-copy h2 { margin: 0; font-size: clamp(1.75rem, 2.85vw, 2.65rem); letter-spacing: -.035em; line-height: 1.25; }
.availability-panel p { margin: 12px 0 0; color: #d9e9df; line-height: 1.65; font-size: .95rem; }
.availability-month { grid-row: 1 / 3; grid-column: 1; border-radius: 14px; padding: clamp(16px, 2.1vw, 30px); align-self: start; background: #fff; color: var(--text); min-width: 0; }
.month-heading { display: flex; justify-content: space-between; align-items: center; }
.month-heading h3 { margin: 0; font-size: 1.14rem; }
.month-heading button, .date-grid button { display: grid; place-items: center; background: transparent; border: 1px solid transparent; color: inherit; min-width: 0; min-height: 44px; border-radius: 10px; padding: 0; }
.month-heading button { border-radius: 50%; width: 44px; border-color: var(--line); }
.availability-legend, .availability-legend span, .public-slots { display: flex; align-items: center; justify-content: center; }
.availability-legend { gap: 16px; margin: 12px 0 18px; min-height: 22px; font-size: .82rem; color: #506259; }
.availability-legend span { gap: 6px; }
.mark { display: grid; place-items: center; color: var(--accent-strong); font-size: .78rem; line-height: 1.45; }
.mark.booked { text-decoration: line-through; color: #78847d; }
.mark.contact { color: #855417; }
.mark.inquiry, .mark.past { opacity: .28; }
.availability-legend .mark { width: 8px; height: 8px; background: currentColor; border-radius: 50%; }
.availability-legend .booked { height: 2px; width: 10px; }
.weekday-row, .date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
.weekday-row { margin: 6px 0; color: var(--text-soft); text-align: center; font-size: .85rem; }
.date-grid .date-cell { align-content: center; gap: 2px; min-height: 64px; font-size: 1rem; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.25; }
.date-cell:disabled { opacity: .38; }
.date-cell[aria-current] { border-color: #8bb09b; }
.public-slots { gap: 3px; font-weight: 500; }
.date-grid [aria-pressed=true] { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-strong); }
.availability-panel .calendar-key { text-align: center; color: #54675d; font-size: .8rem; }
.availability-contact { min-width: 0; }
.availability-contact h3 { border-top: 1px solid #ffffff40; margin: 0; padding-top: 20px; font-size: 1.14rem; }
.day-slots { display: grid; gap: 8px; margin: 12px 0 18px; }
.day-slots button { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; border: 1px solid #fff7; border-radius: 10px; padding: 10px 15px; min-height: 50px; background: transparent; color: #fff; font-size: 1rem; text-align: left; }
.day-slots b { font-weight: 600; font-variant-numeric: tabular-nums; text-align: center; }
.day-slots button span:last-child { font-size: .87rem; }
.day-slots button.booked b { text-decoration: line-through; }
.day-slots button[aria-pressed=true] { background: #fff; color: var(--accent-strong); }
.availability-contact .button-primary { margin-top: 16px; width: 100%; background: #fff; color: var(--accent-strong); min-height: 48px; }
.availability-panel :focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
@media (hover:hover) {
  .date-grid button:not(:disabled):hover, .month-heading button:not(:disabled):hover { border-color: var(--accent); }
  .day-slots button:not(:disabled):hover { border-color: white; box-shadow: inset 0 0 0 1px currentColor; }
}
@media (max-width: 960px) {
  .date-grid .mark { font-size: 0; width: 6px; height: 6px; background: currentColor; border-radius: 50%; }
  .date-grid .booked { height: 2px; border-radius: 1px; }
  .date-grid .date-cell { gap: 7px; min-height: 50px; }
}
@media (max-width: 799px) {
  .availability-panel { grid-template-columns: 1fr; grid-template-rows: auto; gap: 18px; padding: 26px 14px; }
  .availability-copy, .availability-contact { padding-inline: 6px; }
  .availability-copy { grid-row: 1; }
  .availability-month { grid-row: 2; padding: 12px 6px; }
  .availability-contact h3 { border: 0; padding: 0; }
  .availability-legend { margin: 8px 0 10px; gap: 12px; }
  .date-grid, .weekday-row { gap: 0; }
  .month-heading { padding-inline: 8px; }
  .date-grid .date-cell { min-height: 46px; }
}
@media (max-width: 379px) {
  .availability-panel { padding-inline: 6px; }
  .date-grid { grid-template-columns: repeat(6, 1fr); }
  .date-grid button:last-child { grid-column: -2; }
  .date-grid .date-cell { min-height: 72px; }
  .weekday { font-size: .82rem; }
  .day-slots button { padding-inline: 10px; }
}
</style>
