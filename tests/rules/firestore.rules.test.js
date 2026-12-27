import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'

const projectId = 'pickleball-rules-test'
const slotId = 'forest-court--2026-11-12--morning'
let testEnv

function booking(status = 'unconfirmed', createdBy = 'staff-1', updatedBy = createdBy) {
  const now = Timestamp.now()
  return {
    venueId: 'forest-court', venueName: '森丘主場', date: '2026-11-12', slotId: 'morning', status,
    customer: { name: '王小明', phone: '0912345678', email: '', lineName: '' }, attendeeCount: 4,
    addOns: [], equipment: [], venueStandardPrice: 5000, venueCalculatedPrice: 3750, discountRate: 0.75,
    isHoliday: false, holidayName: '', calendarSource: 'officialCalendar', pricingRuleVersion: '2026.1',
    calculatedSubtotal: 3750, manualTotal: null, finalTotal: 3750, overrideReason: '', pricingIncomplete: false,
    notes: '', statusHistory: [], paidAt: null, completedAt: null, voidedAt: null,
    createdBy, updatedBy, createdAt: now, updatedAt: now,
  }
}

const memberEmail = (uid) => `${uid}@example.com`
const googleContext = (uid, overrides = {}) => testEnv.authenticatedContext(uid, {
  email: memberEmail(uid), email_verified: true, firebase: { sign_in_provider: 'google.com', identities: {} }, ...overrides,
}).firestore()
const memberData = (uid, role, extra = {}) => ({
  role, active: true, owner: false, createdBy: uid, updatedBy: uid,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra,
})

async function seedProfiles() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, 'venues/forest-court'), { active: true })
    await setDoc(doc(db, 'adminMembers', memberEmail('admin-1')), { role: 'admin', active: true, owner: true })
    await setDoc(doc(db, 'adminMembers', memberEmail('staff-1')), { role: 'staff', active: true, owner: false })
    await setDoc(doc(db, 'adminMembers', memberEmail('disabled-1')), { role: 'staff', active: false, owner: false })
  })
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await seedProfiles()
})

afterAll(async () => testEnv.cleanup())

