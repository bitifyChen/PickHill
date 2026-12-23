import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db, firebaseReady } from '@/lib/firebase'
import { canTransitionStatus, occupancyKey, USER_ROLES } from '@/domain/constants'
import { isBookingDate, paymentRecordErrors } from '@/domain/bookingPayments'
import { readDemoData, writeDemoData } from './demoData'
import { siteConfig } from '@/config/site'
import { publicSlotState } from '@/domain/publicCalendar'

function syncPublicSlot(transaction, entry, remove = false) {
  if (entry.venueId !== siteConfig.publicVenueId) return
  const key = occupancyKey(entry.venueId, entry.date, entry.slotId)
  const ref = doc(db, 'publicCalendar', key)
  const state = remove ? null : publicSlotState(entry)
  if (state) transaction.set(ref, { state })
  else transaction.delete(ref)
}

const nowIso = () => new Date().toISOString()
const firestoreNow = () => Timestamp.now()

function makeId(prefix) {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi?.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`
  }

  const bytes = new Uint8Array(16)
  if (typeof cryptoApi?.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  return `${prefix}-${uuid}`
}

function actorId(actor) {
  const id = actor?.uid || actor?.id
  if (!id) throw new Error('請重新登入後再操作。')
  return id
}

function serializeDoc(snapshot) {
  return { id: snapshot.id, ...snapshot.data() }
}

function sortByOrder(items) {
  return [...items].sort((left, right) => Number(left.sortOrder || 0) - Number(right.sortOrder || 0))
}

export async function listCatalog(kind) {
  if (!firebaseReady) return sortByOrder(readDemoData()[kind] || [])
  const snapshot = await getDocsFromServer(query(collection(db, kind), orderBy('sortOrder', 'asc')))
  return snapshot.docs.map(serializeDoc)
}

const removableCatalogs = ['addOns', 'equipment']

export async function saveCatalogItem(kind, item, actor) {
  const id = item.id || makeId(kind.slice(0, -1) || 'item')
  if (!firebaseReady) {
    const data = readDemoData()
    const index = data[kind].findIndex((entry) => entry.id === id)
    if (removableCatalogs.includes(kind) && item.id && index < 0) throw new Error('此項目已被刪除。')
    const timestamp = nowIso()
    const next = {
      ...item,
      id,
      createdAt: item.createdAt || timestamp,
      createdBy: item.createdBy || actorId(actor),
      updatedAt: timestamp,
      updatedBy: actorId(actor),
    }
    if (index === -1) data[kind].push(next)
    else data[kind][index] = next
    writeDemoData(data)
    return next
  }

  const timestamp = firestoreNow()
  const payload = {
    ...item,
    createdAt: item.createdAt || timestamp,
    createdBy: item.createdBy || actorId(actor),
    updatedAt: timestamp,
    updatedBy: actorId(actor),
  }
  delete payload.id
  const ref = doc(db, kind, id)
  if (removableCatalogs.includes(kind) && item.id) await updateDoc(ref, payload)
  else await setDoc(ref, payload, { merge: true })
  return { id, ...payload }
}

export async function deleteCatalogItem(kind, item, role) {
  if (!removableCatalogs.includes(kind)) throw new Error('此類項目不支援刪除。')
  if (role !== USER_ROLES.ADMIN || !item?.id) throw new Error('只有管理員可以刪除此項目。')
  function checkCurrent(current) {
    if (!current || current.updatedAt?.valueOf() !== item.updatedAt?.valueOf()) {
      throw new Error('此項目已變更或已刪除，請重新整理後再試。')
    }
  }
  if (!firebaseReady) {
    const data = readDemoData()
    checkCurrent(data[kind].find(entry => entry.id === item.id))
    data[kind] = data[kind].filter(entry => entry.id !== item.id)
    writeDemoData(data)
    return
  }
  const ref = doc(db, kind, item.id)
  await runTransaction(db, async transaction => {
    checkCurrent((await transaction.get(ref)).data())
    transaction.delete(ref)
  })
}

export async function listBookings(filters = {}) {
  if (!firebaseReady) {
    return readDemoData().bookings.filter((booking) => {
      if (filters.venueId && booking.venueId !== filters.venueId) return false
      if (filters.startDate && booking.date < filters.startDate) return false
      if (filters.endDate && booking.date > filters.endDate) return false
      return true
    })
  }

  const clauses = []
  if (filters.venueId) clauses.push(where('venueId', '==', filters.venueId))
  if (filters.startDate) clauses.push(where('date', '>=', filters.startDate))
  if (filters.endDate) clauses.push(where('date', '<=', filters.endDate))
  clauses.push(orderBy('date', 'asc'))
  const snapshot = await getDocsFromServer(query(collection(db, 'bookings'), ...clauses))
  return snapshot.docs.map(serializeDoc)
}

export async function listOccupancies(filters = {}) {
  if (!firebaseReady) {
    return readDemoData().occupancies.filter((entry) => {
      if (filters.venueId && entry.venueId !== filters.venueId) return false
      if (filters.startDate && entry.date < filters.startDate) return false
      if (filters.endDate && entry.date > filters.endDate) return false
      return true
    })
  }

  const clauses = []
  if (filters.venueId) clauses.push(where('venueId', '==', filters.venueId))
  if (filters.startDate) clauses.push(where('date', '>=', filters.startDate))
  if (filters.endDate) clauses.push(where('date', '<=', filters.endDate))
  clauses.push(orderBy('date', 'asc'))
  const snapshot = await getDocsFromServer(query(collection(db, 'occupancies'), ...clauses))
  return snapshot.docs.map(serializeDoc)
}

function bookingPayload(booking, current, actor, role, timestamp) {
  const originalStatus = current?.status || booking.status
  const autoConfirm = originalStatus === 'unpaid' && booking.status === 'unpaid' &&
    booking.paymentConfirmation && Number(booking.paymentConfirmation.amount) === booking.finalTotal
  const status = autoConfirm ? 'confirmed' : booking.status
  const changedStatus = originalStatus !== status
  if (booking.id && !current) throw new Error('找不到此訂單，請重新整理再試。')
  if (booking.updatedAt && (current?.updatedAt?.valueOf() !== booking.updatedAt.valueOf() ||
    (booking.originalStatus && booking.originalStatus !== originalStatus))) {
    throw new Error('此訂單已更新，請重新開啟並確認最新內容。')
  }
  if (changedStatus && !canTransitionStatus(originalStatus, status, role)) {
    throw new Error('目前角色不能執行這個狀態變更')
  }
  if (
    changedStatus &&
    role === USER_ROLES.ADMIN &&
    !canTransitionStatus(originalStatus, status, USER_ROLES.STAFF) &&
    !booking.statusChangeReason?.trim()
  ) {
    throw new Error('管理員例外修正狀態時必須填寫原因')
  }
  if (booking.pricingIncomplete && !['unconfirmed', 'void'].includes(status)) {
    throw new Error('請完成待報價項目後再變更訂單狀態。仍可保留為未確認或作廢。')
  }
  const manualTotal = booking.manualTotal ?? null
  const overrideReason = booking.overrideReason || ''
  if (role !== USER_ROLES.ADMIN && (manualTotal !== (current?.manualTotal ?? null) || overrideReason !== (current?.overrideReason || ''))) {
    throw new Error('只有管理員可以調整訂單總額。')
  }
  const paymentDeadline = booking.paymentDeadline ?? current?.paymentDeadline ?? ''
  if (paymentDeadline && !isBookingDate(paymentDeadline)) throw new Error('請填寫有效的付款期限。')

  let payment = current?.payment ?? null
  if (booking.paymentConfirmation) {
    if (!current || payment || status === 'void' || booking.pricingIncomplete) throw new Error('目前無法確認此筆款項。')
    const { amount, date, time } = booking.paymentConfirmation
    const lastFive = String(booking.paymentConfirmation.lastFive || '').trim()
    const [error] = Object.values(paymentRecordErrors({ amount, date, time, lastFive }, booking.finalTotal))
    if (error) throw new Error(error)
    payment = { amount: Number(amount), date, time, lastFive, confirmedBy: actorId(actor), confirmedAt: timestamp }
  }

  const statusHistory = [...(current?.statusHistory || [])]
  if (changedStatus) {
    statusHistory.push({
      from: originalStatus,
      to: status,
      reason: autoConfirm ? '已確認全額到帳' : booking.statusChangeReason || '',
      by: actorId(actor),
      at: timestamp,
    })
  }

  const payload = {
    ...booking,
    status,
    manualTotal,
    overrideReason,
    payment,
    paymentDeadline,
    paidAt: payment?.confirmedAt ?? current?.paidAt ?? null,
    completedAt: status === 'completed' ? current?.completedAt || timestamp : null,
    voidedAt: status === 'void' ? current?.voidedAt || timestamp : null,
    statusHistory,
    createdAt: current?.createdAt || timestamp,
    createdBy: current?.createdBy || actorId(actor),
    updatedAt: timestamp,
    updatedBy: actorId(actor),
  }
  delete payload.id
  delete payload.originalStatus
  delete payload.statusChangeReason
  delete payload.paymentConfirmation
  return payload
}

const holdsBooking = (entry, id) => entry?.kind === 'booking' && entry.bookingId === id

export async function saveBooking(booking, actor, role = USER_ROLES.STAFF) {
  const id = booking.id || makeId('booking')
  const timestamp = firebaseReady ? firestoreNow() : nowIso()
  const newKey = occupancyKey(booking.venueId, booking.date, booking.slotId)

  if (!firebaseReady) {
    const data = readDemoData()
    const existingIndex = data.bookings.findIndex((entry) => entry.id === id)
    const existing = existingIndex >= 0 ? data.bookings[existingIndex] : null
    const payload = bookingPayload(booking, existing, actor, role, timestamp)
    const oldKey = existing ? occupancyKey(existing.venueId, existing.date, existing.slotId) : null

    if (payload.status !== 'void') {
      const conflict = data.occupancies.find((entry) => entry.id === newKey && !holdsBooking(entry, id))
      if (conflict) throw new Error('這個場次已被預約或封鎖')
    }
    if (oldKey) data.occupancies = data.occupancies.filter((entry) => entry.id !== oldKey || !holdsBooking(entry, id))
    if (payload.status !== 'void') {
      data.occupancies.push({
        id: newKey,
        kind: 'booking',
        bookingId: id,
        venueId: payload.venueId,
        date: payload.date,
        slotId: payload.slotId,
        status: payload.status,
        createdAt: payload.createdAt,
        createdBy: payload.createdBy,
      })
    }
    const stored = { id, ...payload }
    if (existingIndex === -1) data.bookings.push(stored)
    else data.bookings[existingIndex] = stored
    writeDemoData(data)
    return stored
  }

  const bookingRef = doc(db, 'bookings', id)
  return runTransaction(db, async (transaction) => {
    const currentSnapshot = await transaction.get(bookingRef)
    const current = currentSnapshot.exists() ? currentSnapshot.data() : null
    const payload = bookingPayload(booking, current, actor, role, timestamp)
    const oldKey = current ? occupancyKey(current.venueId, current.date, current.slotId) : null
    const newOccupancyRef = doc(db, 'occupancies', newKey)

    if (payload.status !== 'void') {
      const occupancySnapshot = await transaction.get(newOccupancyRef)
      if (occupancySnapshot.exists() && !holdsBooking(occupancySnapshot.data(), id)) {
        throw new Error('這個場次已被預約或封鎖')
      }
    }

    const oldRef = oldKey && (oldKey !== newKey || payload.status === 'void') ? doc(db, 'occupancies', oldKey) : null
    const oldOccupancy = oldRef ? await transaction.get(oldRef) : null

    transaction.set(bookingRef, payload)
    if (holdsBooking(oldOccupancy?.data(), id)) {
      transaction.delete(oldRef)
      syncPublicSlot(transaction, oldOccupancy.data(), true)
    }
    if (payload.status !== 'void') {
      const occupancy = {
        kind: 'booking',
        bookingId: id,
        venueId: payload.venueId,
        date: payload.date,
        slotId: payload.slotId,
        status: payload.status,
        createdAt: payload.createdAt,
        createdBy: payload.createdBy,
      }
      transaction.set(newOccupancyRef, occupancy)
      syncPublicSlot(transaction, occupancy)
    }
    return { id, ...payload }
  })
}

export async function deleteBooking(booking, role) {
  if (role !== USER_ROLES.ADMIN || !booking?.id) throw new Error('只有管理員可以刪除訂單。')
  function checkCurrent(current) {
    if (!current || current.status !== booking.status || !booking.updatedAt ||
      current.updatedAt?.valueOf() !== booking.updatedAt.valueOf()) {
      throw new Error('訂單已變更或已刪除，請重新整理後再試。')
    }
    return current.status === 'void' ? null : occupancyKey(current.venueId, current.date, current.slotId)
  }
  function checkSlot(entry) {
    if (!holdsBooking(entry, booking.id)) throw new Error('場次與訂單不符，請重新整理後再試。')
  }
  if (!firebaseReady) {
    const data = readDemoData()
    const key = checkCurrent(data.bookings.find(item => item.id === booking.id))
    if (key) {
      checkSlot(data.occupancies.find(entry => entry.id === key))
      data.occupancies = data.occupancies.filter(entry => entry.id !== key)
    }
    data.bookings = data.bookings.filter(item => item.id !== booking.id)
    writeDemoData(data)
    return
  }
  const ref = doc(db, 'bookings', booking.id)
  await runTransaction(db, async transaction => {
    const current = (await transaction.get(ref)).data()
    const key = checkCurrent(current)
    if (key) {
      const slot = doc(db, 'occupancies', key)
      checkSlot((await transaction.get(slot)).data())
      transaction.delete(slot)
      syncPublicSlot(transaction, current, true)
    }
    transaction.delete(ref)
  })
}

export async function createClosure({ venueId, date, slotId, reason = '' }, actor) {
  const id = occupancyKey(venueId, date, slotId)
  const payload = {
    kind: 'closure',
    venueId,
    date,
    slotId,
    reason: reason.trim(),
    createdAt: firebaseReady ? firestoreNow() : nowIso(),
    createdBy: actorId(actor),
  }
  if (!firebaseReady) {
    const data = readDemoData()
    if (data.occupancies.some((entry) => entry.id === id)) throw new Error('這個場次已被預約或封鎖')
    data.occupancies.push({ id, ...payload })
    writeDemoData(data)
    return { id, ...payload }
  }
  const ref = doc(db, 'occupancies', id)
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists()) throw new Error('這個場次已被預約或封鎖')
    transaction.set(ref, payload)
    syncPublicSlot(transaction, payload)
  })
  return { id, ...payload }
}

export async function deleteClosure(id) {
  if (!firebaseReady) {
    const data = readDemoData()
    data.occupancies = data.occupancies.filter((entry) => entry.id !== id || entry.kind !== 'closure')
    writeDemoData(data)
    return
  }
  await runTransaction(db, async (transaction) => {
    const ref = doc(db, 'occupancies', id)
    const entry = (await transaction.get(ref)).data()
    if (entry?.kind === 'closure') {
      transaction.delete(ref)
      syncPublicSlot(transaction, entry, true)
    }
  })
}

export async function createPlaceholder({ venueId, date, slotId, reason = '' }, actor) {
  const id = occupancyKey(venueId, date, slotId)
  const payload = {
    kind: 'placeholder',
    venueId,
    date,
    slotId,
    reason: reason.trim(),
    createdAt: firebaseReady ? firestoreNow() : nowIso(),
    createdBy: actorId(actor),
  }
  if (!firebaseReady) {
    const data = readDemoData()
    if (data.occupancies.some((entry) => entry.id === id)) throw new Error('這個場次已被預約、封鎖或設為假訂單')
    data.occupancies.push({ id, ...payload })
    writeDemoData(data)
    return { id, ...payload }
  }
  const ref = doc(db, 'occupancies', id)
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists()) throw new Error('這個場次已被預約、封鎖或設為假訂單')
    transaction.set(ref, payload)
    syncPublicSlot(transaction, payload)
  })
  return { id, ...payload }
}

export async function deletePlaceholder(id) {
  if (!firebaseReady) {
    const data = readDemoData()
    data.occupancies = data.occupancies.filter((entry) => entry.id !== id || entry.kind !== 'placeholder')
    writeDemoData(data)
    return
  }
  await runTransaction(db, async (transaction) => {
    const ref = doc(db, 'occupancies', id)
    const entry = (await transaction.get(ref)).data()
    if (entry?.kind === 'placeholder') {
      transaction.delete(ref)
      syncPublicSlot(transaction, entry, true)
    }
  })
}

export async function listCalendarOverrides() {
  if (!firebaseReady) return readDemoData().calendarOverrides
  const snapshot = await getDocsFromServer(query(collection(db, 'calendarOverrides'), orderBy('date', 'asc')))
  return snapshot.docs.map(serializeDoc)
}

export async function saveCalendarOverride(item, actor) {
  const timestamp = firebaseReady ? firestoreNow() : nowIso()
  const payload = {
    date: item.date,
    isHoliday: Boolean(item.isHoliday),
    name: item.name || '',
    reason: item.reason || '',
    createdAt: item.createdAt || timestamp,
    createdBy: item.createdBy || actorId(actor),
    updatedAt: timestamp,
    updatedBy: actorId(actor),
  }
  if (!firebaseReady) {
    const data = readDemoData()
    const index = data.calendarOverrides.findIndex((entry) => entry.date === item.date)
    const stored = { id: item.date, ...payload }
    if (index === -1) data.calendarOverrides.push(stored)
    else data.calendarOverrides[index] = stored
    writeDemoData(data)
    return stored
  }
  await setDoc(doc(db, 'calendarOverrides', item.date), payload)
  return { id: item.date, ...payload }
}

export async function deleteCalendarOverride(date) {
  if (!firebaseReady) {
    const data = readDemoData()
    data.calendarOverrides = data.calendarOverrides.filter((entry) => entry.date !== date)
    writeDemoData(data)
    return
  }
  await deleteDoc(doc(db, 'calendarOverrides', date))
}

