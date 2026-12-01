<script setup>
import { computed } from 'vue'
import { getBookingStatus, getBookingStatusCssVars } from '@/domain/constants'

const props = defineProps({ status: { type: String, required: true } })
const config = computed(() => getBookingStatus(props.status))
const statusStyle = computed(() => ({
  ...getBookingStatusCssVars(props.status),
  '--el-tag-bg-color': config.value.background,
  '--el-tag-border-color': config.value.border,
  '--el-tag-text-color': config.value.color,
}))
</script>

<template>
  <el-tag class="status-badge" effect="light" round :style="statusStyle">{{ config.label }}</el-tag>
</template>

<style scoped>
.status-badge { min-height: 27px; padding-inline: 10px; font-size: .75rem; font-weight: 750; white-space: nowrap; }
</style>

