import { beforeEach, describe, expect, it } from 'vitest'
import { deleteCatalogItem, deleteBooking, listBookings, listCatalog, listOccupancies, saveBooking, saveCatalogItem } from '@/services/dataService'
import { publicSlotState } from '@/domain/publicCalendar'
import { formatBookingCreatedAt, paymentState, transferMessage } from '@/domain/bookingPayments'
import { buildBookingPdf } from '@/services/bookingPdf'
import { Timestamp } from 'firebase/firestore'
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

describe('客服匯款說明', () => {
  const bank = { bankName: '測試銀行', branchName: '測試分行', bankCode: '007', accountNumber: '000-001', accountName: '測試戶' }
  const createdAt = '2026-12-25T16:05:00Z'

  const order = { ...baseBooking, createdAt, date: '2027-01-01' }
  it('台北時間的短期限到分鐘，人工期限以指定日結束為準', () => {
    expect(paymentState(order, new Date('2026-12-26T16:04:59Z')).kind).toBe('due')
    expect(paymentState(order, new Date('2026-12-26T16:05:00Z')).kind).toBe('overdue')
    const custom = { ...order, paymentDeadline: '2026-12-28' }
    const now = new Date('2026-12-28T15:59:59Z')
    expect(paymentState(custom, now).kind).toBe('due')
    expect(transferMessage(custom, bank, now)).toContain('2026/12/28 當日結束前')
    expect(paymentState(custom, new Date('2026-12-28T16:00:00Z')).kind).toBe('overdue')
  })

  it.each([
    ['paid', { payment: { amount: 3750 } }, '款項已確認'],
    ['free', { finalTotal: 0 }, '無須付款'],
    ['review', { paidAt: createdAt }, '核對中'],
    ['quote', { pricingIncomplete: true }, '報價進度'],
    ['overdue', { paymentDeadline: '2020-01-01' }, '原付款期限已過'],
  ])('%s 的訊息和 PDF 不提供匯款帳號', (kind, fields, message) => {
    const booking = { ...order, id: 'test', ...fields }
    const now = new Date(createdAt)
    expect(paymentState(booking, now).kind).toBe(kind)
    expect(transferMessage(booking, null, now)).toContain(message)
    expect(JSON.stringify(buildBookingPdf(booking, bank))).not.toContain(bank.accountNumber)
  })

  it('手動指定的付款期限在 PDF 和訊息中相同，作廢後沒有匯款資訊', () => {
    const booking = { ...order, id: 'test', paymentDeadline: '2099-01-31' }
    const pdf = JSON.stringify(buildBookingPdf(booking, bank))
    expect(pdf).toContain(bank.accountNumber)
    expect(pdf).toContain('2099-01-31')
    expect(transferMessage(booking, bank)).toContain('2099/01/31')
    const voided = { ...booking, status: 'void' }
    expect(() => transferMessage(voided, bank)).toThrow('作廢')
    expect(JSON.stringify(buildBookingPdf(voided, bank))).not.toContain(bank.accountNumber)
  })

  it('依台北日期計算，間隔六天用 24 小時版', () => {
    const text = transferMessage({ ...baseBooking, createdAt, date: '2027-01-01' }, bank, new Date(createdAt))
    expect(text).toContain('訂單成立後 24 小時內（2026/12/27 00:05） 完成匯款')
    expect(text).toContain('銀行名稱：測試銀行 測試分行\n銀行代碼：007\n匯款帳號：000-001\n帳戶名稱：測試戶')
  })

  it.each(['2027-01-02', '2027-01-15'])('活動日 %s 採成立日加七天', date => {
    const text = transferMessage({ ...baseBooking, createdAt: Timestamp.fromDate(new Date(createdAt)), date }, bank, new Date(createdAt))
    expect(text).toContain('訂單成立後 7 日內（2027/01/02） 完成匯款')
  })
})

it('訂單建立時間以台北時區顯示至分鐘，缺少時間時顯示破折號', () => {
  const created = '2026-12-31T16:05:49Z'
  expect(formatBookingCreatedAt(created)).toBe('2027-01-01 00:05')
  expect(formatBookingCreatedAt(Timestamp.fromDate(new Date(created)))).toBe('2027-01-01 00:05')
  expect(formatBookingCreatedAt(null)).toBe('—')
  expect(formatBookingCreatedAt('')).toBe('—')
})

