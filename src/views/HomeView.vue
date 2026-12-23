<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PhMapPin as MapPin, PhPhone as Phone } from '@phosphor-icons/vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faInstagram, faLine } from '@fortawesome/free-brands-svg-icons'
import { Fade } from '@animate-ui/vue/primitives/effects/fade'
import { Slide } from '@animate-ui/vue/primitives/effects/slide'
import { motion, useScroll, useTransform } from 'motion-v'
import { useShouldReduceMotion } from '@animate-ui/vue/utils/motion'
import { siteConfig } from '@/config/site'
import { mobileLayoutQuery, useMediaQuery } from '@/composables/useMediaQuery'
import { formatTwd } from '@/domain/pricing'
import PublicAvailabilityCalendar from '@/components/PublicAvailabilityCalendar.vue'
import PublicCourtStory from '@/components/PublicCourtStory.vue'
import PublicContactModal from '@/components/PublicContactModal.vue'
import PublicVenueMap from '@/components/PublicVenueMap.vue'

const menuOpen = ref(false)
const contactOpen = ref(false)
const heroElement = ref(null)
const navSolid = ref(false)
const peakPricing = ref(false)
const activeServiceIndex = ref(0)
const equipmentRef = ref(null)
const footerRef = ref(null)
let navObserver

const assetUrl = (name) => `${import.meta.env.BASE_URL}images/${name}`
const addOns = [
  {
    name: '下午茶',
    description: '打完球後，留一點時間坐下來聊聊天。下午茶可依參加人數安排，適合球友聚會、親友同遊或活動中場休息。預約時告訴我們大約的人數與希望的時段，我們會再和你確認供應內容、準備方式及費用；若有飲食需求，也可以先提出來一起討論。也歡迎告訴我們預計休息的時間，方便一併安排送達與享用時段。實際項目與安排以雙方確認為準。',
    image: 'service-afternoon-tea',
    alt: '球友在場邊享用下午茶並聊天',
  },
  {
    name: '餐車',
    description: '想讓活動多一點餐飲選擇，可以洽詢餐車安排。請先提供活動日期、預計人數、希望供餐的時段與餐點方向，我們會依現場需求確認餐車是否合適、可提供的內容及相關費用。餐點品項、到場時間與場地配置都會在預約前逐項討論，確認後再安排，讓用餐時間能配合當天的活動流程。若已有大致的流程或集合時間，也可以一併告訴我們，方便評估餐車進場與停放位置。',
    image: 'service-food-truck',
    alt: '球場旁寬闊的戶外草地空間',
  },
  {
    name: '飲料暢飲',
    description: '球場活動期間可加訂飲料，適合希望大家能隨時補充飲品的團體。預約時請告訴我們參加人數與活動時段，我們會一起確認飲料品項、準備數量與供應方式。若團體有偏好的飲品，也歡迎先提出討論；若尚未決定，也可以先提供預算或需求方向，再一起確認合適的安排。實際供應內容及費用會依需求確認，並在預約成立前與你確認清楚。',
    image: 'service-drinks',
    alt: '場邊休息空間與皮克球器材',
  },
]
const activeService = computed(() => addOns[activeServiceIndex.value])
const isMobile = useMediaQuery(mobileLayoutQuery)
const reduceMotion = useShouldReduceMotion()
const { scrollYProgress: footerProgress } = useScroll({ target: footerRef, offset: ['start end', 'end end'] })
const footerLayers = [
  { image: 'footer-far', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -90) },
  { image: 'footer-middle', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -45) },
  { image: 'footer-front', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -12) },
]
const { scrollYProgress: equipmentScrollProgress } = useScroll({ target: equipmentRef, offset: ['start end', 'end start'] })
const equipmentParallaxY = useTransform(equipmentScrollProgress, (progress) =>
  reduceMotion.value ? '0%' : `${(progress - 0.5) * 46}%`,
)

function openContact() {
  menuOpen.value = false
  contactOpen.value = true
}

function jumpPastCourtStory(targetId) {
  const target = document.getElementById(targetId)
  const story = document.getElementById('court')
  if (!target || !story) return false
  const storyBottom = story.getBoundingClientRect().bottom + window.scrollY
  const targetTop = target.getBoundingClientRect().top + window.scrollY
  if (targetTop <= storyBottom) return false

  const rootStyle = document.documentElement.style
  const previousBehavior = rootStyle.getPropertyValue('scroll-behavior')
  const previousPriority = rootStyle.getPropertyPriority('scroll-behavior')
  rootStyle.setProperty('scroll-behavior', 'auto', 'important')
  const scrollMargin = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0
  window.scrollTo({ top: targetTop - scrollMargin, behavior: 'auto' })
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (previousBehavior) rootStyle.setProperty('scroll-behavior', previousBehavior, previousPriority)
    else rootStyle.removeProperty('scroll-behavior')
  }))
  return true
}

