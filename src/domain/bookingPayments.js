const taipeiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' })

export function todayInTaipei() {
  return taipeiDate.format(new Date())
}

export function isPaymentOverdue(booking, today = todayInTaipei()) {
  return booking.status !== 'void' && Boolean(booking.paymentDeadline) &&
    booking.paymentDeadline < today && (booking.payment?.amount ?? 0) < booking.finalTotal
}

export function isBookingDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function paymentRecordError({ amount, date, bank, lastFive }) {
  if (amount === '' || amount == null || !Number.isSafeInteger(Number(amount)) || Number(amount) <= 0) return '請填寫大於零的實收金額。'
  if (!isBookingDate(date) || date > todayInTaipei()) return '請填寫有效的到帳日期。'
  if (Boolean(bank) !== Boolean(lastFive) || (lastFive && !/^\d{5}$/.test(lastFive))) return '記錄匯款時，請填寫匯出銀行與帳號末五碼。'
  return ''
}
