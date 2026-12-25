<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import BookingDrawer from '@/components/admin/BookingDrawer.vue'
import BookingRemoval from '@/components/admin/BookingRemoval.vue'
import DynamicTable from '@/components/admin/DynamicTable.vue'
import StatusBadge from '@/components/admin/StatusBadge.vue'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { BOOKING_STATUSES, getSlot } from '@/domain/constants'
import { formatTwd } from '@/domain/pricing'
import { formatBookingCreatedAt, paymentState } from '@/domain/bookingPayments'

const operations = useOperationsStore()
const auth = useAuthStore()
const filters = ref({ query: '', status: '', venueId: '', startDate: '', endDate: '', payment: '' })
const drawerOpen = ref(false)
const selectedBooking = ref(null)
const saving = ref(false)
const saveError = ref('')
const savedMessage = ref('')

const now = ref(new Date())
const timer = setInterval(() => { now.value = new Date() }, 30000)
onBeforeUnmount(() => clearInterval(timer))
const paymentById = computed(() => new Map(operations.bookings.map(row => [row.id, paymentState(row, now.value)])))
const paymentFor = row => paymentById.value.get(row.id)
const dueLabel = row => {
  const info = paymentFor(row)
  return info?.canPay || info?.kind === 'overdue' ? info.due.label : info?.label
}
const amountLabel = row => (paymentFor(row).pendingPricing ? '試算 ' : '') + formatTwd(row.finalTotal)

const filteredBookings = computed(() => operations.bookings
  .filter((booking) => {
    const search = (filters.value.query || '').trim().toLowerCase()
    const haystack = [booking.id, booking.customer?.name, booking.customer?.phone, booking.customer?.email, booking.customer?.lineName].join(' ').toLowerCase()
    if (search && !haystack.includes(search)) return false
    if (filters.value.status && booking.status !== filters.value.status) return false
    if (filters.value.venueId && booking.venueId !== filters.value.venueId) return false
    if (filters.value.startDate && booking.date < filters.value.startDate) return false
    if (filters.value.endDate && booking.date > filters.value.endDate) return false
    if (filters.value.payment && filters.value.payment !== paymentFor(booking).kind) return false
    return true
  })
  .sort((left, right) => `${right.date}-${right.slotId}`.localeCompare(`${left.date}-${left.slotId}`)))

const quickFilters = [
  { value: 'due', label: '待收款' }, { value: 'overdue', label: '已逾期' },
  { value: 'quote', label: '待報價' }, { value: 'paid', label: '已到帳' },
]
const searchFields = computed(() => [
  { name: 'query', label: '關鍵字', type: 'text', placeholder: '訂單編號、姓名或聯絡資訊', props: { clearable: true } },
  { name: 'status', label: '狀態', type: 'select', placeholder: '全部狀態', options: Object.entries(BOOKING_STATUSES).map(([value, item]) => ({ value, label: item.label })), props: { clearable: true } },
  { name: 'venueId', label: '場地', type: 'select', placeholder: '全部場地', options: operations.venues.map((venue) => ({ value: venue.id, label: venue.name })), props: { clearable: true } },
  { name: 'startDate', label: '開始日期', type: 'date', props: { clearable: true } },
  { name: 'endDate', label: '結束日期', type: 'date', props: { clearable: true } },
  { name: 'payment', label: '付款', type: 'select', placeholder: '付款篩選', options: [
    ...quickFilters, { value: 'review', label: '待核對' }, { value: 'free', label: '免付款' },
  ], props: { clearable: true } },
])

const customerField = (field) => (_, row) => row.customer?.[field] || '—'
const columns = [
  { prop: 'date', label: '活動日期', minWidth: 100 },
  { prop: 'slotLabel', label: '場次', minWidth: 56, format: (_, row) => getSlot(row.slotId).label },
  { prop: 'slotTime', label: '時間', minWidth: 100, format: (_, row) => getSlot(row.slotId).time },
  { prop: 'customer.name', label: '姓名', minWidth: 88, format: customerField('name') },
  { prop: 'customer.phone', label: '電話', minWidth: 106, format: customerField('phone') },
  { prop: 'attendeeCount', label: '人數', minWidth: 64, align: 'center', format: (value) => `${value || 0} 人` },
  { prop: 'status', label: '狀態', minWidth: 84, slot: 'status' },
  { prop: 'finalTotal', label: '總額', minWidth: 94, align: 'right', format: (_, row) => amountLabel(row) },
  { prop: 'createdAt', label: '訂單建立時間', minWidth: 148, format: formatBookingCreatedAt },
  { prop: 'paymentDeadline', label: '付款期限／收款', minWidth: 182, slot: 'payment-deadline' },
]

