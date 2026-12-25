<script setup>
import StatusBadge from '@/components/admin/StatusBadge.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { PhPlus as Plus } from '@phosphor-icons/vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import BaseModal from '@/components/admin/BaseModal.vue'
import DynamicForm from '@/components/admin/DynamicForm.vue'
import DynamicTable from '@/components/admin/DynamicTable.vue'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { formatTwd } from '@/domain/pricing'

const props = defineProps({ kind: { type: String, required: true } })
const operations = useOperationsStore()
const auth = useAuthStore()
const modalOpen = ref(false)
const editingItem = ref(null)
const removing = ref(false)
const filters = ref({ query: '' })

const definitions = {
  venues: { title: '場地管理', singular: '場地', description: '管理可預約場地、標準場次價格與內部備註。' },
  addOns: { removable: true, title: '附加項目', singular: '項目', description: '設定固定價、待報價與每人或每筆計價。' },
  equipment: { removable: true, title: '器材租借', singular: '器材', description: '管理租借或買斷器材的單價與計價標籤。' },
}
const definition = computed(() => definitions[props.kind])
const showSortOrder = computed(() => props.kind === 'venues')
const canRemove = computed(() => definition.value.removable && auth.isAdmin)
const items = computed(() => [...(operations[props.kind] || [])]
  .sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0)))
const filteredItems = computed(() => {
  const query = filters.value.query.trim().toLowerCase()
  if (!query) return items.value
  return items.value.filter((item) => [item.name, item.notes, item.chargeLabel, item.pricingMode, item.billingUnit].join(' ').toLowerCase().includes(query))
})
const searchFields = [{ name: 'query', label: '搜尋', type: 'text', placeholder: '輸入名稱或備註', props: { clearable: true } }]
const columns = computed(() => [
  { prop: 'name', label: '名稱', minWidth: 190 },
  ...(props.kind === 'venues'
    ? [{ prop: 'standardPrice', label: '標準場次價格', minWidth: 150, format: formatTwd }]
    : props.kind === 'addOns'
      ? [
          { prop: 'pricingMode', label: '計價方式', minWidth: 130, format: (value) => value === 'quote' ? '討論後報價' : '固定價格' },
          { prop: 'unitPrice', label: '單價', minWidth: 120, align: 'right', format: (value, row) => row.pricingMode === 'quote' ? '—' : formatTwd(value) },
          { prop: 'billingUnit', label: '計價單位', minWidth: 120, format: (value) => value === 'perBooking' ? '每筆訂單' : '每人' },
        ]
      : [
          { prop: 'unitPrice', label: '單價', minWidth: 120, align: 'right', format: formatTwd },
          { prop: 'chargeLabel', label: '計價標籤', minWidth: 120 },
        ]),
  { prop: 'active', label: '狀態', width: 100, slot: 'status' },
  ...(showSortOrder.value
    ? [{ prop: 'sortOrder', label: '顯示順序', width: 105, align: 'center', className: 'catalog-order-cell', labelClassName: 'catalog-order-heading' }]
    : []),
])
const form = reactive({})
const formFields = computed(() => [
  { name: 'name', label: '名稱', type: 'text', required: true, span: 2 },
  { name: 'standardPrice', label: '標準場次價格', type: 'number', visible: props.kind === 'venues', props: { min: 0 }, hint: '平日早場與午場會自動套用 75 折。' },
  { name: 'notes', label: '內部備註', type: 'textarea', visible: props.kind === 'venues', span: 2 },
  { name: 'pricingMode', label: '計價方式', type: 'select', visible: props.kind === 'addOns', options: [{ label: '固定價格', value: 'fixed' }, { label: '討論後報價', value: 'quote' }] },
  { name: 'unitPrice', label: '單價', type: 'number', visible: (model) => props.kind === 'equipment' || model.pricingMode === 'fixed', props: { min: 0 } },
  { name: 'billingUnit', label: '計價單位', type: 'select', visible: props.kind === 'addOns', options: [{ label: '每人', value: 'perPerson' }, { label: '每筆訂單', value: 'perBooking' }] },
  { name: 'chargeLabel', label: '計價標籤', type: 'text', visible: props.kind === 'equipment', placeholder: '例如：支 / 次' },
  { name: 'active', label: '啟用狀態', type: 'switch', props: { activeText: '啟用', inactiveText: '停用', inlinePrompt: false } },
])
const displayFields = [{ name: 'sortOrder', label: '顯示順序', type: 'number', props: { min: 0 }, hint: '數字較小的項目會排在前面。' }]

