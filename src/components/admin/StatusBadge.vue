<script setup>
import { computed } from 'vue'
import { getBookingStatus } from '@/domain/constants'

const props = defineProps({
  status: { type: String, default: '' },
  color: { type: String, default: '' },
})
const booking = computed(() => props.status ? getBookingStatus(props.status) : null)
const statusStyle = computed(() => {
  const color = booking.value?.color || props.color
  return color ? { '--el-tag-bg-color': color, '--el-tag-border-color': color } : undefined
})
</script>

<template>
  <el-tag class="status-badge" effect="dark" round size="small" :style="statusStyle">
    <slot>{{ booking?.label }}</slot>
  </el-tag>
</template>

<style scoped>
.status-badge { flex-shrink: 0; font-weight: 600; }
</style>