function handleHashLink(event) {
  const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null
  if (!link) return
  const targetId = decodeURIComponent(link.hash.slice(1))
  if (!jumpPastCourtStory(targetId)) return

  event.preventDefault()
  history.pushState(null, '', link.hash)
  menuOpen.value = false
}

function handleHashChange() {
  jumpPastCourtStory(decodeURIComponent(location.hash.slice(1)))
}

function updateActiveServiceFromScroll() {
  const section = document.getElementById('experience')
  if (!section) return
  const sectionTop = section.getBoundingClientRect().top + window.scrollY
  const travel = section.offsetHeight - window.innerHeight
  if (travel <= 0) return
  const progress = Math.min(1, Math.max(0, (window.scrollY - sectionTop) / travel))
  activeServiceIndex.value = Math.min(addOns.length - 1, Math.floor(progress * addOns.length))
}

function selectService(index) {
  activeServiceIndex.value = index
  if (isMobile.value) return
  const section = document.getElementById('experience')
  if (!section) return
  const top = section.getBoundingClientRect().top + window.scrollY
  const travel = section.offsetHeight - window.innerHeight
  if (travel > 0) {
    window.scrollTo({ top: top + travel * ((index + 0.15) / addOns.length), behavior: 'instant' })
  }
}

function navigateServices(event, index) {
  let nextIndex
  if (event.key === 'ArrowRight') nextIndex = (index + 1) % addOns.length
  else if (event.key === 'ArrowLeft') nextIndex = (index + addOns.length - 1) % addOns.length
  else if (event.key === 'Home') nextIndex = 0
  else if (event.key === 'End') nextIndex = addOns.length - 1
  else return
  event.preventDefault()
  selectService(nextIndex)
  document.getElementById(`service-tab-${nextIndex}`)?.focus({ preventScroll: true })
}

watch(isMobile, (mobile) => {
  if (mobile) {
    window.removeEventListener('scroll', updateActiveServiceFromScroll)
  } else {
    window.addEventListener('scroll', updateActiveServiceFromScroll, { passive: true })
    updateActiveServiceFromScroll()
  }
})

onMounted(() => {
  navObserver = new IntersectionObserver(([entry]) => {
    navSolid.value = !entry.isIntersecting
  }, { threshold: 0.08 })
  if (heroElement.value) navObserver.observe(heroElement.value)
  if (!isMobile.value) window.addEventListener('scroll', updateActiveServiceFromScroll, { passive: true })
  document.addEventListener('click', handleHashLink, true)
  window.addEventListener('hashchange', handleHashChange)
  if (location.hash) requestAnimationFrame(() => handleHashChange())
})

onBeforeUnmount(() => {
  navObserver?.disconnect()
  window.removeEventListener('scroll', updateActiveServiceFromScroll)
  document.removeEventListener('click', handleHashLink, true)
  window.removeEventListener('hashchange', handleHashChange)
})
</script>

