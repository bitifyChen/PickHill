import { beforeEach, describe, expect, it } from 'vitest'
import { listOccupancies, saveBooking } from '@/services/dataService'
import { resetDemoData } from '@/services/demoData'
import { USER_ROLES } from '@/domain/constants'

const actor = { uid: 'demo-admin' }
const baseBooking = {
  venueId: 'forest-court',
  venueName: '森丘主場',
  date: '2026-11-12',
  slotId: 'morning',
  status: 'unconfirmed',
  customer: { name: '王小明', phone: '0912345678', email: '', lineName: '' },
  attendeeCount: 4,
  addOns: [],
  equipment: [],
  venueStandardPrice: 5000,
  venueCalculatedPrice: 3750,
  discountRate: 0.75,
  isHoliday: false,
  holidayName: '',
  calendarSource: 'officialCalendar',
  pricingRuleVersion: '2026.1',
  calculatedSubtotal: 3750,
  manualTotal: null,
  finalTotal: 3750,
  overrideReason: '',
  pricingIncomplete: false,
  notes: '',
  statusHistory: [],
}

describe('示範模式的場次鎖', () => {
  beforeEach(resetDemoData)

  it('同一場次只有第一筆預約成功', async () => {
    await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    await expect(saveBooking({ ...baseBooking, customer: { ...baseBooking.customer, name: '李小華' } }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('這個場次已被預約或封鎖')
  })

  it('作廢後釋放場次，重新啟用仍會檢查衝突', async () => {
    const first = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    const voided = await saveBooking({ ...first, originalStatus: 'unconfirmed', status: 'void', statusChangeReason: '客戶取消' }, actor, USER_ROLES.ADMIN)
    const replacement = await saveBooking({ ...baseBooking, customer: { ...baseBooking.customer, name: '李小華' } }, actor, USER_ROLES.ADMIN)
    const updated = await saveBooking({ ...voided, notes: '補記取消原因' }, actor, USER_ROLES.ADMIN)
    expect(await listOccupancies()).toEqual([expect.objectContaining({ bookingId: replacement.id })])
    await expect(saveBooking({ ...updated, originalStatus: 'void', status: 'unconfirmed', statusChangeReason: '客戶恢復行程' }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('這個場次已被預約或封鎖')
  })

  it('成立訂單與確認到帳分開，完成後保留實收紀錄', async () => {
    const confirmed = await saveBooking({ ...baseBooking, status: 'confirmed' }, actor, USER_ROLES.ADMIN)
    expect(confirmed.paidAt).toBeNull()
    expect(confirmed.payment).toBeNull()
    const paid = await saveBooking({
      ...confirmed,
      paymentConfirmation: { date: '2026-11-01', time: '14:25', amount: 3750, lastFive: '01234' },
    }, actor, USER_ROLES.ADMIN)
    expect(paid.payment).toMatchObject({ amount: 3750, time: '14:25', lastFive: '01234', confirmedBy: actor.uid })
    const completed = await saveBooking({ ...paid, status: 'completed' }, actor, USER_ROLES.ADMIN)
    expect(completed.payment).toEqual(paid.payment)
    expect(completed.paidAt).toBe(paid.paidAt)
  })

  it('未付款訂單須核對全額、匯款日期時間及末五碼後才會成立', async () => {
    const booking = await saveBooking({ ...baseBooking, status: 'unpaid' }, actor, USER_ROLES.ADMIN)
    const payment = { amount: 3750, date: '2026-11-01', time: '14:25', lastFive: '01234' }
    const confirm = (fields) => saveBooking({
      ...booking, paymentConfirmation: { ...payment, ...fields },
    }, actor, USER_ROLES.ADMIN)

    await expect(confirm({ amount: 100 })).rejects.toThrow('實收金額須等於訂單總額')
    await expect(confirm({ amount: 4000 })).rejects.toThrow('實收金額須等於訂單總額')
    await expect(confirm({ time: '' })).rejects.toThrow('請填寫有效的匯款時間')
    await expect(confirm({ lastFive: '1234' })).rejects.toThrow('請填寫匯款帳號末五碼')
    await expect(confirm({})).resolves.toMatchObject({ status: 'confirmed', payment })
  })

  it('待報價的訂單可以保留未確認或作廢並釋放場次', async () => {
    const booking = await saveBooking({ ...baseBooking, pricingIncomplete: true }, actor, USER_ROLES.ADMIN)
    await expect(saveBooking({ ...booking, status: 'unpaid' }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('請完成待報價項目')
    await expect(saveBooking({ ...booking, status: 'void' }, actor, USER_ROLES.ADMIN))
      .resolves.toMatchObject({ status: 'void', pricingIncomplete: true })
    expect(await listOccupancies()).toEqual([])
  })
})
