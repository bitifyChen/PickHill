<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useAdminDialog } from '@/composables/useAdminDialog'
import { PhCopy as Copy, PhDownloadSimple as Download, PhX as X, PhWarningCircle as WarningCircle } from '@phosphor-icons/vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getBookingPayment } from '@/config/bookingPayment'
import { BOOKING_STATUSES, SLOTS, canTransitionStatus, getAllowedStatuses, getBookingStatusCssVars, getSlot, initialBookingStatus, USER_ROLES } from '@/domain/constants'
import { calculateOrderPricing, calculateVenuePrice, formatTwd, getBookedVenuePrice, getOrderAdjustment } from '@/domain/pricing'
import { formatBookingCreatedAt, paymentRecordErrors, paymentState, todayInTaipei, transferMessage } from '@/domain/bookingPayments'
import BookingRemoval from './BookingRemoval.vue'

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
  allowSlotActions: Boolean,
})
const emit = defineEmits(['close', 'save', 'slot-actions', 'removed'])

const emptyCustomer = () => ({ name: '', phone: '', email: '', lineName: '' })
const form = reactive({
  venueId: '', date: '', slotId: 'morning', status: initialBookingStatus(),
  customer: emptyCustomer(), attendeeCount: 4, notes: '', selectedAddOnIds: [],
  quoteAmounts: {}, equipmentQty: {}, manualTotal: '', overrideReason: '', statusChangeReason: '',
  paymentDeadline: '', paymentConfirmation: null,
})
const touched = reactive({ submitted: false })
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
const dirty = computed(() => savedForm.value !== JSON.stringify(form))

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
  form.statusChangeReason = ''
  form.paymentDeadline = booking?.paymentDeadline || ''
  form.paymentConfirmation = null
  touched.submitted = false
  downloadError.value = ''
  savedForm.value = JSON.stringify(form)
}

