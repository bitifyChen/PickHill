<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import StatusBadge from './StatusBadge.vue'
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhTW } from 'date-fns/locale'
import { PhDotsThree, PhLockSimple as LockSimple, PhPlus as Plus } from '@phosphor-icons/vue'
import { SLOTS, getBookingStatus, getBookingStatusCssVars } from '@/domain/constants'
import { getHolidayInfo } from '@/domain/holidays'
import { calculateVenuePrice, formatTwd } from '@/domain/pricing'
import { paymentState, todayInTaipei } from '@/domain/bookingPayments'

import { useMediaQuery } from '@/composables/useMediaQuery'

const canHover = useMediaQuery('(hover: hover) and (pointer: fine)')
const root = ref(null)
const props = defineProps({
  mobile: Boolean,
  canBlock: Boolean,
  focusDate: { type: Date, required: true },
  viewMode: { type: String, default: 'month' },
  bookings: { type: Array, default: () => [] },
  occupancies: { type: Array, default: () => [] },
  overrides: { type: Array, default: () => [] },
  standardPrice: { type: Number, default: 0 },
})
const emit = defineEmits(['select', 'context', 'focus-day'])

const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const now = ref(new Date())
const clock = setInterval(() => { now.value = new Date() }, 30000)
onBeforeUnmount(() => clearInterval(clock))
const today = computed(() => parseISO(todayInTaipei(now.value)))
const payments = computed(() => new Map(props.bookings.map(row => [row.id, paymentState(row, now.value)])))
const days = computed(() => {
  if (props.viewMode !== 'month') {
    return eachDayOfInterval({
      start: startOfWeek(props.focusDate, { weekStartsOn: 0 }),
      end: endOfWeek(props.focusDate, { weekStartsOn: 0 }),
    })
  }
  return eachDayOfInterval({
    start: startOfWeek(startOfMonth(props.focusDate), { weekStartsOn: 0 }),
    end: endOfWeek(endOfMonth(props.focusDate), { weekStartsOn: 0 }),
  })
})
const occupancyMap = computed(() => new Map(props.occupancies.map((entry) => [`${entry.date}-${entry.slotId}`, entry])))
const bookingMap = computed(() => new Map(props.bookings.map((entry) => [entry.id, entry])))
const holidayMap = computed(() => new Map(days.value.map((day) => {
  const date = format(day, 'yyyy-MM-dd')
  return [date, getHolidayInfo(date, props.overrides)]
})))
const priceMap = computed(() => new Map(days.value.flatMap((day) => {
  const date = format(day, 'yyyy-MM-dd')
  return SLOTS.map((slot) => {
    const pricing = calculateVenuePrice({
      date,
      slotId: slot.id,
      standardPrice: props.standardPrice,
      overrides: props.overrides,
    })
    return [`${date}-${slot.id}`, pricing.venueCalculatedPrice]
  })
})))

const agendaDays = computed(() => props.viewMode === 'week' ? days.value : [props.focusDate])
function revealDate(toSlots = false) {
  const focus = root.value?.querySelector('[data-focused]')
  if (!focus) return
  const viewport = root.value.closest('.admin-content')
  if (viewport && props.mobile && props.viewMode !== 'week' && !toSlots) {
    viewport.scrollTop = 0
    return
  }
  if (viewport) {
    const top = focus.getBoundingClientRect().top - viewport.getBoundingClientRect().top
    const inset = viewport.querySelector('.calendar-toolbar')?.offsetHeight || 0
    if (props.mobile || top < inset || top + focus.offsetHeight > viewport.clientHeight) {
      viewport.scrollTop += top - inset - 12
    }
  }
  root.value.scrollLeft = focus.offsetLeft - root.value.offsetLeft - (root.value.clientWidth - focus.offsetWidth) / 2
}
defineExpose({ revealDate })

function isHoliday(day) {
  return holidayMap.value.get(format(day, 'yyyy-MM-dd'))?.isHoliday || false
}

function priceFor(day, slot) {
  return priceMap.value.get(`${format(day, 'yyyy-MM-dd')}-${slot.id}`) || 0
}

