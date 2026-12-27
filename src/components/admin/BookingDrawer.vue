<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useAdminDialog } from '@/composables/useAdminDialog'
import { PhCopy as Copy, PhDownloadSimple as Download, PhX as X, PhWarningCircle as WarningCircle } from '@phosphor-icons/vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getBookingPayment } from '@/config/bookingPayment'
import { BOOKING_STATUSES, SLOTS, getSlot, initialBookingStatus, isBookingRollback, USER_ROLES } from '@/domain/constants'
import { calculateOrderPricing, calculateVenuePrice, formatTwd, getBookedVenuePrice, getOrderAdjustment, getSelectedItems } from '@/domain/pricing'
import { formatBookingCreatedAt, paymentRecordErrors, paymentState, quotePending, transferMessage } from '@/domain/bookingPayments'
import BookingRemoval from './BookingRemoval.vue'
import BookingSection from './BookingSection.vue'
import BookingStatusBar from './BookingStatusBar.vue'
import BookingStatusToast from './BookingStatusToast.vue'

const props = defineProps({
  open: Boolean,
  booking: { type: Object, default: null },
  initialSlot: { type: Object, default: null },
  venues: { type: Array, default: () => [] },
  addOns: { type: Array, default: () => [] },
  equipment: { type: Array, default: () => [] },
  overrides: { type: Array, default: () => [] },
  role: { type: String, default: USER_ROLES.STAFF },
  saving: Boolean,
  saveError: { type: String, default: '' },
  savedMessage: { type: String, default: '' },
  statusNotice: { type: Object, default: null },
})
const emit = defineEmits(['close', 'save', 'removed', 'undo-status', 'dismiss-status'])

