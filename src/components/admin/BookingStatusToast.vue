<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { PhArrowCounterClockwise, PhX } from '@phosphor-icons/vue'
import { BOOKING_STATUSES, getSlot } from '@/domain/constants'

const props = defineProps({ notice: { type: Object, required: true }, drawerOpen: Boolean })
const emit = defineEmits(['undo', 'dismiss'])
const duration = 8000
const remaining = ref(duration)
const hovered = ref(false)
const focused = ref(false)
const paused = computed(() => hovered.value || focused.value)
const hint = computed(() => {
  const { saved, from, canUndo } = props.notice
  if (!canUndo) return ''
  if (from === 'void') return '還原會釋放場次'
  if (saved.status === 'void') return '還原前會重新檢查場次'
  if (saved.payment || saved.paidAt) return '還原會保留收款紀錄'
  if (from === 'unconfirmed') return '還原後前台不再標示已出租'
  return ''
})

let deadline
let timer
function tick() {
  remaining.value = Math.max(0, deadline - performance.now())
  if (!remaining.value) {
    clearInterval(timer)
    emit('dismiss')
  }
}
function start() {
  deadline = performance.now() + remaining.value
  timer = setInterval(tick, 100)
}
watch(paused, value => {
  if (value) {
    clearInterval(timer)
    tick()
  } else start()
})
watch(() => props.drawerOpen, () => { hovered.value = focused.value = false })
watch(() => props.notice, () => {
  clearInterval(timer)
  remaining.value = duration
  if (!paused.value) start()
}, { immediate: true })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div
    class="status-toast" :class="{ 'drawer-open': drawerOpen }"
    @pointerenter="hovered = $event.pointerType === 'mouse'" @pointerleave="hovered = false"
    @focusin="focused = true" @focusout="focused = $event.currentTarget.contains($event.relatedTarget)"
  >
    <div class="message" role="status">
      <small>{{ notice.saved.date }} · {{ getSlot(notice.saved.slotId).label }}</small>
      <strong>{{ BOOKING_STATUSES[notice.from].label }} → {{ BOOKING_STATUSES[notice.saved.status].label }}</strong>
      <small v-if="hint">{{ hint }}</small>
    </div>
    <button v-if="notice.canUndo" class="undo" type="button" :disabled="!remaining" @click="emit('undo')">
      <PhArrowCounterClockwise :size="16" aria-hidden="true" />還原
      <span aria-hidden="true">{{ Math.ceil(remaining / 1000) }}秒</span>
    </button>
    <button type="button" aria-label="關閉狀態通知" @click="emit('dismiss')"><PhX :size="16" /></button>
    <div class="progress" aria-hidden="true" :style="{ transform: 'scaleX(' + remaining / duration + ')' }"></div>
  </div>
</template>

<style scoped>
.status-toast {
  --right: 16px;
  --width: 338px;
  position: fixed;
  z-index: calc(var(--layer-modal) + 1);
  top: max(12px, env(safe-area-inset-top));
  right: max(var(--right), env(safe-area-inset-right));
  width: min(var(--width), calc(100vw - var(--right) - 10px));
  display: flex;
  align-items: center;
  padding: 8px 5px 10px 14px;
  overflow: hidden;
  color: white;
  background: #17243a;
  border-radius: 12px;
  box-shadow: 0 6px 22px #0f172a33, 0 1px 4px #0f172a1a;
}
.drawer-open { --width: var(--notice-width); top: max(8px, env(safe-area-inset-top)); }
.message { flex: 1; font-size: .9rem; line-height: 1.4; }
small { display: block; font-size: .75rem; color: #cbd5e1; }
button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 44px; min-width: 40px; background: transparent; border: 0; border-radius: 8px; color: #e2e8f0; }
button:focus-visible { outline: 2px solid white; outline-offset: -2px; }
.undo { padding: 0 10px; background: #ffffff1f; color: white; font-size: .88rem; font-weight: 700; white-space: nowrap; }
.undo:hover { background: #ffffff30; }
.undo span { font-size: .76rem; font-weight: 500; font-variant-numeric: tabular-nums; color: #a7f3d0; }
.progress { position: absolute; inset: auto 0 0; height: 3px; background: #5eead4; transform-origin: left; }
@media (prefers-reduced-motion: no-preference) {
  .status-toast { animation: toast-in .18s ease-out; }
  .progress { transition: transform .1s linear; }
}
@keyframes toast-in {
  from { opacity: 0; transform: translateY(-10px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (max-width: 640px) {
  .status-toast { --right: 10px; }
  .drawer-open { --width: 100vw; min-height: 72px; }
}
@media (min-width: 641px) and (max-height: 500px) {
  .drawer-open { top: max(4px, env(safe-area-inset-top)); padding-block: 2px 5px; }
  .drawer-open small:first-child { display: none; }
}
@media (max-width: 390px) {
  .status-toast { padding-inline: 10px 2px; }
  .undo { padding-inline: 7px; }
  .undo svg { display: none; }
}
@media (max-width: 359px) {
  small { font-size: .7rem; }
}
</style>
