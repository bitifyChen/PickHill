<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { PhMapPin as MapPin, PhArrowRight, PhArrowUpRight } from '@phosphor-icons/vue'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import { faInstagram, faLine } from '@fortawesome/free-brands-svg-icons'
import { Fade } from '@animate-ui/vue/primitives/effects/fade'
import { Slide } from '@animate-ui/vue/primitives/effects/slide'
import { motion, useScroll, useTransform } from 'motion-v'
import { useShouldReduceMotion } from '@animate-ui/vue/utils/motion'
import { siteConfig } from '@/config/site'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { formatTwd } from '@/domain/pricing'
import PublicAvailabilityCalendar from '@/components/PublicAvailabilityCalendar.vue'
import PublicCourtStory from '@/components/PublicCourtStory.vue'
import PublicContactModal from '@/components/PublicContactModal.vue'
import PublicVenueMap from '@/components/PublicVenueMap.vue'

const menuOpen = ref(false)
const menuButton = ref(null)
const contactMessage = ref('')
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
    alt: '球友在場邊餐車前取餐',
  },
  {
    name: '飲料暢飲',
    description: '球場活動期間可加訂飲料，適合希望大家能隨時補充飲品的團體。預約時請告訴我們參加人數與活動時段，我們會一起確認飲料品項、準備數量與供應方式。若團體有偏好的飲品，也歡迎先提出討論；若尚未決定，也可以先提供預算或需求方向，再一起確認合適的安排。實際供應內容及費用會依需求確認，並在預約成立前與你確認清楚。',
    image: 'service-drinks',
    alt: '場邊的冷飲壺與玻璃杯',
  },
]
const activeService = computed(() => addOns[activeServiceIndex.value])
const isMobile = useMediaQuery('(max-width: 1023px), (max-height: 500px) and (pointer: coarse)')
const reduceMotion = useShouldReduceMotion()
const { scrollYProgress: footerProgress } = useScroll({ target: footerRef, offset: ['start end', 'end end'] })
const footerLayers = [
  { image: 'footer-far', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -60) },
  { image: 'footer-middle', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -30) },
  { image: 'footer-front', y: useTransform(footerProgress, p => reduceMotion.value ? 0 : (1 - p) * -12) },
]
const { scrollYProgress: equipmentScrollProgress } = useScroll({ target: equipmentRef, offset: ['start end', 'end start'] })
const equipmentParallaxY = useTransform(equipmentScrollProgress, (progress) =>
  reduceMotion.value ? '0%' : `${(progress - 0.5) * 20}%`,
)

function openContact(message) {
  contactMessage.value = typeof message === 'string' ? message : ''
  menuOpen.value = false
  contactOpen.value = true
}

function jumpPastCourtStory(targetId) {
  const target = document.getElementById(targetId)
  const story = document.getElementById('court')
  if (!target || !story) return false
  const storyBottom = story.getBoundingClientRect().bottom + window.scrollY
  const targetTop = target.getBoundingClientRect().top + window.scrollY
  if (targetTop < storyBottom - 1) return false

  const scrollMargin = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0
  window.scrollTo({ top: targetTop - scrollMargin, behavior: 'instant' })
  return true
}

function handleHashLink(event) {
  if (!(event.target instanceof Element)) return
  if (!event.target.closest('.public-nav')) menuOpen.value = false
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = event.target.closest('a[href^="#"]')
  if (!link) return
  const targetId = link.hash.slice(1)
  if (!jumpPastCourtStory(targetId)) return

  event.preventDefault()
  history.pushState(null, '', link.hash)
  menuOpen.value = false
}

function handleHashChange() {
  requestAnimationFrame(() => jumpPastCourtStory(location.hash.slice(1)))
}

async function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value) {
    await nextTick()
    document.querySelector('#site-navigation a')?.focus({ preventScroll: true })
  }
}

function closeMenuOnFocusOut(event) {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) menuOpen.value = false
}

