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

// 只保留訂單計價所需的附加項目與器材明細。
export function getSelectedItems({ addOns, equipment }, { selectedAddOnIds, equipmentQty, quoteAmounts = {} }) {
  return {
    selectedAddOns: addOns
      .filter(item => selectedAddOnIds.includes(item.id))
      .map(item => ({
        id: item.id,
        name: item.name,
        pricingMode: item.pricingMode,
        billingUnit: item.billingUnit,
        unitPrice: Number(item.unitPrice || 0),
        ...(item.pricingMode === 'quote' ? { quoteUnit: item.quoteUnit || item.billingUnit } : {}),
        quotedAmount: item.pricingMode === 'quote' ? quoteAmounts[item.id] ?? null : null,
      })),
    equipment: equipment
      .filter(item => Number(equipmentQty[item.id]) > 0)
      .map(item => ({
        id: item.id,
        name: item.name,
        pricingMode: item.pricingMode,
        unitPrice: Number(item.unitPrice || 0),
        chargeLabel: item.chargeLabel,
        quantity: Number(equipmentQty[item.id]),
        ...(item.pricingMode === 'quote' ? { quotedAmount: item.quotedAmount ?? null } : {}),
      })),
  }
}

function normalizeQuote(value) {
  return value === '' || value == null ? null : Number(value)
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
    if (item.pricingMode === 'quote') {
      const quotedAmount = normalizeQuote(item.quotedAmount)
      if (quotedAmount === null) pricingIncomplete = true
      const quoteUnit = item.quoteUnit ?? item.billingUnit
      const quantity = quoteUnit === 'perPerson' ? people : 1
      return { ...item, unitPrice, quotedAmount, quoteUnit, subtotal: (quotedAmount ?? 0) * quantity }
    }
    const subtotal = item.billingUnit === 'perPerson' ? unitPrice * people : unitPrice
    return { ...item, unitPrice, subtotal }
  })

  const normalizedEquipment = equipment
    .filter((item) => Number(item.quantity || 0) > 0)
    .map((item) => {
      const quantity = Number(item.quantity || 0)
      const unitPrice = Number(item.unitPrice || 0)
      if (item.pricingMode === 'quote') {
        const quotedAmount = normalizeQuote(item.quotedAmount)
        if (quotedAmount === null) pricingIncomplete = true
        return { ...item, quantity, unitPrice, quotedAmount, subtotal: quotedAmount ?? 0 }
      }
      return { ...item, quantity, unitPrice, subtotal: unitPrice * quantity }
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