describe('示範模式的場次鎖', () => {
  beforeEach(resetDemoData)

  it('停用場地後允許編輯舊單備註，禁止新訂、改期及重新啟用', async () => {
    const order = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    const [venue] = await listCatalog('venues')
    await saveCatalogItem('venues', { ...venue, active: false }, actor)
    await expect(saveBooking({ ...baseBooking, slotId: 'afternoon' }, actor)).rejects.toThrow('場地已停用')
    await expect(saveBooking({ ...order, slotId: 'afternoon' }, actor)).rejects.toThrow('場地已停用')
    const edited = await saveBooking({ ...order, notes: '仍保留' }, actor)
    const voided = await saveBooking({ ...edited, status: 'void' }, actor)
    await expect(saveBooking({ ...voided, status: 'unconfirmed', statusChangeReason: '重新啟用' }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('場地已停用')
  })

  it('刪除附加項目保留舊訂單快照，舊畫面不能將已刪除的項目存回', async () => {
    const item = (await listCatalog('addOns')).find(entry => entry.id === 'afternoon-tea')
    const order = await saveBooking({ ...baseBooking, addOns: [{ ...item, subtotal: 1520 }],
      calculatedSubtotal: 5270, finalTotal: 5270 }, actor, USER_ROLES.ADMIN)
    await expect(deleteCatalogItem('addOns', item, USER_ROLES.STAFF)).rejects.toThrow('管理員')
    await deleteCatalogItem('addOns', item, USER_ROLES.ADMIN)
    expect(await listCatalog('addOns')).not.toContainEqual(item)
    expect(await listBookings()).toEqual([order])
    await expect(saveCatalogItem('addOns', item, actor)).rejects.toThrow('已被刪除')
  })

  it('刪除器材不影響訂單，拒絕非管理員、舊版本與場地刪除', async () => {
    const [item] = await listCatalog('equipment')
    const order = await saveBooking({ ...baseBooking, equipment: [{ ...item, quantity: 2, subtotal: 100 }],
      calculatedSubtotal: 3850, finalTotal: 3850 }, actor, USER_ROLES.ADMIN)
    await expect(deleteCatalogItem('venues', item, USER_ROLES.ADMIN)).rejects.toThrow('不支援')
    await expect(deleteCatalogItem('equipment', item, USER_ROLES.STAFF)).rejects.toThrow('管理員')
    const updated = await saveCatalogItem('equipment', { ...item, active: false }, actor)
    await expect(deleteCatalogItem('equipment', item, USER_ROLES.ADMIN)).rejects.toThrow('已變更')
    await deleteCatalogItem('equipment', updated, USER_ROLES.ADMIN)
    expect((await listCatalog('equipment')).some(entry => entry.id === item.id)).toBe(false)
    expect(await listBookings()).toEqual([order])
    await expect(saveCatalogItem('equipment', updated, actor)).rejects.toThrow('已被刪除')
  })

  it('公開月曆自未付款起劃線，保留與封鎖沿用原標記', () => {
    for (const status of ['unpaid', 'confirmed', 'completed']) {
      expect(publicSlotState({ kind: 'booking', status })).toBe('booked')
    }
    expect(publicSlotState({ kind: 'booking', status: 'void' })).toBeNull()
    expect(publicSlotState({ kind: 'placeholder' })).toBe('booked')
    expect(publicSlotState({ kind: 'closure' })).toBe('contact')
  })

  it('未確認不公開，只有管理員能刪除已作廢的訂單且不影響新訂單', async () => {
    const first = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    expect(publicSlotState((await listOccupancies())[0])).toBeNull()
    await expect(deleteBooking(first, USER_ROLES.STAFF)).rejects.toThrow('管理員')
    const voided = await saveBooking({ ...first, status: 'void' }, actor, USER_ROLES.STAFF)
    await expect(deleteBooking(voided, USER_ROLES.STAFF)).rejects.toThrow('管理員')
    const replacement = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    await deleteBooking(voided, USER_ROLES.ADMIN)
    expect(await listBookings()).toEqual([replacement])
    expect(await listOccupancies()).toEqual([expect.objectContaining({ bookingId: replacement.id })])
  })

  it('管理員可直接刪除並重新預約同場次', async () => {
    const first = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    await deleteBooking(first, USER_ROLES.ADMIN)
    expect(await listBookings()).toEqual([])
    expect(await listOccupancies()).toEqual([])
    await expect(saveBooking(baseBooking, actor, USER_ROLES.ADMIN)).resolves.toMatchObject(baseBooking)
  })

  it('已恢復的訂單不能透過過期畫面刪除', async () => {
    const first = await saveBooking(baseBooking, actor, USER_ROLES.ADMIN)
    const voided = await saveBooking({ ...first, status: 'void' }, actor, USER_ROLES.ADMIN)
    await saveBooking({ ...voided, status: 'unconfirmed', statusChangeReason: '恢復訂單' }, actor, USER_ROLES.ADMIN)
    await expect(deleteBooking(voided, USER_ROLES.ADMIN)).rejects.toThrow('已變更')
  })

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
    await expect(saveBooking({ ...updated, originalStatus: 'void', status: 'unconfirmed' }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('這個場次已被預約或封鎖')
  })

  it('管理員不填理由也能還原，保留到帳與狀態紀錄，工作人員仍不可回退', async () => {
    const unpaid = await saveBooking({ ...baseBooking, status: 'unpaid' }, actor, USER_ROLES.ADMIN)
    const paid = await saveBooking({
      ...unpaid, paymentConfirmation: { amount: 3000, lastFive: '01234' },
    }, actor, USER_ROLES.ADMIN)
    const completed = await saveBooking({ ...paid, status: 'completed' }, actor, USER_ROLES.ADMIN)
    await expect(saveBooking({ ...completed, status: 'unpaid' }, actor, USER_ROLES.STAFF))
      .rejects.toThrow('目前角色不能執行這個狀態變更')
    const rolledBack = await saveBooking({ ...completed, status: 'unpaid' }, actor, USER_ROLES.ADMIN)
    expect(rolledBack).toMatchObject({ completedAt: null, payment: paid.payment, paidAt: paid.paidAt })
    expect(rolledBack.statusHistory.at(-1)).toMatchObject({ from: 'completed', to: 'unpaid', by: actor.uid, at: expect.anything() })
    expect(rolledBack.statusHistory.slice(0, -1)).toEqual(completed.statusHistory)
    const skipped = await saveBooking({ ...rolledBack, status: 'completed' }, actor, USER_ROLES.ADMIN)
    const voided = await saveBooking({ ...skipped, status: 'void' }, actor, USER_ROLES.ADMIN)
    expect(await listOccupancies()).toEqual([])
    const restored = await saveBooking({ ...voided, status: 'unconfirmed' }, actor, USER_ROLES.ADMIN)
    expect(restored).toMatchObject({ voidedAt: null, payment: paid.payment })
    const slots = await listOccupancies()
    expect(slots).toMatchObject([{ bookingId: unpaid.id, status: 'unconfirmed' }])
    expect(publicSlotState(slots[0])).toBeNull()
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
    await expect(saveBooking({ ...paid, finalTotal: 5000, manualTotal: 5000, overrideReason: '測試調整' }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('已有收款紀錄')
    const completed = await saveBooking({ ...paid, status: 'completed' }, actor, USER_ROLES.ADMIN)
    expect(completed.payment).toEqual(paid.payment)
    expect(completed.paidAt).toBe(paid.paidAt)
  })

  it('實收金額須為正整數，末五碼必填，選填的匯款日期與時間仍須有效', async () => {
    const booking = await saveBooking({ ...baseBooking, status: 'unpaid' }, actor, USER_ROLES.ADMIN)
    const payment = { amount: 3750, date: '2026-11-01', time: '14:25', lastFive: '01234' }
    const confirm = (fields) => saveBooking({
      ...booking, paymentConfirmation: { ...payment, ...fields },
    }, actor, USER_ROLES.ADMIN)

    for (const amount of ['', 0, -1, 0.5, '1e3', '非數字']) {
      await expect(confirm({ amount })).rejects.toThrow('實收金額請填寫大於零的整數')
    }
    await expect(confirm({ date: '2025-02-29' })).rejects.toThrow('請填寫有效的匯款日期')
    await expect(confirm({ time: '24:00' })).rejects.toThrow('請填寫有效的匯款時間')
    await expect(confirm({ lastFive: '1234' })).rejects.toThrow('請填寫匯款帳號末五碼')
    await expect(confirm({})).resolves.toMatchObject({ status: 'confirmed', payment })
  })

  it.each([
    ['1', '', ''],
    ['4000', '2025-11-01', ''],
    ['3500', '', '14:25'],
    ['5000', null, undefined],
  ])('實收 %s 元可確認到帳，保留訂單原價與匯款欄位', async (amount, date, time) => {
    const booking = await saveBooking({ ...baseBooking, status: 'unpaid' }, actor, USER_ROLES.STAFF)
    const paid = await saveBooking({
      ...booking, paymentConfirmation: { amount, date, time, lastFive: '01234' },
    }, actor, USER_ROLES.STAFF)
    expect(paid).toMatchObject({
      status: 'confirmed', finalTotal: 3750, calculatedSubtotal: 3750,
      payment: { amount: Number(amount), date: date ?? '', time: time ?? '', lastFive: '01234' },
    })
    expect(paid.paidAt).toBe(paid.payment.confirmedAt)
    expect(paid.statusHistory.at(-1).reason).toBe('已確認到帳')
    expect(paymentState(paid)).toMatchObject({ kind: 'paid', canPay: false })
    expect(await listOccupancies()).toMatchObject([{ bookingId: paid.id, status: 'confirmed' }])
    const received = '$' + Number(amount).toLocaleString('zh-TW')
    const text = transferMessage(paid)
    expect(text).toContain(received)
    expect(text).not.toContain('全額')
    const pdf = JSON.stringify(buildBookingPdf(paid))
    expect(pdf).toContain('已確認到帳')
    expect(pdf).toContain('$3,750')
    expect(pdf).toContain(received)
    expect(pdf).not.toContain('全額')
    await expect(saveBooking({ ...paid, paymentConfirmation: { amount: 10, lastFive: '01234' } }, actor, USER_ROLES.ADMIN))
      .rejects.toThrow('目前無法確認此筆款項')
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