function entryFor(day, slotId) {
  return occupancyMap.value.get(`${format(day, 'yyyy-MM-dd')}-${slotId}`)
}

function bookingFor(entry) {
  return entry?.bookingId ? bookingMap.value.get(entry.bookingId) : null
}

function slotsForDay(day) {
  return SLOTS.map((slot) => {
    const entry = entryFor(day, slot.id)
    return { slot, entry, booking: bookingFor(entry) }
  })
}

function statusFor(item) {
  return getBookingStatus(item.booking?.status || item.entry?.status)
}

function statusStyle(item) {
  return item.entry?.kind === 'booking'
    ? getBookingStatusCssVars(item.booking?.status || item.entry.status)
    : undefined
}

function visibleLabel(item) {
  if (item.entry?.kind === 'closure') return '封鎖'
  if (item.entry?.kind === 'placeholder') return '舊保留場次'
  return item.booking?.customer?.name || '已預約'
}

function bookingAmount(booking) {
  if (booking?.finalTotal == null) return '—'
  const amount = formatTwd(booking.finalTotal)
  return payments.value.get(booking.id)?.pendingPricing ? `試算 ${amount}` : amount
}

function accessibleLabel(day, item) {
  const date = format(day, 'M月d日')
  if (!item.entry) return `${date} ${item.slot.label} ${item.slot.time}，${formatTwd(priceFor(day, item.slot))}，新增預約`
  if (item.entry.kind === 'closure') return `${date} ${item.slot.label}，場次封鎖`
  if (item.entry.kind === 'placeholder') return `${date} ${item.slot.label}，舊保留場次`
  return `${date} ${item.slot.label}，${statusFor(item).label}，${visibleLabel(item)}，${bookingAmount(item.booking)}`
}

function itemNames(items = []) {
  return items.map((item) => item.quantity ? `${item.name} × ${item.quantity}` : item.name).filter(Boolean).join('、')
}

function select(day, item) {
  emit('select', {
    date: format(day, 'yyyy-MM-dd'),
    slotId: item.slot.id,
    occupancy: item.entry,
  })
}

function openContextMenu(event, day, item) {
  emit('context', {
    date: format(day, 'yyyy-MM-dd'),
    slotId: item.slot.id,
    occupancy: item.entry || null,
    clientX: event.clientX,
    clientY: event.clientY,
  })
}
</script>

