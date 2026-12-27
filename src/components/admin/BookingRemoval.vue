<script setup>
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { canTransitionStatus, getSlot } from '@/domain/constants'
import { useAuthStore } from '@/stores/auth'
import { useOperationsStore } from '@/stores/operations'

const props = defineProps({ booking: { type: Object, required: true }, disabled: Boolean, placement: { type: String, default: 'menu' } })
const emit = defineEmits(['done'])
const auth = useAuthStore()
const operations = useOperationsStore()
const busy = ref(false)
const action = computed(() => {
  const booking = props.booking
  const warning = booking.payment || booking.paidAt ? '已收款項不會自動退款。' : ''
  if (booking.status === 'void' || (props.placement !== 'menu' && auth.isAdmin)) {
    const release = booking.status === 'void' ? '' : '並釋放場次'
    return {
      deleting: true, button: '刪除', label: '刪除訂單', confirm: '確認刪除', success: '訂單已刪除',
      message: `將刪除此筆訂單及其付款紀錄${release}，刪除後無法復原。${warning}`,
    }
  }
  return {
    deleting: false, button: '作廢訂單', label: '作廢訂單', confirm: '確認作廢', success: '訂單已作廢，場次已釋放',
    message: `作廢後會釋放場次，訂單紀錄仍會保留。${warning}`,
  }
})
const allowed = computed(() => action.value.deleting ? auth.isAdmin :
  canTransitionStatus(props.booking.status, 'void', auth.profile?.role))

async function confirmRemoval() {
  if (!allowed.value || busy.value || props.disabled) return
  const booking = props.booking
  const { deleting, label, message, confirm, success } = action.value
  const summary = [booking.date, getSlot(booking.slotId).label, booking.venueName, booking.customer?.name].join(' · ')
  const options = { type: 'warning', confirmButtonText: confirm,
    cancelButtonText: '取消', confirmButtonClass: 'el-button--danger', closeOnClickModal: false }
  busy.value = true
  try {
    await ElMessageBox.confirm(summary + '。' + message, label, options)
    let saved
    if (deleting) await operations.removeBooking(booking, auth.profile.role)
    else saved = await operations.persistBooking({ ...booking, originalStatus: booking.status, status: 'void' }, auth.user, auth.profile.role)
    if (deleting || props.placement !== 'menu') ElMessage.success(success)
    emit('done', saved, booking.status)
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error.code === 'permission-denied' ? '無法操作此訂單，請確認權限。' : error.message || '操作失敗，請重新整理後再試。')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <el-button v-if="allowed" native-type="button" type="danger" :link="placement === 'list'" class="booking-removal" :disabled="busy || disabled" @click="confirmRemoval">
    {{ action.button }}
  </el-button>
</template>
