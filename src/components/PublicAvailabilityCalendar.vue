<script setup>
import { onUnmounted, ref, watch } from 'vue'
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, parseISO, startOfMonth } from 'date-fns'
import { collection, documentId, getDocsFromServer, limit, query, where } from 'firebase/firestore'
import { zhTW } from 'date-fns/locale'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight } from '@phosphor-icons/vue'
import { SLOTS, occupancyKey } from '@/domain/constants'
import { todayInTaipei } from '@/domain/bookingPayments'
import { publicSlotState } from '@/domain/publicCalendar'
import { db, firebaseReady } from '@/lib/firebase'
import { readDemoData } from '@/services/demoData'

const props = defineProps({
  venueId: { type: String, required: true },
  contactLabel: { type: String, default: '立即預約' },
})
const emit = defineEmits(['contact'])

const today = ref(todayInTaipei())
const focusMonth = ref(startOfMonth(parseISO(today.value)))
const statusMap = ref(null)
const failed = ref(false)
let requestId = 0

async function refreshMonth() {
  const id = ++requestId
  today.value = todayInTaipei()
  statusMap.value = null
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
    if (id === requestId) failed.value = true
  }
}

watch([focusMonth, () => props.venueId], refreshMonth, { immediate: true })
window.addEventListener('focus', refreshMonth)
onUnmounted(() => window.removeEventListener('focus', refreshMonth))
const weekdays = ['日', '一', '二', '三', '四', '五', '六']

function monthDays(month) {
  return eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) })
}

function dayOffset(month) {
  return getDay(startOfMonth(month))
}

function statusFor(day, slotId) {
  const date = format(day, 'yyyy-MM-dd')
  if (date < today.value) return 'past'
  if (!statusMap.value) return 'inquiry'
  return statusMap.value.get(occupancyKey(props.venueId, date, slotId)) || 'available'
}

function statusLabel(status) {
  if (status === 'booked') return '已出租'
  if (status === 'contact') return '電洽'
  if (status === 'past') return '已過期'
  if (status === 'inquiry') return '請透過 LINE 確認'
  return '可詢問'
}

function moveMonth(amount) {
  focusMonth.value = addMonths(focusMonth.value, amount)
}

</script>

