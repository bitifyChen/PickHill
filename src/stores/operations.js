import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  createClosure,
  createPlaceholder,
  deleteCatalogItem,
  deleteCalendarOverride,
  deleteClosure,
  deletePlaceholder,
  deleteBooking,
  listBookings,
  listCalendarOverrides,
  listCatalog,
  listOccupancies,
  saveBooking,
  saveCalendarOverride,
  saveCatalogItem,
} from '@/services/dataService'

export const useOperationsStore = defineStore('operations', () => {
  const venues = ref([])
  const addOns = ref([])
  const equipment = ref([])
  const bookings = ref([])
  const occupancies = ref([])
  const calendarOverrides = ref([])
  const loading = ref(false)
  const error = ref('')
  let pendingActions = 0
  let calendarRequest = 0

  async function run(action, isCurrent = () => true) {
    pendingActions += 1
    loading.value = true
    error.value = ''
    try {
      return await action()
    } catch (actionError) {
      if (isCurrent()) error.value = actionError.message || '資料處理失敗'
      throw actionError
    } finally {
      pendingActions -= 1
      loading.value = pendingActions > 0
    }
  }

  async function loadCatalogs() {
    return run(async () => {
      ;[venues.value, addOns.value, equipment.value] = await Promise.all([
        listCatalog('venues'),
        listCatalog('addOns'),
        listCatalog('equipment'),
      ])
    })
  }

  async function loadCalendar({ venueId, startDate, endDate }) {
    const request = ++calendarRequest
    const isCurrent = () => request === calendarRequest
    return run(async () => {
      const [calendarBookings, calendarOccupancies, overrides] = await Promise.all([
        listBookings({ venueId, startDate, endDate }),
        listOccupancies({ venueId, startDate, endDate }),
        listCalendarOverrides(),
      ])
      if (!isCurrent()) return false
      bookings.value = calendarBookings
      occupancies.value = calendarOccupancies
      calendarOverrides.value = overrides
      return true
    }, isCurrent)
  }

  async function loadAllBookings() {
    calendarRequest += 1
    return run(async () => {
      bookings.value = await listBookings()
    })
  }

  async function persistBooking(booking, actor, role) {
    return run(async () => {
      const saved = await saveBooking(booking, actor, role)
      const index = bookings.value.findIndex((item) => item.id === saved.id)
      if (index === -1) bookings.value.push(saved)
      else bookings.value[index] = saved
      return saved
    })
  }

  async function removeBooking(booking, role) {
    return run(async () => {
      await deleteBooking(booking, role)
      occupancies.value = occupancies.value.filter(entry => entry.bookingId !== booking.id)
      bookings.value = bookings.value.filter(item => item.id !== booking.id)
    })
  }

  async function persistCatalog(kind, item, actor) {
    return run(async () => {
      const saved = await saveCatalogItem(kind, item, actor)
      const collection = kind === 'venues' ? venues : kind === 'addOns' ? addOns : equipment
      const index = collection.value.findIndex((entry) => entry.id === saved.id)
      if (index === -1) collection.value.push(saved)
      else collection.value[index] = saved
      return saved
    })
  }

  async function removeCatalogItem(kind, item, role) {
    return run(async () => {
      await deleteCatalogItem(kind, item, role)
      const items = kind === 'equipment' ? equipment : addOns
      items.value = items.value.filter(entry => entry.id !== item.id)
    })
  }

  async function addClosure(payload, actor) {
    return run(async () => {
      const saved = await createClosure(payload, actor)
      occupancies.value.push(saved)
      return saved
    })
  }

  async function removeClosure(id) {
    return run(async () => {
      await deleteClosure(id)
      occupancies.value = occupancies.value.filter((entry) => entry.id !== id)
    })
  }

  async function addPlaceholder(payload, actor) {
    return run(async () => {
      const saved = await createPlaceholder(payload, actor)
      occupancies.value.push(saved)
      return saved
    })
  }

  async function removePlaceholder(id) {
    return run(async () => {
      await deletePlaceholder(id)
      occupancies.value = occupancies.value.filter((entry) => entry.id !== id)
    })
  }

  async function loadOverrides() {
    return run(async () => {
      calendarOverrides.value = await listCalendarOverrides()
    })
  }

  async function persistOverride(item, actor) {
    return run(async () => {
      const saved = await saveCalendarOverride(item, actor)
      const index = calendarOverrides.value.findIndex((entry) => entry.date === saved.date)
      if (index === -1) calendarOverrides.value.push(saved)
      else calendarOverrides.value[index] = saved
      return saved
    })
  }

  async function removeOverride(date) {
    return run(async () => {
      await deleteCalendarOverride(date)
      calendarOverrides.value = calendarOverrides.value.filter((entry) => entry.date !== date)
    })
  }

  return {
    venues,
    addOns,
    equipment,
    bookings,
    occupancies,
    calendarOverrides,
    loading,
    error,
    loadCatalogs,
    loadCalendar,
    loadAllBookings,
    persistBooking,
    removeBooking,
    persistCatalog,
    removeCatalogItem,
    addClosure,
    addPlaceholder,
    removeClosure,
    removePlaceholder,
    loadOverrides,
    persistOverride,
    removeOverride,
  }
})