<template>
  <div v-if="mobile" ref="root" class="agenda">
    <div v-if="viewMode !== 'week'" class="date-strip" :class="viewMode">
      <span v-for="day in weekdays" :key="day">{{ day }}</span>
      <button
        v-for="day in days" :key="day.toISOString()" type="button"
        :class="{ holiday: isHoliday(day), muted: !isSameMonth(day, focusDate), current: isSameDay(day, today) }"
        :aria-label="format(day, 'M 月 d 日 EEEE', { locale: zhTW })"
        :aria-pressed="isSameDay(day, focusDate)" @click="emit('focus-day', day)"
      >
        {{ format(day, 'd') }}
        <span class="dots" aria-hidden="true">
          <i v-for="item in slotsForDay(day)" :key="item.slot.id" :style="statusStyle(item)" :class="item.entry?.kind"></i>
        </span>
      </button>
    </div>
    <article v-for="day in agendaDays" :key="day.toISOString()" class="day-cell" :data-focused="isSameDay(day, focusDate) || undefined">
      <h3>
        <time :datetime="format(day, 'yyyy-MM-dd')">{{ format(day, 'M 月 d 日 EEEE', { locale: zhTW }) }}</time>
        <span v-if="isSameDay(day, today)">今天</span>
        <small>{{ isHoliday(day) ? '假日價' : '平日價' }}</small>
      </h3>
      <div v-for="item in slotsForDay(day)" :key="item.slot.id" class="agenda-row">
        <button
          :class="['calendar-slot', item.entry?.kind || 'available', item.booking?.status]"
          type="button" :aria-label="accessibleLabel(day,item)" :style="statusStyle(item)" @click="select(day,item)"
        >
          <span class="when">{{ item.slot.label }} {{ item.slot.time }}</span>
          <span class="agenda-state">{{ item.booking ? statusFor(item).label : item.entry ? visibleLabel(item) : '可預約' }}</span>
          <template v-if="item.booking">
            <strong>{{ visibleLabel(item) }}</strong><b>{{ bookingAmount(item.booking) }}</b>
            <span>{{ item.booking.attendeeCount }} 人 · {{ item.booking.customer?.phone }}</span>
            <span>{{ payments.get(item.booking.id).label }}</span>
            <span v-if="item.booking.addOns?.length || item.booking.equipment?.length" class="extras">{{ itemNames([...(item.booking.addOns || []), ...(item.booking.equipment || [])]) }}</span>
          </template>
          <span v-else-if="item.entry" class="extras">{{ item.entry.reason || '查看詳情' }}</span>
          <template v-else><strong><Plus :size="16" /> 新增預約</strong><b>{{ formatTwd(priceFor(day,item.slot)) }}</b></template>
        </button>
        <button
          v-if="canBlock && !item.entry" class="slot-more" type="button" aria-haspopup="menu"
          :aria-label="format(day, 'M月d日') + item.slot.label + '更多操作'" @click="openContextMenu($event, day, item)"
        >
          <PhDotsThree :size="22" weight="bold" aria-hidden="true" />
        </button>
      </div>
    </article>
  </div>
  <div v-else ref="root" class="calendar-scroll" :aria-label="viewMode === 'week' ? '週預約行事曆' : '月預約行事曆'">
    <div :class="['calendar-grid', viewMode]">
      <template v-if="viewMode === 'month'">
        <div v-for="weekday in weekdays" :key="weekday" class="weekday">週{{ weekday }}</div>
      </template>

      <article
        v-for="day in days"
        :key="day.toISOString()"
        :data-focused="isSameDay(day, focusDate) || undefined"
        :class="['day-cell', { outside: viewMode === 'month' && !isSameMonth(day, focusDate), today: isSameDay(day, today), holiday: isHoliday(day) }]"
      >
        <header class="day-heading">
          <time :datetime="format(day, 'yyyy-MM-dd')">{{ viewMode === 'week' ? format(day, 'M/d（EEE）', { locale: zhTW }) : format(day, 'd') }}</time>
        </header>

        <div class="day-slots">
          <template v-for="item in slotsForDay(day)" :key="item.slot.id">
            <el-popover
              v-if="item.entry"
              trigger="hover"
              :disabled="!canHover"
              placement="top"
              :width="300"
              :show-after="140"
              :hide-after="80"
              popper-class="booking-calendar-popover"
            >
              <div v-if="item.entry.kind === 'closure'" class="popover-detail">
                <div class="popover-heading"><strong>場次封鎖</strong><StatusBadge color="#64748b"><LockSimple :size="12" /> 封鎖</StatusBadge></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div><dt>原因</dt><dd>{{ item.entry.reason || '未填寫' }}</dd></div>
                </dl>
              </div>
              <div v-else-if="item.entry.kind === 'placeholder'" class="popover-detail">
                <div class="popover-heading"><strong>舊保留場次</strong><StatusBadge color="#6d28d9">占用場次</StatusBadge></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div v-if="item.entry.reason"><dt>備註</dt><dd>{{ item.entry.reason }}</dd></div>
                </dl>
              </div>
              <div v-else class="popover-detail">
                <div class="popover-heading"><strong>{{ item.booking?.customer?.name || '預約資料' }}</strong><StatusBadge :status="item.booking?.status || item.entry.status" /></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div><dt>電話</dt><dd>{{ item.booking?.customer?.phone || '未填寫' }}</dd></div>
                  <div><dt>人數</dt><dd>{{ item.booking?.attendeeCount || 0 }} 人</dd></div>
                  <div v-if="item.booking?.addOns?.length"><dt>附加項目</dt><dd>{{ itemNames(item.booking.addOns) }}</dd></div>
                  <div v-if="item.booking?.equipment?.length"><dt>器材</dt><dd>{{ itemNames(item.booking.equipment) }}</dd></div>
                  <div v-if="item.booking?.notes"><dt>備註</dt><dd>{{ item.booking.notes }}</dd></div>
                  <div v-if="item.booking"><dt>收款</dt><dd>{{ payments.get(item.booking.id).label }}</dd></div>
                  <div class="popover-total"><dt>總額</dt><dd>{{ bookingAmount(item.booking) }}</dd></div>
                </dl>
              </div>

              <template #reference>
                <button
                  type="button"
                  :class="['calendar-slot', item.entry.kind, item.booking?.status || item.entry.status || '']"
                  :style="statusStyle(item)"
                  :aria-label="accessibleLabel(day, item)"
                  @click="select(day, item)"
                  @contextmenu.stop.prevent="openContextMenu($event, day, item)"
                >
                  <template v-if="viewMode === 'week'">
                    <span class="week-slot-heading">{{ item.slot.label }}<span>{{ item.slot.time }}</span></span>
                    <strong class="event-name">
                      <LockSimple v-if="item.entry.kind === 'closure'" :size="14" />
                      <span v-else-if="item.entry.kind === 'booking'" class="event-dot"></span>
                      {{ visibleLabel(item) }}
                    </strong>
                    <template v-if="item.entry.kind === 'booking'">
                      <span v-if="item.booking" class="week-booking-meta">
                        <span>{{ item.booking.customer?.phone || '未填電話' }}</span>
                        <span>{{ item.booking.attendeeCount || 0 }} 人</span>
                      </span>
                      <span v-if="item.booking?.addOns?.length || item.booking?.equipment?.length" class="week-detail">
                        {{ itemNames([...(item.booking.addOns || []), ...(item.booking.equipment || [])]) }}
                      </span>
                      <span class="week-booking-footer">
                        {{ payments.get(item.booking?.id)?.pendingPricing ? '目前試算' : '訂單總額' }}
                        <strong>{{ item.booking?.finalTotal == null ? '—' : formatTwd(item.booking.finalTotal) }}</strong>
                      </span>
                    </template>
                    <span v-else class="week-detail">{{ item.entry.reason || (item.entry.kind === 'placeholder' ? '場次保留中' : '未填原因') }}</span>
                  </template>
                  <template v-else>
                    <LockSimple v-if="item.entry.kind === 'closure'" :size="13" weight="bold" />
                    <span v-else class="event-dot"></span>
                    <strong>{{ visibleLabel(item) }}</strong>
                    <span v-if="item.entry.kind === 'booking'" class="booking-amount">{{ bookingAmount(item.booking) }}</span>
                    <small v-else>{{ item.slot.label }}</small>
                  </template>
                </button>
              </template>
            </el-popover>

            <button
              v-else
              type="button"
              class="calendar-slot available"
              :aria-label="accessibleLabel(day, item)"
              @click="select(day, item)"
              @contextmenu.stop.prevent="openContextMenu($event, day, item)"
            >
              <template v-if="viewMode === 'week'">
                <span class="week-slot-heading">{{ item.slot.label }}<span>{{ item.slot.time }}</span></span>
                <Plus class="week-add" :size="16" aria-hidden="true" />
                <span class="week-booking-footer">場地費<strong>{{ formatTwd(priceFor(day, item.slot)) }}</strong></span>
              </template>
              <template v-else>
                <span class="available-time">{{ item.slot.time }}</span>
                <span class="available-price">{{ formatTwd(priceFor(day, item.slot)) }}</span>
              </template>
              <span class="sr-only">新增{{ item.slot.label }}預約</span>
            </button>
          </template>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.calendar-scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface-raised); box-shadow: 0 12px 32px rgb(15 23 42 / .05); }
