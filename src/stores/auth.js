import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { auth, firebaseReady } from '@/lib/firebase'
import { normalizeMemberEmail, readMember, watchMember } from '@/services/adminMembers'
import { USER_ROLES } from '@/domain/constants'

const DEMO_SESSION_KEY = 'pickleball-demo-session'
const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

function membershipError(member) {
  if (!member || !Object.values(USER_ROLES).includes(member.role)) return '此 Google 帳號尚未獲得後台權限。請聯絡 PickHill 管理員。'
  return member.active === true ? '' : '此帳號的後台權限已停用。'
}

const loginErrors = {
  'auth/popup-closed-by-user': '已關閉登入視窗。你可以再選一次 Google 帳號。',
  'auth/popup-blocked': '瀏覽器封鎖了登入視窗，請允許彈出視窗後重試。',
  'auth/unauthorized-domain': '這個網址尚未加入 Firebase 的登入授權網域。',
  'auth/operation-not-allowed': 'Firebase 尚未啟用 Google 登入。',
}

export const useAuthStore = defineStore('auth', () => {
  const user = shallowRef(null)
  const profile = ref(null)
  const initialized = ref(false)
  const loading = ref(false)
  const error = ref('')
  let initializePromise = null
  let currentSession = null
  let profileRequest = null
  let stopWatching = null

  const isAuthenticated = computed(() => Boolean(user.value && profile.value?.active))
  const isAdmin = computed(() => profile.value?.role === USER_ROLES.ADMIN)
  const canManageMembers = computed(() => isAdmin.value && profile.value?.owner === true)
  const isDemo = computed(() => !firebaseReady)

  function initialize() {
    if (initialized.value) return Promise.resolve()
    if (initializePromise) return initializePromise

    initializePromise = new Promise((resolve) => {
      if (!firebaseReady) {
        const saved = localStorage.getItem(DEMO_SESSION_KEY)
        if (saved) {
          const role = saved === USER_ROLES.STAFF ? USER_ROLES.STAFF : USER_ROLES.ADMIN
          user.value = { uid: `demo-${role}`, email: `${role}@demo.local` }
          profile.value = { id: user.value.uid, displayName: role === USER_ROLES.ADMIN ? '示範管理員' : '示範工作人員', role, active: true }
        }
        initialized.value = true
        resolve()
        return
      }

      onAuthStateChanged(auth, async (firebaseUser) => {
        await syncSession(firebaseUser)
        initialized.value = true
        resolve()
      })
    })
    return initializePromise
  }

  function revokeSession(firebaseUser, message) {
    if (currentSession !== firebaseUser) return
    error.value = message
    syncSession(null)
    if (auth.currentUser === firebaseUser) return signOut(auth).catch(() => {})
  }

  async function loadMember(firebaseUser) {
    const { claims, signInProvider } = await firebaseUser.getIdTokenResult()
    const email = normalizeMemberEmail(claims.email)
    if (signInProvider !== 'google.com' || claims.email_verified !== true || !email) {
      return revokeSession(firebaseUser, '請使用已驗證的 Google 帳號登入。')
    }
    const member = await readMember(email)
    if (currentSession !== firebaseUser) return
    const denial = membershipError(member)
    if (denial) return revokeSession(firebaseUser, denial)
    profile.value = { ...member, email, displayName: firebaseUser.displayName }
    user.value = firebaseUser
    stopWatching = watchMember(email, (updated) => {
      if (currentSession !== firebaseUser) return
      const denial = membershipError(updated)
      if (denial) revokeSession(firebaseUser, denial)
      else profile.value = { ...updated, email, displayName: firebaseUser.displayName }
    }, () => revokeSession(firebaseUser, '目前無法驗證後台權限，請重新登入。'))
  }

  function syncSession(firebaseUser) {
    if (currentSession === firebaseUser && profileRequest) return profileRequest
    currentSession = firebaseUser
    stopWatching?.()
    stopWatching = null
    user.value = null
    profile.value = null
    profileRequest = firebaseUser
      ? loadMember(firebaseUser).catch(() => revokeSession(firebaseUser, '目前無法驗證後台權限，請確認網路後重試。'))
      : Promise.resolve()
    return profileRequest
  }

  async function loginWithGoogle() {
    if (loading.value || !firebaseReady) return false
    loading.value = true
    error.value = ''
    try {
      auth.languageCode = 'zh-TW'
      const credential = await signInWithPopup(auth, googleProvider)
      await syncSession(auth.currentUser === credential.user ? credential.user : null)
      return isAuthenticated.value
    } catch (loginError) {
      error.value = loginErrors[loginError.code] || 'Google 登入失敗，請稍後重試。'
      return false
    } finally {
      loading.value = false
    }
  }

  function loginDemo(role = USER_ROLES.ADMIN) {
    if (firebaseReady) return
    const normalizedRole = role === USER_ROLES.STAFF ? USER_ROLES.STAFF : USER_ROLES.ADMIN
    localStorage.setItem(DEMO_SESSION_KEY, normalizedRole)
    user.value = { uid: `demo-${normalizedRole}`, email: `${normalizedRole}@demo.local` }
    profile.value = {
      id: user.value.uid,
      displayName: normalizedRole === USER_ROLES.ADMIN ? '示範管理員' : '示範工作人員',
      role: normalizedRole,
      active: true,
    }
  }

  async function logout() {
    if (firebaseReady) {
      await signOut(auth)
      await syncSession(null)
    } else {
      localStorage.removeItem(DEMO_SESSION_KEY)
      user.value = null
      profile.value = null
    }
  }

  return {
    user,
    profile,
    initialized,
    loading,
    error,
    isAuthenticated,
    isAdmin,
    canManageMembers,
    isDemo,
    initialize,
    loginWithGoogle,
    loginDemo,
    logout,
  }
})

