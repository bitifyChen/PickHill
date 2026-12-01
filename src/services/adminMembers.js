import { collection, doc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'

const members = () => collection(db, 'adminMembers')

export function normalizeMemberEmail(value) {
  return String(value || '').trim().toLowerCase()
}

export async function readMember(email) {
  const snapshot = await getDocFromServer(doc(members(), email))
  return snapshot.data() ?? null
}

export function watchMember(email, onChange, onError) {
  return onSnapshot(doc(members(), email), { includeMetadataChanges: true }, (snapshot) => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onChange(snapshot.data() ?? null)
  }, onError)
}

export async function listAdminMembers() {
  const snapshot = await getDocsFromServer(members())
  return snapshot.docs.map((entry) => ({ email: entry.id, ...entry.data() }))
    .sort((left, right) => Number(right.owner) - Number(left.owner) || left.email.localeCompare(right.email))
}

export async function addAdminMember(email, role, uid) {
  const normalized = normalizeMemberEmail(email)
  if (normalized.length > 254 || !/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(normalized)) {
    throw new Error('請輸入有效的 Google 帳號信箱。')
  }
  const ref = doc(members(), normalized)
  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists()) throw new Error('這個信箱已在名單中。')
    transaction.set(ref, { role, active: true, owner: false, createdAt: serverTimestamp(), createdBy: uid, updatedAt: serverTimestamp(), updatedBy: uid })
  })
}

export async function setAdminMemberActive(email, active, uid) {
  await updateDoc(doc(members(), email), { active, updatedAt: serverTimestamp(), updatedBy: uid })
}
