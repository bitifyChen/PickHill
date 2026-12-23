<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { PhX as X } from '@phosphor-icons/vue'
import LineBrandIcon from '@/components/LineBrandIcon.vue'

const props = defineProps({
  open: Boolean,
  lineUrl: { type: String, default: '' },
  lineId: { type: String, default: '' },
  lineQrCode: { type: String, default: '' },
})

const emit = defineEmits(['close'])
const lineIconUrl = `${import.meta.env.BASE_URL}images/line-app-icon.webp`
const panel = ref(null)
const closeButton = ref(null)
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
    previousFocus = document.activeElement
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeydown)
    await nextTick()
    closeButton.value?.focus()
    return
  }

  document.body.style.overflow = ''
  window.removeEventListener('keydown', handleKeydown)
  previousFocus?.focus?.()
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
          <p class="contact-description">選好日期與時段後，透過 LINE 告訴我們參加人數，也可以一起確認餐飲和器材。</p>

          <img v-if="lineQrCode" class="line-qr" :src="lineQrCode" alt="森丘官方 LINE QR Code" width="176" height="176" />
          <div v-else class="line-qr-placeholder" aria-hidden="true">
            <LineBrandIcon />
            <span>QR Code</span>
          </div>

          <dl class="line-account">
            <div><dt>LINE ID</dt><dd>{{ lineId || '即將公布' }}</dd></div>
          </dl>

          <a v-if="lineUrl" class="button-primary line-action" :href="lineUrl" target="_blank" rel="noreferrer">開啟 LINE</a>
          <span v-else class="button-primary line-action is-unavailable" aria-disabled="true">官方 LINE 即將開放</span>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.contact-modal-backdrop {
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
  max-height: 100%;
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
  width: 40px;
  height: 40px;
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
.line-qr, .line-qr-placeholder { width: 176px; height: 176px; border-radius: 12px; }
.line-qr { border: 1px solid #d8e1dc; object-fit: contain; }
.line-qr-placeholder { display: grid; place-content: center; gap: 8px; border: 1px dashed #b9c9c0; background: #f4f7f5; color: #7c8d84; font-size: .7rem; letter-spacing: .08em; }
.line-qr-placeholder .line-brand-icon { width: 34px; height: 34px; }
.line-account { width: 100%; margin: 20px 0; }
.line-account div { display: flex; align-items: center; justify-content: space-between; gap: 24px; border-block: 1px solid #d8e1dc; padding: 12px 2px; }
.line-account dt { color: #66736c; font-size: .72rem; letter-spacing: .08em; }
.line-account dd { margin: 0; font-size: .86rem; font-weight: 700; }
.line-action { width: 100%; }
.is-unavailable { cursor: default; opacity: .64; }
.contact-modal-enter-active { transition: background-color .4s cubic-bezier(.215, .61, .355, 1), backdrop-filter .4s cubic-bezier(.215, .61, .355, 1); }
.contact-modal-leave-active { transition: background-color .2s cubic-bezier(.33, .17, .67, .5), backdrop-filter .2s cubic-bezier(.33, .17, .67, .5); }
.contact-modal-enter-active .contact-modal-panel { transition: opacity .4s cubic-bezier(.215, .61, .355, 1), transform .4s cubic-bezier(.215, .61, .355, 1), filter .4s cubic-bezier(.215, .61, .355, 1); }
.contact-modal-leave-active .contact-modal-panel { transition: opacity .2s cubic-bezier(.33, .17, .67, .5), transform .2s cubic-bezier(.33, .17, .67, .5), filter .2s cubic-bezier(.33, .17, .67, .5); }
.contact-modal-enter-from, .contact-modal-leave-to { background: rgb(9 24 17 / 0); backdrop-filter: blur(0); }
.contact-modal-enter-from .contact-modal-panel, .contact-modal-leave-to .contact-modal-panel { opacity: 0; filter: blur(4px); transform: translateY(8px) scale(.96); }
@media (max-width: 520px) {
  .contact-modal-backdrop { align-items: end; padding: 12px; }
  .contact-modal-panel { padding: 38px 24px 28px; }
  .line-qr, .line-qr-placeholder { width: 154px; height: 154px; }
}
@media (max-height: 680px) {
  .contact-modal-panel { padding: 22px 20px; }
  .contact-eyebrow { margin-top: 8px; }
  .contact-description, .line-account { margin-block: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .contact-modal-enter-from .contact-modal-panel, .contact-modal-leave-to .contact-modal-panel { transform: none; }
}
</style>