function updateForm(value) {
  Object.assign(form, value)
}

function emptyItem() {
  if (props.kind === 'venues') return { name: '', standardPrice: 5000, active: true, sortOrder: items.value.length + 1, notes: '' }
  if (props.kind === 'addOns') return { name: '', pricingMode: 'fixed', billingUnit: 'perPerson', unitPrice: 0, active: true, sortOrder: items.value.length + 1 }
  return { name: '', pricingMode: 'fixed', unitPrice: 0, chargeLabel: '件 / 次', active: true, sortOrder: items.value.length + 1 }
}

function openCreate() {
  editingItem.value = null
  Object.keys(form).forEach((key) => delete form[key])
  Object.assign(form, emptyItem())
  modalOpen.value = true
}

function openEdit(item) {
  editingItem.value = item
  Object.keys(form).forEach((key) => delete form[key])
  Object.assign(form, { ...item })
  modalOpen.value = true
}

async function save() {
  if (!form.name?.trim()) return
  if (editingItem.value?.active && !form.active && !await confirmDisable(editingItem.value)) return
  const payload = {
    ...form,
    name: form.name.trim(),
    sortOrder: Number(form.sortOrder || 0),
  }
  if (props.kind === 'venues') payload.standardPrice = Number(form.standardPrice)
  else payload.unitPrice = Number(form.unitPrice || 0)
  await operations.persistCatalog(props.kind, payload, auth.user)
  modalOpen.value = false
}

async function confirmDisable(item) {
  const impact = props.kind === 'venues' ? '停用後不能新增預約或改期至此場地。' : '停用後無法再新增選用此項目。'
  return ElMessageBox.confirm(item.name + '｜' + impact + '既有訂單會保留。', '確認停用', {
    type: 'warning', cancelButtonText: '取消', confirmButtonText: '停用', closeOnClickModal: false,
  }).then(() => true, () => false)
}

function itemPrice(item) {
  if (props.kind === 'venues') return '標準場次 ' + formatTwd(item.standardPrice)
  if (props.kind === 'equipment') return formatTwd(item.unitPrice) + ' / ' + item.chargeLabel
  const unit = item.billingUnit === 'perPerson' ? '每人' : '每筆'
  return unit + ' · ' + (item.pricingMode === 'quote' ? '討論後報價' : formatTwd(item.unitPrice))
}

async function toggle(item) {
  if (item.active && !await confirmDisable(item)) return
  await operations.persistCatalog(props.kind, { ...item, active: !item.active }, auth.user)
}

