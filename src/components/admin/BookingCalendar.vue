<script setup>
import { computed } from 'vue'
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
import { PhLockSimple as LockSimple } from '@phosphor-icons/vue'
import { SLOTS, getBookingStatus, getBookingStatusCssVars } from '@/domain/constants'
import { getHolidayInfo } from '@/domain/holidays'
import { calculateVenuePrice, formatTwd } from '@/domain/pricing'
import { todayInTaipei } from '@/domain/bookingPayments'

const props = defineProps({
  focusDate: { type: Date, required: true },
  viewMode: { type: String, default: 'month' },
  bookings: { type: Array, default: () => [] },
  occupancies: { type: Array, default: () => [] },
  overrides: { type: Array, default: () => [] },
  standardPrice: { type: Number, default: 0 },
})
const emit = defineEmits(['select', 'context'])

const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const today = parseISO(todayInTaipei())
const days = computed(() => {
  if (props.viewMode === 'week') {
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
  if (item.entry?.kind === 'placeholder') return '假訂單'
  return item.booking?.customer?.name || '已預約'
}

function accessibleLabel(day, item) {
  const date = format(day, 'M月d日')
  if (!item.entry) return `${date} ${item.slot.label} ${item.slot.time}，${formatTwd(priceFor(day, item.slot))}，新增預約`
  if (item.entry.kind === 'closure') return `${date} ${item.slot.label}，場次封鎖`
  if (item.entry.kind === 'placeholder') return `${date} ${item.slot.label}，假訂單`
  return `${date} ${item.slot.label}，${statusFor(item).label}，${visibleLabel(item)}`
}

function itemNames(items = []) {
  return items.map((item) => item.quantity ? `${item.name} × ${item.quantity}` : item.name).filter(Boolean).join('、')
}

function select(day, item) {
  emit('select', {
    date: format(day, 'yyyy-MM-dd'),
    slotId: item.slot.id,
    occupancy: item.entry,
    fromCalendar: true,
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
  <div class="calendar-scroll" :aria-label="viewMode === 'week' ? '週預約行事曆' : '月預約行事曆'">
    <div :class="['calendar-grid', viewMode]">
      <div v-for="weekday in weekdays" :key="weekday" class="weekday">週{{ weekday }}</div>

      <article
        v-for="day in days"
        :key="day.toISOString()"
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
              placement="top"
              :width="300"
              :show-after="140"
              :hide-after="80"
              popper-class="booking-calendar-popover"
            >
              <div v-if="item.entry.kind === 'closure'" class="popover-detail">
                <div class="popover-heading"><strong>場次封鎖</strong><span class="closure-label"><LockSimple :size="14" /> 封鎖</span></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div><dt>原因</dt><dd>{{ item.entry.reason || '未填寫' }}</dd></div>
                </dl>
              </div>
              <div v-else-if="item.entry.kind === 'placeholder'" class="popover-detail">
                <div class="popover-heading"><strong>假訂單</strong><span class="placeholder-label">占用場次</span></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div v-if="item.entry.reason"><dt>備註</dt><dd>{{ item.entry.reason }}</dd></div>
                </dl>
              </div>
              <div v-else class="popover-detail">
                <div class="popover-heading"><strong>{{ item.booking?.customer?.name || '預約資料' }}</strong><span class="status-label" :style="statusStyle(item)">{{ statusFor(item).label }}</span></div>
                <dl>
                  <div><dt>日期</dt><dd>{{ format(day, 'yyyy/MM/dd') }}</dd></div>
                  <div><dt>時段</dt><dd>{{ item.slot.label }} {{ item.slot.time }}</dd></div>
                  <div><dt>電話</dt><dd>{{ item.booking?.customer?.phone || '未填寫' }}</dd></div>
                  <div><dt>人數</dt><dd>{{ item.booking?.attendeeCount || 0 }} 人</dd></div>
                  <div v-if="item.booking?.addOns?.length"><dt>附加項目</dt><dd>{{ itemNames(item.booking.addOns) }}</dd></div>
                  <div v-if="item.booking?.equipment?.length"><dt>器材</dt><dd>{{ itemNames(item.booking.equipment) }}</dd></div>
                  <div v-if="item.booking?.notes"><dt>備註</dt><dd>{{ item.booking.notes }}</dd></div>
                  <div class="popover-total"><dt>總額</dt><dd>{{ formatTwd(item.booking?.finalTotal) }}</dd></div>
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
                    <div class="week-slot-heading">
                      <span>{{ item.slot.label }} · {{ item.slot.time }}</span>
                      <span v-if="item.entry.kind === 'booking'" class="status-label">{{ statusFor(item).label }}</span>
                      <span v-else-if="item.entry.kind === 'placeholder'" class="placeholder-label">假訂單</span>
                    </div>
                    <strong class="event-name"><LockSimple v-if="item.entry.kind === 'closure'" :size="14" />{{ visibleLabel(item) }}</strong>
                    <div v-if="item.booking" class="week-booking-meta">
                      <span>{{ item.booking.customer?.phone || '未填電話' }}</span>
                      <span>{{ item.booking.attendeeCount || 0 }} 人</span>
                      <strong>{{ formatTwd(item.booking.finalTotal) }}</strong>
                    </div>
                    <small v-else>{{ item.entry.reason || (item.entry.kind === 'placeholder' ? '公開顯示為已出租' : '未填原因') }}</small>
                  </template>
                  <template v-else>
                    <LockSimple v-if="item.entry.kind === 'closure'" :size="13" weight="bold" />
                    <span v-else class="event-dot"></span>
                    <strong>{{ visibleLabel(item) }}</strong>
                    <small>{{ item.entry.kind === 'booking' ? statusFor(item).label : item.slot.label }}</small>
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
              <span v-if="viewMode === 'month'" class="available-time">{{ item.slot.time }}</span>
              <span v-if="viewMode === 'month'" class="available-price">{{ formatTwd(priceFor(day, item.slot)) }}</span>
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
.calendar-grid.month .calendar-slot > small { grid-column: 2; overflow: hidden; color: currentColor; font-size: .62rem; opacity: .78; text-overflow: ellipsis; white-space: nowrap; }
.event-dot { width: 6px; height: 6px; justify-self: center; border-radius: 50%; background: var(--booking-status-accent); }
.calendar-grid.week .day-cell { min-height: 430px; padding: 11px; }
.calendar-grid.week .day-heading { min-height: 34px; justify-content: flex-start; }
.calendar-grid.week .day-heading time { font-size: .82rem; }
.calendar-grid.week .day-cell.today .day-heading time { width: auto; padding-inline: 7px; border-radius: 7px; }
.calendar-grid.week .day-slots { grid-auto-rows: 112px; }
.calendar-grid.week .calendar-slot { display: grid; height: 112px; min-height: 112px; max-height: 112px; align-content: start; gap: 8px; overflow: hidden; padding: 10px; }
.calendar-grid.week .calendar-slot.available { background: #f1f3f6; }
.week-slot-heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; color: currentColor; font-size: .66rem; font-weight: 700; }
.status-label { display: inline-flex; width: fit-content; border-radius: 999px; padding: 2px 7px; background: var(--booking-status-bg); color: var(--booking-status-color); font-size: .64rem; font-weight: 800; }
.event-name { display: flex; min-width: 0; align-items: center; gap: 5px; overflow: hidden; font-size: .86rem; text-overflow: ellipsis; white-space: nowrap; }
.week-booking-meta { display: grid; grid-template-columns: 1fr auto; gap: 3px 8px; color: currentColor; font-size: .68rem; opacity: .85; }
.week-booking-meta strong { grid-column: 1 / -1; margin-top: 2px; font-size: .78rem; opacity: 1; }
.calendar-grid.week .calendar-slot > small { overflow: hidden; color: currentColor; font-size: .7rem; opacity: .82; text-overflow: ellipsis; white-space: nowrap; }
.popover-detail { display: grid; gap: 12px; color: #334155; }
.popover-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.popover-heading > strong { overflow: hidden; color: #1e293b; font-size: .92rem; text-overflow: ellipsis; white-space: nowrap; }
.closure-label { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 3px 8px; background: #f1f5f9; color: #64748b; font-size: .68rem; font-weight: 800; }
.placeholder-label { display: inline-flex; width: fit-content; border-radius: 999px; padding: 3px 8px; background: #ede9fe; color: #6d28d9; font-size: .68rem; font-weight: 800; }
.popover-detail dl { display: grid; gap: 7px; margin: 0; }
.popover-detail dl > div { display: grid; grid-template-columns: 66px 1fr; gap: 10px; }
.popover-detail dt { color: #94a3b8; font-size: .72rem; }
.popover-detail dd { margin: 0; color: #475569; font-size: .75rem; line-height: 1.45; overflow-wrap: anywhere; }
.popover-detail dl > .popover-total dd { color: #1e293b; font-size: .84rem; font-weight: 800; }
.sr-only { position: absolute; overflow: hidden; width: 1px; height: 1px; clip: rect(0, 0, 0, 0); white-space: nowrap; clip-path: inset(50%); }
:global(.booking-calendar-popover.el-popover) { border: 1px solid #dbe3ed; border-radius: 12px; padding: 15px; box-shadow: 0 18px 50px rgb(15 23 42 / .16); }
</style>
