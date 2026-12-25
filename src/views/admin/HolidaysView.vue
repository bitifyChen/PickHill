<script setup>
import StatusBadge from '@/components/admin/StatusBadge.vue'
import { computed, onMounted, reactive, ref } from 'vue'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhTW } from 'date-fns/locale'
import {
  PhCalendarCheck as CalendarCheck,
  PhCaretLeft as CaretLeft,
  PhCaretRight as CaretRight,
  PhPlus as Plus,
  PhTrash as Trash,
} from '@phosphor-icons/vue'
import BaseModal from '@/components/admin/BaseModal.vue'
import { adminMobileQuery, useMediaQuery } from '@/composables/useMediaQuery'
import { formatBookingCreatedAt, todayInTaipei } from '@/domain/bookingPayments'
import DynamicForm from '@/components/admin/DynamicForm.vue'
import { useOperationsStore } from '@/stores/operations'
import { useAuthStore } from '@/stores/auth'
import { getHolidayDatasetMeta, getHolidayInfo } from '@/domain/holidays'

const operations = useOperationsStore()
const auth = useAuthStore()
const meta = getHolidayDatasetMeta()
const today = ref(parseISO(todayInTaipei()))
const mobile = useMediaQuery(adminMobileQuery)
const showPanel = ref(false)
const focusDate = ref(today.value)
const selectedDate = ref(format(today.value, 'yyyy-MM-dd'))
const editorOpen = ref(false)
const editingDate = ref('')
const loaded = ref(false)
const form = reactive({ date: selectedDate.value, isHoliday: true, name: '', reason: '' })

const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const periodTitle = computed(() => format(focusDate.value, 'yyyy 年 M 月', { locale: zhTW }))
const days = computed(() => eachDayOfInterval({
  start: startOfWeek(startOfMonth(focusDate.value), { weekStartsOn: 0 }),
  end: endOfWeek(endOfMonth(focusDate.value), { weekStartsOn: 0 }),
}))
const overrideMap = computed(() => new Map(operations.calendarOverrides.map((item) => [item.date, item])))
const selectedOverride = computed(() => overrideMap.value.get(selectedDate.value) || null)
const selectedInfo = computed(() => getHolidayInfo(selectedDate.value, operations.calendarOverrides))
const selectedDateTitle = computed(() => format(parseISO(selectedDate.value), 'yyyy 年 M 月 d 日 EEEE', { locale: zhTW }))
const overrideFields = [
  { name: 'isHoliday', label: '價格類型', type: 'select', required: true, options: [{ label: '假日價', value: true }, { label: '平日價', value: false }] },
  { name: 'name', label: '名稱', type: 'text', required: true, placeholder: '例如：場地週年活動' },
  { name: 'reason', label: '設定原因', type: 'textarea', required: true, rows: 3, placeholder: '說明此日期覆寫價格的原因' },
]

const calendarStatus = computed(() => new Map(days.value.map((day) => {
  const date = format(day, 'yyyy-MM-dd')
  const override = overrideMap.value.get(date)
  if (override) {
    return [date, {
      kind: override.isHoliday ? 'override-holiday' : 'override-workday',
      label: override.isHoliday ? '假日價' : '平日價',
      detail: override.name,
    }]
  }

  const info = getHolidayInfo(date)
  if (info.isHoliday) {
    const name = info.name && !['假日', '工作日'].includes(info.name)
      ? info.name
      : '週末'
    return [date, { kind: 'holiday', label: '假日價', detail: name }]
  }

  if (info.source === 'officialCalendar' && [0, 6].includes(day.getDay())) {
    return [date, { kind: 'workday', label: '補班日', detail: '平日價' }]
  }

  return [date, null]
})))

