import { doc, getDocFromServer } from 'firebase/firestore'
import { db, firebaseReady } from '@/lib/firebase'

export async function getBookingPayment() {
  if (!firebaseReady) {
    return {
      accountName: '示範戶', bankName: '示範銀行', branchName: '示範分行',
      bankCode: '000', accountNumber: '000-00-000000',
    }
  }

  const snapshot = await getDocFromServer(doc(db, 'staffSettings', 'bookingPayment'))
  const data = snapshot.data()
  const fields = ['accountName', 'bankName', 'branchName', 'bankCode', 'accountNumber']
  if (!fields.every(key => typeof data?.[key] === 'string' && data[key].trim())) {
    throw new Error('匯款資訊尚未設定完整。')
  }
  return data
}
