<script setup>
import { computed, ref, watch } from 'vue'
import { PhMagnifyingGlass as MagnifyingGlass, PhTrash as Trash } from '@phosphor-icons/vue'
import DynamicForm from './DynamicForm.vue'

const props = defineProps({
  data: { type: Array, required: true },
  columns: { type: Array, default: () => [] },
  search: { type: Array, default: () => [] },
  filters: { type: Object, default: () => ({}) },
  loading: Boolean,
  emptyText: { type: String, default: '目前沒有資料。' },
  rowKey: { type: [String, Function], default: 'id' },
  stripe: { type: Boolean, default: true },
  pagination: { type: [Boolean, Object], default: () => ({}) },
  total: { type: Number, default: null },
  actionWidth: { type: Number, default: 136 },
  edit: { type: Function, default: null },
  remove: { type: Function, default: null },
})

const emit = defineEmits(['update:filters', 'edit', 'remove', 'page-change'])
const currentPage = ref(1)
const pageSize = ref(10)
const table = ref(null)
const searchDraft = ref({ ...props.filters })
const searchDefaults = computed(() => Object.fromEntries(props.search.map((field) => [field.name, field.default ?? ''])))
const searchDisplayFields = computed(() => props.search.map((field) => {
  const width = field.type === 'select' ? 104 : field.type === 'date' ? 130 : field.type === 'daterange' ? 260 : 180
  return {
    ...field,
    label: '',
    placeholder: field.placeholder || (field.type === 'select' ? `請選擇${field.label}` : field.label),
    props: {
      ...field.props,
      style: { ...(typeof field.props?.style === 'object' ? field.props.style : {}), width: `var(--search-field-width, ${width}px)` },
    },
  }
}))
const isSearchEmpty = computed(() => props.search.every((field) => {
  const value = searchDraft.value[field.name]
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
}))

const paginationEnabled = computed(() => props.pagination !== false)
const paginationConfig = computed(() => typeof props.pagination === 'object' ? props.pagination : {})
const totalCount = computed(() => props.total ?? props.data.length)
const isServerPagination = computed(() => props.total !== null)
const tableData = computed(() => {
  if (!paginationEnabled.value || isServerPagination.value) return props.data
  const start = (currentPage.value - 1) * pageSize.value
  return props.data.slice(start, start + pageSize.value)
})

watch(() => paginationConfig.value.pageSize, (value) => {
  if (Number(value) > 0) pageSize.value = Number(value)
}, { immediate: true })

watch(() => props.data.length, () => {
  const lastPage = Math.max(1, Math.ceil(totalCount.value / pageSize.value))
  currentPage.value = Math.min(currentPage.value, lastPage)
})

watch([currentPage, pageSize, () => props.filters], () => {
  table.value?.setScrollTop(0)
}, { deep: true, flush: 'post' })

watch(() => props.filters, (value) => {
  currentPage.value = 1
  searchDraft.value = { ...value }
}, { deep: true })

watch(() => props.search, () => {
  searchDraft.value = { ...searchDefaults.value, ...searchDraft.value, ...props.filters }
}, { deep: true })

function updateFilters(value) {
  searchDraft.value = value
}

function submitSearch() {
  emit('update:filters', { ...searchDraft.value })
}

function resetSearch() {
  searchDraft.value = { ...searchDefaults.value }
  emit('update:filters', { ...searchDraft.value })
}

function editRow(row) {
  if (props.edit) props.edit(row)
  emit('edit', row)
}

function removeRow(row) {
  if (props.remove) props.remove(row)
  emit('remove', row)
}

function changePage(page) {
  currentPage.value = page
  emit('page-change', { page, pageSize: pageSize.value })
}

function changePageSize(size) {
  pageSize.value = size
  currentPage.value = 1
  emit('page-change', { page: 1, pageSize: size })
}
</script>

