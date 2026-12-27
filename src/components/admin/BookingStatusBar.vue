<script setup>
import { computed } from 'vue'
import { PhArrowRight, PhCheck, PhProhibit } from '@phosphor-icons/vue'
import { BOOKING_FLOW, BOOKING_STATUSES, getAllowedStatuses, getBookingStatusCssVars, nextBookingStatus } from '@/domain/constants'
import StatusBadge from './StatusBadge.vue'

const status = defineModel({ type: String, required: true })
const props = defineProps({
  booking: { type: Object, default: null },
  role: { type: String, required: true },
  collecting: Boolean,
  canCollect: Boolean,
  needsQuote: Boolean,
  paymentKind: { type: String, required: true },
})
const emit = defineEmits(['collect', 'quote'])

// 以已儲存的狀態顯示進度，避免把正在填寫的收款資料誤認為已到帳。
const currentStep = computed(() => BOOKING_FLOW.indexOf(props.booking?.status))
const pending = computed(() => props.booking && status.value !== props.booking.status)
const options = computed(() => {
  if (!props.booking) return [status.value]
  const current = props.booking.status
  const allowed = getAllowedStatuses(current, props.role)
  return allowed.includes(current) ? allowed : [current, ...allowed]
})
const nextAction = computed(() => {
  if (props.collecting || status.value === 'void') return null
  if (props.needsQuote) {
    return { label: '補齊報價', hint: '請先填妥待報價項目的金額，核對訂單總額。', event: 'quote' }
  }
  if (!props.booking || pending.value) return null
  const target = nextBookingStatus(status.value)
  if (!target || !options.value.includes(target)) return null
  if (target === 'unpaid') {
    return { label: '轉為未付款', hint: '核對預約場次與報價後，儲存即可保留場次。', target }
  }
  if (target === 'confirmed') {
    if (props.canCollect) {
      return { label: '確認到帳', hint: '核對匯款後，填寫實收金額與帳號末五碼，儲存後訂單即成立。', event: 'collect' }
    }
    const hint = props.paymentKind === 'free'
      ? '此單免付款，確認場次與聯絡資料後即可成立訂單。'
      : '請核對下方收款紀錄，確認無誤後即可成立訂單。'
    return { label: '轉為已成立', hint, target }
  }
  const hint = props.paymentKind === 'free' ? '確認活動已結束，即可完成訂單。' : '活動結束後，請確認費用已結清，再完成訂單。'
  return { label: '完成訂單', hint, target }
})

function advance() {
  const action = nextAction.value
  if (action.target) status.value = action.target
  else emit(action.event)
}
</script>

<template>
  <section class="status-bar" aria-label="訂單狀態">
    <h3>狀態</h3>
    <ol v-if="currentStep >= 0" class="steps" aria-label="訂單進度" :style="getBookingStatusCssVars(booking.status)">
      <li
        v-for="(step, index) in BOOKING_FLOW" :key="step"
        :aria-current="index === currentStep ? 'step' : undefined"
        :class="{ past: index < currentStep, preview: pending && step === status }"
      >
        <span class="marker" aria-hidden="true">
          <PhCheck v-if="index < currentStep && step !== status" :size="13" weight="bold" />
          <template v-else>{{ index + 1 }}</template>
        </span>
        {{ BOOKING_STATUSES[step].label }}
      </li>
    </ol>
    <p v-else-if="booking?.status === 'void'" class="void-notice">
      <PhProhibit :size="16" aria-hidden="true" />訂單已作廢，未保留場次。
    </p>

    <el-select
      v-if="!booking || options.length > 1" id="booking-status" v-model="status" aria-label="訂單狀態"
      :disabled="!booking" class="status-select" popper-class="booking-status-select" :style="getBookingStatusCssVars(status)"
    >
      <el-option
        v-for="option in options" :key="option" :label="BOOKING_STATUSES[option].label" :value="option"
        :disabled="needsQuote && !['unconfirmed', 'void', booking?.status].includes(option)"
      >
        <span class="status-option" :style="getBookingStatusCssVars(option)">{{ BOOKING_STATUSES[option].label }}</span>
      </el-option>
    </el-select>
    <StatusBadge v-else class="status-select" :status="status" disable-transitions />

    <div v-if="nextAction" class="next-step">
      <h4>下一步</h4>
      <p id="next-step-hint">{{ nextAction.hint }}</p>
      <button type="button" class="button-primary" aria-describedby="next-step-hint" @click="advance">
        {{ nextAction.label }}
        <PhArrowRight :size="16" aria-hidden="true" />
      </button>
    </div>
  </section>
</template>

<style scoped>
.status-bar { order: -2; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 16px 24px; border-bottom: 1px solid var(--line); }
h3 { margin: 0; font-size: 1rem; }
.status-bar .el-select { min-width: 0; --el-component-size: 40px; }
.status-select :deep(.el-select__wrapper.is-disabled) { background: var(--surface-soft); border-color: var(--line); }
.status-select :deep(.is-disabled .el-select__selected-item) { color: var(--text-soft); }
.status-badge { justify-self: start; }
.next-step { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 16px; align-items: center; border-top: 1px solid var(--line); padding-top: 12px; }
.next-step h4 { grid-column: 1 / -1; margin: 0; font-size: .88rem; }
.next-step p { margin: 0; color: #475569; font-size: .83rem; line-height: 1.6; }
.next-step button { min-height: 40px; padding: 0 14px; border-radius: 10px; font-size: .88rem; gap: 6px; }
.steps, .void-notice { display: flex; align-items: center; margin: 0; padding: 3px 0; color: var(--text-soft); font-size: .82rem; list-style: none; }
.void-notice { gap: 6px; }
.steps li { display: flex; align-items: center; gap: 6px; white-space: nowrap; font-weight: 500; }
.steps li:not(:last-child) { flex: 1; }
.steps li:not(:last-child)::after { content: ''; flex: 1; margin: 0 12px 0 6px; height: 2px; background: var(--line); }
.marker { flex: none; display: grid; place-items: center; width: 20px; height: 20px; border: 1px solid var(--line); border-radius: 50%; line-height: 1; font-size: .72rem; font-weight: 700; }
.past .marker { background: var(--booking-status-bg); border-color: var(--booking-status-border); color: var(--booking-status-color); }
.steps li.past:not(:last-child)::after { background: var(--booking-status-border); }
.steps [aria-current] { color: var(--booking-status-color); font-weight: 750; }
[aria-current] .marker { color: white; background: var(--booking-status-color); border-color: transparent; box-shadow: 0 0 0 3px var(--booking-status-bg); }
.steps .preview { color: #9d174d; font-weight: 600; }
.steps .preview .marker { color: inherit; background: #fdf2f8; border: 1px dashed #db2777; }
@media (max-width: 640px) {
  .status-bar { gap: 10px; padding: 14px 16px; }
  .status-bar .el-select { --el-component-size: 44px; }
  .next-step { gap: 4px 12px; padding-top: 10px; }
  .next-step button { min-height: 44px; padding-inline: 10px; }
  .steps { margin-top: 2px; font-size: .75rem; }
  .steps li { gap: 4px; }
  .steps li:not(:last-child)::after { margin-inline: 2px 6px; }
  .marker { width: 17px; height: 17px; font-size: .68rem; }
}
@media (max-width: 359px) {
  .status-bar button svg { display: none; }
}
</style>