const selectedPriceLabel = computed(() => {
  const isHoliday = selectedOverride.value ? selectedOverride.value.isHoliday : selectedInfo.value.isHoliday
  return isHoliday ? '假日價' : '平日價'
})
const selectedSourceLabel = computed(() => {
  if (selectedOverride.value) return '自訂覆寫'
  if (selectedInfo.value.source === 'officialCalendar') return '官方行事曆'
  return [0, 6].includes(parseISO(selectedDate.value).getDay()) ? '週末備援' : '一般平日'
})
const selectedHolidayName = computed(() => {
  if (selectedOverride.value) return selectedOverride.value.name
  if (!selectedInfo.value.isHoliday) return selectedInfo.value.name === '工作日' ? '' : selectedInfo.value.name
  return selectedInfo.value.name === '假日' ? '週末' : selectedInfo.value.name
})
const monthOverrideCount = computed(() => operations.calendarOverrides.filter((item) => item.date.startsWith(format(focusDate.value, 'yyyy-MM'))).length)

onMounted(() => {
  operations.loadOverrides().catch(() => null).finally(() => {
    loaded.value = true
  })
})

function updateForm(value) {
  Object.assign(form, value)
}

function resetEditor() {
  editorOpen.value = false
  editingDate.value = ''
  Object.assign(form, { date: selectedDate.value, isHoliday: selectedInfo.value.isHoliday, name: '', reason: '' })
}

function selectDay(day) {
  showPanel.value = true
  if (!isSameMonth(day, focusDate.value)) focusDate.value = day
  selectedDate.value = format(day, 'yyyy-MM-dd')
  resetEditor()
}

function moveMonth(amount) {
  focusDate.value = addMonths(focusDate.value, amount)
  selectedDate.value = format(startOfMonth(focusDate.value), 'yyyy-MM-dd')
  resetEditor()
}

function goToday() {
  today.value = parseISO(todayInTaipei())
  selectDay(today.value)
}

function startCreate() {
  editingDate.value = ''
  Object.assign(form, { date: selectedDate.value, isHoliday: selectedInfo.value.isHoliday, name: '', reason: '' })
  editorOpen.value = true
}

function editOverride() {
  if (!selectedOverride.value) return
  editingDate.value = selectedOverride.value.date
  Object.assign(form, {
    date: selectedOverride.value.date,
    isHoliday: selectedOverride.value.isHoliday,
    name: selectedOverride.value.name,
    reason: selectedOverride.value.reason,
  })
  editorOpen.value = true
}

async function save() {
  if (!form.date || !form.name.trim() || !form.reason.trim()) return
  await operations.persistOverride({ ...form, name: form.name.trim(), reason: form.reason.trim() }, auth.user)
  resetEditor()
}

async function removeOverride() {
  if (!selectedOverride.value) return
  if (!window.confirm(`確定移除 ${selectedOverride.value.date} 的特殊日期設定？`)) return
  await operations.removeOverride(selectedOverride.value.date)
  resetEditor()
}
</script>

