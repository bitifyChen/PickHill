import { ref, shallowRef } from 'vue'
import { ElMessage } from 'element-plus'
import { canTransitionStatus } from '@/domain/constants'
import { useAuthStore } from '@/stores/auth'
import { useOperationsStore } from '@/stores/operations'

// 月曆和訂單列表共用儲存流程。只在當前頁面保留最後一次成功的狀態變更。
export function useBookingEditor(refreshCalendar) {
  const auth = useAuthStore()
  const operations = useOperationsStore()
  const drawerOpen = ref(false)
  const selectedBooking = ref(null)
  const saving = ref(false)
  const saveError = ref('')
  const savedMessage = ref('')
  const statusNotice = shallowRef(null)

  function edit(booking) {
    if (saving.value) return
    saveError.value = ''
    savedMessage.value = ''
    statusNotice.value = null
    selectedBooking.value = booking
    drawerOpen.value = true
  }

  function showStatusChange(saved, from) {
    if (!saved || !from || from === saved.status) return
    savedMessage.value = ''
    const canUndo = canTransitionStatus(saved.status, from, auth.profile.role) &&
      (!saved.pricingIncomplete || ['unconfirmed', 'void'].includes(from))
    statusNotice.value = { saved, from, canUndo }
  }

  async function saveBooking(payload, undo = false) {
    if (saving.value) return
    saving.value = true
    saveError.value = ''
    savedMessage.value = ''
    statusNotice.value = null
    try {
      const saved = await operations.persistBooking(payload, auth.user, auth.profile.role)
      selectedBooking.value = saved
      savedMessage.value = undo ? '訂單狀態已還原。' : '訂單已儲存。'
      if (!drawerOpen.value) ElMessage.success(savedMessage.value)
      if (!undo && payload.id) showStatusChange(saved, payload.originalStatus)
    } catch (error) {
      saveError.value = error.code === 'permission-denied' ? '無法儲存此訂單，請確認權限後再試。' : error.message || '無法儲存訂單，請稍後再試。'
      if (!drawerOpen.value) ElMessage.error(saveError.value)
      if (!refreshCalendar) await operations.loadAllBookings().catch(() => {})
    } finally {
      saving.value = false
    }
    if (refreshCalendar) await refreshCalendar()
  }

  function undoStatus() {
    const notice = statusNotice.value
    if (!notice?.canUndo || saving.value) return
    const { saved, from } = notice
    // 使用剛儲存的版本，保留同次修改與收款。交易會再次比對版本、權限與場次。
    return saveBooking({
      ...saved, originalStatus: saved.status, status: from, statusChangeReason: '還原上一步狀態',
    }, true)
  }

  return { drawerOpen, selectedBooking, saving, saveError, savedMessage, statusNotice, edit, saveBooking, showStatusChange, undoStatus }
}
