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

export function paymentRecordErrors({ amount, date, time, lastFive }, finalTotal) {
  const errors = {}
  const received = Number(amount)
  if (!Number.isSafeInteger(received) || received <= 0) errors.amount = '請填寫大於零的實收金額。'
  else if (received !== finalTotal) errors.amount = '實收金額須等於訂單總額，才能確認全額到帳。'
  if (!isBookingDate(date) || date > todayInTaipei()) errors.date = '請填寫有效的匯款日期。'
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = '請填寫有效的匯款時間。'
  if (!/^\d{5}$/.test(lastFive)) errors.lastFive = '請填寫匯款帳號末五碼。'
  return errors
}
