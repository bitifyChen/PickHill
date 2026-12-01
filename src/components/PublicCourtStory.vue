<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight } from '@phosphor-icons/vue'
import { motion, useMotionValue, useMotionValueEvent, useScroll, useTransform } from 'motion-v'
import { ReducedMotionConfig, useShouldReduceMotion } from '@animate-ui/vue/utils/motion'
import { mobileLayoutQuery, useMediaQuery } from '@/composables/useMediaQuery'

const storyRef = ref(null)
const activeIndex = ref(0)
const reduceMotion = useShouldReduceMotion()
const isMobile = useMediaQuery(mobileLayoutQuery)
const scrollDriven = computed(() => !isMobile.value && !reduceMotion.value)

const slides = [
  { image: 'venue-map-court', highResolution: 'venue-map-court-hd', graded: true, alt: '森丘兩面有頂棚的匹克球場', title: '專業球場是真的，想打球也是真的', description: '空間規劃、標準尺寸配置，到地面材質與球體彈跳表現，每一個細節都經過專業考量，符合匹克球正式競賽，每一個細節都以匹克球運動為核心設計。' },
  { image: 'venue-map-lawn', highResolution: 'venue-map-lawn-hd', graded: true, alt: '邊境牧羊犬在草地上跑向飛盤，遠方可見麗寶摩天輪', title: '左擁300坪大草皮・右抱摩天輪美景相伴', description: '不只是活動場地，更是留下美好回憶的空間。約300坪寬敞草皮，坐擁摩天輪景觀，結合自然綠地與開闊視野，無論是親子抓周、戶外派對、企業活動，甚至浪漫求婚，都能依照不同需求打造專屬活動，讓每一場聚會都充滿驚喜。' },
  { image: 'venue-map-paving', highResolution: 'venue-map-paving-hd', graded: true, width: 1448, height: 1086, alt: '晚霞下的石板區與遠方摩天輪', title: '有空間的地方，才裝得下滿滿的歡樂', description: '不只是停車空間，更是聚會活動的最佳場地。約200坪寬敞水泥廣場，提供充足的空間規劃與多元使用方式，無論是活動租借、車聚、烤肉派對，或各式汽車社團聚會，都能自在安排，讓場地運用更加彈性便利。' },
  { image: 'venue-map-ktv', highResolution: 'venue-map-ktv-hd', graded: true, alt: 'KTV 的沙發、茶几與影音設備', title: '把KTV留給活動，把回憶留給自己。', description: '舒適的KTV包廂，提供朋友聚會、團體歡唱與輕鬆聊天的專屬空間。不論是球友相聚、親友同樂，或活動後的放鬆時光，都能盡情享受音樂與歡笑，讓每一次相聚都更加盡興' },
]

const slideStops = [0.14, 0.38, 0.62, 0.86]
const slideBoundaries = slideStops.slice(1).map((stop, index) => (slideStops[index] + stop) / 2)
const fadeRadius = 0.04

const assetUrl = (name) => `${import.meta.env.BASE_URL}images/${name}`
function slideSrcset(slide, format) {
  const standard = assetUrl(`${slide.image}.${format}`)
  if (!slide.highResolution) return standard
  return `${standard} ${slide.width ?? 1600}w, ${assetUrl(`${slide.highResolution}.${format}`)} 3200w`
}
const { scrollYProgress } = useScroll({ target: storyRef, offset: ['start start', 'end end'] })
const restScale = useMotionValue(0.86)
const mediaTransform = useTransform([scrollYProgress, restScale], ([progress, initialScale]) => {
  if (reduceMotion.value) return 'scale(1)'
  if (progress <= 0.12) return `scale(${initialScale + (progress / 0.12) * (1 - initialScale)})`
  if (progress >= 0.88) return `scale(${1 - ((progress - 0.88) / 0.12) * (1 - initialScale)})`
  return 'scale(1)'
})
const slideOpacities = slides.map((_, index) => {
  const entry = slideBoundaries[index - 1]
  const exit = slideBoundaries[index]
  return useTransform(scrollYProgress, progress => {
    if (entry !== undefined && progress < entry + fadeRadius) {
      return Math.max(0, (progress - entry + fadeRadius) / (2 * fadeRadius))
    }
    if (exit !== undefined && progress > exit - fadeRadius) {
      return Math.max(0, (exit + fadeRadius - progress) / (2 * fadeRadius))
    }
    return 1
  })
})

useMotionValueEvent(scrollYProgress, 'change', (progress) => {
  if (!scrollDriven.value) return
  const nextIndex = slideBoundaries.filter(boundary => progress >= boundary).length
  if (nextIndex !== activeIndex.value) activeIndex.value = nextIndex
})

function updateRestScale() {
  const gutter = window.innerWidth <= 767 ? 32 : 40
  restScale.set(Math.min(window.innerWidth - gutter, 1240) / window.innerWidth)
}

onMounted(() => {
  updateRestScale()
  window.addEventListener('resize', updateRestScale, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateRestScale)
})

function getSlideStyle(index) {
  if (!scrollDriven.value) return { opacity: index === activeIndex.value ? 1 : 0 }
  return { opacity: slideOpacities[index] }
}

function changeSlide(direction) {
  const nextIndex = (activeIndex.value + direction + slides.length) % slides.length
  activeIndex.value = nextIndex

  if (!scrollDriven.value || !storyRef.value) return
  const sectionTop = window.scrollY + storyRef.value.getBoundingClientRect().top
  const scrollDistance = storyRef.value.offsetHeight - window.innerHeight
  window.scrollTo({ top: sectionTop + scrollDistance * slideStops[nextIndex], behavior: 'smooth' })
}
</script>

