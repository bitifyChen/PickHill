import { nextTick, watch } from 'vue'

// 保留 Element Plus 下拉選單、日期選擇器和確認視窗自己的鍵盤處理。
export function useAdminDialog(open, panel, close) {
  watch(open, async (visible, _, cleanup) => {
    if (!visible) return
    const origin = document.activeElement
    const shell = document.querySelector('.admin-shell')
    if (shell) shell.inert = true
    cleanup(() => {
      if (shell) shell.inert = false
      if (origin?.isConnected) origin.focus({ preventScroll: true })
    })
    await nextTick()
    if (open()) panel.value?.focus({ preventScroll: true })
  }, { immediate: true })

  function keydown(event) {
    if (event.defaultPrevented || event.isComposing) return
    if (event.key === 'Escape') {
      if (panel.value.querySelector('[aria-expanded=true][role=combobox], .el-date-editor.is-active')) return
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const targets = [...panel.value.querySelectorAll('button,input,textarea,select,summary,a[href],[tabindex]')]
      .filter(node => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length && !node.closest('[inert]'))
    const first = targets[0]
    const last = targets.at(-1)
    if (!first || document.activeElement === panel.value ||
      document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target?.focus()
    }
  }
  return keydown
}