describe('身份與角色', () => {
  it('未登入與停用帳號不能讀取營運資料', async () => {
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'venues/forest-court')))
    await assertFails(getDoc(doc(googleContext('disabled-1'), 'venues/forest-court')))
    await assertFails(getDocs(collection(googleContext('new-user'), 'bookings')))
    await assertFails(getDocs(collection(googleContext('new-user'), 'occupancies')))
    await assertFails(getDocs(collection(googleContext('admin-1', { email_verified: false }), 'bookings')))
    const password = googleContext('admin-1', { firebase: { sign_in_provider: 'password', identities: {} } })
    await assertFails(getDocs(collection(password, 'bookings')))
    await assertFails(getDocs(collection(testEnv.unauthenticatedContext().firestore(), 'occupancies')))
    await assertFails(getDocs(collection(testEnv.unauthenticatedContext().firestore(), 'bookings')))
  })

  it('只有啟用中的後台成員可單筆讀取匯款資料，前端不得列舉、改寫或刪除', async () => {
    const path = 'staffSettings/bookingPayment'
    await testEnv.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), path), { accountNumber: '000' }))
    for (const uid of ['staff-1', 'admin-1']) {
      const db = googleContext(uid)
      await assertSucceeds(getDoc(doc(db, path)))
      await assertFails(getDocs(collection(db, 'staffSettings')))
      await assertFails(setDoc(doc(db, path), { accountNumber: '001' }))
      await assertFails(deleteDoc(doc(db, path)))
    }
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), path)))
    await assertFails(getDoc(doc(googleContext('disabled-1'), path)))
    await assertFails(getDoc(doc(googleContext('new-user'), path)))
  })

  it('使用者不能修改自己的角色', async () => {
    await assertFails(updateDoc(doc(googleContext('staff-1'), 'adminMembers', memberEmail('staff-1')), { role: 'admin' }))
    await assertFails(setDoc(doc(googleContext('new-user'), 'adminMembers', memberEmail('new-user')), memberData('new-user', 'admin')))
    await assertFails(updateDoc(doc(googleContext('admin-1'), 'adminMembers', memberEmail('admin-1')), { active: false, updatedAt: serverTimestamp(), updatedBy: 'admin-1' }))
  })

  it('擁有者可新增多位管理員及撤銷權限，其他成員無法讀取或管理名單', async () => {
    const owner = googleContext('admin-1', { email: 'ADMIN-1@EXAMPLE.COM' })
    const first = googleContext('new-user')
    const staff = googleContext('staff-1')
    const firstRef = doc(owner, 'adminMembers', memberEmail('new-user'))
    const secondRef = doc(owner, 'adminMembers', memberEmail('second-user'))
    await assertSucceeds(getDoc(doc(first, 'adminMembers', memberEmail('new-user'))))
    await assertFails(getDoc(doc(first, 'adminMembers', memberEmail('admin-1'))))
    await assertFails(getDocs(collection(staff, 'adminMembers')))
    await assertFails(setDoc(secondRef, memberData('admin-1', 'admin', { owner: true })))
    await assertSucceeds(setDoc(firstRef, memberData('admin-1', 'admin')))
    await assertSucceeds(setDoc(secondRef, memberData('admin-1', 'admin')))
    await assertSucceeds(getDocs(collection(first, 'bookings')))
    await assertFails(getDocs(collection(first, 'adminMembers')))
    await assertFails(setDoc(doc(first, 'adminMembers', memberEmail('third-user')), memberData('new-user', 'admin')))
    await assertFails(deleteDoc(firstRef))
    await assertSucceeds(updateDoc(firstRef, { active: false, updatedBy: 'admin-1', updatedAt: serverTimestamp() }))
    await assertFails(getDocs(collection(first, 'bookings')))
    await assertSucceeds(getDocs(collection(googleContext('second-user'), 'bookings')))
  })

  it('僅管理員可以刪除附加項目與器材，場地仍禁止刪除', async () => {
    const admin = googleContext('admin-1')
    const path = 'addOns/test'
    await setDoc(doc(admin, path), { name: '測試餐點', active: true, pricingMode: 'fixed', billingUnit: 'perPerson',
      unitPrice: 100, sortOrder: 1, createdAt: Timestamp.now(), updatedAt: Timestamp.now(), createdBy: 'admin-1', updatedBy: 'admin-1' })
    await assertFails(deleteDoc(doc(testEnv.unauthenticatedContext().firestore(), path)))
    await assertFails(deleteDoc(doc(googleContext('staff-1'), path)))
    await assertSucceeds(deleteDoc(doc(admin, path)))
    const equipment = 'equipment/test'
    await assertSucceeds(setDoc(doc(admin, equipment), { name: '測試器材', active: true, pricingMode: 'fixed',
      unitPrice: 50, chargeLabel: '支', sortOrder: 1, createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
      createdBy: 'admin-1', updatedBy: 'admin-1' }))
    await assertFails(deleteDoc(doc(testEnv.unauthenticatedContext().firestore(), equipment)))
    await assertFails(deleteDoc(doc(googleContext('staff-1'), equipment)))
    await assertSucceeds(deleteDoc(doc(admin, equipment)))
    await assertFails(deleteDoc(doc(admin, 'venues/test')))
  })

  it('staff 不能管理場地，admin 可以', async () => {
    const now = Timestamp.now()
    const payload = {
      name: '新場地', standardPrice: 5000, active: true, sortOrder: 2, notes: '',
      createdAt: now, updatedAt: now, createdBy: 'admin-1', updatedBy: 'admin-1',
    }
    await assertFails(setDoc(doc(googleContext('staff-1'), 'venues/new'), payload))
    await assertSucceeds(setDoc(doc(googleContext('admin-1'), 'venues/new'), payload))
  })
})