<template>
  <ReducedMotionConfig>
    <section id="court" ref="storyRef" class="court-story">
      <figure class="court-panorama">
        <motion.div class="court-media" :style="{ transform: scrollDriven ? mediaTransform : 'none' }">
          <motion.picture
            v-for="(slide, index) in slides"
            :key="slide.image"
            class="court-picture"
            :style="getSlideStyle(index)"
            :aria-hidden="index !== activeIndex"
          >
            <source :srcset="slideSrcset(slide, 'avif')" sizes="100vw" type="image/avif" />
            <img
              :src="assetUrl(`${slide.image}.webp`)"
              :srcset="slide.highResolution ? slideSrcset(slide, 'webp') : undefined"
              :sizes="slide.highResolution ? '100vw' : undefined"
              :class="{ 'court-photo-graded': slide.graded }"
              :alt="index === activeIndex ? slide.alt : ''"
              :width="slide.width ?? 1600"
              :height="slide.height ?? 1200"
              loading="lazy"
            />
          </motion.picture>
        </motion.div>

        <figcaption class="court-panel">
          <div class="court-caption-stack" aria-live="polite">
            <motion.div
              v-for="(slide, index) in slides"
              :key="slide.title"
              class="court-caption"
              :style="getSlideStyle(index)"
              :aria-hidden="index !== activeIndex"
            >
              <h3>{{ slide.title }}</h3>
              <p>{{ slide.description }}</p>
            </motion.div>
          </div>

          <div class="court-controls" aria-label="場地介紹圖片切換">
            <button type="button" aria-label="上一張場地介紹" @click="changeSlide(-1)">
              <CaretLeft :size="18" aria-hidden="true" />
            </button>
            <span>{{ String(activeIndex + 1).padStart(2, '0') }} / {{ String(slides.length).padStart(2, '0') }}</span>
            <button type="button" aria-label="下一張場地介紹" @click="changeSlide(1)">
              <CaretRight :size="18" aria-hidden="true" />
            </button>
          </div>
        </figcaption>
      </figure>
    </section>
  </ReducedMotionConfig>
</template>

<style scoped>
.court-story {
  position: relative;
  height: 430svh;
  background: #fff;
}

.court-panorama {
  position: sticky;
  top: 0;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  margin: 0;
}

.court-media {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 16px;
  background: #dfe7e2;
  transform-origin: center;
  will-change: transform;
}

.court-picture {
  position: absolute;
  inset: 0;
  display: block;
  will-change: opacity;
}

.court-picture img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(1.08) contrast(.96) saturate(1.04);
}
.court-picture .court-photo-graded { filter: none; }

.court-panel {
  position: absolute;
  z-index: 2;
  bottom: clamp(28px, 7vh, 72px);
  left: max(24px, calc((100vw - 1240px) / 2 + 24px));
  width: min(430px, calc(100% - 48px));
  border-radius: 16px;
  padding: clamp(28px, 4vw, 48px);
  background: #fff;
  color: var(--text);
  box-shadow: 0 28px 70px rgb(19 38 30 / .18);
}

.court-caption-stack {
  display: grid;
}

.court-caption {
  grid-area: 1 / 1;
  will-change: opacity;
}

.court-caption h3 {
  margin: 0;
  font-size: clamp(1.35rem, 2.1vw, 1.95rem);
  line-height: 1.2;
}

.court-caption p {
  margin: 16px 0 0;
  color: var(--text-soft);
}

.court-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 24px;
  color: var(--text-soft);
  font-size: .72rem;
  font-variant-numeric: tabular-nums;
}

.court-controls button {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 50%;
  background: #fff;
  color: var(--text);
  cursor: pointer;
}

.court-controls button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (min-width: 768px) and ((max-width: 1200px) or (max-height: 740px)) {
  .court-panel {
    bottom: clamp(16px, 3.6svh, 32px);
    width: clamp(324px, 30vw, 390px);
    padding: clamp(18px, 3.4svh, 26px);
  }
  .court-caption h3 { font-size: clamp(1.3rem, 1.8vw, 1.55rem); }
  .court-caption p { margin-top: 10px; font-size: .88rem; line-height: 1.6; }
  .court-controls { margin-top: 14px; }
}

@media (prefers-reduced-motion: reduce) {
  .court-story {
    height: auto;
    padding-block: 64px 88px;
  }
  .court-panorama {
    position: relative;
    width: min(calc(100% - 40px), 1240px);
    height: auto;
    overflow: visible;
    margin-inline: auto;
  }
  .court-media {
    position: relative;
    inset: auto;
    height: min(620px, 62svh);
    transform: none !important;
  }
  .court-panel {
    position: relative;
    right: auto;
    bottom: auto;
    left: auto;
    width: min(430px, calc(100% - 24px));
    margin: -44px 12px 0;
  }
}

@media (max-width: 767px), (max-height: 500px) and (pointer: coarse) {
  .court-story { height: auto; padding-block: 32px 48px; scroll-margin-top: 72px; }
  .court-panorama { position: relative; width: min(100% - 32px, 640px); height: auto; overflow: visible; margin-inline: auto; }
  .court-media { position: relative; inset: auto; height: auto; aspect-ratio: 4 / 3; will-change: auto; }
  .court-panel {
    position: relative;
    inset: auto;
    width: 100%;
    margin: 0;
    padding: 20px 4px 0;
    background: transparent;
    box-shadow: none;
  }
  .court-caption h3 { font-size: 1.35rem; }
  .court-caption p { margin-top: 12px; font-size: .88rem; }
  .court-controls { margin-top: 18px; }
}
</style>
