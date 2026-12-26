<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { PhX as X } from '@phosphor-icons/vue'
import PublicInquiry from './PublicInquiry.vue'
import { useMediaQuery } from '@/composables/useMediaQuery'

const props = defineProps({
  open: Boolean,
  message: { type: String, default: '' },
  lineUrl: { type: String, default: '' },
  lineId: { type: String, default: '' },
  lineQrCode: { type: String, default: '' },
})

const emit = defineEmits(['close'])
const lineIconUrl = `${import.meta.env.BASE_URL}images/line-app-icon.webp`
const panel = ref(null)
const closeButton = ref(null)
const compact = useMediaQuery('(max-width: 600px), (max-height: 680px)')
const showQr = ref(false)
let previousFocus = null

function close() {
  emit('close')
}

function handleKeydown(event) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab' || !panel.value) return

  const focusable = [...panel.value.querySelectorAll('a[href], button:not([disabled])')]
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable.at(-1)

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

watch(() => props.open, async (open) => {
  if (open) {
    showQr.value = false
    previousFocus = document.activeElement
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeydown)
    await nextTick()
    closeButton.value?.focus()
    return
  }

  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleKeydown)
  previousFocus?.focus?.({ preventScroll: true })
})

onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="contact-modal">
      <div v-if="open" class="contact-modal-backdrop" @mousedown.self="close">
        <section ref="panel" class="contact-modal-panel" role="dialog" aria-modal="true" aria-labelledby="line-contact-title">
          <button ref="closeButton" class="contact-modal-close" type="button" aria-label="關閉聯絡視窗" @click="close">
            <X :size="20" />
          </button>

          <div class="line-mark"><img :src="lineIconUrl" alt="LINE" width="58" height="58" /></div>
          <p class="contact-eyebrow">OFFICIAL LINE</p>
          <h2 id="line-contact-title">加入森丘官方 LINE</h2>
          <PublicInquiry v-if="message" class="line-inquiry" :message="message" />
          <p v-else class="contact-description">透過 LINE 告訴我們日期、時段與人數，也可以一起確認餐飲和器材。</p>
          <dl class="line-account">
            <div><dt>LINE ID</dt><dd>{{ lineId || '即將公布' }}</dd></div>
          </dl>

          <a v-if="lineUrl" class="button-primary line-action" :href="lineUrl" target="_blank" rel="noreferrer">開啟 LINE</a>
          <span v-else class="button-primary line-action is-unavailable" aria-disabled="true">官方 LINE 即將開放</span>

          <button v-if="compact && lineQrCode" class="qr-toggle" type="button" :aria-expanded="showQr" @click="showQr = !showQr">
            {{ showQr ? '收起 QR Code' : '在其他裝置掃碼' }}
          </button>
          <img v-if="lineQrCode && (!compact || showQr)" class="line-qr" :class="{ expanded: compact }" :src="lineQrCode" alt="森丘官方 LINE QR Code" width="176" height="176" />
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.contact-modal-backdrop {
  color-scheme: light;
  --accent-strong: #194a36;
  --accent: #2c6b4f;
  --focus: #2c6b4f;
  position: fixed;
  inset: 0;
  z-index: var(--layer-modal);
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgb(9 24 17 / .56);
  color: #13261e;
  backdrop-filter: blur(8px);
}
.contact-modal-panel {
  position: relative;
  display: grid;
  width: min(100%, 440px);
  max-height: min(100%, calc(100svh - 48px));
  overflow-y: auto;
  overscroll-behavior: contain;
  justify-items: center;
  border-radius: 16px;
  padding: 42px 38px 36px;
  background: #fff;
  box-shadow: 0 30px 90px rgb(7 20 14 / .24);
  text-align: center;
}
.contact-modal-close {
  position: absolute;
  top: 14px;
  right: 14px;
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: #edf2ef;
  color: #194a36;
}
.line-mark { display: grid; width: 58px; height: 58px; place-items: center; border-radius: 18px; overflow: hidden; }
.line-mark img { display: block; width: 100%; height: 100%; object-fit: cover; }
.contact-eyebrow { margin: 20px 0 6px; color: #2c6b4f; font-family: var(--font-display); font-size: .72rem; letter-spacing: .16em; }
.contact-modal-panel h2 { margin: 0; font-size: clamp(1.65rem, 4vw, 2.1rem); line-height: 1.2; letter-spacing: -.035em; }
.contact-description { max-width: 31rem; margin: 16px 0 24px; color: #66736c; font-size: .9rem; line-height: 1.75; }
.line-inquiry { margin: 18px 0; }
.line-qr { width: 176px; height: 176px; border: 1px solid #d8e1dc; border-radius: 12px; object-fit: contain; }
.line-qr:not(.expanded) { grid-row: 5; }
.qr-toggle { min-height: 44px; margin-top: 4px; padding-inline: 12px; background: none; border: none; color: #194a36; font-weight: 600; font-size: .9rem; }
.line-account { width: 100%; margin: 20px 0; }
.line-account div { display: flex; align-items: center; justify-content: space-between; gap: 24px; border-block: 1px solid #d8e1dc; padding: 12px 2px; }
.line-account dt { color: #66736c; font-size: .72rem; letter-spacing: .08em; }
.line-account dd { margin: 0; font-size: .86rem; font-weight: 700; }
.line-action { width: 100%; }
.is-unavailable { cursor: default; opacity: .64; }
.contact-modal-enter-active, .contact-modal-leave-active { transition: opacity .22s ease-out; }
.contact-modal-leave-active { transition-duration: .2s; }
.contact-modal-enter-active .contact-modal-panel, .contact-modal-leave-active .contact-modal-panel { transition: transform .2s ease-out; }
.contact-modal-enter-from, .contact-modal-leave-to { opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  .contact-modal-enter-from .contact-modal-panel, .contact-modal-leave-to .contact-modal-panel { transform: translateY(8px); }
}
@media (max-width: 600px), (max-height: 680px) {
  .contact-modal-backdrop { padding: 12px 12px max(12px, env(safe-area-inset-bottom)); }
  .contact-modal-panel { padding: 30px 20px 16px; }
  .contact-eyebrow { margin-top: 10px; }
  .contact-description, .line-inquiry { margin: 12px 0 0; }
  .line-account { margin: 14px 0; }
}
@media (max-width: 600px) {
  .contact-modal-backdrop { align-items: end; }
}
@media (max-height: 500px) {
  .line-mark, .contact-eyebrow { display: none; }
  .contact-modal-panel { padding: 16px 20px 6px; max-height: calc(100svh - 24px); }
  .contact-modal-close { top: 6px; right: 6px; }
  .contact-modal-panel h2 { font-size: 1.25rem; }
  .line-account { margin: 8px 0; }
  .line-account div { padding-block: 6px; }
  .line-inquiry { padding-top: 8px; }
}
</style>