onMounted(async () => {
  await Promise.all([operations.loadCatalogs(), operations.loadAllBookings(), operations.loadOverrides()])
})

function edit(booking) {
  saveError.value = ''
  savedMessage.value = ''
  selectedBooking.value = booking
  drawerOpen.value = true
}

async function save(payload) {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  savedMessage.value = ''
  try {
    selectedBooking.value = await operations.persistBooking(payload, auth.user, auth.profile.role)
    savedMessage.value = '訂單已儲存。'
  } catch (error) {
    saveError.value = error.code === 'permission-denied' ? '無法儲存此訂單，請確認權限後再試。' : error.message || '無法儲存訂單，請稍後再試。'
    await operations.loadAllBookings().catch(() => {})
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <main class="admin-page table-page">
    <p v-if="operations.error" class="page-error">{{ operations.error }}</p>
    <DynamicTable
      v-model:filters="filters"
      :data="filteredBookings"
      :columns="columns"
      :search="searchFields"
      :loading="operations.loading"
      :action-width="116"
      empty-text="沒有符合條件的訂單。"
    >
      <template #shortcuts="{ draft }">
        <div class="quick-filters" role="group" aria-label="快速篩選付款狀態">
          <button v-for="item in quickFilters" :key="item.value" type="button" :aria-pressed="filters.payment === item.value" @click="filters = { ...draft, payment: filters.payment === item.value ? '' : item.value }">{{ item.label }}</button>
        </div>
      </template>
      <template #mobile="{ row }">
        <button type="button" class="summary" @click="edit(row)">
          <span><strong>{{ row.customer.name }}</strong><StatusBadge :status="row.status" /></span>
          <span>{{ row.date }} · {{ getSlot(row.slotId).label }}<strong>{{ amountLabel(row) }}</strong></span>
          <span><small>{{ row.customer.phone }} · {{ row.attendeeCount }} 人</small></span>
          <span class="collection" :class="paymentFor(row).kind">
            {{ paymentFor(row).canPay ? '付款期限 ' : paymentFor(row).kind === 'overdue' ? '已逾期 ' : '' }}{{ dueLabel(row) }}
          </span>
        </button>
      </template>
      <template #actions="{ row }">
        <div class="order-actions">
          <el-button type="primary" link @click="edit(row)">編輯</el-button>
          <BookingRemoval :booking="row" placement="list" />
        </div>
      </template>
      <template #status="{ row }"><StatusBadge :status="row.status" /></template>
      <template #payment-deadline="{ row }">
        <span class="payment-deadline">
          <span>{{ dueLabel(row) }}</span>
          <StatusBadge v-if="paymentFor(row).kind === 'overdue'" class="payment-overdue" type="danger">已逾期</StatusBadge>
        </span>
      </template>
    </DynamicTable>

    <BookingDrawer
      :open="drawerOpen"
      :booking="selectedBooking"
      :venues="operations.venues"
      :add-ons="operations.addOns"
      :equipment="operations.equipment"
      :overrides="operations.calendarOverrides"
      :role="auth.profile?.role"
      :saving="saving"
      :save-error="saveError"
      :saved-message="savedMessage"
      @close="drawerOpen = false"
      @save="save"
    />
  </main>
</template>

<style scoped>
.table-page :deep(.dynamic-table-card .el-table .cell) { padding-inline: 8px; }
.order-actions { display: flex; align-items: center; justify-content: center; gap: 12px; white-space: nowrap; }
.order-actions :deep(.el-button) { margin: 0; padding-inline: 0; }
.page-error { color: var(--danger); }
.payment-deadline { display: inline-flex; align-items: center; gap: 5px; vertical-align: top; }
.payment-deadline .payment-overdue { height: 14px; padding-inline: 4px; font-size: 10px; line-height: 1; }
.collection { font-size: 13px; color: #475569; }
.collection.overdue { color: #b91c1c; }
.collection.paid { color: #047857; }
.collection.quote, .collection.review { color: #92400e; }
.quick-filters { width: 100%; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; flex: none; }
.quick-filters button { min-height: 36px; border-radius: 9px; background: #fff; color: #475569; border: 1px solid var(--line); font-size: 13px; font-weight: 600; }
.quick-filters button[aria-pressed=true] { color: #1d4ed8; background: #eff6ff; border-color: #93c5fd; }
@media(min-width:640px) and (max-width:900px) {
  .quick-filters { width: auto; }
  .summary { grid-template-columns: repeat(2,minmax(0,1fr)); column-gap: 24px; }
}
</style>
