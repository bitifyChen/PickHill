<script setup>
import { ref, watch } from 'vue'
import { PhCheck, PhCopy } from '@phosphor-icons/vue'

const props = defineProps({ message: { type: String, required: true } })
const result = ref('')

watch(() => props.message, () => { result.value = '' })

async function copy() {
  const message = props.message
  try {
    await navigator.clipboard.writeText(message)
    if (message === props.message) result.value = 'copied'
  } catch {
    if (message === props.message) result.value = 'manual'
  }
}
</script>

<template>
  <div class="inquiry">
    <p class="message">{{ message }}</p>
    <button type="button" @click="copy">
      <component :is="result === 'copied' ? PhCheck : PhCopy" :size="18" aria-hidden="true" />
      <span aria-live="polite">{{ result === 'copied' ? '已複製，請貼到 LINE' : '複製詢問內容' }}</span>
    </button>
    <p v-if="result === 'manual'" role="status">請選取上方文字，手動複製到 LINE。</p>
  </div>
</template>

<style scoped>
.inquiry { width: 100%; border-radius: 10px; background: #edf4f0; padding: 14px 16px 4px; color: #194a36; text-align: left; }
.inquiry p { margin: 0; font-size: .94rem; line-height: 1.6; }
.message { user-select: all; -webkit-user-select: all; }
.inquiry button { display: inline-flex; align-items: center; gap: 7px; padding: 0; border: none; background: transparent; color: inherit; min-height: 44px; font-size: .9rem; font-weight: 700; }
.inquiry button:hover { text-decoration: underline; text-underline-offset: 4px; }
.inquiry [role=status] { margin-bottom: 10px; }
</style>