watch([() => props.open, () => props.booking, () => props.initialSlot], ([open]) => {
  if (!open) return
  resetForm()
  nextTick(() => { if (formElement.value) formElement.value.scrollTop = 0 })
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

const selectedAddOns = computed(() => activeAddOns.value
  .filter((item) => form.selectedAddOnIds.includes(item.id))
  .map((item) => ({
    id: item.id,
    name: item.name,
    pricingMode: item.pricingMode,
    billingUnit: item.billingUnit,
    unitPrice: Number(item.unitPrice || 0),
    ...(item.pricingMode === 'quote' ? { quoteUnit: item.quoteUnit || item.billingUnit } : {}),
    quotedAmount: item.pricingMode === 'quote' ? form.quoteAmounts[item.id] : null,
  })))

const selectedEquipment = computed(() => activeEquipment.value
  .filter((item) => Number(form.equipmentQty[item.id] || 0) > 0)
  .map((item) => ({
    id: item.id,
    name: item.name,
    pricingMode: item.pricingMode,
    unitPrice: Number(item.unitPrice || 0),
    chargeLabel: item.chargeLabel,
    quantity: Number(form.equipmentQty[item.id]),
    ...(item.pricingMode === 'quote' ? { quotedAmount: item.quotedAmount ?? null } : {}),
  })))

const pricingState = computed(() => {
  if (props.booking?.payment || props.booking?.paidAt) {
    const { addOns, equipment, calculatedSubtotal, finalTotal, manualTotal, overrideReason, pricingIncomplete } = props.booking
    return { pricing: { addOns, equipment, calculatedSubtotal, finalTotal, manualTotal, overrideReason, pricingIncomplete }, error: '' }
  }
  const input = {
    venuePrice: venuePricing.value?.venueCalculatedPrice || 0,
    attendeeCount: form.attendeeCount,
    selectedAddOns: selectedAddOns.value,
    equipment: selectedEquipment.value,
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

function lineTotal(item) {
  const line = pricing.value.addOns.find(row => row.id === item.id)
  if (!line || (line.pricingMode === 'quote' && line.quotedAmount == null)) return ''
  const perPerson = (line.quoteUnit || line.billingUnit) === 'perPerson'
  return perPerson ? formatTwd(line.quotedAmount ?? line.unitPrice) + ' × ' + form.attendeeCount + ' 人 ＝ ' + formatTwd(line.subtotal)
    : '小計 ' + formatTwd(line.subtotal)
}
const adjustment = computed(() => getOrderAdjustment(pricing.value))
const canConfirmPayment = computed(() => props.booking?.id && !props.booking.payment && form.status !== 'void' && !pricing.value.pricingIncomplete && pricing.value.finalTotal > 0)
const paymentErrors = computed(() => form.paymentConfirmation ? paymentRecordErrors(form.paymentConfirmation, pricing.value.finalTotal) : {})
const paymentError = computed(() => Object.values(paymentErrors.value)[0] || '')
const isPaymentFieldInvalid = (field) => touched.submitted && Boolean(paymentErrors.value[field])

const statusOptions = computed(() => {
  if (!props.booking) return [form.status]
  return [...new Set([props.booking.status, ...getAllowedStatuses(props.booking.status, props.role)])]
})
const statusSelectStyle = computed(() => getBookingStatusCssVars(form.status))
const statusOptionStyle = (status) => getBookingStatusCssVars(status)
const needsStatusReason = computed(() => props.booking &&
  form.status !== props.booking.status &&
  props.role === USER_ROLES.ADMIN &&
  !canTransitionStatus(props.booking.status, form.status, USER_ROLES.STAFF))
const isFieldInvalid = (field) => {
  if (!touched.submitted) return false
  if (field === 'venueId') return !form.venueId || (!selectedVenue.value && !getBookedVenuePrice(props.booking, form))
  if (field === 'date') return !form.date
  if (field === 'slotId') return !form.slotId
  if (field === 'status') return !form.status
  if (field === 'name') return !form.customer.name.trim()
  if (field === 'phone') return !form.customer.phone.trim()
  if (field === 'attendeeCount') return !Number.isInteger(Number(form.attendeeCount)) || Number(form.attendeeCount) < 1 || Number(form.attendeeCount) > 100
  if (field === 'statusChangeReason') return Boolean(needsStatusReason.value && !form.statusChangeReason.trim())
  return false
}
const invalid = computed(() => ['venueId', 'date', 'slotId', 'status', 'name', 'phone', 'attendeeCount'].some(isFieldInvalid))

async function startPaymentConfirmation() {
  touched.submitted = false
  form.paymentConfirmation = { amount: '', date: todayInTaipei(), time: '', lastFive: '' }
  await nextTick()
  formElement.value.querySelector('#payment-amount')?.focus({ preventScroll: true })
  formElement.value.scrollTop = 0
}

function allowExit() {
  return !props.saving && (!dirty.value || window.confirm('有尚未儲存的變更，要捨棄這些變更嗎？'))
}

function close() {
  if (allowExit()) emit('close')
}

function openSlotActions(event) {
  if (allowExit()) emit('slot-actions', event)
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

async function submit() {
  if (props.saving) return
  touched.submitted = true
  const adjust = formElement.value?.querySelector('.adjust')
  if (adjust && pricingState.value.error) {
    adjust.open = true
    adjust.querySelector(form.overrideReason.trim() ? '#manual-total' : '#override-reason')?.focus()
  }
  if (invalid.value || pricingError.value || isFieldInvalid('statusChangeReason') || paymentError.value) {
    await nextTick()
    formElement.value?.querySelector('.field-invalid input, .field-invalid [role="combobox"]')?.focus()
    return
  }

  const payload = {
    ...(props.booking || {}),
    venueId: form.venueId,
    venueName: props.booking?.venueId === form.venueId ? props.booking.venueName : selectedVenue.value?.name || '',
    date: form.date,
    slotId: form.slotId,
    status: form.status,
    originalStatus: props.booking?.status || form.status,
    statusChangeReason: form.statusChangeReason.trim(),
    customer: { ...form.customer },
    attendeeCount: Number(form.attendeeCount),
    notes: form.notes.trim(),
    ...(venuePricing.value || {}),
    ...pricing.value,
    paymentDeadline: form.paymentDeadline || '',
    paymentConfirmation: form.paymentConfirmation ? { ...form.paymentConfirmation } : null,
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
              <p>{{ booking ? '編輯訂單 · ' + BOOKING_STATUSES[form.status].label : '新增預約' }}</p>
              <h2>{{ booking ? (form.customer.name || '未填姓名') : selectedVenue?.name }}<small>{{ form.date }} · {{ slot.label }} · {{ slot.time }}</small></h2>
            </div>
            <button type="button" aria-label="關閉" :disabled="saving" @click="close"><X :size="21" /></button>
          </header>

          <form id="booking-form" ref="formElement" class="booking-form" :class="{ creating: !booking }" :inert="saving" @submit.prevent="submit">
            <section class="form-section payment-section" :class="{ 'new-payment': !booking }">
              <div class="section-heading">
                <h3>付款 <small :class="collection.kind">{{ collection.label }}</small></h3>
                <button v-if="canConfirmPayment && !form.paymentConfirmation" class="button-secondary" type="button" :disabled="saving" @click="startPaymentConfirmation">確認到帳</button>
              </div>
              <details v-if="!paid && form.status !== 'void' && collection.kind !== 'free'" class="deadline">
                <summary>付款期限 {{ collection.due?.label || '未設定' }} · {{ form.paymentDeadline ? '手動' : '自動' }}</summary>
                <div class="field"><label for="payment-deadline">另訂期限（台北時間，至當日結束）</label><el-date-picker id="payment-deadline" v-model="form.paymentDeadline" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" placeholder="留空依成立時間計算" /></div>
                <small>清除後恢復自動計算。活動距成立日未滿七天為 24 小時，其餘為七日，逾期請人工確認。</small>
              </details>
              <template v-if="booking?.payment">
                <dl class="payment-summary">
                  <div><dt>實收金額</dt><dd>{{ formatTwd(booking.payment.amount) }}</dd></div>
                  <div><dt>匯款時間</dt><dd>{{ [booking.payment.date, booking.payment.time].filter(Boolean).join(' ') }}</dd></div>
                  <div v-if="booking.payment.bank"><dt>匯出銀行</dt><dd>{{ booking.payment.bank }}</dd></div>
                  <div v-if="booking.payment.lastFive"><dt>帳號末五碼</dt><dd>{{ booking.payment.lastFive }}</dd></div>
                </dl>
              </template>
              <template v-else-if="form.paymentConfirmation">
                <div class="form-grid two-columns">
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('amount') }"><label for="payment-amount" class="required-field">實收金額</label><el-input id="payment-amount" v-model.trim="form.paymentConfirmation.amount" inputmode="numeric" :placeholder="formatTwd(pricing.finalTotal)" aria-required="true" :aria-invalid="isPaymentFieldInvalid('amount')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('date') }"><label for="payment-date" class="required-field">匯款日期</label><el-date-picker id="payment-date" v-model="form.paymentConfirmation.date" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" aria-required="true" :aria-invalid="isPaymentFieldInvalid('date')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('time') }"><label for="payment-time" class="required-field">匯款時間</label><el-input id="payment-time" v-model="form.paymentConfirmation.time" :class="{ 'empty-time': !form.paymentConfirmation.time }" type="time" aria-required="true" :aria-invalid="isPaymentFieldInvalid('time')" /></div>
                  <div class="field" :class="{ 'field-invalid': isPaymentFieldInvalid('lastFive') }"><label for="payment-last-five" class="required-field">帳號末五碼</label><el-input id="payment-last-five" v-model.trim="form.paymentConfirmation.lastFive" inputmode="numeric" maxlength="5" aria-required="true" :aria-invalid="isPaymentFieldInvalid('lastFive')" /></div>
                </div>
                <div class="section-heading">
                  <small>{{ booking.status === 'unpaid' && form.status === 'unpaid' ? '儲存後，訂單將轉為已成立。' : '核對全額到帳後儲存。' }}</small>
                  <button class="button-secondary" type="button" :disabled="saving" @click="form.paymentConfirmation = null">取消登錄</button>
                </div>
              </template>
              <small v-else-if="booking?.paidAt">這筆舊訂單有付款時間，請核對實收後重新登錄。</small>
              <small v-if="paid">已有收款紀錄，費用已鎖定。</small>
              <small v-if="booking?.payment && booking.payment.amount !== booking.finalTotal" class="error-text">實收與訂單金額不符，請與管理員核對。</small>
            </section>
            <section class="form-section slots-section">
              <div class="section-heading">
                <h3>場次</h3>
                <button v-if="allowSlotActions && !booking" class="button-secondary" type="button" :disabled="saving" @click="openSlotActions">場次操作</button>
              </div>
              <div v-if="venuePricing" class="price-preview">
                <span>{{ venuePricing.isHoliday ? '假日' : `${slot.label}平日` }}</span>
                <strong>{{ formatTwd(venuePricing.venueCalculatedPrice) }}</strong>
                <small>{{ booking && getBookedVenuePrice(booking, form) ? '原訂價格 · ' : '' }}{{ sources[venuePricing.calendarSource] }} {{ venuePricing.holidayName }}</small>
              </div>
              <div class="form-grid two-columns">
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('venueId') }"><label for="booking-venue" class="required-field">場地</label><el-select id="booking-venue" v-model="form.venueId" placeholder="請選擇場地" :aria-required="true" :aria-invalid="isFieldInvalid('venueId')"><el-option v-for="venue in activeVenues" :key="venue.id" :label="venue.name" :value="venue.id" /></el-select></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('date') }"><label for="booking-date" class="required-field">日期</label><el-date-picker id="booking-date" v-model="form.date" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" placeholder="選擇日期" :aria-required="true" :aria-invalid="isFieldInvalid('date')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('slotId') }"><label for="booking-slot" class="required-field">時段</label><el-select id="booking-slot" v-model="form.slotId" :aria-required="true" :aria-invalid="isFieldInvalid('slotId')"><el-option v-for="slotOption in SLOTS" :key="slotOption.id" :label="`${slotOption.label} ${slotOption.time}`" :value="slotOption.id" /></el-select></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('status') }"><label for="booking-status" class="required-field">狀態</label><el-select id="booking-status" v-model="form.status" class="status-select" popper-class="booking-status-select" :style="statusSelectStyle" :aria-required="true" :aria-invalid="isFieldInvalid('status')"><el-option v-for="status in statusOptions" :key="status" :label="BOOKING_STATUSES[status].label" :value="status"><span class="status-option" :style="statusOptionStyle(status)">{{ BOOKING_STATUSES[status].label }}</span></el-option></el-select></div>
              </div>
              <div v-if="needsStatusReason" class="field" :class="{ 'field-invalid': isFieldInvalid('statusChangeReason') }"><label for="status-reason" class="required-field">例外變更原因</label><el-input id="status-reason" v-model.trim="form.statusChangeReason" :aria-required="true" :aria-invalid="isFieldInvalid('statusChangeReason')" /><small>管理員跳過正常流程時必填。</small></div>
            </section>

            <section class="form-section contact-section">
              <div class="section-heading"><h3>聯絡資料</h3><small v-if="booking">{{ formatBookingCreatedAt(booking.createdAt) }} 建立</small></div>
              <div class="form-grid two-columns">
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('name') }"><label for="customer-name" class="required-field">姓名</label><el-input id="customer-name" v-model.trim="form.customer.name" autocomplete="name" :aria-required="true" :aria-invalid="isFieldInvalid('name')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('phone') }"><label for="customer-phone" class="required-field">電話</label><el-input id="customer-phone" v-model.trim="form.customer.phone" type="tel" autocomplete="tel" :aria-required="true" :aria-invalid="isFieldInvalid('phone')" /></div>
                <div class="field" :class="{ 'field-invalid': isFieldInvalid('attendeeCount') }"><label for="attendees" class="required-field">參加人數</label><el-input-number id="attendees" v-model="form.attendeeCount" :disabled="paid" :min="1" :max="100" :aria-required="true" :aria-invalid="isFieldInvalid('attendeeCount')" /></div>
                <details class="contact-extra" :open="Boolean(booking?.customer?.email || booking?.customer?.lineName)">
                  <summary>其他聯絡方式</summary>
                  <div class="form-grid two-columns">
                    <div class="field"><label for="customer-email">Email</label><el-input id="customer-email" v-model.trim="form.customer.email" type="email" autocomplete="email" /></div>
                    <div class="field"><label for="customer-line">LINE 名稱</label><el-input id="customer-line" v-model.trim="form.customer.lineName" /></div>
                  </div>
                </details>
              </div>
            </section>

            <details class="fold" :open="Boolean(booking?.addOns?.length)">
              <summary>附加項目</summary>
              <div class="form-section">
                <div v-if="!activeAddOns.length" class="inline-empty">目前沒有可用項目。</div>
                <el-checkbox-group v-else v-model="form.selectedAddOnIds" :disabled="paid" class="add-on-list" aria-label="附加項目">
                  <div v-for="item in activeAddOns" :key="item.id" class="line-item">
                    <el-checkbox :value="item.id"><span><strong>{{ item.name }}</strong><small>{{ item.pricingMode === 'quote' ? '討論後報價' : `${formatTwd(item.unitPrice)} / ${item.billingUnit === 'perPerson' ? '人' : '筆'}` }}</small></span></el-checkbox>
                    <div v-if="item.pricingMode === 'quote' && form.selectedAddOnIds.includes(item.id)" class="field compact"><label :for="`quote-${item.id}`">{{ (item.quoteUnit || item.billingUnit) === 'perPerson' ? '每人單價' : '整筆總額' }}</label><el-input-number :id="`quote-${item.id}`" v-model="form.quoteAmounts[item.id]" :precision="0" :disabled="paid" :min="0" :controls="false" /></div>
                    <small v-if="lineTotal(item)" class="line-total">{{ lineTotal(item) }}</small>
                  </div>
                </el-checkbox-group>
              </div>
            </details>

            <details class="fold" :open="Boolean(booking?.equipment?.length)">
              <summary>器材租借</summary>
              <div class="form-section">
                <div v-if="!activeEquipment.length" class="inline-empty">目前沒有可用器材。</div>
                <div v-for="item in activeEquipment" :key="item.id" class="line-item equipment-line">
                  <div><strong>{{ item.name }}</strong><small>{{ formatTwd(item.unitPrice) }} / {{ item.chargeLabel }}</small></div>
                  <div class="field compact"><label :for="`qty-${item.id}`">數量</label><el-input-number :id="`qty-${item.id}`" v-model="form.equipmentQty[item.id]" :disabled="paid" :precision="0" :min="0" /></div>
                  <small v-if="form.equipmentQty[item.id]" class="line-total">小計 {{ formatTwd(item.unitPrice * form.equipmentQty[item.id]) }}</small>
                </div>
              </div>
            </details>

            <section class="form-section">
              <h3>金額與備註</h3>
              <div class="total-box">
                <span>明細合計</span><strong>{{ formatTwd(pricing.calculatedSubtotal) }}</strong>
                <template v-if="adjustment"><span>{{ adjustment < 0 ? '優惠折扣' : '加價調整' }}</span><span class="price-adjustment" :class="{ discount: adjustment < 0 }">{{ adjustment < 0 ? '-' : '+' }}{{ formatTwd(Math.abs(adjustment)) }}</span></template>
                <small v-if="pricing.pricingIncomplete"><WarningCircle :size="16" /> 尚有待報價項目{{ booking ? '' : '，將先存為未確認' }}</small>
              </div>
              <details v-if="role === USER_ROLES.ADMIN" class="adjust" :open="booking?.manualTotal != null">
                <summary>調整總額</summary>
                <div class="form-grid two-columns">
                  <div class="field" :class="{ 'field-invalid': pricingState.error && form.overrideReason.trim() }"><label for="manual-total">覆寫總額</label><el-input id="manual-total" v-model="form.manualTotal" :disabled="paid" type="number" min="0" placeholder="留空使用系統試算" /></div>
                  <div class="field" :class="{ 'field-invalid': pricingState.error && !form.overrideReason.trim() }"><label for="override-reason">調整原因</label><el-input id="override-reason" v-model.trim="form.overrideReason" :disabled="paid" /></div>
                </div>
              </details>
              <div class="field"><label for="notes">備註</label><el-input id="notes" v-model="form.notes" type="textarea" :rows="3" /></div>
            </section>
          </form>

          <footer class="drawer-actions">
            <p v-if="downloadError" class="error-text" role="alert">{{ downloadError }}</p>
            <p v-if="saveError" class="error-text" role="alert">
              {{ saveError }}
              <button v-if="saveError.includes('場次已被')" class="reselect" type="button" @click="formElement.querySelector('#booking-date')?.focus()">改選日期或時段</button>
            </p>
            <p v-else-if="touched.submitted && (invalid || pricingError || isFieldInvalid('statusChangeReason') || paymentError)" class="error-text" role="alert">{{ invalid ? '請填寫標示的必填欄位。' : pricingError || paymentError || '例外狀態變更必須填寫原因。' }}</p>
            <p v-else-if="pricingError" class="error-text" role="alert">{{ pricingError }}</p>
            <p v-else-if="dirty && booking?.id && !form.paymentConfirmation" class="drawer-feedback">請先儲存變更，再下載 PDF 或複製說明。</p>
            <p v-else-if="savedMessage" class="drawer-feedback saved" role="status">{{ savedMessage }}</p>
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
                  <BookingRemoval v-if="booking?.id" placement="drawer" :booking="booking" :disabled="saving || downloading || dirty" @done="emit('close'); emit('removed')" />
                  <button v-else class="button-secondary" type="button" :disabled="saving" @click="close">取消</button>
                  <button class="button-primary" type="submit" form="booking-form" :disabled="saving">{{ saving ? '儲存中' : booking?.id ? '儲存' : '儲存訂單' }}</button>
                </div>
              </div>
            </div>
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-backdrop { color-scheme: light; --surface: #f8fafc; --surface-raised: #fff; --surface-soft: #f1f5f9; --surface-strong: #e2e8f0; --text: #1e293b; --text-soft: #64748b; --line: #e2e8f0; --accent: #2563eb; --accent-strong: #1d4ed8; --accent-soft: #eff6ff; --danger: #dc2626; --warning: #d97706; position: fixed; inset: 0; z-index: var(--layer-modal); background: rgb(15 23 42 / .62); backdrop-filter: blur(3px); }
.booking-drawer { position: absolute; inset: 0 0 0 auto; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; width: min(100%, 720px); overflow: hidden; background: var(--surface-raised); color: var(--text); box-shadow: -22px 0 70px rgb(15 23 42 / .24); }
.booking-drawer > header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding: 19px 24px; background: var(--surface-raised); }
.booking-form { display: flex; flex-direction: column; min-height: 0; min-width: 0; overflow-y: auto; overscroll-behavior: contain; }
.booking-drawer header p { margin: 0; color: var(--accent); font-size: .68rem; font-weight: 800; letter-spacing: .13em; }
.booking-drawer header h2 { margin: 2px 0 0; font-size: 1.3rem; }
.booking-drawer header button { display: grid; width: 40px; height: 40px; place-items: center; border: 0; border-radius: 50%; background: var(--surface-soft); color: var(--text); }
.form-section { display: grid; gap: 18px; border-bottom: 1px solid var(--line); padding: 26px 24px; }
.form-section h3 { margin: 0; font-size: 1rem; }
.section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.section-heading button { flex: none; }
.form-section > small, .section-heading small { color: var(--text-soft); }
.payment-summary { display: flex; flex-wrap: wrap; gap: 12px 24px; margin: 0; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-soft); }
.payment-summary dt { color: var(--text-soft); font-size: .78rem; }
.payment-summary dd { margin: 2px 0 0; font-weight: 700; }
.required-field::after { margin-inline-start: 3px; color: var(--danger); content: '＊'; }
.field-invalid :deep(.el-input__wrapper),
.field-invalid :deep(.el-select__wrapper),
.field-invalid :deep(.el-date-editor),
.field-invalid :deep(.el-date-editor .el-input__wrapper),
.field-invalid :deep(.el-input-number .el-input__wrapper),
.field-invalid :deep(.el-textarea__inner) { border-color: var(--danger) !important; box-shadow: 0 0 0 1px var(--danger) !important; }
.form-grid { display: grid; gap: 16px; }
.two-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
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
.drawer-total { display: grid; min-width: 0; gap: 2px; }
.drawer-total span { color: var(--text-soft); font-size: .72rem; }
.drawer-total strong { color: var(--text); font-size: 1.18rem; font-weight: 800; font-variant-numeric: tabular-nums; }
.drawer-actions .button-primary { background: #0f172a; box-shadow: 0 8px 18px rgb(15 23 42 / .15); }
.drawer-enter-active, .drawer-leave-active { transition: opacity .2s ease; }
.drawer-enter-active .booking-drawer, .drawer-leave-active .booking-drawer { transition: transform .28s cubic-bezier(.16,1,.3,1); }
.drawer-enter-from, .drawer-leave-to { opacity: 0; }
.drawer-enter-from .booking-drawer, .drawer-leave-to .booking-drawer { transform: translateX(100%); }
.booking-drawer { grid-template-columns: minmax(0,1fr); outline: none; }
.booking-form > * { flex: none; min-width: 0; }
.identity, .field { min-width: 0; }
.empty-time:not(:focus-within) :deep(input[type=time]) { opacity: 0; }
.empty-time:not(:focus-within) :deep(.el-input__wrapper)::before { content: '時：分'; position: absolute; color: var(--text-soft); pointer-events: none; }
.identity h2 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; overflow-wrap: anywhere; line-height: 1.4; }
.identity small, .section-heading small, .deadline small { color: var(--text-soft); font-size: .81rem; font-weight: 500; }
.identity small { white-space: nowrap; }
.section-heading .overdue { color: #b91c1c; }
.section-heading .paid { color: #047857; }
.section-heading .review, .section-heading .quote { color: #92400e; }
.booking-drawer header button { flex: none; }
.new-payment { order: 1; }
.contact-extra { grid-column: 1 / -1; }
.contact-extra summary { padding-block: 7px; }
.contact-extra[open] summary { margin-bottom: 6px; }
.payment-section { gap: 12px; padding-block: 16px; background: #f8fafc; }
.payment-section .section-heading:first-child button { background: #1d4ed8; color: #fff; border: 0; }
summary { cursor: pointer; color: var(--accent-strong); font-size: .88rem; line-height: 1.5; font-weight: 650; padding-block: 10px; }
.deadline summary { font-size: .82rem; }
.deadline .field { margin-bottom: 6px; }
.fold > summary { padding: 16px 24px; color: var(--text); font-size: 1rem; border-bottom: 1px solid var(--line); }
.fold[open] > summary { border: none; }
.fold .form-section { padding-top: 0; }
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
  .booking-drawer header h2 small { flex-basis: 100%; }
  .form-section, .fold > summary { padding: 15px 16px; }
  .form-section, .form-grid, .line-item { gap: 11px; }
  .form-section { grid-template-columns: minmax(0,1fr); }
  .slots-section .form-grid, .payment-section .form-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .slots-section :deep(.el-select__wrapper), .slots-section :deep(.el-input__wrapper), .payment-section :deep(.el-input__wrapper) { font-size: 13px; padding-inline: 8px; gap: 3px; }
  .price-preview { padding: 8px 12px; }
  .drawer-actions { padding-block: 8px max(10px,env(safe-area-inset-bottom)); }
  .drawer-buttons button { min-height: 42px; padding-inline: 7px; }
  .drawer-buttons svg { display: none; }
  .section-heading button { min-height: 42px; padding: 0 12px; font-size: 14px; }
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
  .identity small { flex-basis: auto; }
  .drawer-toolbar { gap: 8px; }
  .form-section { padding-block: 12px; gap: 10px; }
  .form-grid { gap: 10px; }
}
@media (max-height: 500px) and (min-width: 641px) {
  .creating .contact-section > .form-grid { grid-template-columns: repeat(3,minmax(0,1fr)); }
}
</style>