.calendar-grid { display: grid; min-width: 940px; grid-template-columns: repeat(7, minmax(132px, 1fr)); }
.calendar-grid.week { min-width: 1120px; grid-template-columns: repeat(7, minmax(160px, 1fr)); }
.weekday { padding: 12px 14px; border-bottom: 1px solid var(--line); background: #f8fafc; color: var(--text-soft); font-size: .72rem; font-weight: 800; text-align: center; }
.day-cell { min-height: 178px; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 9px; background: #fff; }
.day-cell:nth-child(7n) { border-right: 0; }
.day-cell.outside { background: #f8fafc; opacity: .58; }
.day-cell.holiday:not(.today) .day-heading time { color: #b45362; }
.day-heading { display: flex; min-height: 25px; justify-content: flex-end; }
.day-heading time { color: var(--text-soft); font-size: .78rem; font-weight: 750; }
.day-cell.today .day-heading time { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: #2563eb; color: #fff; }
.day-slots { display: grid; gap: 5px; }
.calendar-grid.month .day-slots { grid-auto-rows: 44px; }
.calendar-slot { width: 100%; min-width: 0; border: 1px solid transparent; border-radius: 7px; padding: 5px 7px; text-align: left; }
.calendar-grid.month .calendar-slot { display: grid; height: 44px; min-height: 44px; max-height: 44px; grid-template-columns: 14px minmax(0, 1fr); align-items: center; gap: 3px 5px; overflow: hidden; }
.calendar-slot.available { background: #f1f3f6; cursor: pointer; }
.calendar-grid.month .calendar-slot.available { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(2, auto); align-content: center; justify-items: start; gap: 1px; padding: 3px 8px; }
.available-time, .available-price { overflow: hidden; max-width: 100%; color: var(--text-soft); font-size: .62rem; font-variant-numeric: tabular-nums; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; }
.available-time { font-weight: 650; }
.available-price { opacity: .82; }
.calendar-slot.available:hover, .calendar-slot.available:focus-visible { background: #e8edf3; outline: 2px solid #bfdbfe; outline-offset: -2px; }
.calendar-slot.booking { border-color: var(--booking-status-border); background: var(--booking-status-bg); color: var(--booking-status-color); }
.calendar-slot.closure { border-color: #dbe3ed; background: #e9edf2; color: #64748b; }
.calendar-slot.placeholder { border-color: #c4b5fd; background: #f5f3ff; color: #6d28d9; }
.calendar-grid.month .calendar-slot > strong { overflow: hidden; font-size: .7rem; text-overflow: ellipsis; white-space: nowrap; }
.calendar-grid.month .calendar-slot.booking { align-content: center; grid-template-rows: 16px 15px; row-gap: 1px; line-height: 1.3; }
.booking-amount { grid-column: 2; overflow: hidden; font-size: .7rem; font-weight: 600; font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; }
.calendar-grid.month .calendar-slot > small { grid-column: 2; overflow: hidden; color: currentColor; font-size: .62rem; opacity: .78; text-overflow: ellipsis; white-space: nowrap; }
.event-dot { width: 6px; height: 6px; justify-self: center; border-radius: 50%; background: var(--booking-status-accent); }
.calendar-grid.week .day-cell { padding: 0; }
.calendar-grid.week .day-heading { align-items: center; justify-content: center; min-height: 44px; border-bottom: 1px solid var(--line); background: #f8fafc; }
.calendar-grid.week .day-heading time { font-size: .82rem; }
.calendar-grid.week .day-cell.today .day-heading time { width: auto; padding-inline: 7px; border-radius: 7px; }
.calendar-grid.week .day-slots { grid-auto-rows: 124px; gap: 8px; padding: 8px; }
.calendar-grid.week .calendar-slot {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 16px 20px 16px 16px 24px;
  row-gap: 4px;
  padding: 7px 9px;
  font-size: .7rem;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.calendar-grid.week .calendar-slot.available { color: var(--text-soft); background: #f8fafc; border-color: #e9eef4; }
.week-add { grid-row: 2 / 5; place-self: center; color: #94a3b8; }
.calendar-grid.week .calendar-slot.available:is(:hover, :focus-visible) { color: var(--accent); background: #eff6ff; }
.calendar-slot.available:is(:hover, :focus-visible) .week-add { color: inherit; }
.week-slot-heading, .week-booking-meta, .week-booking-footer { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.week-slot-heading { font-weight: 650; }
.event-name, .week-booking-meta > :first-child, .week-detail, .week-booking-footer strong { overflow: hidden; text-overflow: ellipsis; }
.event-name { font-size: .86rem; line-height: 20px; }
.event-name svg, .event-name .event-dot { display: inline-block; margin-right: 5px; vertical-align: middle; }
.week-booking-meta, .week-detail { opacity: .9; }
.week-booking-footer { grid-row: 5; border-top: 1px solid color-mix(in srgb, currentColor 18%, transparent); padding-top: 4px; font-size: .65rem; }
.week-booking-footer strong { font-size: .8rem; line-height: 18px; }
.popover-detail { display: grid; gap: 12px; color: #334155; }
.popover-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.popover-heading > strong { overflow: hidden; color: #1e293b; font-size: .92rem; text-overflow: ellipsis; white-space: nowrap; }
.popover-detail dl { display: grid; gap: 7px; margin: 0; }
.popover-detail dl > div { display: grid; grid-template-columns: 66px 1fr; gap: 10px; }
.popover-detail dt { color: #94a3b8; font-size: .72rem; }
.popover-detail dd { margin: 0; color: #475569; font-size: .75rem; line-height: 1.45; overflow-wrap: anywhere; }
.popover-detail dl > .popover-total dd { color: #1e293b; font-size: .84rem; font-weight: 800; }
.sr-only { position: absolute; overflow: hidden; width: 1px; height: 1px; clip: rect(0, 0, 0, 0); white-space: nowrap; clip-path: inset(50%); }
:global(.booking-calendar-popover.el-popover) { border: 1px solid #dbe3ed; border-radius: 12px; padding: 15px; box-shadow: 0 18px 50px rgb(15 23 42 / .16); }
.agenda { display: grid; grid-template-columns: minmax(0,1fr); gap: 16px; }
.agenda .day-cell { display: grid; gap: 10px; padding: 0; border: 0; background: transparent; }
.agenda-row { position: relative; min-width: 0; }
.agenda-row:has(.slot-more) .agenda-state { margin-right: 32px; }
.slot-more { position: absolute; top: 3px; right: 2px; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: #475569; }
.slot-more:is(:hover, :focus-visible) { background: #eff6ff; color: #1d4ed8; }
@media (max-width: 355px), (min-width: 700px) {
  .agenda-row:has(.slot-more) .agenda-state { visibility: hidden; margin-right: 0; }
}
.agenda h3 { margin: 0; display: flex; gap: 10px; align-items: center; font-size: 15px; }
.agenda h3 span { color: var(--accent); font-size: 13px; }
.agenda h3 small { margin-left: auto; color: #64748b; }
.date-strip { display: grid; grid-template-columns: repeat(7,1fr); text-align: center; padding: 7px 4px; background: white; border: 1px solid var(--line); border-radius: 12px; color: #64748b; font-size: 12px; }
.date-strip button { min-height: 44px; padding: 0; border: 0; background: none; color: #334155; font-size: 15px; font-weight: 650; border-radius: 10px; }
.date-strip .holiday { color: #b13f54; }
.date-strip.month .muted { color: #94a3b8; }
.date-strip .current { background: #eff6ff; color: #1d4ed8; }
.date-strip [aria-pressed=true] { background: #1d4ed8; color: white; }
.dots { display: flex; gap: 3px; justify-content: center; margin-top: 2px; }
.dots i { width: 5px; height: 5px; border-radius: 50%; background: #dbe3ee; }
.dots .booking { background: var(--booking-status-accent); }
.dots .closure, .dots .placeholder { background: #64748b; }
[aria-pressed=true] i { background: #ffffff66; }
[aria-pressed=true] i[class]:not([class=""]) { background: white; }
.agenda .calendar-slot { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 6px 8px; padding: 13px 15px; border-radius: 13px; font-size: 13px; align-items: center; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.agenda .when { font-weight: 650; }
.agenda .calendar-slot > :nth-child(even) { justify-self: end; }
.agenda .calendar-slot strong, .agenda .calendar-slot b { font-size: 16px; line-height: 1.5; }
.agenda .extras { grid-column: 1 / -1; }
.agenda .available { border-color: var(--line); color: #4c607c; background: white; }
.agenda .available strong { display: flex; align-items: center; gap: 4px; color: #1d4ed8; }
.agenda-state { border: 1px solid currentColor; font-size: 12px; padding: 1px 9px; border-radius: 20px; font-weight: 650; }
@media(min-width: 700px) { .agenda .day-cell { grid-template-columns: repeat(3,minmax(0,1fr)); } .agenda h3 { grid-column: 1 / -1; } }
</style>