<template>
  <section class="availability-panel" aria-labelledby="availability-title">
    <div class="availability-copy">
      <h3 id="availability-title">查看可預約場次</h3>
      <p>每日提供早、午、晚三個時段。劃線表示已出租，灰色「電洽」表示需另外確認。</p>
      <div class="availability-contact">
        <p>選好日期後，請透過 LINE 告訴我們場次和人數，我們會一併確認其他服務與器材需求。</p>
        <button class="button-primary" type="button" @click="emit('contact')">{{ contactLabel }}</button>
      </div>
    </div>

    <div class="availability-month">
      <div class="month-heading">
        <button type="button" aria-label="上個月" @click="moveMonth(-1)"><CaretLeft :size="20" /></button>
        <h4>{{ format(focusMonth, 'yyyy 年 M 月', { locale: zhTW }) }}</h4>
        <button type="button" aria-label="下個月" @click="moveMonth(1)"><CaretRight :size="20" /></button>
      </div>
      <div v-if="statusMap" class="availability-legend" aria-label="場次狀態說明">
        <span><i class="legend-mark available"></i>可詢問</span>
        <span><i class="legend-mark booked"></i>已出租</span>
        <span><i class="legend-mark contact"></i>電洽</span>
      </div>
      <div v-else class="availability-legend" role="status">{{ failed ? '暫時無法取得場次，請透過 LINE 確認。' : '正在更新場次…' }}</div>
      <div class="weekday-row" aria-hidden="true"><span v-for="weekday in weekdays" :key="weekday">{{ weekday }}</span></div>
      <div class="date-grid">
        <span v-for="index in dayOffset(focusMonth)" :key="`blank-${index}`" class="date-blank"></span>
        <article v-for="day in monthDays(focusMonth)" :key="day.toISOString()" class="date-cell">
          <time :datetime="format(day, 'yyyy-MM-dd')">{{ format(day, 'd') }}</time>
          <div class="public-slots">
            <span
              v-for="slot in SLOTS"
              :key="slot.id"
              :class="['public-slot', statusFor(day, slot.id)]"
              :aria-label="`${format(day, 'M月d日')} ${slot.label}，${statusLabel(statusFor(day, slot.id))}`"
            >
              <b>{{ slot.label.slice(0, 1) }}</b>
              <em>{{ statusFor(day, slot.id) === 'contact' ? '電洽' : slot.time.slice(0, 5) }}</em>
            </span>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.availability-panel { display: grid; width: 100%; grid-template-columns: minmax(220px, .65fr) minmax(0, 1.35fr); gap: clamp(40px, 7vw, 96px); margin: 0; border-radius: 16px; padding: clamp(24px, 4vw, 48px); background: var(--accent-strong); color: #f6faf7; }
.availability-copy { align-self: start; }
.eyebrow { margin: 0 0 8px; color: rgb(246 250 247 / .66); font-family: var(--font-display); font-size: .72rem; letter-spacing: .16em; }
.availability-copy h3 { margin: 0; font-size: var(--public-section-title-size, clamp(1.8rem, 3vw, 2.8rem)); line-height: 1.2; letter-spacing: -.045em; }
.availability-copy > p { margin: 22px 0 0; color: rgb(246 250 247 / .76); line-height: 1.8; }
.availability-legend { display: flex; justify-content: flex-end; gap: 18px; margin: -2px 0 16px; color: var(--text-soft); font-size: .7rem; }
.availability-legend span { display: inline-flex; align-items: center; gap: 7px; }
.legend-mark { display: inline-block; width: 24px; height: 7px; border-radius: 999px; background: #edf4f0; }
.legend-mark.booked { position: relative; background: transparent; }
.legend-mark.booked::after { position: absolute; top: 3px; right: 0; left: 0; height: 1px; background: #87928c; content: ''; }
.legend-mark.contact { background: #e4e7e5; }
.availability-contact { margin-top: 34px; border-top: 1px solid rgb(246 250 247 / .2); padding-top: 28px; }
.availability-contact p { margin: 0 0 22px; color: rgb(246 250 247 / .78); line-height: 1.8; }
.availability-contact .button-primary { background: #fff; color: var(--accent-strong); }
.availability-contact .button-primary:hover { background: #edf4f0; color: var(--accent-strong); }
.availability-month { min-width: 0; border-radius: 14px; padding: clamp(18px, 2.6vw, 30px); background: #fff; color: var(--text); box-shadow: 0 20px 54px rgb(6 22 14 / .18); transition: opacity .18s ease; }
.month-heading { display: grid; grid-template-columns: 42px 1fr 42px; align-items: center; gap: 10px; margin-bottom: 18px; }
.month-heading h4 { margin: 0; font-size: 1rem; text-align: center; }
.month-heading button { display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid var(--line); border-radius: 50%; background: #fff; color: var(--text); }
.month-heading button:hover, .month-heading button:focus-visible { border-color: var(--accent); color: var(--accent); }
.weekday-row, .date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
.weekday-row span { padding-bottom: 10px; color: var(--text-soft); font-size: .72rem; text-align: center; }
.date-cell { min-width: 0; min-height: 106px; border-top: 1px solid var(--line); padding: 8px 5px 7px; }
.date-cell time { display: block; margin-bottom: 6px; color: var(--text); font-size: .78rem; font-weight: 750; text-align: center; }
.public-slots { display: grid; gap: 3px; }
.public-slot { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 3px; min-width: 0; border-radius: 4px; padding: 2px 3px; background: #edf4f0; color: var(--accent-strong); font-size: .58rem; line-height: 1.35; }
.public-slot b { font-weight: 800; }
.public-slot em { overflow: hidden; font-style: normal; text-overflow: ellipsis; white-space: nowrap; }
.public-slot.booked { position: relative; background: transparent; color: #87928c; text-decoration: line-through; text-decoration-thickness: 1px; }
.public-slot.contact { background: #e4e7e5; color: #59635e; }
.public-slot.past { background: transparent; color: #b5bcb8; }
.public-slot.inquiry { background: transparent; color: var(--text-soft); }
@media (max-width: 860px) {
  .availability-panel { grid-template-columns: 1fr; }
  .date-cell { min-height: 100px; }
}
@media (max-width: 520px) {
  .availability-panel { padding: 22px 14px; }
  .availability-month { padding: 18px 10px; }
  .availability-legend { flex-wrap: wrap; justify-content: center; gap: 9px 14px; }
  .date-cell { min-height: 94px; padding-inline: 2px; }
  .public-slot { grid-template-columns: 1fr; justify-items: center; gap: 0; }
  .public-slot em { font-size: .52rem; }
}
</style>
