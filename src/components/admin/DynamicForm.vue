<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: Object, required: true },
  fields: { type: Array, default: () => [] },
  columns: { type: Number, default: 2 },
  disabled: Boolean,
  labelPosition: { type: String, default: 'top' },
})

const emit = defineEmits(['update:modelValue'])

const visibleFields = computed(() => props.fields.filter((field) => {
  if (typeof field.visible === 'function') return field.visible(props.modelValue)
  return field.visible !== false
}))

function update(name, value) {
  emit('update:modelValue', { ...props.modelValue, [name]: value })
}

function fieldSpan(field) {
  return { gridColumn: `span ${Math.min(Number(field.span || 1), props.columns)}` }
}
</script>

<template>
  <el-form class="dynamic-form" :model="modelValue" :label-position="labelPosition" hide-required-asterisk>
    <div class="dynamic-form-grid" :style="{ '--dynamic-form-columns': columns }">
      <el-form-item
        v-for="field in visibleFields"
        :key="field.name"
        :label="field.label"
        :prop="field.name"
        :required="Boolean(field.required)"
        :style="fieldSpan(field)"
      >
        <el-input
          v-if="field.type === 'text' || field.type === 'email' || field.type === 'tel' || field.type === 'password'"
          v-bind="field.props"
          :type="field.type === 'text' ? undefined : field.type"
          :model-value="modelValue[field.name]"
          :placeholder="field.placeholder"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        />
        <el-input-number
          v-else-if="field.type === 'number'"
          v-bind="field.props"
          :model-value="modelValue[field.name]"
          :placeholder="field.placeholder"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        />
        <el-select
          v-else-if="field.type === 'select'"
          v-bind="field.props"
          :model-value="modelValue[field.name]"
          :placeholder="field.placeholder || '請選擇'"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        >
          <el-option v-for="option in field.options || []" :key="option.value" v-bind="option" />
        </el-select>
        <el-date-picker
          v-else-if="field.type === 'date'"
          v-bind="field.props"
          type="date"
          value-format="YYYY-MM-DD"
          format="YYYY/MM/DD"
          :model-value="modelValue[field.name]"
          :placeholder="field.placeholder || '選擇日期'"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        />
        <el-input
          v-else-if="field.type === 'textarea'"
          v-bind="field.props"
          type="textarea"
          :rows="field.rows || 3"
          :model-value="modelValue[field.name]"
          :placeholder="field.placeholder"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        />
        <el-switch
          v-else-if="field.type === 'switch'"
          v-bind="field.props"
          :model-value="modelValue[field.name]"
          :disabled="disabled || field.disabled"
          @update:model-value="update(field.name, $event)"
        />
        <slot v-else-if="field.type === 'slot'" :name="field.slot || field.name" :field="field" :model="modelValue" />
        <small v-if="field.hint" class="field-hint">{{ field.hint }}</small>
      </el-form-item>
    </div>
  </el-form>
</template>

<style scoped>
.dynamic-form-grid { display: grid; grid-template-columns: repeat(var(--dynamic-form-columns), minmax(0, 1fr)); gap: 0 16px; }
.dynamic-form :deep(.el-form-item) { margin-bottom: 18px; }
.dynamic-form :deep(.el-form-item__label) { height: auto; margin-bottom: 7px; color: #334155; font-size: .82rem; font-weight: 750; line-height: 1.4; }
.dynamic-form :deep(.el-form-item__content) { display: grid; align-items: start; }
.dynamic-form :deep(.el-input-number), .dynamic-form :deep(.el-select), .dynamic-form :deep(.el-date-editor) { width: 100%; }
.field-hint { margin-top: 6px; color: #64748b; font-size: .74rem; line-height: 1.5; }
@media (max-width: 640px) {
  .dynamic-form-grid { grid-template-columns: 1fr; }
  .dynamic-form :deep(.el-form-item) { grid-column: 1 !important; }
}
</style>
