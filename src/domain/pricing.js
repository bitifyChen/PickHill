import { getHolidayInfo } from './holidays'
import { getSlot, PRICING_RULE_VERSION } from './constants'

export function calculateVenuePrice({ date, slotId, standardPrice, overrides = [] }) {
  const slot = getSlot(slotId)
  const holiday = getHolidayInfo(date, overrides)
  const discountRate = holiday.isHoliday ? 1 : slot.weekdayRate
  const venueCalculatedPrice = Math.round(Number(standardPrice || 0) * discountRate)

  return {
    venueStandardPrice: Number(standardPrice || 0),
    venueCalculatedPrice,
    discountRate,
    isHoliday: holiday.isHoliday,
    holidayName: holiday.name,
    calendarSource: holiday.source,
    pricingRuleVersion: PRICING_RULE_VERSION,
  }
}

export function getBookedVenuePrice(booking, { venueId, date, slotId }) {
  if (!booking || booking.venueId !== venueId || booking.date !== date || booking.slotId !== slotId) return null

  const { venueStandardPrice, venueCalculatedPrice, discountRate, isHoliday, holidayName, calendarSource, pricingRuleVersion } = booking
  return { venueStandardPrice, venueCalculatedPrice, discountRate, isHoliday, holidayName, calendarSource, pricingRuleVersion }
}

export function calculateOrderPricing({
  venuePrice,
  attendeeCount,
  selectedAddOns = [],
  equipment = [],
  manualTotal = null,
  overrideReason = '',
}) {
  const people = Math.max(1, Number(attendeeCount || 1))
  let pricingIncomplete = false

  const addOns = selectedAddOns.map((item) => {
    const unitPrice = Number(item.unitPrice || 0)
    let subtotal = 0
    if (item.pricingMode === 'quote') {
      if (item.quotedAmount === '' || item.quotedAmount === null || item.quotedAmount === undefined) {
        pricingIncomplete = true
      } else {
        subtotal = Number(item.quotedAmount)
      }
    } else {
      subtotal = item.billingUnit === 'perPerson' ? unitPrice * people : unitPrice
    }
    return { ...item, unitPrice, subtotal }
  })

  const normalizedEquipment = equipment
    .filter((item) => Number(item.quantity || 0) > 0)
    .map((item) => {
      const quantity = Number(item.quantity || 0)
      const unitPrice = Number(item.unitPrice || 0)
      if (item.pricingMode === 'quote' && !item.quotedAmount) pricingIncomplete = true
      const subtotal = item.pricingMode === 'quote' ? Number(item.quotedAmount || 0) : unitPrice * quantity
      return { ...item, quantity, unitPrice, subtotal }
    })

  const calculatedSubtotal = Number(venuePrice || 0) +
    addOns.reduce((sum, item) => sum + item.subtotal, 0) +
    normalizedEquipment.reduce((sum, item) => sum + item.subtotal, 0)

  const hasManualTotal = manualTotal !== '' && manualTotal !== null && manualTotal !== undefined
  if (hasManualTotal && (!Number.isSafeInteger(Number(manualTotal)) || Number(manualTotal) < 0)) {
    throw new Error('覆寫總額必須為零或正整數')
  }
  if (hasManualTotal && !String(overrideReason || '').trim()) {
    throw new Error('覆寫總額時必須填寫調整原因')
  }

  return {
    addOns,
    equipment: normalizedEquipment,
    calculatedSubtotal,
    manualTotal: hasManualTotal ? Number(manualTotal) : null,
    finalTotal: hasManualTotal ? Number(manualTotal) : calculatedSubtotal,
    overrideReason: hasManualTotal ? String(overrideReason).trim() : '',
    pricingIncomplete,
  }
}

export function getOrderAdjustment({ calculatedSubtotal, finalTotal }) {
  if (!Number.isFinite(calculatedSubtotal) || !Number.isFinite(finalTotal)) return 0
  return finalTotal - calculatedSubtotal
}

export function formatTwd(value) {
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