const emptyCustomer = () => ({ name: '', phone: '', email: '', lineName: '' })
const form = reactive({
  venueId: '', date: '', slotId: 'morning', status: initialBookingStatus(),
  customer: emptyCustomer(), attendeeCount: 4, notes: '', selectedAddOnIds: [],
  quoteAmounts: {}, equipmentQty: {}, manualTotal: '', overrideReason: '',
  paymentDeadline: '',
})
const touched = reactive({ submitted: false, invalidEmail: false })
const downloading = ref(false)
const downloadError = ref('')
const panel = ref(null)
const onKeydown = useAdminDialog(() => props.open, panel, close)
const formElement = ref(null)
const now = ref(new Date())
let timer
watch(() => props.open, (open, _, cleanup) => {
  if (!open) return
  now.value = new Date()
  timer = setInterval(() => { now.value = new Date() }, 30000)
  cleanup(() => clearInterval(timer))
})
function confirmUnload(event) {
  if (props.open && dirty.value) {
    event.preventDefault()
    event.returnValue = true
  }
}
window.addEventListener('beforeunload', confirmUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', confirmUnload))
onBeforeRouteLeave(() => {
  if (!props.open) return true
  close()
  return false
})

const savedForm = ref('')
const paymentDraft = ref(null)
// 收款中可改選其他狀態。暫存的欄位只有在已成立、已完成時才參與驗證及儲存。
const paymentConfirmation = computed(() => ['confirmed', 'completed'].includes(form.status) ? paymentDraft.value : null)
// 未付款訂單的「已成立」是收款預覽，實際轉換由原本的到帳流程處理。
const orderStatus = computed(() => paymentConfirmation.value && props.booking?.status === 'unpaid' && form.status === 'confirmed'
  ? 'unpaid' : form.status)
const orderChanged = computed(() => savedForm.value !== JSON.stringify({ ...form, status: orderStatus.value }))
const dirty = computed(() => Boolean(paymentConfirmation.value) || orderChanged.value)
// 開始下一次編輯後，避免還原上一步時覆蓋尚未儲存的欄位。
watch(dirty, changed => {
  if (changed && props.statusNotice) emit('dismiss-status')
})

function resetForm() {
  const booking = props.booking
  form.venueId = booking?.venueId || props.initialSlot?.venueId || props.venues.find((item) => item.active)?.id || ''
  form.date = booking?.date || props.initialSlot?.date || ''
  form.slotId = booking?.slotId || props.initialSlot?.slotId || 'morning'
  form.status = booking?.status || initialBookingStatus()
  form.customer = { ...emptyCustomer(), ...(booking?.customer || {}) }
  form.attendeeCount = booking?.attendeeCount || 4
  form.notes = booking?.notes || ''
  form.selectedAddOnIds = booking?.addOns?.map((item) => item.id) || []
  form.quoteAmounts = Object.fromEntries((booking?.addOns || []).map((item) => [item.id, item.quotedAmount ?? null]))
  form.equipmentQty = Object.fromEntries((booking?.equipment || []).map((item) => [item.id, item.quantity || 0]))
  form.manualTotal = booking?.manualTotal ?? ''
  form.overrideReason = booking?.overrideReason || ''
  form.paymentDeadline = booking?.paymentDeadline || ''
  paymentDraft.value = null
  touched.submitted = false
  touched.invalidEmail = false
  downloadError.value = ''
  savedForm.value = JSON.stringify(form)
}

watch([() => props.open, () => props.booking, () => props.initialSlot], ([open]) => {
  if (!open) return
  resetForm()
  nextTick(() => {
    if (!formElement.value) return
    for (const section of formElement.value.querySelectorAll(':scope > details')) section.open = !props.booking
    formElement.value.scrollTop = 0
  })
}, { immediate: true })

function withSnapshots(catalog, snapshots = []) {
  const items = new Map(catalog.map((item) => [item.id, item]))
  for (const item of snapshots) items.set(item.id, { ...items.get(item.id), ...item })
  return [...items.values()]
}

const activeVenues = computed(() => {
  const venues = props.venues.filter((item) => item.active || item.id === form.venueId)
  if (props.booking && props.booking.venueId === form.venueId && !venues.some((item) => item.id === form.venueId)) {
    venues.push({ id: form.venueId, name: props.booking.venueName })
  }
  return venues
})
// 舊報價沒有 quoteUnit，原先的議定金額是整筆總額，編輯時沿用原算法。
const activeAddOns = computed(() => withSnapshots(props.addOns, props.booking?.addOns?.map(item =>
  item.pricingMode === 'quote' && !item.quoteUnit && item.quotedAmount != null
    ? { ...item, quoteUnit: 'perBooking' } : item))
  .filter((item) => item.active || form.selectedAddOnIds.includes(item.id)))
const activeEquipment = computed(() => withSnapshots(props.equipment, props.booking?.equipment)
  .filter((item) => item.active || Number(form.equipmentQty[item.id]) > 0))
const selectedVenue = computed(() => props.venues.find((item) => item.id === form.venueId))
const slot = computed(() => getSlot(form.slotId))

const venuePricing = computed(() => {
  const snapshot = getBookedVenuePrice(props.booking, form)
  if (snapshot) return snapshot
  if (!form.date || !selectedVenue.value) return null
  return calculateVenuePrice({
    date: form.date,
    slotId: form.slotId,
    standardPrice: selectedVenue.value.standardPrice,
    overrides: props.overrides,
  })
})

const pricingState = computed(() => {
  if (props.booking?.payment || props.booking?.paidAt) {
    const { addOns, equipment, calculatedSubtotal, finalTotal, manualTotal, overrideReason, pricingIncomplete } = props.booking
    return { pricing: { addOns, equipment, calculatedSubtotal, finalTotal, manualTotal, overrideReason, pricingIncomplete }, error: '' }
  }
  const input = {
    venuePrice: venuePricing.value?.venueCalculatedPrice || 0,
    attendeeCount: form.attendeeCount,
    ...getSelectedItems({ addOns: activeAddOns.value, equipment: activeEquipment.value }, form),
    manualTotal: props.role === USER_ROLES.ADMIN ? form.manualTotal : props.booking?.manualTotal ?? null,
    overrideReason: props.role === USER_ROLES.ADMIN ? form.overrideReason : props.booking?.overrideReason || '',
  }
  try {
    return { pricing: calculateOrderPricing(input), error: '' }
  } catch (error) {
    return { pricing: calculateOrderPricing({ ...input, manualTotal: null }), error: error.message }
  }
})
const pricing = computed(() => pricingState.value.pricing)
const pendingQuotes = computed(() => pricing.value.addOns.filter(quotePending))
const saveLabel = computed(() => {
  if (props.saving) return '儲存中'
  return props.booking?.id ? '儲存' : '儲存訂單'
})
watch(() => pricing.value.pricingIncomplete, (incomplete) => {
  if (!props.booking) form.status = initialBookingStatus(incomplete)
})
const paid = computed(() => Boolean(props.booking?.payment || props.booking?.paidAt))
const pricingError = computed(() => {
  if (paid.value && venuePricing.value?.venueCalculatedPrice !== props.booking.venueCalculatedPrice) {
    return '已有收款紀錄，請選擇相同費用的場次。'
  }
  return pricingState.value.error
})
const collection = computed(() => paymentState({
  ...props.booking, ...pricing.value, date: form.date, status: form.status,
  createdAt: props.booking?.createdAt ?? now.value, paymentDeadline: form.paymentDeadline,
}, now.value))
const copyLabel = computed(() => ({
  paid: '複製收款確認', quote: '複製報價進度', overdue: '複製逾期提醒', free: '複製免付通知', review: '複製核對通知',
})[collection.value.kind] || '複製說明')
const sources = { officialCalendar: '官方行事曆', weekendFallback: '週末備援', adminOverride: '自訂日期' }
const summaryMoney = value => Number.isFinite(value) ? formatTwd(value) : '未記錄'

function lineTotal(item) {
  const line = pricing.value.addOns.find(row => row.id === item.id)
  if (!line || (line.pricingMode === 'quote' && line.quotedAmount == null)) return ''
  const perPerson = (line.quoteUnit || line.billingUnit) === 'perPerson'
  return perPerson ? formatTwd(line.quotedAmount ?? line.unitPrice) + ' × ' + form.attendeeCount + ' 人 ＝ ' + formatTwd(line.subtotal)
    : '小計 ' + formatTwd(line.subtotal)
}
const adjustment = computed(() => getOrderAdjustment(pricing.value))
const canConfirmPayment = computed(() => Boolean(props.booking?.id &&
  !props.booking.payment && !paymentConfirmation.value && props.booking.status === form.status &&
  ['unpaid', 'confirmed', 'completed'].includes(form.status) && !pricing.value.pricingIncomplete && pricing.value.finalTotal > 0))
const paymentErrors = computed(() => paymentConfirmation.value ? paymentRecordErrors(paymentConfirmation.value) : {})
const paymentDifference = computed(() => {
  const amount = paymentConfirmation.value?.amount ?? props.booking?.payment?.amount
  if (paymentErrors.value.amount || !amount) return ''
  const difference = Number(amount) - pricing.value.finalTotal
  if (!difference) return ''
  return '實收比訂單總額' + (difference > 0 ? '多 ' : '少 ') + formatTwd(Math.abs(difference))
})
const paymentError = computed(() => Object.values(paymentErrors.value)[0] || '')
const isPaymentFieldInvalid = (field) => touched.submitted && Boolean(paymentErrors.value[field])

const confirmingStatus = ref(false)
const statusChange = computed(() => {
  const from = props.booking?.status
  const to = form.status
  if (!from || from === to) return null
  const description = '「' + BOOKING_STATUSES[from].label + '」→「' + BOOKING_STATUSES[to].label + '」'
  return { description, rollback: isBookingRollback(from, to), voiding: to === 'void' }
})

async function confirmStatusChange() {
  const change = statusChange.value
  if (!change?.rollback && !change?.voiding) return true
  const booking = props.booking
  const restoring = booking.status === 'void'
  const title = change.voiding ? '作廢訂單' : restoring ? '恢復作廢訂單' : '還原訂單狀態'
  const effects = []
  if (change.voiding) {
    effects.push('將釋放原場次並保留訂單紀錄。')
  } else {
    if (restoring) effects.push('將重新檢查場次。若已被預約或封鎖，這次變更不會儲存。')
    if (booking.status === 'completed') effects.push('將清除原完成時間。')
    effects.push(form.status === 'unconfirmed'
      ? '前台不會標示已出租，後台仍會保留此場次。'
      : '儲存後，前台會將此場次標示為已出租。')
  }
  if (paid.value) effects.push('原收款紀錄會保留，不會自動退款。')
  const summary = [form.customer.name, form.date, slot.value.label].join(' · ')
  confirmingStatus.value = true
  try {
    await ElMessageBox.confirm([summary, change.description, ...effects].join('\n'), title, {
      type: 'warning', customClass: 'booking-status-warning', closeOnClickModal: false,
      confirmButtonText: change.voiding ? '確認作廢' : restoring ? '確認恢復' : '確認還原',
      confirmButtonClass: change.voiding ? 'el-button--danger' : '', cancelButtonText: '取消',
    })
    return props.open && props.booking === booking && statusChange.value === change
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') throw error
    if (props.booking === booking && statusChange.value === change) form.status = booking.status
    return false
  } finally {
    confirmingStatus.value = false
  }
}

const isFieldInvalid = (field) => {
  if (!touched.submitted) return false
  if (field === 'venueId') return !form.venueId || (!selectedVenue.value && !getBookedVenuePrice(props.booking, form))
  if (field === 'date') return !form.date
  if (field === 'slotId') return !form.slotId
  if (field === 'status') return !form.status
  if (field === 'name') return !form.customer.name.trim()
  if (field === 'phone') return !form.customer.phone.trim()
  if (field === 'attendeeCount') return !Number.isInteger(Number(form.attendeeCount)) || Number(form.attendeeCount) < 1 || Number(form.attendeeCount) > 100
  return false
}
const invalid = computed(() => ['venueId', 'date', 'slotId', 'status', 'name', 'phone', 'attendeeCount'].some(isFieldInvalid))

async function startPaymentConfirmation() {
  touched.submitted = false
  if (form.status === 'unpaid') form.status = 'confirmed'
  paymentDraft.value ??= { amount: '', date: '', time: '', lastFive: '' }
  await nextTick()
  formElement.value.querySelector('#payment-amount')?.focus({ preventScroll: true })
  formElement.value.scrollTop = 0
}

function close() {
  if (props.saving || (orderChanged.value && !window.confirm('有尚未儲存的變更，要捨棄這些變更嗎？'))) return
  emit('close')
}

async function copyInstructions() {
  let text
  try {
    const booking = props.booking
    const payment = paymentState(booking).canPay ? await getBookingPayment() : null
    if (!props.open || props.booking !== booking || dirty.value) return
    text = transferMessage(booking, payment)
  } catch (error) {
    ElMessage.error(error.code ? '無法讀取匯款資訊，請確認網路及登入狀態。' : error.message)
    return
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      // 內網 HTTP 無法使用 Clipboard API。
      const field = document.createElement('textarea')
      field.value = text
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
      field.readOnly = true
      const previous = document.activeElement
      document.body.append(field)
      try {
        field.select()
        field.setSelectionRange(0, text.length)
        if (!document.execCommand('copy')) throw new Error()
      } finally {
        field.remove()
        previous?.focus({ preventScroll: true })
      }
    }
    ElMessage.success('已' + copyLabel.value)
  } catch {
    ElMessageBox.alert(text, '無法自動複製，請選取文字複製', {
      customClass: 'transfer-message', confirmButtonText: '關閉',
    }).catch(() => {})
  }
}

