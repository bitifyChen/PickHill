<script setup>
import { useRoute, useRouter } from 'vue-router'
import { PhArrowLeft as ArrowLeft, PhArrowRight as ArrowRight, PhCheckCircle as CheckCircle } from '@phosphor-icons/vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faGoogle } from '@fortawesome/free-brands-svg-icons'
import { useAuthStore } from '@/stores/auth'
import { siteConfig } from '@/config/site'
import { USER_ROLES } from '@/domain/constants'
import { firebaseReady } from '@/lib/firebase'

const localLogin = !firebaseReady
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
async function submit() {
  if (!await auth.loginWithGoogle()) return
  const redirect = route.query.redirect
  await router.replace(typeof redirect === 'string' && redirect.startsWith('/admin/') ? redirect : '/admin/calendar')
}

async function demo(role) {
  auth.loginDemo(role)
  await router.replace('/admin/calendar')
}
</script>

<template>
  <main class="login-page">
    <div class="login-pattern" aria-hidden="true"></div>
    <RouterLink class="back-home" to="/"><ArrowLeft :size="18" /> 返回前台</RouterLink>

    <section class="login-card">
      <div class="login-brand">
        <div class="brand-glow" aria-hidden="true"></div>
        <div>
          <span class="brand-mark" aria-hidden="true">PH</span>
          <p>{{ siteConfig.name }} {{ siteConfig.englishName }}</p>
          <h1>場務管理系統</h1>
          <span>預約、訂單與場地設定集中在同一個工作區。</span>
        </div>
        <ul>
          <li><CheckCircle :size="17" weight="fill" /> 每日三個時段清楚顯示</li>
          <li><CheckCircle :size="17" weight="fill" /> 訂單狀態與場次鎖同步</li>
          <li><CheckCircle :size="17" weight="fill" /> 管理員與工作人員分權操作</li>
        </ul>
        <small>{{ siteConfig.englishName }}</small>
      </div>

      <div class="login-form-panel">
        <div class="mobile-brand"><span class="brand-mark" aria-hidden="true">PH</span><strong>{{ siteConfig.name }} {{ siteConfig.englishName }}</strong></div>
        <header><p>歡迎回來</p><h2>登入管理工作台</h2><span>請使用已獲授權的 Google 帳號。</span></header>

        <div v-if="!localLogin" class="google-login">
          <button class="login-submit" type="button" :disabled="auth.loading" @click="submit"><FontAwesomeIcon :icon="faGoogle" aria-hidden="true" />{{ auth.loading ? '驗證帳號中' : '使用 Google 登入' }}<ArrowRight :size="18" /></button>
          <p v-if="auth.error" class="error-text" role="alert">{{ auth.error }}</p>
        </div>

        <div v-else class="demo-login">
          <div class="demo-notice"><strong>本機示範模式</strong><p>尚未設定 Firebase。示範資料只保存在這個瀏覽器。</p></div>
          <button class="login-submit" type="button" @click="demo(USER_ROLES.ADMIN)">以管理員進入<ArrowRight :size="18" /></button>
          <button class="demo-secondary" type="button" @click="demo(USER_ROLES.STAFF)">以工作人員進入</button>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login-page { color-scheme: light; position: relative; display: grid; min-height: 100dvh; place-items: center; overflow: hidden; padding: 72px 24px; background: linear-gradient(135deg, #dbe4f0, #eff6ff 48%, #e0e7ff); color: #1e293b; }
.login-pattern { position: absolute; inset: 0; background-image: radial-gradient(#94a3b8 1px, transparent 1px); background-size: 32px 32px; opacity: .42; }
.login-page::before, .login-page::after { position: absolute; width: 520px; height: 520px; border-radius: 50%; filter: blur(90px); content: ''; opacity: .28; pointer-events: none; }
.login-page::before { top: -220px; left: -180px; background: #60a5fa; }
.login-page::after { right: -190px; bottom: -260px; background: #818cf8; }
.back-home { position: fixed; top: 24px; left: 28px; z-index: 2; display: inline-flex; align-items: center; gap: 8px; color: #475569; font-size: .84rem; font-weight: 700; }
.login-card { position: relative; z-index: 1; display: grid; width: min(100%, 960px); min-height: 610px; grid-template-columns: 400px 1fr; overflow: hidden; border: 1px solid rgb(255 255 255 / .75); border-radius: 22px; background: rgb(255 255 255 / .94); box-shadow: 0 34px 80px -20px rgb(15 23 42 / .28); backdrop-filter: blur(14px); }
.login-brand { position: relative; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; padding: 50px 46px; background: #0f172a; color: #fff; }
.brand-glow { position: absolute; inset: 0; background: radial-gradient(circle at 20% 18%, rgb(37 99 235 / .62), transparent 35%), radial-gradient(circle at 85% 80%, rgb(99 102 241 / .38), transparent 38%); }
.login-brand > *:not(.brand-glow) { position: relative; z-index: 1; }
.brand-mark { display: grid; width: 46px; height: 46px; place-items: center; border-radius: 13px; background: #2563eb; box-shadow: 0 12px 30px rgb(37 99 235 / .35); color: #fff; font-size: .8rem; font-weight: 850; letter-spacing: .05em; }
.login-brand p { margin: 34px 0 3px; color: #93c5fd; font-size: .71rem; font-weight: 800; letter-spacing: .16em; }
.login-brand h1 { margin: 0; font-size: 2.05rem; line-height: 1.2; }
.login-brand > div > span:last-child { display: block; margin-top: 17px; color: #94a3b8; font-size: .88rem; line-height: 1.75; }
.login-brand ul { display: grid; gap: 13px; margin: 0; padding: 0; color: #cbd5e1; font-size: .8rem; list-style: none; }
.login-brand li { display: flex; align-items: center; gap: 9px; }
.login-brand li svg { color: #60a5fa; }
.login-brand small { color: #64748b; font-size: .62rem; font-weight: 800; letter-spacing: .22em; }
.login-form-panel { display: flex; flex-direction: column; justify-content: center; padding: 56px 68px; background: #fff; }
.login-form-panel header { margin-bottom: 34px; }
.login-form-panel header p { margin: 0 0 2px; color: #2563eb; font-size: .74rem; font-weight: 800; letter-spacing: .11em; }
.login-form-panel h2 { margin: 0; color: #1e293b; font-size: 2rem; line-height: 1.25; }
.login-form-panel header span { display: block; margin-top: 8px; color: #64748b; font-size: .87rem; }
.google-login, .demo-login { display: grid; gap: 14px; }
.google-login .error-text { margin: 0; }
.login-submit, .demo-secondary { display: flex; width: 100%; min-height: 50px; align-items: center; justify-content: center; gap: 10px; border: 1px solid transparent; border-radius: 11px; padding: 11px 18px; font-weight: 750; }
.login-submit { margin-top: 5px; background: #0f172a; box-shadow: 0 12px 26px rgb(15 23 42 / .2); color: #fff; }
.login-submit svg:last-child { margin-left: auto; }
.login-submit:hover { background: #1e293b; transform: translateY(-1px); }
.demo-secondary { border-color: #dbe3ed; background: #fff; color: #475569; }
.demo-secondary:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
.demo-notice { border: 1px solid #bfdbfe; border-radius: 12px; padding: 15px 16px; background: #eff6ff; }
.demo-notice strong { color: #1d4ed8; font-size: .86rem; }
.demo-notice p { margin: 4px 0 0; color: #64748b; font-size: .78rem; line-height: 1.6; }
.mobile-brand { display: none; }
@media (max-width: 760px) {
  .login-page { align-items: start; padding: 82px 18px 30px; }
  .login-card { display: block; min-height: 0; }
  .login-brand { display: none; }
  .login-form-panel { min-height: 560px; padding: 38px 30px; }
  .mobile-brand { display: flex; align-items: center; gap: 12px; margin-bottom: 46px; }
  .mobile-brand .brand-mark { width: 38px; height: 38px; border-radius: 11px; }
  .mobile-brand strong { font-size: .85rem; letter-spacing: .08em; }
  .back-home { top: 22px; left: 20px; }
}
@media (max-width: 420px) {
  .login-page { padding-inline: 12px; }
  .login-card { border-radius: 18px; }
  .login-form-panel { min-height: 540px; padding: 32px 24px; }
  .login-form-panel h2 { font-size: 1.7rem; }
}
</style>