<template>
  <section class="dynamic-table-shell">
    <div v-if="search.length" class="dynamic-table-search" @keydown.enter.prevent="submitSearch">
      <DynamicForm size="small" :model-value="searchDraft" :fields="searchDisplayFields" :columns="search.length" @update:model-value="updateFilters" />
      <div class="search-actions">
        <el-button size="small" type="danger" plain round :disabled="isSearchEmpty" @click="resetSearch"><Trash :size="13" />清除</el-button>
        <el-button size="small" type="primary" round :loading="loading" @click="submitSearch"><MagnifyingGlass :size="13" />搜尋</el-button>
      </div>
    </div>

    <div class="dynamic-table-card">
      <div v-if="$slots.tableExtensions" class="table-extensions"><slot name="tableExtensions" /></div>

      <div class="dynamic-table-body">
        <el-table
          ref="table"
          v-loading="loading"
          :data="tableData"
          :row-key="rowKey"
          :stripe="stripe"
          border
          height="100%"
          table-layout="fixed"
          :empty-text="emptyText"
        >
          <el-table-column
            v-for="column in columns"
            :key="column.prop"
            :prop="column.prop"
            :label="column.label"
            :width="column.width"
            :min-width="column.minWidth"
            :align="column.align || 'left'"
            show-overflow-tooltip
            :class-name="column.className"
            :label-class-name="column.labelClassName"
          >
            <template #default="scope">
              <slot v-if="column.slot" :name="column.slot" :row="scope.row" :value="scope.row[column.prop]" :index="scope.$index" />
              <span v-else>{{ column.format ? column.format(scope.row[column.prop], scope.row) : scope.row[column.prop] }}</span>
            </template>
          </el-table-column>
          <el-table-column v-if="edit || remove || $slots.actions" label="操作" :width="actionWidth" align="center" fixed="right">
            <template #default="scope">
              <slot name="actions" :row="scope.row">
                <el-button v-if="edit" type="primary" link @click="editRow(scope.row)">編輯</el-button>
                <el-button v-if="remove" type="danger" link @click="removeRow(scope.row)">刪除</el-button>
              </slot>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div v-if="paginationEnabled" class="dynamic-table-pagination">
      <div class="dynamic-table-count"><span>總筆數</span><strong>{{ totalCount }}</strong></div>
      <el-pagination
        background
        size="small"
        :current-page="currentPage"
        :page-size="pageSize"
        :page-sizes="paginationConfig.pageSizes || [10, 20, 50]"
        :layout="paginationConfig.layout || 'sizes, prev, pager, next, jumper'"
        :total="totalCount"
        @update:current-page="changePage"
        @update:page-size="changePageSize"
      />
    </div>
  </section>
</template>

