<script setup>
import { ref } from 'vue'
import { useAdminDialog } from '@/composables/useAdminDialog'
import { PhX as X } from '@phosphor-icons/vue'

const props = defineProps({ open: Boolean, title: { type: String, default: '' } })
const emit = defineEmits(['close'])

const panel = ref(null)
const onKeydown = useAdminDialog(() => props.open, panel, () => emit('close'))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="open" class="modal-backdrop" role="presentation" @mousedown.self="$emit('close')">
        <section ref="panel" tabindex="-1" class="modal-panel" role="dialog" aria-modal="true" :aria-label="title" @keydown="onKeydown">
          <header><h2>{{ title }}</h2><button type="button" aria-label="關閉" @click="$emit('close')"><X :size="20" /></button></header>
          <div class="modal-body"><slot /></div>
          <footer v-if="$slots.footer"><slot name="footer" /></footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop { color-scheme: light; --surface: #f8fafc; --surface-raised: #fff; --surface-soft: #f1f5f9; --surface-strong: #e2e8f0; --text: #1e293b; --text-soft: #64748b; --line: #e2e8f0; --accent: #2563eb; --accent-strong: #1d4ed8; --accent-soft: #eff6ff; --danger: #dc2626; position: fixed; inset: 0; z-index: var(--layer-modal); display: grid; place-items: center; padding: 20px; background: rgb(15 23 42 / .62); backdrop-filter: blur(3px); }
.modal-panel { width: min(100%, 560px); max-height: calc(100dvh - 40px); overflow: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface-raised); color: var(--text); box-shadow: 0 28px 70px rgb(15 23 42 / .22); }
.modal-panel > header { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); padding: 18px 20px; background: var(--surface-raised); }
.modal-panel h2 { margin: 0; font-size: 1.1rem; }
.modal-panel header button { display: grid; width: 38px; height: 38px; place-items: center; border: 0; border-radius: 50%; background: var(--surface-soft); color: var(--text); }
.modal-body { padding: 20px; }
.modal-panel > footer { display: flex; justify-content: flex-end; gap: 10px; border-top: 1px solid var(--line); padding: 16px 20px; }
.modal-panel :deep(.button-primary), .modal-panel :deep(.button-secondary), .modal-panel :deep(.button-ghost) { border-radius: 10px; }
.modal-panel :deep(.button-primary) { background: #0f172a; box-shadow: 0 8px 18px rgb(15 23 42 / .15); }
.modal-panel > footer:has(.el-button--danger) :deep(button) {
  height: 38px;
  min-height: 38px;
  min-width: 64px;
  padding: 0 10px;
  border-radius: 8px;
  font-size: .83rem;
  font-weight: 700;
}
.modal-panel > footer:has(.el-button--danger) :deep(button:first-child) { margin-right: auto; }
.modal-panel > footer :deep(.el-button--danger:first-child),
.modal-panel > footer :deep(.el-button--danger + .button-secondary) { flex: 0 1 100px; }
.modal-enter-active, .modal-leave-active { transition: opacity .18s ease; }
.modal-enter-active .modal-panel, .modal-leave-active .modal-panel { transition: transform .22s cubic-bezier(.16,1,.3,1); }
.modal-enter-from, .modal-leave-to { opacity: 0; }
.modal-enter-from .modal-panel, .modal-leave-to .modal-panel { transform: translateY(14px) scale(.98); }
@media(max-width: 640px) {
  .modal-backdrop { align-items: end; padding: 0; }
  .modal-panel { width: 100%; max-height: 92dvh; border-radius: 20px 20px 0 0; overscroll-behavior: contain; }
  .modal-panel > header { padding-block: 12px; }
  .modal-panel > footer { position: sticky; bottom: 0; background: white; padding-bottom: max(14px,env(safe-area-inset-bottom)); }
}
</style>

