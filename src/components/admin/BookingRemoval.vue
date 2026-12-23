<script setup>
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { canTransitionStatus, getSlot } from '@/domain/constants'
import { useAuthStore } from '@/stores/auth'
import { useOperationsStore } from '@/stores/operations'

const props = defineProps({ booking: { type: Object, required: true }, disabled: Boolean })
const emit = defineEmits(['done'])
const auth = useAuthStore()
const operations = useOperationsStore()
const busy = ref(false)
const permanent = computed(() => props.booking.status === 'void')
const allowed = computed(() => permanent.value ? auth.isAdmin :
  canTransitionStatus(props.booking.status, 'void', auth.profile?.role))

async function confirmRemoval() {
  if (!allowed.value || busy.value || props.disabled) return
  const booking = props.booking
  const deleting = permanent.value
  const label = deleting ? '永久刪除' : '作廢訂單'
  const summary = [booking.date, getSlot(booking.slotId).label, booking.venueName, booking.customer?.name].join(' · ')
  const message = deleting ? '將永久刪除此筆訂單及其付款紀錄，刪除後無法復原。' :
    '作廢後會釋放場次，訂單紀錄仍會保留。' + (booking.payment || booking.paidAt ? '已收款項不會自動退款。' : '')
  const options = { type: 'warning', confirmButtonText: deleting ? '確認永久刪除' : '確認作廢',
    cancelButtonText: '取消', confirmButtonClass: 'el-button--danger', closeOnClickModal: false }
  busy.value = true
  try {
    const text = summary + '。' + message
    let reason = ''
    if (booking.status === 'completed') {
      const result = await ElMessageBox.prompt(text, label, { ...options, inputPlaceholder: '請填寫例外變更原因',
        inputPattern: /\S/, inputErrorMessage: '請填寫作廢原因' })
      reason = result.value.trim()
    } else {
      await ElMessageBox.confirm(text, label, options)
    }
    if (deleting) await operations.removeBooking(booking, auth.profile.role)
    else await operations.persistBooking({ ...booking, originalStatus: booking.status, status: 'void',
      statusChangeReason: reason }, auth.user, auth.profile.role)
    ElMessage.success(deleting ? '訂單已永久刪除' : '訂單已作廢，場次已釋放')
    emit('done')
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error.code === 'permission-denied' ? '無法操作此訂單，請確認權限。' : error.message || '操作失敗，請重新整理後再試。')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <el-button v-if="allowed" native-type="button" type="danger" class="booking-removal" :disabled="busy || disabled" @click="confirmRemoval">
    {{ permanent ? '永久刪除' : '作廢訂單' }}
  </el-button>
</template>

<style scoped>
button.booking-removal { padding-inline: 9px; }
.drawer-buttons .booking-removal { height: 46px; border-radius: 10px; }
</style>