function dismissMenu() {
  if (!menuOpen.value) return
  menuOpen.value = false
  menuButton.value?.focus({ preventScroll: true })
}

function navigateServices(event, index) {
  let nextIndex
  if (event.key === 'ArrowRight') nextIndex = (index + 1) % addOns.length
  else if (event.key === 'ArrowLeft') nextIndex = (index + addOns.length - 1) % addOns.length
  else if (event.key === 'Home') nextIndex = 0
  else if (event.key === 'End') nextIndex = addOns.length - 1
  else return
  event.preventDefault()
  activeServiceIndex.value = nextIndex
  document.getElementById(`service-tab-${nextIndex}`)?.focus({ preventScroll: true })
}

onMounted(() => {
  navObserver = new IntersectionObserver(([entry]) => {
    navSolid.value = !entry.isIntersecting
  }, { rootMargin: '-80px 0px 0px 0px' })
  if (heroElement.value) navObserver.observe(heroElement.value)
  document.addEventListener('click', handleHashLink, true)
  window.addEventListener('hashchange', handleHashChange)
  if (location.hash) handleHashChange()
})

onBeforeUnmount(() => {
  navObserver?.disconnect()
  document.removeEventListener('click', handleHashLink, true)
  window.removeEventListener('hashchange', handleHashChange)
})
</script>

