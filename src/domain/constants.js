export const USER_ROLES = Object.freeze({
  ADMIN: 'admin',
  STAFF: 'staff',
})

export const SLOTS = Object.freeze([
  { id: 'morning', label: '早場', time: '09:00-12:00', weekdayRate: 0.75 },
  { id: 'afternoon', label: '午場', time: '14:00-17:00', weekdayRate: 0.75 },
  { id: 'evening', label: '晚場', time: '18:00-21:00', weekdayRate: 1 },
])

export const BOOKING_STATUSES = Object.freeze({
  unconfirmed: {
    label: '未確認',
    tone: 'unconfirmed',
    color: '#b45309',
    background: '#fffbeb',
    border: '#fcd34d',
    accent: '#f59e0b',
  },
  unpaid: {
    label: '未付款',
    tone: 'unpaid',
    color: '#c2410c',
    background: '#fff7ed',
    border: '#fdba74',
    accent: '#f97316',
  },
  confirmed: {
    label: '已成立',
    tone: 'confirmed',
    color: '#1d4ed8',
    background: '#eff6ff',
    border: '#93c5fd',
    accent: '#3b82f6',
  },
  completed: {
    label: '已完成',
    tone: 'completed',
    color: '#047857',
    background: '#ecfdf5',
    border: '#6ee7b7',
    accent: '#10b981',
  },
  void: {
    label: '作廢',
    tone: 'void',
    color: '#64748b',
    background: '#f1f5f9',
    border: '#cbd5e1',
    accent: '#94a3b8',
  },
})

export function getBookingStatus(status) {
  return BOOKING_STATUSES[status] || BOOKING_STATUSES.void
}

export function getBookingStatusCssVars(status) {
  const config = getBookingStatus(status)
  return {
    '--booking-status-color': config.color,
    '--booking-status-bg': config.background,
    '--booking-status-border': config.border,
    '--booking-status-accent': config.accent,
  }
}

// 作廢可發生在不同階段，獨立於正常的訂單進度。
export const BOOKING_FLOW = Object.freeze(['unconfirmed', 'unpaid', 'confirmed', 'completed'])

export function nextBookingStatus(status) {
  const index = BOOKING_FLOW.indexOf(status)
  return index < 0 ? undefined : BOOKING_FLOW[index + 1]
}

export function isBookingRollback(from, to) {
  const target = BOOKING_FLOW.indexOf(to)
  return target >= 0 && (from === 'void' || target < BOOKING_FLOW.indexOf(from))
}

export const PRICING_RULE_VERSION = '2026.1'

export function getSlot(slotId) {
  return SLOTS.find((slot) => slot.id === slotId) || SLOTS[0]
}

export function occupancyKey(venueId, date, slotId) {
  return `${venueId}--${date}--${slotId}`
}

export function initialBookingStatus(pricingIncomplete = false) {
  return pricingIncomplete ? 'unconfirmed' : 'unpaid'
}

export function getAllowedStatuses(currentStatus, role) {
  if (!currentStatus) return [initialBookingStatus()]
  if (role === USER_ROLES.ADMIN) return [...BOOKING_FLOW, 'void']
  const next = nextBookingStatus(currentStatus)
  return next ? [next, 'void'] : []
}

export function canTransitionStatus(currentStatus, nextStatus, role) {
  if (currentStatus === nextStatus) return true
  return getAllowedStatuses(currentStatus, role).includes(nextStatus)
}

