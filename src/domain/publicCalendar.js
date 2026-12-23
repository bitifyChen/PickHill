export function publicSlotState(entry) {
  if (entry?.kind === 'closure') return 'contact'
  if (entry?.kind === 'placeholder') return 'booked'
  if (entry?.kind === 'booking' && ['unconfirmed', 'unpaid', 'confirmed', 'completed'].includes(entry.status)) return 'booked'
  return null
}
