const STORAGE_KEY = 'pickleball-demo-data-v1'

const seed = {
  venues: [
    {
      id: 'forest-court',
      name: '森丘主場',
      standardPrice: 5000,
      active: true,
      sortOrder: 1,
      notes: '私人包場使用',
    },
  ],
  addOns: [
    { id: 'lunch', name: '午餐', pricingMode: 'quote', billingUnit: 'perPerson', unitPrice: 0, active: true, sortOrder: 1 },
    { id: 'afternoon-tea', name: '下午茶', pricingMode: 'fixed', billingUnit: 'perPerson', unitPrice: 380, active: true, sortOrder: 2 },
    { id: 'dinner', name: '晚餐', pricingMode: 'quote', billingUnit: 'perPerson', unitPrice: 0, active: true, sortOrder: 3 },
    { id: 'free-flow', name: '飲料暢飲', pricingMode: 'fixed', billingUnit: 'perPerson', unitPrice: 250, active: true, sortOrder: 4 },
  ],
  equipment: [
    { id: 'paddle', name: '球拍', pricingMode: 'fixed', unitPrice: 50, chargeLabel: '支 / 次', active: true, sortOrder: 1 },
    { id: 'ball', name: '球', pricingMode: 'fixed', unitPrice: 80, chargeLabel: '顆 / 買斷', active: true, sortOrder: 2 },
  ],
  bookings: [],
  occupancies: [],
  calendarOverrides: [],
}

export function readDemoData() {
  if (import.meta.env.MODE === 'production') throw new Error('正式站僅支援 Firebase。')
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return saved ? { ...structuredClone(seed), ...saved } : structuredClone(seed)
  } catch {
    return structuredClone(seed)
  }
}

export function writeDemoData(data) {
  if (import.meta.env.MODE === 'production') throw new Error('正式站僅支援 Firebase。')
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function resetDemoData() {
  localStorage.removeItem(STORAGE_KEY)
}

