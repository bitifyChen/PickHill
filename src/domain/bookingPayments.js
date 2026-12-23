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

export function transferMessage({ createdAt, date }, { bankName, branchName, bankCode, accountNumber, accountName }) {
  const created = createdAt?.toDate?.() ?? new Date(createdAt)
  if (!createdAt || !Number.isFinite(created.getTime()) || !isBookingDate(date)) {
    throw new Error('請確認訂單成立日與活動日期。')
  }
  if (![bankName, branchName, bankCode, accountNumber, accountName].every(Boolean)) {
    throw new Error('匯款資訊尚未設定完整。')
  }
  const deadline = format(addDays(parseISO(taipeiDate.format(created)), 7), 'yyyy-MM-dd')
  const period = date < deadline ? '24 小時內' : `7 日內（${deadline.replaceAll('-', '/')}）`
  return `預訂成功｜歡迎蒞臨森丘

感謝您選擇森丘匹克球莊園！期待您在摩天輪下的悠然景致中，與親友共享專屬的運動時光，創造值得珍藏的美好回憶。

請於訂單成立後 ${period} 完成匯款，逾期將自動取消訂單。

｜匯款資訊｜

銀行名稱：${bankName} ${branchName}
銀行代碼：${bankCode}
匯款帳號：${accountNumber}
帳戶名稱：${accountName}

匯款後請提供帳號末五碼，以利核對款項。`
}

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