<template>
  <main class="public-site">
    <header :class="['public-nav', { 'is-solid': navSolid }]" @keydown.esc="dismissMenu" @focusout="closeMenuOnFocusOut">
      <a class="brand" href="#top" :aria-label="`${siteConfig.name}首頁`" @click="menuOpen = false">
        <strong>{{ siteConfig.englishName }}</strong>
        <span>{{ siteConfig.name }}</span>
      </a>

      <nav id="site-navigation" :class="['nav-links', { 'is-open': menuOpen }]" aria-label="主要導覽">
        <a href="#court" @click="menuOpen = false">場地</a>
        <a href="#sessions" @click="menuOpen = false">時段</a>
        <a href="#experience" @click="menuOpen = false">服務</a>
        <a href="#equipment" @click="menuOpen = false">器材</a>
        <a href="#availability" @click="menuOpen = false">預約</a>
        <a href="#venue-map" @click="menuOpen = false">導覽</a>
      </nav>

      <div class="nav-actions">
        <button class="button-primary" type="button" @click="openContact">聯絡我們</button>
        <button
          ref="menuButton"
          aria-controls="site-navigation"
          class="menu-button"
          type="button"
          :aria-expanded="menuOpen"
          :aria-label="menuOpen ? '關閉導覽' : '開啟導覽'"
          @click="toggleMenu"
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
        <p class="hero-location">臺中后里 ／ 森丘</p>
        <h1>{{ siteConfig.title }}</h1>
        <p class="hero-description">{{ siteConfig.description }}</p>
        <a class="hero-cta" href="#availability">查看場次 <PhArrowRight :size="19" aria-hidden="true" /></a>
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
      <div class="shell">
        <div class="experience-heading">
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
              @click="activeServiceIndex = index"
              @keydown="navigateServices($event, index)"
            >
              {{ item.name }}
            </button>
          </div>
        </div>
        <div class="experience-stage">
          <div class="experience-photo-frame">
            <Transition name="service-photo">
              <picture :key="activeService.image" class="experience-photo">
                <source :srcset="assetUrl(`${activeService.image}.avif`)" type="image/avif" />
                <source :srcset="assetUrl(`${activeService.image}.webp`)" type="image/webp" />
                <img
                  :src="assetUrl(`${activeService.image}.webp`)"
                  :alt="activeService.alt"
                  width="1448"
                  height="1086"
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
        <motion.div class="equipment-photo-shift" :style="{ y: isMobile || reduceMotion ? 0 : equipmentParallaxY }">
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
        :line-url="siteConfig.lineUrl"
        @contact="openContact"
      />
    </section>

    <PublicVenueMap @contact="openContact" />

    <footer id="contact" ref="footerRef" class="public-footer">
      <div class="footer-landscape" aria-hidden="true">
        <motion.picture v-for="layer in footerLayers" :key="layer.image" class="footer-layer" :style="{ y: reduceMotion || isMobile ? 0 : layer.y }">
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
            <a :href="`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(siteConfig.address)}`" target="_blank" rel="noreferrer">開啟地圖 <PhArrowUpRight :size="16" aria-hidden="true" /></a>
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
      :message="contactMessage"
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
  --focus: #2c6b4f;
  --text: #13261e;
  --text-soft: #66736c;
  --line: #d8e1dc;
  --accent: #2c6b4f;
  --accent-strong: #194a36;
  --accent-soft: #e4eee8;
  --frost: #edf2ef;
  /* 避免進場動畫改變 Safari 的捲動錨點。 */
  overflow-anchor: none;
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
  height: var(--nav-height);
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 28px;
  padding: 0 28px;
  color: #f7faf7;
  transition: background-color 220ms ease, box-shadow 220ms ease, color 220ms ease;
}
.public-nav.is-solid { background: rgb(255 255 255 / .96); box-shadow: 0 1px 0 rgb(19 38 30 / .12); color: var(--text); backdrop-filter: blur(12px); }
.brand { display: grid; line-height: 1.05; }
.brand strong { font-family: var(--font-display); font-size: 1.18rem; letter-spacing: .06em; }
.brand span { margin-top: 5px; font-size: .68rem; letter-spacing: .18em; }
.nav-links { display: flex; gap: 18px; font-size: .92rem; }
.nav-links a, .nav-links button { display: flex; min-height: 44px; align-items: center; border: 0; padding: 0 6px; background: transparent; color: inherit; font: inherit; }
.nav-links a:hover { text-decoration: underline; text-underline-offset: 6px; }
.nav-actions { display: flex; justify-content: flex-end; align-items: center; gap: 12px; }
.nav-actions .button-primary { min-height: 44px; background: rgb(25 74 54 / .94); }
.is-disabled { cursor: not-allowed; opacity: .72; }
.menu-button { display: none; width: 44px; height: 44px; border: 0; border-radius: 50%; background: rgb(13 30 22 / .48); }
.menu-button span { display: block; width: 18px; height: 1px; margin: 4px auto; background: #f7faf7; }
.public-nav.is-solid .menu-button { background: var(--accent-soft); }
.public-nav.is-solid .menu-button span { background: var(--accent-strong); }

.hero { position: relative; min-height: 100svh; background: #244439; isolation: isolate; color: #f7faf7; }
.hero-media, .hero-media img, .hero-scrim { position: absolute; inset: 0; width: 100%; height: 100%; }
.hero-media { overflow: hidden; }
.hero-media img { object-fit: cover; object-position: center; animation: hero-media-in 900ms cubic-bezier(.16,1,.3,1) both; }
.hero-scrim { background: linear-gradient(0deg, rgb(6 25 19 / .72), transparent 63%, transparent 80%, rgb(6 25 19 / .56)), linear-gradient(90deg, rgb(8 22 15 / .32), transparent 57%); }
.hero-content { position: relative; z-index: 2; display: flex; min-height: 100svh; flex-direction: column; align-items: flex-start; justify-content: flex-end; padding-block: calc(var(--nav-height) + 24px) clamp(56px, 9svh, 108px); }
.hero-location { display: flex; align-items: center; gap: 14px; margin: 0 0 18px; font-size: .85rem; font-weight: 550; letter-spacing: .16em; }
.hero-location::before { content: ''; width: 40px; height: 1px; background: currentColor; }
.hero h1 { max-width: 5.1em; margin: 0; font-size: clamp(2.875rem, 4.8vw, 4.5rem); font-weight: 650; line-height: 1.13; letter-spacing: -.035em; }
.hero-description { margin: 18px 0 28px; font-size: clamp(1rem, 1.35vw, 1.14rem); line-height: 1.65; }
.hero-cta { display: inline-flex; gap: 22px; min-height: 48px; align-items: center; border-radius: 999px; padding: 10px 23px; font-size: 1rem; font-weight: 700; color: var(--accent-strong); background: #fff; }
.hero-cta:hover { background: var(--accent-soft); }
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

.experience-section, .equipment-section, .contact-section, #venue-map {
  --public-section-title-size: clamp(1.75rem, calc(1.4rem + 1.35vw), 2.8rem);
  --public-section-body-size: 1rem;
}
.experience-section { padding-block: clamp(52px, 7vw, 104px); scroll-margin-top: var(--nav-height); }
.experience-heading { display: grid; grid-template-columns: 1fr auto; align-items: end; gap: 0 24px; margin-bottom: 28px; }
.experience-heading h2 { margin: 0; font-size: var(--public-section-title-size); line-height: 1.2; letter-spacing: -.045em; }
.experience-heading p { margin: 14px 0 0; color: var(--text-soft); }
.service-tabs { grid-column: 2; grid-row: 1 / 3; max-width: 100%; }
.service-tabs button { min-height: 44px; font-size: .94rem; }
.service-tabs button:focus-visible, .service-sheet:focus-visible { outline: 2px solid var(--accent-strong); outline-offset: -3px; }
.experience-stage { display: grid; grid-template-columns: 53fr 7fr 40fr; align-items: center; }
.experience-photo-frame { position: relative; grid-area: 1 / 1 / 2 / 3; width: 100%; aspect-ratio: 3 / 2; border-radius: 16px; overflow: hidden; background: var(--frost); }
.service-photo-enter-active, .service-photo-leave-active { transition: opacity 200ms cubic-bezier(.23, 1, .32, 1); }
.service-photo-enter-from, .service-photo-leave-to { opacity: 0; }
.experience-photo { position: absolute; inset: 0; display: block; }
.experience-photo:not(:last-child) { pointer-events: none; }
.experience-photo img { width: 100%; height: 100%; object-fit: cover; }
.service-sheet { position: relative; grid-area: 1 / 2 / 2 / 4; border-radius: 16px; padding: clamp(24px, 3vw, 46px); background: #fff; box-shadow: 0 20px 64px rgb(19 38 30 / .1); }
.service-sheet h3 { margin: 0; font-size: clamp(1.4rem, 2.3vw, 1.8rem); line-height: 1.3; letter-spacing: -.035em; }
.service-sheet > p { margin: 12px 0 0; color: var(--text-soft); line-height: 1.8; font-size: 1rem; }

.equipment-section { position: relative; display: flex; min-height: min(76svh, 760px); align-items: flex-end; overflow: hidden; padding-block: clamp(40px, 5vw, 72px); isolation: isolate; scroll-margin-top: var(--nav-height); }
.equipment-photo { position: absolute; z-index: -2; inset: 0; overflow: hidden; }
.equipment-photo::after { position: absolute; inset: 0; background: linear-gradient(0deg, rgb(5 23 15 / .84), transparent 65%); content: ''; }
.equipment-photo-shift { position: absolute; inset: -14% 0; height: 128%; will-change: transform; }
.equipment-photo picture, .equipment-photo img { display: block; width: 100%; height: 100%; }
.equipment-photo img { object-fit: cover; object-position: center 58%; }
.equipment-content { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 32px; }
.equipment-copy h2 { margin: 0; color: #fff; font-size: var(--public-section-title-size); line-height: 1.3; letter-spacing: -.045em; }
.equipment-copy p { max-width: 36rem; margin: 12px 0 0; font-size: 1rem; color: rgb(255 255 255 / .9); }
.equipment-prices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: min(46%, 455px); margin: 0; border-radius: 16px; padding: 20px; text-align: center; background: #fff; }
.equipment-prices div { display: grid; gap: 4px; padding-inline: 16px; }
.equipment-prices div + div { border-left: 1px solid var(--line); }
.equipment-prices dt { color: var(--text); font-weight: 600; }
.equipment-prices dd { display: grid; justify-items: center; gap: 6px; margin: 0; color: var(--accent-strong); font-size: 1.75rem; font-weight: 750; }
.equipment-prices small { color: var(--text-soft); font-size: .8rem; font-weight: 400; }

.contact-section { scroll-margin-top: 88px; padding-block: clamp(48px, 5vw, 72px); border-top: 1px solid var(--line); }

.public-footer { position: relative; overflow: hidden; padding: 0; background: #fff; color: #f4f7f2; isolation: isolate; }
.footer-landscape {
  --footer-layer-bleed: clamp(16px, calc(100vw / 3 + 244px + var(--nav-height) - 100svh), 100px);
  position: relative;
  /* 維持插畫原比例，較矮的寬螢幕只收起底部與聯絡資訊同色的區域。 */
  height: calc(100vw / 3 - var(--footer-layer-bleed));
  overflow: hidden;
}
.footer-layer { position: absolute; inset: 0 0 calc(-1 * var(--footer-layer-bleed)); display: block; pointer-events: none; }
.footer-layer img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center bottom; }
.footer-content { position: relative; width: 100%; max-width: none; padding: 40px max(20px, calc((100% - 1240px) / 2)) 48px; background: #073f3b; }
.footer-content::before { position: absolute; bottom: 100%; left: 0; width: 100%; height: min(6vw, 70px); background: linear-gradient(transparent, #073f3b); content: ''; pointer-events: none; }
.footer-grid { display: grid; grid-template-columns: 1.1fr 1fr 1fr 1.2fr .8fr; gap: 32px; align-items: stretch; }
.footer-grid > * + * { border-left: 1px solid rgb(244 247 242 / .2); padding-left: 32px; }
.footer-grid h2 { margin: 0 0 18px; color: rgb(244 247 242 / .72); font-size: .78rem; font-weight: 600; letter-spacing: .1em; }
.footer-grid nav { display: flex; flex-direction: column; align-items: flex-start; }
.footer-grid nav h2 { margin-bottom: 10px; }
.footer-grid nav a { display: flex; align-items: center; min-height: 44px; }
.footer-grid a { color: #f4f7f2; font-size: .88rem; text-decoration: none; }
.footer-grid a:hover { text-decoration: underline; text-underline-offset: 4px; }
.footer-grid .footer-brand { display: block; }
.footer-grid strong { font-family: var(--font-display); font-size: 1.25rem; letter-spacing: .05em; }
.footer-grid p { margin: 6px 0 0; color: rgb(244 247 242 / .82); font-size: .88rem; }
.footer-contact p { display: flex; align-items: flex-start; gap: 8px; }
.footer-contact svg { flex: 0 0 auto; }
.footer-contact a { display: inline-flex; align-items: center; min-height: 44px; gap: 6px; margin-left: 26px; text-decoration: underline; text-underline-offset: 4px; }
.footer-socials { display: flex; gap: 4px; margin: 8px 0 0 -12px; }
.footer-socials a, .footer-social { display: grid; width: 44px; height: 44px; place-items: center; color: #f4f7f2; font-size: 1.15rem; }
.footer-socials a:hover { color: #fff; text-decoration: none; }
.footer-social.is-disabled { opacity: .48; }

@media (max-width: 980px) {
  .public-nav { grid-template-columns: 1fr auto; padding-inline: 18px; }
  .nav-links { position: absolute; top: 64px; right: 18px; display: none; min-width: 190px; flex-direction: column; gap: 0; border: 1px solid var(--line); border-radius: 16px; padding: 10px; background: rgb(255 255 255 / .98); color: var(--text); box-shadow: 0 24px 60px rgb(19 38 30 / .14); }
  .nav-links.is-open { display: flex; max-height: calc(100svh - 80px); overflow-y: auto; animation: nav-in 220ms cubic-bezier(.23, 1, .32, 1); }
  @keyframes nav-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
  .nav-links a, .nav-links button { width: 100%; padding: 10px 12px; text-align: left; }
  .nav-actions .button-primary { padding-inline: 14px; white-space: nowrap; }
  .menu-button { display: block; }
  .footer-content { padding-top: 32px; }
  .footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 20px; }
  .footer-grid > * + * { border-left: 0; padding-left: 0; }
}

@media (min-width: 768px) and (max-width: 960px) {
  .pricing-description, .venue-description { min-height: 3.6em; }
}

@media (max-width: 767px) {
  .hero-content { padding-bottom: max(52px, env(safe-area-inset-bottom)); }
  .hero-scrim { background: linear-gradient(0deg, rgb(5 22 15 / .82), rgb(5 22 15 / .4) 40%, transparent 62%, transparent 80%, rgb(5 22 15 / .58)); }
  .hero-media img { object-position: 46% center; }
  .hero h1 { font-size: clamp(2rem, 10.4vw, 2.875rem); }
  .hero-description { margin: 14px 0 22px; }
  .hero-location { margin-bottom: 14px; }
  .sessions-section { padding-block: 56px; }
  .pricing-cards { grid-template-columns: 1fr; gap: 16px; }
  .pricing-card { min-height: 0; padding: 28px; }
  .pricing-card h3 { margin-top: 28px; }
  .pricing-switch-spacer { height: 48px; flex-basis: 48px; margin-top: 22px; }
  .venue-card .price-line { margin-top: 28px; }
  .contact-section { padding-block: 56px; }
  .footer-content { padding-block: 28px 32px; }
  .footer-grid { gap: 24px 16px; }
  .footer-brand, .footer-contact, .footer-social-group { grid-column: 1 / -1; }
  .footer-social-group { display: flex; align-items: center; gap: 24px; }
  .footer-socials, .footer-social-group h2 { margin: 0; }
}

@media (max-width: 1023px), (max-height: 500px) and (pointer: coarse) {
  .footer-landscape { --footer-layer-bleed: 0px; }
  .experience-section { padding-block: 44px 52px; }
  .experience-heading { display: block; margin-bottom: 18px; }
  .service-tabs { margin-top: 18px; }
  .service-tabs button { padding-inline: clamp(10px, 3vw, 16px); font-size: .9rem; }
  .experience-stage { display: block; }
  .experience-photo-frame { max-height: 480px; aspect-ratio: 4 / 3; }
  .service-sheet { margin-top: 20px; padding: 0; box-shadow: none; }
  .equipment-section { display: block; min-height: 0; padding-block: 0 40px; }
  .equipment-photo { position: relative; z-index: auto; inset: auto; width: 100%; max-height: 480px; aspect-ratio: 4 / 3; }
  .equipment-photo::after { content: none; }
  .equipment-photo-shift { inset: 0; height: 100%; will-change: auto; }
  .equipment-content { flex-direction: column; align-items: stretch; gap: 20px; margin-top: 24px; text-align: left; }
  .equipment-copy h2 { color: var(--text); }
  .equipment-copy p { margin: 12px 0 0; color: var(--text-soft); }
  .equipment-prices { width: 100%; padding: 20px 12px; background: var(--frost); text-align: center; }
}
@media (max-height: 500px) and (pointer: coarse) {
  .public-site { --nav-height: 56px; }
  .hero-content { padding-block: 66px max(24px, env(safe-area-inset-bottom)); }
  .hero h1 { font-size: clamp(1.9rem, 9svh, 2.25rem); }
  .hero-location { margin-bottom: 8px; }
  .hero-description { margin: 8px 0 14px; }
  .nav-links { top: 54px; }
  .equipment-photo, .experience-photo-frame { max-height: calc(100svh - 86px); }
  .experience-section { padding-block: 24px 32px; }
  .experience-heading { display: grid; }
  .service-tabs { margin-top: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .hero-media img, .nav-links.is-open { animation: none; }
}
</style>