<template>
  <main class="public-site">
    <header :class="['public-nav', { 'is-solid': navSolid }]">
      <a class="brand" href="#top" :aria-label="`${siteConfig.name}首頁`">
        <strong>{{ siteConfig.englishName }}</strong>
        <span>{{ siteConfig.name }}</span>
      </a>

      <nav :class="['nav-links', { 'is-open': menuOpen }]" aria-label="主要導覽">
        <a href="#court" @click="menuOpen = false">場地</a>
        <a href="#sessions" @click="menuOpen = false">時段</a>
        <a href="#experience" @click="menuOpen = false">服務</a>
        <a href="#equipment" @click="menuOpen = false">器材</a>
        <a href="#availability" @click="menuOpen = false">預約</a>
      </nav>

      <div class="nav-actions">
        <button class="button-primary" type="button" @click="openContact">聯絡我們</button>
        <button
          class="menu-button"
          type="button"
          :aria-expanded="menuOpen"
          :aria-label="menuOpen ? '關閉導覽' : '開啟導覽'"
          @click="menuOpen = !menuOpen"
        >
          <span></span><span></span><span></span>
        </button>
      </div>
    </header>

    <section id="top" ref="heroElement" class="hero">
      <picture class="hero-media">
        <source :srcset="`${assetUrl('hero-venue.avif')} 1920w, ${assetUrl('hero-venue-hd.avif')} 3200w`" sizes="100vw" type="image/avif" />
        <img
          :src="assetUrl('hero-venue.webp')"
          :srcset="`${assetUrl('hero-venue.webp')} 1920w, ${assetUrl('hero-venue-hd.webp')} 3200w`"
          sizes="100vw"
          alt="從森丘休息區望向有頂棚的匹克球場與遠方摩天輪"
          width="1920"
          height="1440"
          fetchpriority="high"
        />
      </picture>
      <div class="hero-scrim"></div>
      <div class="hero-content shell">
        <Slide as-child direction="up" :offset="24" :delay="80">
          <h1>{{ siteConfig.title }}</h1>
        </Slide>
        <Slide as-child direction="up" :offset="18" :delay="150">
          <p>{{ siteConfig.description }}</p>
        </Slide>
        <Fade as-child :delay="230">
          <a class="hero-cta" href="#availability">選擇時段</a>
        </Fade>
      </div>
    </section>

    <PublicCourtStory />

    <section id="sessions" class="sessions-section">
      <div class="shell">
        <Fade as-child in-view>
          <h2 id="sessions-title" class="pricing-title">收費標準</h2>
        </Fade>
        <div class="pricing-cards" aria-labelledby="sessions-title">
          <Slide as-child in-view direction="up" :offset="24">
            <article class="pricing-card play-card">
              <p class="pricing-kicker"><span></span>想打匹克球</p>
              <h3>匹克球暢打三小時</h3>
              <p class="opening-offer">
                <span>慶開幕優惠</span>
                <s>原價 NT$10,000</s>
              </p>
              <div class="price-line" aria-live="polite" aria-atomic="true">
                <span class="price-prefix">NT$</span>
                <strong>{{ peakPricing ? '5,000' : '3,750' }}</strong>
                <span>起 / 每時段</span>
              </div>
              <p class="pricing-description">{{ peakPricing ? '平日晚間與國定假日' : '平日早場、午場' }}</p>
              <div class="pricing-switch" role="group" aria-label="切換收費時段">
                <button type="button" :aria-pressed="!peakPricing" @click="peakPricing = false">離峰</button>
                <button type="button" :aria-pressed="peakPricing" @click="peakPricing = true">尖峰</button>
              </div>
              <ul class="pricing-features">
                <li>包場不限人數，可自行安排輪流上場</li>
                <li>專屬休息座位區</li>
                <li>提供冷藏設備與流理台</li>
                <li>如有飲食，酌收清潔費 NT$2,000</li>
              </ul>
              <a class="pricing-cta pricing-cta-outline" href="#availability">選擇時段 <span aria-hidden="true">›</span></a>
            </article>
          </Slide>
          <Slide as-child in-view direction="up" :offset="24" :delay="80">
            <article class="pricing-card venue-card">
              <p class="pricing-kicker"><span></span>想要辦活動</p>
              <h3>場地租借</h3>
              <div class="price-line venue-price"><span class="price-prefix">NT$</span><strong>電洽</strong><span>依需求安排</span></div>
              <p class="venue-description">需要包場或安排團體活動，歡迎與我們聯繫。</p>
              <div class="pricing-switch-spacer" aria-hidden="true"></div>
              <ul class="pricing-features">
                <li>租借範圍約 600 坪，包含 200 坪草地、200 坪活動空間，以及共 200 坪的球場與休憩區</li>
                <li>專屬 KTV 包廂，備有歡唱設備</li>
                <li>專用停車場，可停 10 到 25 部車</li>
                <li>如有飲食，酌收清潔費 NT$2,000</li>
              </ul>
              <button class="pricing-cta" type="button" @click="openContact">聯繫我們 <span aria-hidden="true">›</span></button>
            </article>
          </Slide>
        </div>
      </div>
    </section>

    <section id="experience" class="experience-section">
      <div class="experience-sticky">
        <div class="shell experience-heading">
          <h2>專屬服務</h2>
          <p>依照活動需要，選擇適合的餐飲與現場服務。</p>
          <div class="service-tabs public-option-tabs" role="tablist" aria-label="專屬服務項目">
            <button
              v-for="(item, index) in addOns"
              :id="`service-tab-${index}`"
              :key="item.name"
              type="button"
              role="tab"
              :aria-selected="activeServiceIndex === index"
              aria-controls="service-panel"
              :tabindex="activeServiceIndex === index ? 0 : -1"
              @click="selectService(index)"
              @keydown="navigateServices($event, index)"
            >
              {{ item.name }}
            </button>
          </div>
        </div>
        <div class="shell experience-stage">
          <div class="experience-photo-frame">
            <Transition name="service-photo">
              <picture :key="activeService.image" class="experience-photo">
                <source :srcset="assetUrl(`${activeService.image}.avif`)" type="image/avif" />
                <source :srcset="assetUrl(`${activeService.image}.webp`)" type="image/webp" />
                <img
                  :src="assetUrl(`${activeService.image}.webp`)"
                  :alt="activeService.alt"
                  width="1200"
                  height="1500"
                  loading="lazy"
                />
              </picture>
            </Transition>
          </div>

          <div id="service-panel" class="service-sheet" role="tabpanel" :aria-labelledby="`service-tab-${activeServiceIndex}`" tabindex="0">
            <h3>{{ activeService.name }}</h3>
            <p>{{ activeService.description }}</p>
          </div>
        </div>
      </div>
    </section>

    <section id="equipment" ref="equipmentRef" class="equipment-section">
      <div class="equipment-photo" aria-hidden="true">
        <motion.div class="equipment-photo-shift" :style="{ y: isMobile ? 0 : equipmentParallaxY }">
          <picture>
            <source :srcset="assetUrl('equipment.avif')" type="image/avif" />
            <source :srcset="assetUrl('equipment.webp')" type="image/webp" />
            <img
              :src="assetUrl('equipment.webp')"
              alt=""
              width="1400"
              height="1050"
              loading="lazy"
            />
          </picture>
        </motion.div>
      </div>

      <div class="shell equipment-content">
        <div class="equipment-copy">
          <Fade as-child in-view>
            <h2>沒有球具也可以預約</h2>
          </Fade>
          <p>預約時告訴我們需要幾支球拍、幾顆球，現場會先準備好。</p>
        </div>
        <dl class="equipment-prices">
          <div><dt>球拍</dt><dd>{{ formatTwd(50) }}<small>每支／次</small></dd></div>
          <div><dt>匹克球</dt><dd>{{ formatTwd(80) }}<small>每顆／買斷</small></dd></div>
        </dl>
      </div>
    </section>

    <section id="availability" class="contact-section shell" aria-label="可預約日期">
      <PublicAvailabilityCalendar
        :venue-id="siteConfig.publicVenueId"
        :contact-label="siteConfig.lineLabel"
        @contact="openContact"
      />
    </section>

    <PublicVenueMap />

    <footer id="contact" ref="footerRef" class="public-footer">
      <div class="footer-landscape" aria-hidden="true">
        <motion.picture v-for="layer in footerLayers" :key="layer.image" class="footer-layer" :style="{ y: reduceMotion ? 0 : layer.y }">
          <source :srcset="assetUrl(`${layer.image}.avif`)" type="image/avif" />
          <img :src="assetUrl(`${layer.image}.webp`)" alt="" width="1920" height="640" loading="lazy" />
        </motion.picture>
      </div>
      <div class="shell footer-content">
        <div class="footer-grid">
          <div class="footer-brand"><strong>{{ siteConfig.englishName }}</strong><p>{{ siteConfig.name }}</p></div>
          <nav aria-label="場地資訊">
            <h2>場地</h2>
            <a href="#court">場地介紹</a>
            <a href="#sessions">收費標準</a>
            <a href="#availability">查看可預約場次</a>
          </nav>
          <nav aria-label="服務資訊">
            <h2>服務</h2>
            <a href="#experience">專屬服務</a>
            <a href="#equipment">球具租借</a>
            <a href="#availability">預約時段</a>
          </nav>
          <div class="footer-contact">
            <h2>聯絡我們</h2>
            <p><MapPin :size="18" aria-hidden="true" />{{ siteConfig.address }}</p>
            <p><Phone :size="18" aria-hidden="true" />{{ siteConfig.phone }}</p>
          </div>
          <div class="footer-social-group">
            <h2>社群資料</h2>
            <div class="footer-socials" aria-label="社群連結">
              <a v-if="siteConfig.lineUrl" :href="siteConfig.lineUrl" target="_blank" rel="noreferrer" aria-label="森丘官方 LINE"><FontAwesomeIcon :icon="faLine" /></a>
              <span v-else class="footer-social is-disabled" aria-label="森丘官方 LINE 尚未設定"><FontAwesomeIcon :icon="faLine" /></span>
              <a v-if="siteConfig.instagramUrl" :href="siteConfig.instagramUrl" target="_blank" rel="noreferrer" aria-label="森丘 Instagram"><FontAwesomeIcon :icon="faInstagram" /></a>
              <span v-else class="footer-social is-disabled" aria-label="森丘 Instagram 尚未設定"><FontAwesomeIcon :icon="faInstagram" /></span>
            </div>
          </div>
        </div>
      </div>
    </footer>

    <PublicContactModal
      :open="contactOpen"
      :line-url="siteConfig.lineUrl"
      :line-id="siteConfig.lineId"
      :line-qr-code="siteConfig.lineQrCode"
      @close="contactOpen = false"
    />
  </main>