<template>
  <main class="admin-page holidays-page">
    <section :class="['source-card', { warning: !meta.hasOfficialData }]">
      <CalendarCheck :size="25" weight="light" />
      <div class="source-copy">
        <strong>{{ meta.hasOfficialData ? meta.sourceName : '目前使用週末備援資料' }}</strong>
        <p>{{ meta.hasOfficialData ? `最後同步：${formatBookingCreatedAt(meta.syncedAt) + '（台北時間）'}` : '請聯繫管理員更新官方行事曆。' }}</p>
      </div>
      <StatusBadge v-if="meta.hasOfficialData" type="success">涵蓋 {{ meta.years.join('、') }} 年</StatusBadge>
      <StatusBadge v-else type="warning">同步待處理</StatusBadge>
    </section>

    <section class="calendar-toolbar">
      <div class="period-control" aria-label="切換月份">
        <button type="button" aria-label="上個月" @click="moveMonth(-1)"><CaretLeft :size="19" /></button>
        <button class="today-button" type="button" @click="goToday">今天</button>
        <strong>{{ periodTitle }}</strong>
        <button type="button" aria-label="下個月" @click="moveMonth(1)"><CaretRight :size="19" /></button>
      </div>
      <div class="calendar-legend" aria-label="日曆圖例">
        <span><i class="legend-dot official"></i>官方假日</span>
        <span><i class="legend-dot override"></i>自訂覆寫</span>
      </div>
      <span class="month-count">本月 {{ monthOverrideCount }} 筆自訂日期</span>
    </section>

    <p v-if="operations.error" class="page-error" role="alert">{{ operations.error }}</p>

    <section class="holidays-layout">
      <div class="calendar-card">
        <div v-if="!loaded" class="calendar-loading" aria-label="正在載入特殊日期"></div>
        <div v-else class="calendar-scroll" aria-label="特殊日期月曆">
          <div class="calendar-grid">
            <div v-for="weekday in weekdays" :key="weekday" class="weekday">週{{ weekday }}</div>
            <button
              v-for="day in days"
              :key="format(day, 'yyyy-MM-dd')"
              type="button"
              :class="[
                'day-cell',
                {
                  outside: !isSameMonth(day, focusDate),
                  today: isSameDay(day, today),
                  selected: format(day, 'yyyy-MM-dd') === selectedDate,
                  holiday: calendarStatus.get(format(day, 'yyyy-MM-dd'))?.kind === 'holiday' || calendarStatus.get(format(day, 'yyyy-MM-dd'))?.kind === 'override-holiday',
                  overridden: calendarStatus.get(format(day, 'yyyy-MM-dd'))?.kind?.startsWith('override-'),
                },
              ]"
              :aria-label="`${format(day, 'yyyy 年 M 月 d 日 EEEE', { locale: zhTW })}${calendarStatus.get(format(day, 'yyyy-MM-dd')) ? `，${calendarStatus.get(format(day, 'yyyy-MM-dd')).label}，${calendarStatus.get(format(day, 'yyyy-MM-dd')).detail}` : ''}`"
              :aria-pressed="format(day, 'yyyy-MM-dd') === selectedDate"
              @click="selectDay(day)"
            >
              <time :datetime="format(day, 'yyyy-MM-dd')">{{ format(day, 'd') }}</time>
              <span v-if="calendarStatus.get(format(day, 'yyyy-MM-dd'))" class="day-status">
                <strong>{{ calendarStatus.get(format(day, 'yyyy-MM-dd')).label }}</strong>
                <small>{{ calendarStatus.get(format(day, 'yyyy-MM-dd')).detail }}</small>
              </span>
            </button>
          </div>
        </div>
      </div>

      <component
        :is="mobile ? BaseModal : 'aside'"
        v-bind="mobile ? { open: showPanel, title: selectedDateTitle } : { class: 'date-panel' }"
        @close="showPanel = false; resetEditor()"
      >
        <p v-if="mobile && operations.error" class="page-error" role="alert">{{ operations.error }}</p>
        <template v-if="editorOpen">
          <div class="panel-heading">
            <div><span class="eyebrow">DATE OVERRIDE</span><h2>{{ editingDate ? '編輯日期設定' : '新增日期設定' }}</h2></div>
          </div>
          <div v-if="!mobile" class="selected-date"><span>設定日期</span><strong>{{ selectedDateTitle }}</strong></div>
          <form class="override-form" @submit.prevent="save">
            <DynamicForm :model-value="form" :fields="overrideFields" :columns="1" @update:model-value="updateForm" />
            <div class="form-actions">
              <el-button @click="resetEditor">取消</el-button>
              <el-button type="primary" native-type="submit" :loading="operations.loading">儲存設定</el-button>
            </div>
          </form>
        </template>

        <template v-else>
          <div class="panel-heading">
            <div v-if="!mobile"><span class="eyebrow">SELECTED DATE</span><h2>{{ selectedDateTitle }}</h2></div>
            <StatusBadge :type="selectedPriceLabel === '假日價' ? 'warning' : 'info'">{{ selectedPriceLabel }}</StatusBadge>
          </div>
          <dl class="date-details">
            <div><dt>價格來源</dt><dd>{{ selectedSourceLabel }}</dd></div>
            <div v-if="selectedHolidayName"><dt>{{ selectedOverride ? '設定名稱' : '日期名稱' }}</dt><dd>{{ selectedHolidayName }}</dd></div>
            <div v-if="selectedOverride"><dt>設定原因</dt><dd>{{ selectedOverride.reason }}</dd></div>
          </dl>
          <div class="panel-actions">
            <template v-if="selectedOverride">
              <el-button type="primary" @click="editOverride">編輯設定</el-button>
              <el-button type="danger" :icon="Trash" @click="removeOverride">移除覆寫</el-button>
            </template>
            <el-button v-else type="primary" :icon="Plus" @click="startCreate">新增日期覆寫</el-button>
          </div>
          <p class="panel-note">覆寫僅影響此日期的新訂單計價，不會更動已建立訂單的價格快照。</p>
        </template>
      </component>
    </section>
  </main>
