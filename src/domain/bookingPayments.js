import { getSlot } from './constants'
import { formatTwd } from './pricing'
import { addDays, format, parseISO } from 'date-fns'

const taipeiDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' })

const taipeiTime = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})

export function formatBookingCreatedAt(value) {
  if (value == null) return '—'
  const created = value.toDate?.() ?? new Date(value)
  if (!Number.isFinite(created.getTime())) return '—'
  return `${taipeiDate.format(created)} ${taipeiTime.format(created)}`
}

export function todayInTaipei(now = new Date()) {
  return taipeiDate.format(now)
}

// 空白期限依成立時間推算，人工指定的日期則保留至該日結束。
export function paymentDue(booking) {
  const created = booking.createdAt?.toDate?.() ?? new Date(booking.createdAt)
  if (isBookingDate(booking.paymentDeadline)) {
    return { day: booking.paymentDeadline, manual: true, label: booking.paymentDeadline }
  }
  if (!booking.createdAt || !Number.isFinite(created.getTime()) || !isBookingDate(booking.date)) return null
  const day = format(addDays(parseISO(taipeiDate.format(created)), 7), 'yyyy-MM-dd')
  if (booking.date >= day) return { day, label: day }
  const instant = new Date(created.getTime() + 86400000)
  return { day: taipeiDate.format(instant), instant, label: formatBookingCreatedAt(instant) }
}

export function quotePending(item) {
  return item.pricingMode === 'quote' && (item.quotedAmount === '' || item.quotedAmount == null)
}

export function paymentState(booking, now = new Date()) {
  const due = paymentDue(booking)
  const pendingPricing = booking.pricingIncomplete ||
    [...(booking.addOns || []), ...(booking.equipment || [])].some(quotePending)
  let kind = 'due'
  if (booking.status === 'void') kind = 'void'
  else if (booking.payment) kind = Number.isSafeInteger(booking.payment.amount) && booking.payment.amount > 0 ? 'paid' : 'review'
  else if (booking.paidAt) kind = 'review'
  else if (pendingPricing) kind = 'quote'
  else if (booking.finalTotal === 0) kind = 'free'
  else if (!due || !Number.isSafeInteger(booking.finalTotal) || booking.finalTotal < 0) kind = 'review'
  else if (due.instant ? now >= due.instant : taipeiDate.format(now) > due.day) kind = 'overdue'
  const label = { void: '已作廢', paid: '已到帳', review: '待核對', quote: '待報價', free: '免付款', overdue: '已逾期', due: '待收款' }[kind]
  return { kind, label, due, pendingPricing, canPay: kind === 'due' }
}

export function transferMessage(booking, bank, now = new Date()) {
  const { due, kind } = paymentState(booking, now)
  if (kind === 'void') throw new Error('作廢訂單無法複製付款說明。')
  const reference = '森丘｜' + booking.date + ' ' + getSlot(booking.slotId).label
  if (kind === 'paid') return reference + ' 款項已確認\n\n已收到您的匯款 ' + formatTwd(booking.payment.amount) + '，謝謝您！'
  if (kind === 'quote') return reference + ' 報價進度\n\n尚有項目待確認，我們會在報價完成後提供完整明細。'
  if (kind === 'free') return reference + ' 預約說明\n\n本次訂單無須付款，謝謝您！'
  if (kind === 'overdue') return reference + ' 預約確認\n\n原付款期限已過，請先與我們確認場次。若已匯款，請提供匯款日期、時間及帳號末五碼，方便我們核對。'
  if (kind === 'review') return reference + ' 款項核對中\n\n我們正在核對付款紀錄，確認後會再與您聯繫。'
  const { bankName, branchName, bankCode, accountNumber, accountName } = bank || {}
  if (![bankName, branchName, bankCode, accountNumber, accountName].every(Boolean)) {
    throw new Error('匯款資訊尚未設定完整。')
  }
  const date = due.label.replaceAll('-', '/')
  const period = due.manual ? date + ' 當日結束前' : due.instant
    ? '訂單成立後 24 小時內（' + date + '）' : '訂單成立後 7 日內（' + date + '）'
  return `預訂成功｜歡迎蒞臨森丘

感謝您選擇森丘匹克球莊園！期待您在摩天輪下的悠然景致中，與親友共享專屬的運動時光，創造值得珍藏的美好回憶。

請於${period} 完成匯款，逾期請先聯繫我們確認場次。

｜匯款資訊｜

銀行名稱：${bankName} ${branchName}
銀行代碼：${bankCode}
匯款帳號：${accountNumber}
帳戶名稱：${accountName}

匯款後請提供匯款日期、時間及帳號末五碼，以利核對款項。`
}

export function isBookingDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function paymentRecordErrors({ amount, date, time, lastFive }) {
  const errors = {}
  const received = Number(amount)
  if (!/^\d+$/.test(String(amount)) || !Number.isSafeInteger(received) || received <= 0) {
    errors.amount = '實收金額請填寫大於零的整數。'
  }
  if (date != null && date !== '' && (!isBookingDate(date) || date > todayInTaipei())) {
    errors.date = '請填寫有效的匯款日期。'
  }
  if (time != null && time !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = '請填寫有效的匯款時間。'
  if (!/^\d{5}$/.test(lastFive)) errors.lastFive = '請填寫匯款帳號末五碼。'
  return errors
}