async function downloadPdf() {
  const savedBooking = props.booking
  if (!savedBooking?.id || downloading.value || props.saving || dirty.value) return
  downloading.value = true
  downloadError.value = ''
  try {
    const { downloadBookingPdf } = await import('@/services/bookingPdf')
    await downloadBookingPdf(savedBooking)
  } catch {
    if (props.open && props.booking === savedBooking) downloadError.value = '無法下載 PDF，請稍後再試。'
  } finally {
    downloading.value = false
  }
}

function handleInvalid(event) {
  if (event.target.id === 'customer-email') touched.invalidEmail = true
  if (event.target === formElement.value.querySelector('input:invalid')) focusField(event.target)
}

async function focusField(input) {
  if (!input) return
  for (let section = input.closest('details'); section; section = section.parentElement?.closest('details')) {
    section.open = true
  }
  await nextTick()
  input.focus({ preventScroll: true })
  input.scrollIntoView({ block: 'center' })
}

function focusQuote() {
  return focusField(document.getElementById('quote-' + pendingQuotes.value[0].id))
}

async function submit() {
  if (props.saving || confirmingStatus.value) return
  if (pendingQuotes.value.length && !['unconfirmed', 'void'].includes(form.status)) return focusQuote()
  touched.submitted = true
  if (invalid.value || pricingError.value || paymentError.value) {
    await nextTick()
    const field = formElement.value.querySelector('.field-invalid input, .field-invalid [role="combobox"]')
    return focusField(field || formElement.value.querySelector('#booking-date'))
  }

  if (!await confirmStatusChange()) return
  const payload = {
    ...(props.booking || {}),
    venueId: form.venueId,
    venueName: props.booking?.venueId === form.venueId ? props.booking.venueName : selectedVenue.value?.name || '',
    date: form.date,
    slotId: form.slotId,
    status: orderStatus.value,
    originalStatus: props.booking?.status || form.status,
    customer: { ...form.customer },
    attendeeCount: Number(form.attendeeCount),
    notes: form.notes.trim(),
    ...(venuePricing.value || {}),
    ...pricing.value,
    paymentDeadline: form.paymentDeadline || '',
    paymentConfirmation: paymentConfirmation.value ? { ...paymentConfirmation.value } : null,
  }
  emit('save', payload)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open" class="drawer-backdrop" @mousedown.self="close">
        <aside ref="panel" tabindex="-1" class="booking-drawer" role="dialog" aria-modal="true" :aria-label="booking ? '編輯訂單' : '新增預約'" @keydown="onKeydown">
          <header>
            <div class="identity">
              <p>{{ booking ? '編輯訂單' : '新增預約' }}</p>
              <h2>{{ booking ? (form.customer.name || '未填姓名') : selectedVenue?.name }}</h2>
              <small>{{ form.date }} · {{ slot.label }} · {{ slot.time }}</small>
            </div>
            <button v-show="!statusNotice" type="button" aria-label="關閉" :disabled="saving" @click="close"><X :size="21" /></button>
          </header>

          <form id="booking-form" ref="formElement" class="booking-form" :class="{ creating: !booking }" :inert="saving" @invalid.capture="handleInvalid" @submit.prevent="submit">
            <BookingStatusBar
              v-model="form.status" :booking="booking" :role="role"
              :collecting="Boolean(paymentConfirmation)" :can-collect="canConfirmPayment" :needs-quote="pendingQuotes.length > 0"
              :payment-kind="collection.kind"
              @collect="startPaymentConfirmation" @quote="focusQuote"
            />
            <section class="form-section payment-section" :class="{ 'new-payment': !booking }">
              <h3>付款</h3>
              <div class="payment-info">
                <small :class="collection.kind">{{ collection.label }}</small>
                <details v-if="!paid && form.status !== 'void' && collection.kind !== 'free'" class="deadline" :open="!booking">
                  <summary>付款期限 {{ collection.due?.label || '未設定' }} · {{ form.paymentDeadline ? '手動' : '自動' }}</summary>
                  <div class="field"><label for="payment-deadline">另訂期限（台北時間，至當日結束）</label><el-date-picker id="payment-deadline" v-model="form.paymentDeadline" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" placeholder="留空依成立時間計算" /></div>
                  <small>清除後恢復自動計算。活動距成立日未滿七天為 24 小時，其餘為七日，逾期請人工確認。</small>
                </details>
                <button v-if="canConfirmPayment && form.status !== 'unpaid'" class="button-primary" type="button" :disabled="saving" @click="startPaymentConfirmation">確認到帳</button>
              </div>
              <template v-if="booking?.payment">
                <dl class="payment-summary">
                  <div><dt>實收金額</dt><dd>{{ formatTwd(booking.payment.amount) }}</dd></div>
                  <div v-if="booking.payment.date"><dt>匯款日期</dt><dd>{{ booking.payment.date }}</dd></div>
                  <div v-if="booking.payment.time"><dt>匯款時間</dt><dd>{{ booking.payment.time }}</dd></div>
                  <div v-if="booking.payment.bank"><dt>匯出銀行</dt><dd>{{ booking.payment.bank }}</dd></div>
                  <div v-if="booking.payment.lastFive"><dt>帳號末五碼</dt><dd>{{ booking.payment.lastFive }}</dd></div>
                </dl>
              </template>
              <template v-else-if="paymentConfirmation">
                <div class="form-grid two-columns">
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('amount') }"><label for="payment-amount" class="required-field">實收金額</label><el-input id="payment-amount" v-model.trim="paymentConfirmation.amount" inputmode="numeric" :placeholder="formatTwd(pricing.finalTotal)" aria-required="true" :aria-invalid="isPaymentFieldInvalid('amount')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('lastFive') }"><label for="payment-last-five" class="required-field">帳號末五碼</label><el-input id="payment-last-five" v-model.trim="paymentConfirmation.lastFive" inputmode="numeric" maxlength="5" aria-required="true" :aria-invalid="isPaymentFieldInvalid('lastFive')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('date') }"><label for="payment-date">匯款日期（選填）</label><el-date-picker id="payment-date" v-model="paymentConfirmation.date" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" placeholder="選擇日期" :aria-invalid="isPaymentFieldInvalid('date')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('time') }"><label for="payment-time">匯款時間（選填）</label><el-input id="payment-time" v-model="paymentConfirmation.time" :class="{ 'empty-time': !paymentConfirmation.time }" type="time" :aria-invalid="isPaymentFieldInvalid('time')" /></div>
                </div>
                <small v-if="paymentDifference" class="payment-difference" role="status">{{ paymentDifference }}，儲存後仍會記為已到帳。</small>
                <small v-if="!statusChange">請核對實收金額後儲存。</small>
              </template>
              <small v-else-if="paymentDraft && Object.values(paymentDraft).some(Boolean)" class="payment-difference" role="status">收款資料已暫存。若以目前狀態儲存，將不會登錄這筆款項。</small>
              <small v-else-if="booking?.paidAt">這筆舊訂單有付款時間，請核對實收後重新登錄。</small>
              <small v-if="paid">已有收款紀錄，費用已鎖定。</small>
              <small v-if="booking?.payment && paymentDifference" class="payment-difference">{{ paymentDifference }}。</small>
            </section>
            <BookingSection class="slots-section" title="場次">
              <template #summary>
                <span class="recap-line">
                  <span>{{ selectedVenue?.name || booking?.venueName }} · {{ form.date ? form.date.slice(5).replace('-', '/') : '未選日期' }} <span class="slot-time">{{ slot.label }} {{ slot.time }}</span></span>
                  <strong v-if="venuePricing">{{ summaryMoney(venuePricing.venueCalculatedPrice) }}</strong>
                </span>
              </template>
              <div v-if="venuePricing" class="price-preview">
                <span>{{ venuePricing.isHoliday ? '假日' : `${slot.label}平日` }}</span>
                <strong>{{ formatTwd(venuePricing.venueCalculatedPrice) }}</strong>
                <small>{{ booking && getBookedVenuePrice(booking, form) ? '原訂價格 · ' : '' }}{{ sources[venuePricing.calendarSource] }} {{ venuePricing.holidayName }}</small>
              </div>
              <div class="form-grid slot-fields">
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('venueId') }"><label for="booking-venue" class="required-field">場地</label><el-select id="booking-venue" v-model="form.venueId" placeholder="請選擇場地" :aria-required="true" :aria-invalid="isFieldInvalid('venueId')"><el-option v-for="venue in activeVenues" :key="venue.id" :label="venue.name" :value="venue.id" /></el-select></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('date') }"><label for="booking-date" class="required-field">日期</label><el-date-picker id="booking-date" v-model="form.date" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" placeholder="選擇日期" :aria-required="true" :aria-invalid="isFieldInvalid('date')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('slotId') }"><label for="booking-slot" class="required-field">時段</label><el-select id="booking-slot" v-model="form.slotId" :aria-required="true" :aria-invalid="isFieldInvalid('slotId')"><el-option v-for="slotOption in SLOTS" :key="slotOption.id" :label="`${slotOption.label} ${slotOption.time}`" :value="slotOption.id" /></el-select></div>
              </div>
            </BookingSection>

            <BookingSection class="contact-section" title="聯絡資料">
              <template #summary>
                <span class="recap-line">
                  <span>{{ form.customer.name || '未填姓名' }} · <span class="phone">{{ form.customer.phone || '未填電話' }}</span></span>
                  <strong>{{ form.attendeeCount ? form.attendeeCount + ' 人' : '未填人數' }}</strong>
                </span>
              </template>
              <small v-if="booking">{{ formatBookingCreatedAt(booking.createdAt) }} 建立</small>
              <div class="form-grid two-columns contact-fields">
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('name') }"><label for="customer-name" class="required-field">姓名</label><el-input id="customer-name" v-model.trim="form.customer.name" autocomplete="name" :aria-required="true" :aria-invalid="isFieldInvalid('name')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('phone') }"><label for="customer-phone" class="required-field">電話</label><el-input id="customer-phone" v-model.trim="form.customer.phone" type="tel" autocomplete="tel" :aria-required="true" :aria-invalid="isFieldInvalid('phone')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('attendeeCount') }"><label for="attendees" class="required-field">參加人數</label><el-input-number id="attendees" v-model="form.attendeeCount" :disabled="paid" :min="1" :max="100" :aria-required="true" :aria-invalid="isFieldInvalid('attendeeCount')" /></div>
                <details class="contact-extra" :open="!booking || Boolean(booking.customer?.email || booking.customer?.lineName)">
                  <summary>其他聯絡方式</summary>
                  <div class="form-grid two-columns">
                    <div class="field" :class="{ 'field-invalid': touched.invalidEmail }">
                      <label for="customer-email">Email</label>
                      <el-input id="customer-email" v-model.trim="form.customer.email" type="email" autocomplete="email" :aria-invalid="touched.invalidEmail" :aria-describedby="touched.invalidEmail ? 'email-error' : undefined" @input="touched.invalidEmail = false" />
                      <small v-if="touched.invalidEmail" id="email-error" class="error-text" role="alert">請確認 Email 格式，或將此欄留空。</small>
                    </div>
                    <div class="field"><label for="customer-line">LINE 名稱</label><el-input id="customer-line" v-model.trim="form.customer.lineName" /></div>
                  </div>
                </details>
              </div>
            </BookingSection>

            <BookingSection title="附加項目" class="addons-section">
              <template #summary>
                <span v-if="!pricing.addOns.length" class="recap-empty">未加購</span>
                <span v-for="item in pricing.addOns" :key="item.id" class="recap-line">
                  <span>{{ item.name }}<template v-if="(item.pricingMode === 'quote' ? item.quoteUnit : item.billingUnit) === 'perPerson'"> × {{ item.quantity ?? form.attendeeCount }} 人</template></span>
                  <strong v-if="quotePending(item)" class="pending-price">待報價</strong>
                  <strong v-else>{{ summaryMoney(item.subtotal) }}</strong>
                </span>
              </template>
              <div v-if="!activeAddOns.length" class="inline-empty">目前沒有可用項目。</div>
              <el-checkbox-group v-else v-model="form.selectedAddOnIds" :disabled="paid" class="add-on-list" aria-label="附加項目">
                <div v-for="item in activeAddOns" :key="item.id" class="line-item">
                  <el-checkbox :value="item.id"><span><strong>{{ item.name }}</strong><small>{{ item.pricingMode === 'quote' ? '討論後報價' : `${formatTwd(item.unitPrice)} / ${item.billingUnit === 'perPerson' ? '人' : '筆'}` }}</small></span></el-checkbox>
                  <div v-if="item.pricingMode === 'quote' && form.selectedAddOnIds.includes(item.id)" class="field compact"><label :for="`quote-${item.id}`">{{ (item.quoteUnit || item.billingUnit) === 'perPerson' ? '每人單價' : '整筆總額' }}</label><el-input-number :id="`quote-${item.id}`" v-model="form.quoteAmounts[item.id]" :precision="0" :disabled="paid" :min="0" :controls="false" /></div>
                  <small v-if="lineTotal(item)" class="line-total">{{ lineTotal(item) }}</small>
                </div>
              </el-checkbox-group>
            </BookingSection>

            <BookingSection title="器材租借" class="equipment-section">
              <template #summary>
                <span v-if="!pricing.equipment.length" class="recap-empty">未租借</span>
                <span v-for="item in pricing.equipment" :key="item.id" class="recap-line">
                  <span>{{ item.name }} × {{ item.quantity ?? '未記錄' }}</span>
                  <strong v-if="quotePending(item)" class="pending-price">待報價</strong>
                  <strong v-else>{{ summaryMoney(item.subtotal) }}</strong>
                </span>
              </template>
              <div v-if="!activeEquipment.length" class="inline-empty">目前沒有可用器材。</div>
              <div v-for="item in activeEquipment" :key="item.id" class="line-item equipment-line">
                <div><strong>{{ item.name }}</strong><small>{{ formatTwd(item.unitPrice) }} / {{ item.chargeLabel }}</small></div>
                <div class="field compact"><label :for="`qty-${item.id}`">數量</label><el-input-number :id="`qty-${item.id}`" v-model="form.equipmentQty[item.id]" :disabled="paid" :precision="0" :min="0" /></div>
                <small v-if="form.equipmentQty[item.id]" class="line-total">小計 {{ formatTwd(item.unitPrice * form.equipmentQty[item.id]) }}</small>
              </div>
            </BookingSection>

            <BookingSection class="totals-section" title="金額與備註">
              <template #summary>
                <span class="recap-line">
                  <span>{{ pricing.pricingIncomplete ? '目前試算' : '明細合計' }}</span>
                  <strong>{{ summaryMoney(pricing.calculatedSubtotal) }}</strong>
                </span>
                <span v-if="adjustment" class="recap-line">
                  <span>{{ adjustment < 0 ? '優惠折扣' : '加價調整' }}</span>
                  <strong :class="{ discount: adjustment < 0 }">{{ adjustment < 0 ? '−' : '+' }}{{ formatTwd(Math.abs(adjustment)) }}</strong>
                </span>
                <span v-if="form.notes.trim()" class="recap-notes">{{ form.notes }}</span>
              </template>
              <div class="total-box">
                <span>明細合計</span><strong>{{ formatTwd(pricing.calculatedSubtotal) }}</strong>
                <template v-if="adjustment"><span>{{ adjustment < 0 ? '優惠折扣' : '加價調整' }}</span><span class="price-adjustment" :class="{ discount: adjustment < 0 }">{{ adjustment < 0 ? '-' : '+' }}{{ formatTwd(Math.abs(adjustment)) }}</span></template>
                <small v-if="pricing.pricingIncomplete"><WarningCircle :size="16" /> 尚有待報價項目{{ booking ? '' : '，將先存為未確認' }}</small>
              </div>
              <details v-if="role === USER_ROLES.ADMIN" class="adjust" :open="!booking || booking.manualTotal != null">
                <summary>調整總額</summary>
                <div class="form-grid two-columns">
                  <div class="field" :class="{ 'field-invalid': pricingState.error && form.overrideReason.trim() }"><label for="manual-total">覆寫總額</label><el-input id="manual-total" v-model="form.manualTotal" :disabled="paid" type="number" min="0" placeholder="留空使用系統試算" /></div>
                  <div class="field" :class="{ 'field-invalid': pricingState.error && !form.overrideReason.trim() }"><label for="override-reason">調整原因</label><el-input id="override-reason" v-model.trim="form.overrideReason" :disabled="paid" /></div>
                </div>
              </details>
              <div class="field"><label for="notes">備註</label><el-input id="notes" v-model="form.notes" type="textarea" :rows="3" /></div>
            </BookingSection>
          </form>

          <footer class="drawer-actions">
            <p v-if="downloadError" class="error-text" role="alert">{{ downloadError }}</p>
            <p v-if="saveError" class="error-text" role="alert">
              {{ saveError }}
              <button v-if="saveError.includes('場次已被')" class="reselect" type="button" @click="focusField(formElement.querySelector('#booking-date'))">改選日期或時段</button>
            </p>
            <p v-else-if="touched.submitted && (invalid || pricingError || paymentError)" class="error-text" role="alert">{{ invalid ? '請填寫標示的必填欄位。' : pricingError || paymentError }}</p>
            <p v-else-if="pricingError" class="error-text" role="alert">{{ pricingError }}</p>
            <p v-else-if="statusChange" class="drawer-feedback status-change" role="status">
              <strong>{{ statusChange.description }}</strong>
              <span>{{ statusChange.rollback || statusChange.voiding ? '儲存時需再次確認。' : '儲存後生效。' }}</span>
            </p>
            <p v-else-if="dirty && booking?.id && !paymentConfirmation" class="drawer-feedback">請先儲存變更，再下載 PDF 或複製說明。</p>
            <p v-else-if="savedMessage && !dirty && !statusNotice" class="drawer-feedback saved" role="status">{{ savedMessage }}</p>
            <div class="drawer-toolbar">
              <div class="drawer-total" aria-live="polite">
                <span>{{ form.date }} · {{ slot.label }} · {{ pricing.pricingIncomplete ? '目前試算' : '訂單總額' }}</span>
                <strong>{{ formatTwd(pricing.finalTotal) }}</strong>
              </div>
              <div class="drawer-buttons">
                <button v-if="booking?.id" class="button-secondary" type="button" :disabled="saving || downloading || dirty" @click="downloadPdf">
                  <Download :size="15" aria-hidden="true" />{{ downloading ? '產生中' : '下載 PDF' }}
                </button>
                <button v-if="booking?.id && booking.status !== 'void'" class="button-secondary" type="button" :disabled="saving || dirty" @click="copyInstructions">
                  <Copy :size="15" aria-hidden="true" />{{ copyLabel }}
                </button>
                <div class="drawer-commit">
                  <BookingRemoval v-if="booking?.id" placement="drawer" :booking="booking" :disabled="saving || downloading || dirty" @done="emit('dismiss-status'); emit('close'); emit('removed')" />
                  <button v-else class="button-secondary" type="button" :disabled="saving" @click="close">取消</button>
                  <button class="button-primary" type="submit" form="booking-form" :disabled="saving">{{ saveLabel }}</button>
                </div>
              </div>
            </div>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
  <Teleport v-if="statusNotice" :to="panel || 'body'">
    <BookingStatusToast :notice="statusNotice" :drawer-open="Boolean(panel)" @undo="emit('undo-status')" @dismiss="emit('dismiss-status')" />
  </Teleport>