</template>

<style scoped>
.holidays-page { display: grid; align-content: start; gap: 16px; }
.source-card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 13px; border: 1px solid #bfdbfe; border-radius: 14px; padding: 13px 16px; background: var(--accent-soft); color: var(--accent-strong); }
.source-card.warning { border-color: #f4d7a6; background: #fff9ed; color: var(--warning); }
.source-copy { min-width: 0; }
.source-copy strong { font-size: .88rem; }
.source-copy p { margin: 2px 0 0; color: var(--text-soft); font-size: .75rem; }
.calendar-toolbar { display: flex; min-height: 62px; align-items: center; justify-content: space-between; gap: 18px; border: 1px solid var(--line); border-radius: 14px; padding: 10px 15px; background: #fff; }
.period-control { display: flex; min-width: 0; align-items: center; gap: 8px; }
.period-control button { display: grid; min-width: 38px; height: 38px; place-items: center; border: 1px solid var(--line); border-radius: 9px; background: #fff; color: var(--text); cursor: pointer; }
.period-control button:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
.period-control .today-button { width: auto; padding-inline: 11px; font-size: .76rem; font-weight: 750; }
.period-control strong { min-width: 132px; text-align: center; font-size: .98rem; }
.calendar-legend { display: flex; align-items: center; gap: 18px; color: var(--text-soft); font-size: .76rem; }
.calendar-legend span { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
.legend-dot { width: 8px; height: 8px; border-radius: 50%; background: #b45362; }
.legend-dot.override { background: #2563eb; }
.month-count { color: var(--text-soft); font-size: .76rem; white-space: nowrap; }
.holidays-layout { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr) minmax(280px, 330px); align-items: start; gap: 16px; }
.calendar-card, .date-panel { min-width: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: var(--surface-raised); box-shadow: 0 8px 24px rgb(15 23 42 / .035); }
.calendar-scroll { overflow-x: auto; }
.calendar-grid { display: grid; min-width: 790px; grid-template-columns: repeat(7, minmax(100px, 1fr)); }
.weekday { display: grid; min-height: 42px; place-items: center; border-bottom: 1px solid var(--line); background: #f8fafc; color: var(--text-soft); font-size: .73rem; font-weight: 750; }
.day-cell { display: flex; min-width: 0; min-height: 112px; flex-direction: column; align-items: flex-start; gap: 10px; border: 0; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 9px 10px; background: #fff; color: var(--text); text-align: left; cursor: pointer; transition: background-color .15s ease, box-shadow .15s ease; }
.day-cell:nth-child(7n + 1) { border-left: 0; }
.day-cell:nth-last-child(-n + 7) { border-bottom: 0; }
.day-cell:hover { background: #f8fafc; }
.day-cell:focus-visible { outline: 2px solid #60a5fa; outline-offset: -3px; }
.day-cell time { display: grid; width: 27px; height: 27px; place-items: center; border-radius: 50%; color: var(--text); font-size: .8rem; font-weight: 750; }
.day-cell.holiday time { color: #b45362; }
.day-cell.today time { background: #2563eb; color: #fff; }
.day-cell.selected:not(.today) { background: #f1f6ff; box-shadow: inset 0 0 0 1px #93c5fd; }
.day-cell.outside { background: #f8fafc; color: #94a3b8; }
.day-cell.outside time { color: #94a3b8; }
.day-status { display: grid; min-width: 0; gap: 3px; }
.day-status strong { overflow: hidden; color: #b45362; font-size: .7rem; text-overflow: ellipsis; white-space: nowrap; }
.day-status small { overflow: hidden; max-width: 100%; color: var(--text-soft); font-size: .67rem; text-overflow: ellipsis; white-space: nowrap; }
.day-cell.overridden .day-status strong { color: #2563eb; }
.day-cell.outside .day-status { opacity: .55; }
.calendar-loading { min-height: 620px; background: linear-gradient(90deg, #f8fafc 25%, #f1f5f9 37%, #f8fafc 63%); background-size: 400% 100%; animation: loading 1.4s ease infinite; }
.date-panel { position: sticky; top: 18px; padding: 19px; }
.panel-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.panel-heading h2 { margin: 4px 0 0; font-size: 1.05rem; line-height: 1.4; }
.eyebrow { color: #64748b; font-size: .62rem; font-weight: 800; letter-spacing: .12em; }
.date-details { display: grid; gap: 0; margin: 21px 0 0; }
.date-details > div { display: grid; gap: 5px; border-top: 1px solid #edf1f5; padding: 13px 0; }
.date-details dt { color: var(--text-soft); font-size: .73rem; }
.date-details dd { margin: 0; overflow-wrap: anywhere; color: var(--text); font-size: .85rem; font-weight: 650; line-height: 1.55; }
.panel-actions { display: flex; flex-wrap: wrap; gap: 8px; border-top: 1px solid #edf1f5; padding-top: 15px; }
.panel-actions :deep(.el-button) { margin: 0; }
.panel-actions :deep(.el-button:not(:only-child)) { flex: 1 1 0; padding-inline: 6px; }
.panel-note { margin: 13px 0 0; color: var(--text-soft); font-size: .72rem; line-height: 1.55; }
.selected-date { display: grid; gap: 4px; margin-top: 20px; border-radius: 10px; padding: 11px 12px; background: #f8fafc; }
.selected-date span { color: var(--text-soft); font-size: .7rem; }
.selected-date strong { font-size: .82rem; }
.override-form { margin-top: 17px; }
.override-form :deep(.el-form-item) { margin-bottom: 12px; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid #edf1f5; padding-top: 14px; }
.form-actions :deep(.el-button) { margin: 0; }
.page-error { margin: 0; border: 1px solid #fecaca; border-radius: 10px; padding: 10px 13px; background: #fef2f2; color: var(--danger); font-size: .82rem; }
@keyframes loading { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
@media (prefers-reduced-motion: reduce) { .calendar-loading { animation: none; } .day-cell { transition: none; } }
@media (max-width: 1040px) {
  .holidays-layout { grid-template-columns: minmax(0, 1fr) 280px; }
  .calendar-grid { min-width: 740px; }
  .day-cell { min-height: 100px; padding: 8px; }
}
@media (max-width: 900px) {
  .holidays-page { grid-template-columns: minmax(0,1fr); gap: 10px; }
  .calendar-grid { min-width: 0; grid-template-columns: repeat(7,minmax(0,1fr)); }
  .day-cell { align-items: center; gap: 1px; min-height: 54px; padding: 6px 0; }
  .day-status { background: #b45362; width: 6px; height: 6px; border-radius: 50%; }
  .day-cell.overridden .day-status { background: #2563eb; }
  .day-status > * { display: none; }
  .period-control strong { min-width: 0; font-size: .88rem; }
  .period-control { gap: 4px; }
  .period-control button { min-width: 40px; height: 42px; }
  .source-card { gap: 6px 10px; padding: 12px; }
  .panel-actions :deep(button), .form-actions :deep(button) { min-height: 44px; }
  .calendar-toolbar { gap: 8px; }

  .calendar-toolbar { flex-wrap: wrap; }
  .calendar-legend { order: 0; }
  .month-count { margin-left: auto; }
  .holidays-layout { grid-template-columns: minmax(0,1fr); }
  .date-panel { position: static; }
}
@media (max-width: 480px) {
  .source-card { grid-template-columns: auto minmax(0, 1fr); }
  .source-card :deep(.el-tag) { grid-column: 2; justify-self: start; }
  .calendar-toolbar { gap: 12px; padding: 11px; }
  .period-control { width: 100%; justify-content: space-between; }
  .period-control strong { flex: 1; }
  .calendar-legend { gap: 12px; font-size: .7rem; }
  .month-count { font-size: .7rem; }
}
</style>
