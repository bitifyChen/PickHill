<script setup>
import { PhCaretDown } from '@phosphor-icons/vue'

defineProps({ title: { type: String, required: true } })

// 只在使用者展開時捲動，避免新增預約時跳到最後一個區塊。
function revealContent(event) {
  const section = event.currentTarget.parentElement
  if (section.open) return
  requestAnimationFrame(() => {
    if (section.open) section.scrollIntoView({ block: 'nearest' })
  })
}
</script>

<template>
  <details class="booking-section">
    <summary @click="revealContent">
      <h3>{{ title }}</h3>
      <span class="recap"><slot name="summary" /></span>
      <PhCaretDown class="caret" :size="16" weight="bold" aria-hidden="true" />
    </summary>
    <div class="section-body"><slot /></div>
  </details>
</template>

<style scoped>
.booking-section { --x: 24px; --y: 18px; --gap: 14px; border-bottom: 1px solid var(--line); }
h3 { margin: 0; color: var(--text); font-size: 1rem; line-height: 1.45; }
.section-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--gap); padding: 0 var(--x) var(--y); }
summary { position: relative; display: block; padding: 12px calc(var(--x) + 28px) 12px var(--x); list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }
summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
.caret { position: absolute; top: 50%; right: var(--x); transform: translateY(-50%); color: var(--text-soft); }
.recap { display: grid; gap: 3px; margin-top: 4px; font-size: .88rem; line-height: 1.5; color: #475569; overflow-wrap: anywhere; }
details[open] > summary .recap { display: none; }
details[open] > summary .caret { transform: translateY(-50%) rotate(180deg); color: var(--accent); }
@media (hover: hover) {
  details:not([open]) > summary:hover { background: var(--surface); }
  summary:hover .caret { color: var(--accent); }
}
@media (max-width: 640px) {
  .booking-section { --x: 16px; --y: 15px; --gap: 11px; }
  summary { padding-block: 11px; }
  .recap { font-size: .84rem; }
}
@media (max-height: 500px) {
  .booking-section { --y: 12px; --gap: 10px; }
}
</style>