<style scoped>
.dynamic-table-shell { display: flex; width: 100%; min-width: 0; min-height: 0; flex: 1; flex-direction: column; gap: 10px; overflow: hidden; }
.dynamic-table-search { --el-component-size: var(--el-component-size-small); display: grid; flex: 0 0 auto; min-height: 46px; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; border: 1px solid #eef2f7; border-radius: 10px; padding: 6px 10px; background: #fff; box-shadow: 0 4px 8px rgb(15 23 42 / .025); }
.dynamic-table-search :deep(.dynamic-form-grid) { display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.dynamic-table-search :deep(.el-form-item) { min-width: 0; max-width: 100%; margin-bottom: 0; }
.dynamic-table-search :deep(.el-form-item__label) { display: none; }
.dynamic-table-search :deep(.el-form-item__content) { min-width: 0; grid-template-columns: minmax(0, 1fr); }
.dynamic-table-search :deep(.el-input__wrapper), .dynamic-table-search :deep(.el-select__wrapper) { height: var(--el-component-size-small); border-radius: 6px; }
.search-actions { display: flex; align-items: center; gap: 6px; }
.search-actions :deep(.el-button) { margin-left: 0; gap: 3px; font-weight: 700; }
.dynamic-table-card { display: flex; min-width: 0; min-height: 0; flex: 1; flex-direction: column; overflow: hidden; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; box-shadow: 0 8px 24px rgb(15 23 42 / .035); }
.table-extensions { display: flex; min-height: 54px; flex: 0 0 auto; align-items: center; justify-content: flex-end; border-bottom: 1px solid #edf1f5; padding: 8px 14px; }
.dynamic-table-body { min-height: 0; flex: 1; overflow: hidden; }
.dynamic-table-body :deep(.el-table__body-wrapper .el-scrollbar__wrap) { overscroll-behavior: contain; }
.dynamic-table-card :deep(.el-table) { width: 100%; --el-table-border-color: #e2e8f0; --el-table-header-bg-color: #f7f9fc; --el-table-row-hover-bg-color: #f8faff; --el-table-text-color: #334155; --el-table-header-text-color: #64748b; --el-table-tr-bg-color: #fff; --el-fill-color-lighter: #f8fafc; }
.dynamic-table-card :deep(.el-table th.el-table__cell) { height: 38px; padding-block: 4px; background: #f7f9fc; color: #64748b; font-size: .72rem; font-weight: 800; letter-spacing: .025em; }
.dynamic-table-card :deep(.el-table td.el-table__cell) { height: 42px; padding-block: 4px; font-size: .82rem; }
.dynamic-table-card :deep(.el-table .cell) { padding-inline: 12px; line-height: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dynamic-table-card :deep(.el-table--border .el-table__cell) { border-right: 1px solid #e2e8f0; }
.dynamic-table-card :deep(.el-table__body tr.el-table__row--striped td.el-table__cell) { background: #f8fafc; }
.dynamic-table-shell :deep(.el-table__fixed-right::before), .dynamic-table-shell :deep(.el-table__fixed::before) { display: none; }
.dynamic-table-card :deep(.el-table__fixed-right), .dynamic-table-card :deep(.el-table-fixed-column--right) { box-shadow: none; }
.dynamic-table-pagination { display: flex; min-height: 46px; flex: 0 0 auto; align-items: center; gap: 12px; border: 1px solid #eef2f7; border-radius: 10px; padding: 6px 10px; background: rgb(248 250 252 / .8); }
.dynamic-table-count { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 6px; border: 1px solid #f1f5f9; border-radius: 6px; padding: 3px 8px; line-height: 16px; background: #fff; box-shadow: 0 1px 3px rgb(15 23 42 / .035); }
.dynamic-table-count span { color: #94a3b8; font-size: .68rem; font-weight: 800; letter-spacing: .035em; }
.dynamic-table-count strong { color: #1e293b; font-size: .82rem; font-weight: 800; }
.dynamic-table-pagination :deep(.el-pagination) { margin-left: auto; --el-pagination-item-gap: 10px; --el-component-size: var(--el-component-size-small); }
.dynamic-table-pagination :deep(.el-pagination__sizes .el-select) { width: 104px; }
.dynamic-table-pagination :deep(.el-pagination__jump .el-input__wrapper) { height: var(--el-component-size-small); }
.dynamic-table-pagination :deep(button), .dynamic-table-pagination :deep(.el-pager li) { border: 1px solid #f1f5f9; border-radius: 6px; background: #fff; transition: color .15s ease, border-color .15s ease, background-color .15s ease; }
.dynamic-table-pagination :deep(button:hover), .dynamic-table-pagination :deep(.el-pager li:hover) { border-color: #3b82f6; color: #2563eb; }
.dynamic-table-pagination :deep(.el-pager li.is-active) { border-color: #3b82f6; background: #3b82f6; color: #fff; box-shadow: 0 4px 6px rgb(59 130 246 / .2); }
@media (max-width: 600px) {
  .dynamic-table-search { --search-field-width: 100%; grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .dynamic-table-search :deep(.el-form-item) { flex: 1 1 calc(50% - 4px); }
  .search-actions :deep(.el-button) { flex: 1; }
  .table-extensions { min-height: 50px; }
  .dynamic-table-pagination { overflow-x: auto; gap: 8px; }
  .dynamic-table-count { display: none; }
  .dynamic-table-pagination :deep(.el-pagination__sizes), .dynamic-table-pagination :deep(.el-pagination__jump) { display: none; }
}
</style>
