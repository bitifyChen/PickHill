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
const permanent = computed(() => props.booking.status === 'void' || (props.placement !== 'menu' && auth.isAdmin))
const allowed = computed(() => permanent.value ? auth.isAdmin :
  canTransitionStatus(props.booking.status, 'void', auth.profile?.role))

async function confirmRemoval() {
  if (!allowed.value || busy.value || props.disabled) return
  const booking = props.booking
  const deleting = permanent.value
  const label = deleting ? '刪除訂單' : '作廢訂單'
  const summary = [booking.date, getSlot(booking.slotId).label, booking.venueName, booking.customer?.name].join(' · ')
  const warning = booking.payment || booking.paidAt ? '已收款項不會自動退款。' : ''
  const release = booking.status === 'void' ? '' : '並釋放場次'
  const message = deleting
    ? `將刪除此筆訂單及其付款紀錄${release}，刪除後無法復原。${warning}`
    : `作廢後會釋放場次，訂單紀錄仍會保留。${warning}`
  const options = { type: 'warning', confirmButtonText: deleting ? '確認刪除' : '確認作廢',
    cancelButtonText: '取消', confirmButtonClass: 'el-button--danger', closeOnClickModal: false }
  busy.value = true
  try {
    const text = summary + '。' + message
    let reason = ''
    if (!deleting && booking.status === 'completed') {
      const result = await ElMessageBox.prompt(text, label, { ...options, inputPlaceholder: '請填寫例外變更原因',
        inputPattern: /\S/, inputErrorMessage: '請填寫作廢原因' })
      reason = result.value.trim()
    } else {
      await ElMessageBox.confirm(text, label, options)
    }
    if (deleting) await operations.removeBooking(booking, auth.profile.role)
    else await operations.persistBooking({ ...booking, originalStatus: booking.status, status: 'void',
      statusChangeReason: reason }, auth.user, auth.profile.role)
    ElMessage.success(deleting ? '訂單已刪除' : '訂單已作廢，場次已釋放')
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
  <el-button v-if="allowed" native-type="button" type="danger" :link="placement === 'list'" class="booking-removal" :disabled="busy || disabled" @click="confirmRemoval">
    {{ permanent ? '刪除' : '作廢訂單' }}
  </el-button>
</template>
