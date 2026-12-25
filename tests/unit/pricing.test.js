import { describe, expect, it } from 'vitest'
import { calculateOrderPricing, calculateVenuePrice } from '@/domain/pricing'
import { getHolidayInfo } from '@/domain/holidays'

describe('場地價格', () => {
  it.each([
    ['morning', 3750, 0.75],
    ['afternoon', 3750, 0.75],
    ['evening', 5000, 1],
  ])('平日 %s 時段計價正確', (slotId, expected, rate) => {
    const price = calculateVenuePrice({ date: '2026-01-02', slotId, standardPrice: 5000 })
    expect(price.venueCalculatedPrice).toBe(expected)
    expect(price.discountRate).toBe(rate)
    expect(price.isHoliday).toBe(false)
    expect(price.calendarSource).toBe('officialCalendar')
  })

  it.each(['morning', 'afternoon', 'evening'])('假日 %s 時段皆為標準價', (slotId) => {
    const price = calculateVenuePrice({ date: '2026-01-01', slotId, standardPrice: 5000 })
    expect(price.venueCalculatedPrice).toBe(5000)
    expect(price.isHoliday).toBe(true)
  })

  it('官方資料缺少時以週末作為備援', () => {
    expect(getHolidayInfo('2032-01-03')).toMatchObject({ isHoliday: true, source: 'weekendFallback' })
  })

  it('管理員覆寫優先於官方與週末', () => {
    const overrides = [{ date: '2026-01-03', isHoliday: false, name: '補行上班' }]
    const price = calculateVenuePrice({ date: '2026-01-03', slotId: 'morning', standardPrice: 5000, overrides })
    expect(price).toMatchObject({ venueCalculatedPrice: 3750, isHoliday: false, calendarSource: 'adminOverride' })
  })
})

describe('訂單加總與價格快照', () => {
  it('每人報價乘上人數，舊版整筆議價不重算', () => {
    const item = { pricingMode: 'quote', billingUnit: 'perPerson', quotedAmount: 350 }
    const calculate = line => calculateOrderPricing({ venuePrice: 3750, attendeeCount: 4, selectedAddOns: [line] })
    expect(calculate(item)).toMatchObject({ finalTotal: 5150, addOns: [{ subtotal: 1400 }] })
    expect(calculate({ ...item, quoteUnit: 'perBooking' }).finalTotal).toBe(4100)
  })

  it('加總每筆、每人與器材數量', () => {
    const total = calculateOrderPricing({
      venuePrice: 3750,
      attendeeCount: 4,
      selectedAddOns: [
        { id: 'tea', pricingMode: 'fixed', billingUnit: 'perPerson', unitPrice: 380 },
        { id: 'parking', pricingMode: 'fixed', billingUnit: 'perBooking', unitPrice: 200 },
      ],
      equipment: [{ id: 'paddle', pricingMode: 'fixed', unitPrice: 50, quantity: 3 }],
    })
    expect(total.calculatedSubtotal).toBe(5620)
    expect(total.finalTotal).toBe(5620)
  })

  it.each(['', undefined, null])('未輸入的報價 %s 儲存為 null 並標示未完成', (quotedAmount) => {
    const total = calculateOrderPricing({
      venuePrice: 5000,
      attendeeCount: 6,
      selectedAddOns: [{ id: 'dinner', pricingMode: 'quote', billingUnit: 'perPerson', quotedAmount }],
      equipment: [{ id: 'rental', pricingMode: 'quote', quantity: 1, quotedAmount }],
    })
    expect(total.pricingIncomplete).toBe(true)
    expect(total.addOns[0]).toMatchObject({ quotedAmount: null, subtotal: 0 })
    expect(total.equipment[0]).toMatchObject({ quotedAmount: null, subtotal: 0 })
  })

  it('覆寫總額時要求調整原因', () => {
    expect(() => calculateOrderPricing({ venuePrice: 5000, attendeeCount: 4, manualTotal: 4800 }))
      .toThrow('覆寫總額時必須填寫調整原因')
    expect(calculateOrderPricing({ venuePrice: 5000, attendeeCount: 4, manualTotal: 4800, overrideReason: '活動優惠' }).finalTotal)
      .toBe(4800)
  })

  it('保存的價格快照不受場地新價格影響', () => {
    const snapshot = calculateVenuePrice({ date: '2026-01-02', slotId: 'morning', standardPrice: 5000 })
    calculateVenuePrice({ date: '2026-01-02', slotId: 'morning', standardPrice: 6000 })
    expect(snapshot).toMatchObject({ venueStandardPrice: 5000, venueCalculatedPrice: 3750 })
  })
})