describe('訂單與 occupancy', () => {
  it('未付款、改期與作廢同步更新公開場次', async () => {
    const db = googleContext('admin-1')
    const guest = testEnv.unauthenticatedContext().firestore()
    const order = booking('unpaid', 'admin-1')
    const ref = doc(db, 'bookings/transfer')
    const lock = doc(db, 'occupancies', slotId)
    const marker = doc(db, 'publicCalendar', slotId)
    const entry = { kind: 'booking', bookingId: 'transfer', venueId: order.venueId, slotId: order.slotId,
      date: order.date, status: order.status, createdBy: order.createdBy, createdAt: order.createdAt }
    const create = writeBatch(db)
    create.set(ref, order)
    create.set(lock, entry)
    create.set(marker, { state: 'booked' })
    await testEnv.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'venues/forest-court'), { active: false }))
    const disabled = writeBatch(db)
    disabled.set(ref, order)
    disabled.set(lock, entry)
    disabled.set(marker, { state: 'booked' })
    await assertFails(disabled.commit())
    await testEnv.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'venues/forest-court'), { active: true }))
    await assertSucceeds(create.commit())
    const nextKey = slotId.replace('12--', '13--')
    const move = writeBatch(db)
    move.update(ref, { date: '2026-11-13' })
    move.delete(lock)
    move.delete(marker)
    move.set(doc(db, 'occupancies', nextKey), { ...entry, date: '2026-11-13' })
    move.set(doc(db, 'publicCalendar', nextKey), { state: 'booked' })
    await assertSucceeds(move.commit())
    if ((await getDoc(doc(guest, 'publicCalendar', slotId))).exists()) throw new Error('原場次未釋放')
    const cancel = writeBatch(db)
    cancel.update(ref, { status: 'void' })
    cancel.delete(doc(db, 'occupancies', nextKey))
    cancel.delete(doc(db, 'publicCalendar', nextKey))
    await assertSucceeds(cancel.commit())
    if ((await getDoc(doc(guest, 'publicCalendar', nextKey))).exists()) throw new Error('作廢未釋放')
  })

  it('只有對應的場次標記能公開，移除場次須同步清除標記', async () => {
    const db = googleContext('admin-1')
    const guest = testEnv.unauthenticatedContext().firestore()
    const marker = doc(db, 'publicCalendar', slotId)
    const slot = doc(db, 'occupancies', slotId)
    const visible = doc(guest, 'publicCalendar', slotId)
    await assertFails(setDoc(visible, { state: 'booked' }))
    await assertFails(setDoc(marker, { state: 'booked' }))
    for (const [kind, state] of [['closure', 'contact'], ['placeholder', 'booked']]) {
      const entry = { kind, venueId: 'forest-court', date: '2026-11-12', slotId: 'morning',
        reason: '內部備註', createdBy: 'admin-1', createdAt: Timestamp.now() }
      await assertFails(setDoc(slot, entry))
      const batch = writeBatch(db)
      batch.set(slot, entry)
      batch.set(marker, { state })
      if (kind === 'placeholder') {
        await assertFails(batch.commit())
        // 舊保留場次只能解除，不能再新增。
        await testEnv.withSecurityRulesDisabled(async (context) => {
          const seed = context.firestore()
          await setDoc(doc(seed, 'occupancies', slotId), entry)
          await setDoc(doc(seed, 'publicCalendar', slotId), { state })
        })
        const staff = googleContext('staff-1')
        const clearByStaff = writeBatch(staff)
        clearByStaff.delete(doc(staff, 'occupancies', slotId))
        clearByStaff.delete(doc(staff, 'publicCalendar', slotId))
        await assertFails(clearByStaff.commit())
      } else {
        await assertSucceeds(batch.commit())
      }
      await assertFails(updateDoc(marker, { reason: '內部備註' }))
      await assertFails(updateDoc(marker, { state: state === 'booked' ? 'contact' : 'booked' }))
      await assertFails(deleteDoc(marker))
      await assertFails(deleteDoc(slot))
      if ((await getDoc(visible)).data().state !== state) throw new Error('場次標記錯誤')
      const clear = writeBatch(db)
      clear.delete(slot)
      clear.delete(marker)
      await assertSucceeds(clear.commit())
    }
  })

  it('staff 不可跳過正常狀態流程，admin 可例外修正', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'bookings/order-1'), booking('confirmed'))
      await setDoc(doc(context.firestore(), 'occupancies/forest-court--2026-11-12--morning'), {
        kind: 'booking', bookingId: 'order-1', venueId: 'forest-court', date: '2026-11-12',
        slotId: 'morning', status: 'confirmed', createdBy: 'staff-1', createdAt: Timestamp.now(),
      })
    })
    function changeStatus(uid) {
      const db = googleContext(uid)
      const batch = writeBatch(db)
      batch.update(doc(db, 'bookings/order-1'), { status: 'unpaid', updatedBy: uid, updatedAt: Timestamp.now() })
      batch.update(doc(db, 'occupancies', slotId), { status: 'unpaid' })
      batch.set(doc(db, 'publicCalendar', slotId), { state: 'booked' })
      return batch.commit()
    }
    await assertFails(changeStatus('staff-1'))
    await assertSucceeds(changeStatus('admin-1'))
  })

  it('未確認仍須鎖定後台場次，轉入或退出未付款須同步公開標記', async () => {
    const db = googleContext('staff-1')
    const owner = googleContext('admin-1')
    const guest = testEnv.unauthenticatedContext().firestore()
    const order = booking('unconfirmed')
    await assertFails(setDoc(doc(db, 'bookings/order-2'), order))

    const entry = {
      kind: 'booking', bookingId: 'order-2', venueId: 'forest-court', date: '2026-11-12',
      slotId: 'morning', status: 'unconfirmed', createdBy: 'staff-1', createdAt: Timestamp.now(),
    }
    const create = (publish) => {
      const batch = writeBatch(db)
      batch.set(doc(db, 'bookings/order-2'), order)
      batch.set(doc(db, 'occupancies', slotId), entry)
      const marker = doc(db, 'publicCalendar', slotId)
      if (publish) batch.set(marker, { state: 'booked' })
      else batch.delete(marker)
      return batch.commit()
    }
    const published = async () => (await getDoc(doc(guest, 'publicCalendar', slotId))).data()
    await assertFails(create(true))
    await assertSucceeds(create(false))
    expect(await published()).toBeUndefined()
    await assertFails(setDoc(doc(db, 'publicCalendar', slotId), { state: 'contact' }))
    await assertFails(deleteDoc(doc(owner, 'bookings/order-2')))
    await assertFails(deleteDoc(doc(owner, 'occupancies', slotId)))
    await assertFails(updateDoc(doc(owner, 'bookings/order-2'), { venueCalculatedPrice: 3000, updatedBy: 'admin-1', updatedAt: Timestamp.now() }))
    await assertFails(updateDoc(doc(owner, 'occupancies', slotId), { status: 'confirmed' }))

    const promote = () => {
      const batch = writeBatch(db)
      batch.update(doc(db, 'bookings/order-2'), { status: 'unpaid' })
      batch.update(doc(db, 'occupancies', slotId), { status: 'unpaid' })
      return batch
    }
    await assertFails(promote().commit())
    await assertSucceeds(promote().set(doc(db, 'publicCalendar', slotId), { state: 'booked' }).commit())
    expect(await published()).toEqual({ state: 'booked' })
    await assertFails(deleteDoc(doc(owner, 'publicCalendar', slotId)))

    const revert = () => {
      const batch = writeBatch(owner)
      batch.update(doc(owner, 'bookings/order-2'), { status: 'unconfirmed', updatedBy: 'admin-1' })
      batch.update(doc(owner, 'occupancies', slotId), { status: 'unconfirmed' })
      return batch
    }
    await assertFails(revert().commit())
    await assertSucceeds(revert().delete(doc(owner, 'publicCalendar', slotId)).commit())
    expect(await published()).toBeUndefined()
    expect((await getDoc(doc(owner, 'occupancies', slotId))).data().status).toBe('unconfirmed')
  })

  it('只有管理員能一次刪除有效訂單、占用與公開標記', async () => {
    const admin = googleContext('admin-1')
    const order = booking('unpaid', 'admin-1')
    const batch = writeBatch(admin)
    batch.set(doc(admin, 'bookings/direct'), order)
    batch.set(doc(admin, 'publicCalendar', slotId), { state: 'booked' })
    batch.set(doc(admin, 'occupancies', slotId), {
      kind: 'booking', bookingId: 'direct', venueId: order.venueId, date: order.date,
      slotId: order.slotId, status: order.status, createdBy: order.createdBy, createdAt: order.createdAt,
    })
    await assertSucceeds(batch.commit())
    function remove(db, clearMarker = true) {
      const changes = writeBatch(db)
      changes.delete(doc(db, 'bookings/direct'))
      changes.delete(doc(db, 'occupancies', slotId))
      if (clearMarker) changes.delete(doc(db, 'publicCalendar', slotId))
      return changes.commit()
    }
    await assertFails(remove(googleContext('staff-1')))
    await assertFails(remove(admin, false))
    await assertSucceeds(remove(admin))
  })

  it('可編輯已作廢訂單並保留其他訂單占用，可登錄付款及保留原優惠', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'bookings/voided'), booking('void'))
      await setDoc(doc(db, 'bookings/current'), {
        ...booking('confirmed'), manualTotal: 3000, finalTotal: 3000, overrideReason: '活動優惠',
      })
      await setDoc(doc(db, 'occupancies', slotId), {
        kind: 'booking', bookingId: 'current', venueId: 'forest-court', date: '2026-11-12',
        slotId: 'morning', status: 'confirmed', createdBy: 'staff-1', createdAt: Timestamp.now(),
      })
    })
    const db = googleContext('staff-1')
    const edited = { updatedBy: 'staff-1', updatedAt: Timestamp.now() }
    await assertSucceeds(updateDoc(doc(db, 'bookings/voided'), { ...edited, notes: '補記作廢原因' }))
    await assertFails(deleteDoc(doc(db, 'bookings/voided')))
    await assertSucceeds(deleteDoc(doc(googleContext('admin-1'), 'bookings/voided')))
    if ((await getDoc(doc(db, 'occupancies', slotId))).data().bookingId !== 'current') throw new Error('誤刪其他訂單場次')

    const currentRef = doc(db, 'bookings/current')
    await assertFails(updateDoc(currentRef, { ...edited, paidAt: edited.updatedAt }))
    await assertFails(updateDoc(currentRef, { ...edited, manualTotal: 2000, finalTotal: 2000 }))
    const payment = {
      amount: 3000, date: '2026-11-12', time: '14:25', lastFive: '01234',
      confirmedBy: 'staff-1', confirmedAt: edited.updatedAt,
    }
    const confirmPayment = (details) => updateDoc(currentRef, {
      ...edited, payment: details, paidAt: details.confirmedAt,
    })
    for (const amount of [0, -1, 1.5, '100']) await assertFails(confirmPayment({ ...payment, amount }))
    await assertFails(confirmPayment({ ...payment, date: '2026-13-22' }))
    await assertFails(confirmPayment({ ...payment, confirmedBy: 'admin-1' }))
    await assertFails(confirmPayment({ ...payment, time: '24:00' }))
    await assertFails(confirmPayment({ ...payment, lastFive: '' }))
    await assertSucceeds(confirmPayment(payment))
    await assertFails(confirmPayment({ ...payment, amount: 3500 }))
    await assertFails(updateDoc(currentRef, { ...edited, attendeeCount: 55 }))
    await assertFails(updateDoc(currentRef, { ...edited, equipment: [{ name: '球拍', quantity: 1 }] }))
    await assertFails(updateDoc(doc(googleContext('admin-1'), 'bookings/current'), {
      updatedBy: 'admin-1', updatedAt: Timestamp.now(), manualTotal: 3800, finalTotal: 3800, overrideReason: '測試調價',
    }))
    const batch = writeBatch(db)
    batch.update(currentRef, { ...edited, status: 'completed' })
    batch.update(doc(db, 'occupancies', slotId), { status: 'completed' })
    batch.set(doc(db, 'publicCalendar', slotId), { state: 'booked' })
    await assertSucceeds(batch.commit())
    await assertFails(updateDoc(currentRef, { ...edited, payment: null, paidAt: null }))
  })

  it.each([
    { amount: 1, date: '', time: '' },
    { amount: 4000, date: '2026-11-12', time: '' },
    { amount: 3200, date: '', time: '13:12' },
    { amount: 3100, date: '2026-11-01', time: '14:25' },
    { amount: 3750 },
  ])('實收 $amount 元可獨立選填匯款日期和時間，收款後不得改寫', async (details) => {
    const now = Timestamp.now()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'bookings/receipt'), {
        ...booking('unpaid'), manualTotal: 3000, finalTotal: 3000, overrideReason: '活動優惠', paymentDeadline: '2026-11-05',
      })
      await setDoc(doc(db, 'occupancies', slotId), {
        kind: 'booking', bookingId: 'receipt', venueId: 'forest-court', date: '2026-11-12',
        slotId: 'morning', status: 'unpaid', createdBy: 'staff-1', createdAt: now,
      })
      await setDoc(doc(db, 'publicCalendar', slotId), { state: 'booked' })
    })
    const db = googleContext('staff-1')
    const ref = doc(db, 'bookings/receipt')
    const payment = { ...details, lastFive: '01234', confirmedBy: 'staff-1', confirmedAt: now }
    const batch = writeBatch(db)
    batch.update(ref, { payment, paidAt: now, status: 'confirmed', updatedAt: now, updatedBy: 'staff-1' })
    batch.update(doc(db, 'occupancies', slotId), { status: 'confirmed' })
    batch.set(doc(db, 'publicCalendar', slotId), { state: 'booked' })
    await assertSucceeds(batch.commit())
    await assertFails(updateDoc(ref, { 'payment.amount': details.amount + 1 }))
    await assertFails(updateDoc(ref, { paidAt: null, payment: null }))
  })

  it('舊付款紀錄未包含匯款時間時仍可編輯訂單備註', async () => {
    const now = Timestamp.now()
    const oldPayment = {
      amount: 100, date: '2026-11-12', bank: '示意銀行', lastFive: '01234',
      confirmedBy: 'staff-1', confirmedAt: now,
    }
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'bookings/legacy'), { ...booking('unpaid'), payment: oldPayment, paidAt: now })
      await setDoc(doc(db, 'occupancies', slotId), {
        kind: 'booking', bookingId: 'legacy', venueId: 'forest-court', date: '2026-11-12',
        slotId: 'morning', status: 'unpaid', createdBy: 'staff-1', createdAt: now,
      })
    })
    await assertSucceeds(updateDoc(doc(googleContext('staff-1'), 'bookings/legacy'), {
      notes: '保留原收款紀錄', updatedBy: 'staff-1', updatedAt: serverTimestamp(),
    }))
  })

  it('同一 occupancy 的兩筆交易只能有一筆取得場次', async () => {
    const db = googleContext('admin-1')
    const lockRef = doc(db, 'occupancies/forest-court--2026-11-12--morning')
    const acquire = (bookingId) => runTransaction(db, async (transaction) => {
      if ((await transaction.get(lockRef)).exists()) throw new Error('conflict')
      transaction.set(doc(db, 'publicCalendar', slotId), { state: 'contact' })
      transaction.set(lockRef, {
        kind: 'closure', venueId: 'forest-court', date: '2026-11-12', slotId: 'morning',
        reason: bookingId, createdBy: 'admin-1', createdAt: Timestamp.now(),
      })
    })
    const results = await Promise.allSettled([acquire('order-a'), acquire('order-b')])
    const succeeded = results.filter((result) => result.status === 'fulfilled')
    const failed = results.filter((result) => result.status === 'rejected')
    if (succeeded.length !== 1 || failed.length !== 1) throw new Error('場次鎖未阻擋並發寫入')
  })
})