</template>

<style scoped>
.drawer-backdrop { color-scheme: light; --surface: #f8fafc; --surface-raised: #fff; --surface-soft: #f1f5f9; --surface-strong: #e2e8f0; --text: #1e293b; --text-soft: #64748b; --line: #e2e8f0; --accent: #2563eb; --accent-strong: #1d4ed8; --accent-soft: #eff6ff; --danger: #dc2626; --warning: #d97706; position: fixed; inset: 0; z-index: var(--layer-modal); background: rgb(15 23 42 / .62); backdrop-filter: blur(3px); }
.booking-drawer { position: absolute; inset: 0 0 0 auto; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; width: min(100%, 720px); overflow: hidden; background: var(--surface-raised); color: var(--text); box-shadow: -22px 0 70px rgb(15 23 42 / .24); }
.booking-drawer > header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding: 12px 24px; background: var(--surface-raised); }
.booking-form { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow-y: auto; overscroll-behavior: contain; }
.booking-drawer header p { margin: 0; color: var(--accent); font-size: .68rem; font-weight: 800; letter-spacing: .13em; }
.booking-drawer header h2 { margin: 2px 0 0; font-size: 1.3rem; }
.booking-drawer header button { display: grid; width: 40px; height: 40px; place-items: center; border: 0; border-radius: 50%; background: var(--surface-soft); color: var(--text); }
.form-section { display: grid; gap: 14px; border-bottom: 1px solid var(--line); padding: 18px 24px; }
.form-section h3 { margin: 0; font-size: 1rem; }
.form-section > small { color: var(--text-soft); }
.payment-section > .payment-difference { color: #92400e; font-variant-numeric: tabular-nums; }
.payment-summary { display: flex; flex-wrap: wrap; gap: 12px 24px; margin: 0; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-soft); }
.payment-summary dt { color: var(--text-soft); font-size: .78rem; }
.payment-summary dd { margin: 2px 0 0; font-weight: 700; }
.required-field::after { margin-inline-start: 3px; color: var(--danger); content: '＊'; }
.field-invalid .error-text { color: #b91c1c; }
.field-invalid :deep(.el-input__wrapper),
.field-invalid :deep(.el-select__wrapper),
.field-invalid :deep(.el-date-editor),
.field-invalid :deep(.el-date-editor .el-input__wrapper),
.field-invalid :deep(.el-input-number .el-input__wrapper),
.field-invalid :deep(.el-textarea__inner) { border-color: var(--danger) !important; box-shadow: 0 0 0 1px var(--danger) !important; }
.form-grid { display: grid; gap: 16px; }
.two-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.slot-fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.price-preview { display: grid; grid-template-columns: 1fr auto; align-items: center; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 16px; background: var(--accent-soft); }
.price-preview span { color: var(--accent-strong); font-weight: 700; }
.price-preview strong { color: var(--accent-strong); font-size: 1.25rem; }
.add-on-list { display: grid; gap: 18px; font-size: inherit; }
.line-item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(170px, .45fr); align-items: center; gap: 18px; border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; background: #f8fafc; overflow-wrap: anywhere; }
.line-item > label { display: flex; align-items: center; gap: 11px; }
.line-item :deep(.el-checkbox) { height: auto; align-items: flex-start; white-space: normal; }
.line-item :deep(.el-checkbox__label) { color: var(--text); }
.line-item span, .equipment-line > div:first-child { display: grid; }
.line-item small { color: var(--text-soft); font-size: .78rem; }
.compact { grid-template-columns: auto minmax(70px, 1fr); align-items: center; gap: 8px; }
.compact label { font-size: .75rem; }
.compact :deep(.el-input-number) { min-width: 0; }
.total-box { display: grid; grid-template-columns: 1fr auto; align-items: center; row-gap: 4px; border: 1px solid var(--line); border-radius: 12px; padding: 15px; background: #f8fafc; }
.total-box span { color: var(--text-soft); }
.total-box strong { font-size: 1.4rem; }
.total-box .price-adjustment { text-align: right; font-weight: 700; }
.total-box .discount { color: #047857; }
.total-box small { display: flex; grid-column: 1 / -1; align-items: center; gap: 6px; color: var(--warning); }
.inline-empty { color: var(--text-soft); font-size: .9rem; }
.drawer-actions { padding: 12px 24px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--surface-raised); }
.reselect { color: #1d4ed8; font-weight: 700; border: 0; padding: 6px; background: none; }
.drawer-actions .error-text { margin: 0 0 8px; }
.drawer-feedback { margin: 0 0 8px; color: var(--text-soft); font-size: .78rem; }
.drawer-feedback.saved { color: #047857; }
.drawer-feedback.status-change { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; padding: 7px 10px; color: #9d174d; background: #fdf2f8; border: 1px solid #fbcfe8; border-radius: 9px; line-height: 1.5; }
.status-change strong { font-size: .84rem; }
.drawer-toolbar { display: flex; align-items: center; gap: 24px; }
.drawer-buttons, .drawer-commit { display: flex; align-items: center; gap: 8px; }
.drawer-buttons { flex: 1; }
.drawer-commit { margin-inline-start: auto; }
.drawer-buttons button {
  min-height: 38px;
  height: 38px;
  gap: 5px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: .83rem;
  font-weight: 700;
  white-space: nowrap;
}
.drawer-commit > .booking-removal,
.drawer-commit > .booking-removal + .button-primary { width: 64px; padding-inline: 0; }
:global(.transfer-message .el-message-box__message p) { white-space: pre-wrap; user-select: text; max-height: 60vh; overflow-y: auto; }
:global(.el-message-box.booking-status-warning) { --el-color-primary: #1d4ed8; padding: 18px; border-radius: 14px; max-height: calc(100dvh - 32px); overflow-y: auto; }
:global(.booking-status-warning .el-message-box__message p) { white-space: pre-line; overflow-wrap: anywhere; line-height: 1.7; }
:global(.booking-status-warning .el-message-box__btns button) { min-height: 44px; padding-inline: 18px; border-radius: 9px; }
.drawer-total { display: grid; min-width: 0; gap: 2px; }
.drawer-total span { color: var(--text-soft); font-size: .72rem; }
.drawer-total strong { color: var(--text); font-size: 1.18rem; font-weight: 800; font-variant-numeric: tabular-nums; }
.drawer-actions .button-primary { background: #0f172a; box-shadow: 0 8px 18px rgb(15 23 42 / .15); }
.drawer-enter-active, .drawer-leave-active { transition: opacity .2s ease; }
.drawer-enter-active .booking-drawer, .drawer-leave-active .booking-drawer { transition: transform .28s cubic-bezier(.16,1,.3,1); }
.drawer-enter-from, .drawer-leave-to { opacity: 0; }
.drawer-enter-from .booking-drawer, .drawer-leave-to .booking-drawer { transform: translateX(100%); }
.booking-drawer { --notice-width: 300px; grid-template-columns: minmax(0,1fr); outline: none; }
.booking-form > * { flex: none; min-width: 0; }
.identity, .field { min-width: 0; }
.empty-time:not(:focus-within) :deep(input[type=time]) { opacity: 0; }
.empty-time:not(:focus-within) :deep(.el-input__wrapper)::before { content: '時：分'; position: absolute; color: var(--text-soft); pointer-events: none; }
.identity h2 { overflow-wrap: anywhere; line-height: 1.4; }
.identity small, .contact-section small:not(.error-text), .payment-info small { color: var(--text-soft); font-size: .81rem; font-weight: 500; }
.identity small { display: block; margin-top: 2px; white-space: nowrap; }
@media (min-width: 641px) {
  /* 通知覆蓋右上角，避免通知進出時標題換行。 */
  .identity { max-width: calc(100% - var(--notice-width)); }
}
.payment-info { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; }
.payment-info > button { margin-inline-start: auto; }
.payment-info .overdue { color: #b91c1c; }
.payment-info .paid { color: #047857; }
.payment-info .review, .payment-info .quote { color: #92400e; }
.booking-drawer header button { flex: none; }
.new-payment { order: 1; }
.contact-extra { grid-column: 1 / -1; }
.contact-extra summary { padding-block: 7px; }
.contact-extra[open] summary { margin-bottom: 6px; }
.payment-section { gap: 12px; padding-block: 16px; background: #f8fafc; }
summary { cursor: pointer; color: var(--accent-strong); font-size: .88rem; line-height: 1.5; font-weight: 650; padding-block: 10px; }
.deadline { flex: 1 1 220px; min-width: 0; }
.deadline summary { font-size: .82rem; }
.deadline .field { margin-bottom: 6px; }
.recap-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: 6px 12px; }
.recap-line strong { white-space: nowrap; color: var(--text); font-weight: 650; font-variant-numeric: tabular-nums; }
.recap-line .pending-price { color: #92400e; }
.recap-empty { color: var(--text-soft); }
.recap-line .discount { color: #047857; }
.slot-time { white-space: nowrap; }
.phone { display: inline-block; max-width: 100%; }
.recap-notes { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; white-space: pre-line; }
.line-total, .price-preview small { grid-column: 1 / -1; }
.price-preview small { color: #526586; }
.line-item .line-total { color: #1d4ed8; font-weight: 650; }
@media (max-width: 900px) {
  .creating .contact-section { order: -1; }
}
@media (max-width: 640px) {
  .creating .contact-section .form-grid { gap: 9px; }
  .booking-drawer > header { padding: 11px 16px; }
  .booking-drawer header h2 { font-size: 1.08rem; }
  .form-section { padding: 15px 16px; }
  .form-section, .form-grid, .line-item { gap: 11px; }
  .form-section { grid-template-columns: minmax(0,1fr); }
  .slots-section .form-grid, .payment-section .form-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .slot-fields .field:first-child { grid-column: 1 / -1; }
  .slots-section :deep(.el-select__wrapper), .slots-section :deep(.el-input__wrapper), .payment-section :deep(.el-input__wrapper) { font-size: 13px; padding-inline: 8px; gap: 3px; }
  .price-preview { padding: 8px 12px; }
  .drawer-actions { padding-block: 8px max(10px,env(safe-area-inset-bottom)); }
  .drawer-buttons button { min-height: 42px; padding-inline: 7px; }
  .drawer-buttons svg { display: none; }
  .payment-info > button { min-height: 42px; padding: 0 12px; font-size: 14px; }
  .drawer-feedback, .drawer-actions .error-text { font-size: .78rem; }
  .booking-drawer :deep(input:not([readonly]):not([role="combobox"])), .booking-drawer :deep(textarea) { font-size: 16px; }

  .two-columns { grid-template-columns: minmax(0,1fr); }
  .line-item { grid-template-columns: 1fr; }
  .drawer-actions { padding-inline: 16px; }
  .drawer-toolbar { display: grid; gap: 8px; }
  .drawer-total { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .drawer-buttons, .drawer-commit { gap: 6px; }
}
@media (max-width: 390px) {
  .drawer-actions { padding-inline: 10px; }
  .drawer-buttons button { padding-inline: 6px; font-size: .8rem; }
  .drawer-commit > .booking-removal,
  .drawer-commit > .booking-removal + .button-primary { width: 56px; }
  .drawer-buttons svg { display: none; }
}
@media (max-width: 359px) {
  .drawer-buttons, .drawer-commit { gap: 4px; }
  .drawer-buttons button { padding-inline: 4px; font-size: 12px; }
  .drawer-commit > .booking-removal, .drawer-commit > .booking-removal + .button-primary { width: 51px; }
  .slots-section .form-grid, .payment-section .form-grid { grid-template-columns: minmax(0,1fr); }
}
@media (max-height: 500px) {
  .booking-drawer > header, .drawer-actions { padding-block: 5px; }
  .booking-drawer header h2 { font-size: 1rem; }
  .drawer-toolbar { gap: 8px; }
  .form-section { padding-block: 12px; gap: 10px; }
  .form-grid { gap: 10px; }
}
@media (max-height: 500px) and (min-width: 641px) {
  .creating .contact-fields { grid-template-columns: repeat(3,minmax(0,1fr)); }
}
</style>