</template>

<style scoped>
.public-site {
  color-scheme: light;
  --text: #13261e;
  --text-soft: #66736c;
  --line: #d8e1dc;
  --accent: #2c6b4f;
  --accent-strong: #194a36;
  --accent-soft: #e4eee8;
  --frost: #edf2ef;
  overflow: clip;
  background: #fff;
  color: var(--text);
  --public-section-title-size: clamp(1.8rem, 3vw, 2.8rem);
  --public-section-body-size: .94rem;
  font-size: var(--public-section-body-size);
}

.public-nav {
  position: fixed;
  inset: 0 0 auto;
  z-index: var(--layer-sticky);
  display: grid;
  height: 72px;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 28px;
  padding: 0 28px;
  color: #f7faf7;
  transition: background-color 220ms ease, box-shadow 220ms ease, color 220ms ease;
}
.public-nav.is-solid { background: rgb(255 255 255 / .96); box-shadow: 0 1px 0 rgb(19 38 30 / .12); color: var(--text); backdrop-filter: blur(12px); }
.brand { display: grid; line-height: 1.05; }
.brand strong { font-family: var(--font-display); font-size: 1rem; letter-spacing: .06em; }
.brand span { margin-top: 5px; font-size: .68rem; letter-spacing: .18em; }
.nav-links { display: flex; gap: 26px; font-size: .82rem; }
.nav-links a, .nav-links button { border: 0; padding: 0; background: transparent; color: inherit; font: inherit; opacity: .82; }
.nav-links a:hover, .nav-links button:hover { opacity: 1; }
.nav-actions { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
.nav-actions .button-primary { min-height: 40px; background: rgb(25 74 54 / .94); }
.is-disabled { cursor: not-allowed; opacity: .72; }
.menu-button { display: none; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgb(13 30 22 / .48); }
.menu-button span { display: block; width: 18px; height: 1px; margin: 4px auto; background: #f7faf7; }
.public-nav.is-solid .menu-button { background: var(--accent-soft); }
.public-nav.is-solid .menu-button span { background: var(--accent-strong); }

.hero { position: relative; min-height: 100dvh; isolation: isolate; color: #f7faf7; }
.hero-media, .hero-media img, .hero-scrim { position: absolute; inset: 0; width: 100%; height: 100%; }
.hero-media img { object-fit: cover; object-position: center; animation: hero-media-in 900ms cubic-bezier(.16,1,.3,1) both; }
.hero-scrim { background: linear-gradient(0deg, rgb(8 22 15 / .72), transparent 68%), linear-gradient(90deg, rgb(8 22 15 / .28), transparent 56%); }
.hero-content { position: relative; z-index: 2; display: flex; min-height: 100dvh; flex-direction: column; align-items: flex-start; justify-content: flex-end; padding-bottom: clamp(64px, 8vw, 104px); }
.hero h1 { max-width: 13ch; margin: 0; font-size: clamp(2.45rem, 5vw, 4.5rem); font-weight: 650; line-height: 1.08; letter-spacing: -.045em; text-wrap: balance; }
.hero-content > p { max-width: 33rem; margin: 20px 0 28px; font-size: clamp(.94rem, 1.35vw, 1.05rem); line-height: 1.75; }
.hero-cta { display: inline-flex; min-height: 44px; align-items: center; border: 1px solid rgb(255 255 255 / .72); border-radius: 999px; padding: 9px 20px; font-weight: 700; }
.hero-cta:not(.is-disabled):hover { background: #fff; color: var(--accent-strong); }
@keyframes hero-media-in { from { opacity: 0; transform: scale(1.025); } to { opacity: 1; transform: scale(1); } }

.sessions-section { padding-block: clamp(56px, 7vw, 96px); background: var(--frost); }
.pricing-title { margin: 0 0 32px; font-size: var(--public-section-title-size); line-height: 1.2; letter-spacing: -.045em; }
.pricing-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
.pricing-card { display: flex; min-height: 550px; flex-direction: column; align-items: flex-start; border: 1px solid var(--line); border-radius: 16px; padding: clamp(28px, 4vw, 52px); background: #fff; }
.pricing-kicker { display: flex; align-items: center; gap: 12px; margin: 0; color: var(--accent-strong); font-size: .85rem; font-weight: 700; letter-spacing: .12em; }
.pricing-kicker span { width: 42px; height: 1px; background: currentColor; }
.pricing-card h3 { margin: 36px 0 0; color: var(--text); font-size: clamp(1.6rem, 3vw, 2.25rem); letter-spacing: -.035em; }
.opening-offer { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin: 16px 0 0; font-size: .875rem; line-height: 24px; }
.opening-offer span { padding-inline: 10px; border-radius: 6px; background: #d9efdf; color: #123d2e; font-weight: 700; }
.opening-offer s { color: rgb(255 255 255 / .78); text-decoration-thickness: 1.5px; }
.price-line { display: flex; min-height: 1.1em; align-items: baseline; gap: 10px; margin-top: 48px; color: var(--text-soft); }
.play-card .price-line { margin-top: 8px; color: rgb(255 255 255 / .78); }
.price-line .price-prefix { min-width: 2.3em; }
.price-line strong { color: var(--text); font-size: clamp(2.2rem, 4.2vw, 3.4rem); line-height: 1; letter-spacing: -.045em; font-variant-numeric: tabular-nums; }
.price-line span:last-child { font-size: .95rem; }
.pricing-description { min-height: 1.8em; margin: 18px 0 0; color: var(--text-soft); line-height: 1.8; }
.pricing-switch { display: inline-flex; gap: 4px; margin-top: 22px; border-radius: 999px; padding: 4px; background: var(--frost); }
.pricing-switch button { min-height: 40px; border: 0; border-radius: 999px; padding: 0 18px; background: transparent; color: var(--text-soft); cursor: pointer; }
.pricing-switch button[aria-pressed="true"] { background: var(--accent-strong); color: #fff; }
.pricing-switch-spacer { height: 48px; flex: 0 0 48px; margin-top: 22px; }
.pricing-features { display: grid; gap: 15px; width: 100%; margin: 28px 0 30px; border-top: 1px solid var(--line); padding: 24px 0 0; list-style: none; color: var(--text-soft); }
.pricing-features li::before { content: '—'; margin-right: 14px; color: #aebbb4; }
.pricing-cta { display: flex; width: 100%; min-height: 56px; align-items: center; justify-content: center; gap: 10px; margin-top: auto; border: 1px solid transparent; border-radius: 999px; background: #fff; color: var(--accent-strong); font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
.pricing-cta span { font-size: 1.4rem; line-height: 1; }
.pricing-cta-outline { margin-top: auto; border-color: var(--accent-strong); }
.play-card { border-color: #123d2e; background: #123d2e; color: #fff; }
.play-card .pricing-kicker { color: rgb(255 255 255 / .72); }
.play-card h3, .play-card .price-line strong { color: #fff; }
.play-card .pricing-description, .play-card .pricing-features { color: rgb(255 255 255 / .78); }
.play-card .pricing-features { border-color: rgb(255 255 255 / .2); }
.play-card .pricing-features li::before { color: rgb(255 255 255 / .6); }
.play-card .pricing-switch { background: rgb(255 255 255 / .12); }
.play-card .pricing-switch button { color: rgb(255 255 255 / .8); }
.play-card .pricing-switch button[aria-pressed="true"] { background: #fff; color: #123d2e; }
.play-card .pricing-cta-outline { border-color: rgb(255 255 255 / .8); background: transparent; color: #fff; }
.venue-card { background: #fff; }
.venue-card .pricing-cta { border-color: #123d2e; }
.venue-description { max-width: 34ch; min-height: 1.8em; margin: 18px 0 0; color: var(--text-soft); line-height: 1.8; }
.venue-price strong { color: var(--text); }

.experience-section { position: relative; height: 330svh; background: #fff; }
.experience-sticky { position: sticky; top: 0; display: flex; height: 100svh; flex-direction: column; justify-content: center; overflow: hidden; }
.experience-heading { margin-bottom: 28px; }
.experience-heading h2 { margin: 0; font-size: var(--public-section-title-size); line-height: 1.2; letter-spacing: -.045em; }
.experience-heading p { margin: 14px 0 0; color: var(--text-soft); }
.service-tabs { max-width: 100%; margin-top: 22px; }
.service-tabs button:focus-visible, .service-sheet:focus-visible { outline: 2px solid var(--accent-strong); outline-offset: 3px; }
.experience-stage { position: relative; height: min(52svh, 560px); flex-shrink: 0; }
.experience-photo-frame { position: relative; width: 72%; height: 100%; overflow: hidden; border-radius: 16px; background: var(--frost); }
.service-photo-enter-active, .service-photo-leave-active { transition: opacity 200ms cubic-bezier(.23, 1, .32, 1); }
.service-photo-enter-from, .service-photo-leave-to { opacity: 0; }
.experience-photo { position: absolute; inset: 0; display: block; }
.experience-photo:not(:last-child) { pointer-events: none; }
.experience-photo img { width: 100%; height: 100%; object-fit: cover; }
.service-sheet { position: absolute; top: 50%; right: 0; width: min(470px, 43%); height: min(370px, calc(100svh - 80px)); overflow-y: auto; border-radius: 16px; padding: 36px; background: #fff; box-shadow: 0 30px 80px rgb(19 38 30 / .15); transform: translateY(-50%); }
.service-sheet h3 { margin: 0; font-size: clamp(1.4rem, 2.3vw, 1.8rem); line-height: 1.3; letter-spacing: -.035em; }
.service-sheet > p { margin: 14px 0 0; color: var(--text-soft); line-height: 1.75; }

.equipment-section { position: relative; display: flex; min-height: min(78svh, 760px); align-items: center; overflow: hidden; padding-block: clamp(48px, 7vw, 88px); isolation: isolate; }
.equipment-photo { position: absolute; z-index: -2; inset: 0; overflow: hidden; }
.equipment-photo::after { position: absolute; inset: 0; background: rgb(0 0 0 / .44); content: ''; }
.equipment-photo-shift { position: absolute; inset: -50% 0; height: 200%; will-change: transform; }
.equipment-photo picture, .equipment-photo img { display: block; width: 100%; height: 100%; }
.equipment-photo img { object-fit: cover; object-position: center 58%; }
.equipment-content { position: relative; display: flex; flex-direction: column; align-items: center; gap: 32px; text-align: center; }
.equipment-copy h2 { margin: 0; color: #fff; font-size: var(--public-section-title-size); line-height: 1.3; letter-spacing: -.045em; }
.equipment-copy p { max-width: 36rem; margin: 18px auto 0; color: rgb(255 255 255 / .9); }
.equipment-prices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: min(100%, 560px); margin: 0; border-radius: 16px; padding: 28px 20px; background: #fff; }
.equipment-prices div { display: grid; gap: 12px; padding-inline: 16px; }
.equipment-prices div + div { border-left: 1px solid var(--line); }
.equipment-prices dt { color: var(--text); font-weight: 600; }
.equipment-prices dd { display: grid; justify-items: center; gap: 6px; margin: 0; color: var(--accent-strong); font-size: 1.75rem; font-weight: 750; }
.equipment-prices small { color: var(--text-soft); font-size: .8rem; font-weight: 400; }

.contact-section { scroll-margin-top: 88px; padding-block: clamp(48px, 5vw, 72px); border-top: 1px solid var(--line); }

.public-footer { position: relative; overflow: hidden; padding: 0; background: #fff; color: #f4f7f2; isolation: isolate; }
.footer-landscape {
  --footer-layer-bleed: 100px;
  position: relative;
  /* 插畫比例為 3:1，超寬時增加高度，並預留前景向上位移的空間。 */
  height: max(clamp(240px, 30vw, 440px), calc(100vw / 3 - var(--footer-layer-bleed) + 20px));
  overflow: hidden;
}
.footer-layer { position: absolute; inset: 0 0 calc(-1 * var(--footer-layer-bleed)); display: block; pointer-events: none; }
.footer-layer img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center bottom; }
.footer-content { position: relative; width: 100%; max-width: none; padding: 40px max(20px, calc((100% - 1240px) / 2)) 48px; background: #073f3b; }
.footer-content::before { position: absolute; bottom: 100%; left: 0; width: 100%; height: 70px; background: linear-gradient(transparent, #073f3b); content: ''; pointer-events: none; }
.footer-grid { display: grid; grid-template-columns: 1.1fr 1fr 1fr 1.2fr .8fr; gap: 32px; align-items: stretch; }
.footer-grid > * + * { border-left: 1px solid rgb(244 247 242 / .2); padding-left: 32px; }
.footer-grid h2 { margin: 0 0 18px; color: rgb(244 247 242 / .72); font-size: .78rem; font-weight: 600; letter-spacing: .1em; }
.footer-grid nav { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.footer-grid a { color: #f4f7f2; font-size: .88rem; text-decoration: none; }
.footer-grid a:hover { text-decoration: underline; text-underline-offset: 4px; }
.footer-grid .footer-brand { display: block; }
.footer-grid strong { font-family: var(--font-display); font-size: 1.25rem; letter-spacing: .05em; }
.footer-grid p { margin: 6px 0 0; color: rgb(244 247 242 / .82); font-size: .88rem; }
.footer-contact p { display: flex; align-items: flex-start; gap: 8px; }
.footer-contact svg { flex: 0 0 auto; }
.footer-socials { display: flex; gap: 18px; margin-top: 18px; }
.footer-socials a, .footer-social { display: grid; width: 24px; height: 24px; place-items: center; color: #f4f7f2; }
.footer-socials a:hover { color: #fff; text-decoration: none; }
.footer-social.is-disabled { opacity: .48; }

@media (max-width: 980px) {
  .public-nav { grid-template-columns: 1fr auto; padding-inline: 18px; }
  .nav-links { position: absolute; top: 64px; right: 18px; display: none; min-width: 190px; flex-direction: column; gap: 0; border: 1px solid var(--line); border-radius: 16px; padding: 10px; background: rgb(255 255 255 / .98); color: var(--text); box-shadow: 0 24px 60px rgb(19 38 30 / .14); }
  .nav-links.is-open { display: flex; }
  .nav-links a, .nav-links button { width: 100%; padding: 10px 12px; text-align: left; }
  .nav-actions .button-primary { padding-inline: 14px; white-space: nowrap; }
  .menu-button { display: block; }
  .experience-stage { min-height: 0; }
  .experience-photo-frame { width: 76%; }
  .experience-photo img { height: 100%; }
  .service-sheet { width: 48%; }
  .footer-content { padding-top: 32px; }
  .footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 20px; }
  .footer-grid > * + * { border-left: 0; padding-left: 0; }
}

@media (min-width: 768px) and (max-width: 960px) {
  .pricing-description, .venue-description { min-height: 3.6em; }
}

@media (max-width: 767px) {
  .hero-content { padding-bottom: 60px; }
  .hero h1 { max-width: 11ch; font-size: clamp(2.3rem, 10.5vw, 3.6rem); }
  .hero-content > p { max-width: 29rem; font-size: .9rem; }
  .sessions-section { padding-block: 56px; }
  .pricing-cards { grid-template-columns: 1fr; gap: 16px; }
  .pricing-card { min-height: 0; padding: 28px; }
  .pricing-card h3 { margin-top: 28px; }
  .pricing-switch-spacer { height: 48px; flex-basis: 48px; margin-top: 22px; }
  .venue-card .price-line { margin-top: 28px; }
  .contact-section { padding-block: 56px; }
  .footer-content { padding-block: 28px 32px; }
  .footer-grid { grid-template-columns: 1fr; gap: 26px; }
  .footer-contact, .footer-social-group { grid-column: auto; }
}

@media (max-width: 767px), (max-height: 500px) and (pointer: coarse) {
  /* 瀏覽器工具列收合時，首頁主視覺高度保持穩定。 */
  .hero, .hero-content { min-height: 100svh; }
  .experience-section { height: auto; padding-block: 40px 48px; scroll-margin-top: 72px; }
  .experience-sticky { position: static; display: block; height: auto; overflow: visible; }
  .experience-heading { margin-bottom: 24px; }
  .experience-stage { height: auto; }
  .experience-photo-frame { width: 100%; height: auto; max-height: 440px; aspect-ratio: 4 / 3; }
  .service-sheet { position: static; width: auto; height: auto; overflow: visible; margin-top: 20px; padding: 0; box-shadow: none; transform: none; }
  .equipment-section { display: block; min-height: 0; padding-block: 0 48px; scroll-margin-top: 72px; }
  .equipment-photo { position: relative; z-index: auto; inset: auto; max-height: 440px; aspect-ratio: 4 / 3; }
  .equipment-photo::after { content: none; }
  .equipment-photo-shift { inset: 0; height: 100%; will-change: auto; }
  .equipment-content { align-items: stretch; gap: 20px; margin-top: 24px; text-align: left; }
  .equipment-copy h2 { color: var(--text); }
  .equipment-copy p { margin: 12px 0 0; color: var(--text-soft); }
  .equipment-prices { width: 100%; padding: 20px 12px; background: var(--frost); text-align: center; }
}
</style>