async function removeItem(item) {
  if (!canRemove.value || removing.value || operations.loading) return
  removing.value = true
  const kind = props.kind
  const label = kind === 'equipment' ? '器材' : '附加項目'
  try {
    await ElMessageBox.confirm(
      `確定要刪除「${item.name}」嗎？刪除後無法復原，既有訂單會保留原項目與金額。`,
      '刪除' + label,
      { type: 'warning', confirmButtonText: '確認刪除', cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger', closeOnClickModal: false },
    )
    await operations.removeCatalogItem(kind, item, auth.profile.role)
    if (editingItem.value === item) modalOpen.value = false
    ElMessage.success('已刪除' + label)
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(error.code === 'permission-denied' ? '沒有刪除' + label + '的權限。' : error.message || '刪除失敗，請稍後再試。')
  } finally {
    removing.value = false
  }
}

onMounted(() => operations.loadCatalogs())
watch(() => props.kind, () => operations.loadCatalogs())
</script>

<template>
  <main class="admin-page table-page">
    <p v-if="operations.error" class="page-error" role="alert">{{ operations.error }}</p>
    <DynamicTable
      v-model:filters="filters"
      :data="filteredItems"
      :columns="columns"
      :search="searchFields"
      :loading="operations.loading"
      :edit="openEdit"
      :action-width="canRemove ? 190 : 136"
      :pagination="{ pageSize: 10 }"
      :empty-text="`尚未建立${definition.singular}。`"
    >
      <template #tableExtensions><button class="button-primary catalog-add-button" type="button" @click="openCreate"><Plus :size="17" /> 新增{{ definition.singular }}</button></template>
      <template #mobile="{ row }">
        <button type="button" class="summary" @click="openEdit(row)">
          <span><strong>{{ row.name }}</strong><StatusBadge :type="row.active ? 'success' : 'info'">{{ row.active ? '使用中' : '已停用' }}</StatusBadge></span>
          <span>{{ itemPrice(row) }}</span>
        </button>
      </template>
      <template #status="{ row }"><StatusBadge :type="row.active ? 'success' : 'info'">{{ row.active ? '使用中' : '已停用' }}</StatusBadge></template>
      <template #actions="{ row }">
        <el-button type="primary" link @click="openEdit(row)">編輯</el-button>
        <el-button :type="row.active ? 'warning' : 'success'" link @click="toggle(row)">{{ row.active ? '停用' : '啟用' }}</el-button>
        <el-button v-if="canRemove" type="danger" link :disabled="operations.loading" @click="removeItem(row)">刪除</el-button>
      </template>
    </DynamicTable>

    <BaseModal :open="modalOpen" :title="`${form.id ? '編輯' : '新增'}${definition.singular}`" @close="!removing && (modalOpen = false)">
      <DynamicForm :model-value="form" :fields="formFields" :columns="2" @update:model-value="updateForm" />
      <section v-if="showSortOrder" class="display-settings">
        <div><h3>顯示設定</h3><p>此設定只影響項目的排列位置。</p></div>
        <DynamicForm :model-value="form" :fields="displayFields" :columns="1" @update:model-value="updateForm" />
      </section>
      <template #footer>
        <button class="button-secondary" type="button" @click="modalOpen = false">取消</button>
        <el-button v-if="editingItem && canRemove" type="danger" :disabled="operations.loading || removing" @click="removeItem(editingItem)">刪除</el-button>
        <button class="button-primary" type="button" :disabled="!form.name?.trim() || operations.loading" @click="save">儲存</button>
      </template>
    </BaseModal>
  </main>
</template>

<style scoped>
.display-settings { display: grid; grid-template-columns: minmax(0, 1fr) minmax(140px, .55fr); align-items: start; gap: 18px; border-top: 1px solid #e9eef4; padding-top: 18px; }
.display-settings h3 { margin: 0; font-size: .88rem; }
.display-settings p { margin: 5px 0 0; color: var(--text-soft); font-size: .75rem; line-height: 1.5; }
.display-settings :deep(.el-form-item) { margin-bottom: 0; }
.display-settings :deep(.el-form-item__label) { margin-bottom: 5px; }
.catalog-add-button { min-height: 42px; padding: 9px 15px; font-size: .82rem; }
:deep(.catalog-order-heading), :deep(.catalog-order-cell) { border-left: 1px solid #e9eef4 !important; }
:deep(.catalog-order-heading .cell), :deep(.catalog-order-cell .cell) { padding-left: 19px; }
.page-error { color: var(--danger); }
@media (max-width: 540px) { .display-settings { grid-template-columns: 1fr; gap: 8px; } }
</style>

