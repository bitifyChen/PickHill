<script setup>
import { computed, ref, watch } from 'vue'
import { PhCaretLeft as CaretLeft, PhCaretRight as CaretRight } from '@phosphor-icons/vue'
import { useMotionValueEvent, useScroll } from 'motion-v'
import { useShouldReduceMotion } from '@animate-ui/vue/utils/motion'
import { useMediaQuery } from '@/composables/useMediaQuery'

const slides = [
  {
    image: 'venue-map-court', name: '御境球苑', alt: '森丘兩面有頂棚的匹克球場',
    title: '專業球場是真的，想打球也是真的',
    description: '兩面有頂棚的標準球場，從場地尺寸到地面彈跳，都按匹克球的需求規劃。換場時，在場邊坐下來看球。',
  },
  {
    image: 'venue-map-lawn', position: 'center 74%', name: '映輪綠境', alt: '邊境牧羊犬在草地上跑向飛盤，遠方可見麗寶摩天輪',
    title: '左擁300坪大草皮・右抱摩天輪美景相伴',
    description: '在約 300 坪的草地上，抬頭就能看見摩天輪。從親子抓周到戶外派對、企業活動或求婚，都可以一起討論布置。',
  },
  {
    image: 'venue-map-paving', name: '天際廣場', width: 1448, height: 1086, alt: '晚霞下的石板區與遠方摩天輪',
    title: '有空間的地方，才裝得下滿滿的歡樂',
    description: '約 200 坪的水泥廣場，除了停車，也能安排車聚、烤肉派對和戶外活動。告訴我們車輛與人數，一起規劃動線。',
  },
  {
    image: 'venue-map-ktv', name: '雅韻歌苑', alt: 'KTV 的沙發、茶几與影音設備',
    title: '把KTV留給活動，把回憶留給自己。',
    description: '打完球，和親友到私人 KTV 包廂接著聚。有人點歌，有人窩進沙發聊天，大家都能好好放鬆。',
  },
]

const storyRef = ref(null)
const activeIndex = ref(0)
const photoIndex = ref(0)
const loaded = ref(new Set())
const current = computed(() => slides[activeIndex.value])
const reduceMotion = useShouldReduceMotion()
const wide = useMediaQuery('(min-width: 1024px) and (min-height: 600px) and (orientation: landscape)')
const scrollDriven = computed(() => wide.value && !reduceMotion.value)
const { scrollYProgress } = useScroll({ target: storyRef, offset: ['start start', 'end end'] })
const assetUrl = (name) => `${import.meta.env.BASE_URL}images/${name}`

function slideSrcset(slide, format) {
  return `${assetUrl(slide.image)}.${format} ${slide.width ?? 1600}w, ${assetUrl(slide.image)}-hd.${format} 3200w`
}

// 慢速連線時保留上一張照片，只切到最後一次指定的場景。
watch([activeIndex, () => loaded.value.has(activeIndex.value)], ([index, ready]) => {
  if (ready) photoIndex.value = index
})

useMotionValueEvent(scrollYProgress, 'change', progress => {
  if (!scrollDriven.value) return
  activeIndex.value = Math.min(Math.floor(progress * slides.length), slides.length - 1)
})

function changeSlide(direction) {
  const nextIndex = (activeIndex.value + direction + slides.length) % slides.length
  activeIndex.value = nextIndex
  if (!scrollDriven.value || !storyRef.value) return

  // 對齊同一個固定畫框，換圖時不捲過中間的場景。
  const { top, height } = storyRef.value.getBoundingClientRect()
  const progress = (nextIndex + .5) / slides.length
  window.scrollTo({ top: window.scrollY + top + (height - window.innerHeight) * progress, behavior: 'instant' })
}

let touchStart
function startSwipe(event) {
  touchStart = event.touches.length === 1 ? event.touches[0] : null
}

function endSwipe(event) {
  if (!touchStart || event.touches.length) return
  const dx = event.changedTouches[0].clientX - touchStart.clientX
  const dy = event.changedTouches[0].clientY - touchStart.clientY
  touchStart = null
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) changeSlide(dx < 0 ? 1 : -1)
}
</script>

<template>
  <section
    id="court" ref="storyRef" class="court-story" :class="{ 'is-pinned': scrollDriven }"
    aria-label="場地介紹" @keydown.left.prevent="changeSlide(-1)" @keydown.right.prevent="changeSlide(1)"
  >
    <figure class="court-panorama">
      <div class="court-media" @touchstart.passive="startSwipe" @touchend.passive="endSwipe">
        <picture
          v-for="(slide, index) in slides" :key="slide.image"
          class="court-picture" :class="{ 'is-current': index === photoIndex }"
          :aria-hidden="index !== activeIndex"
        >
          <source :srcset="slideSrcset(slide, 'avif')" sizes="100vw" type="image/avif" />
          <img
            :src="assetUrl(`${slide.image}.webp`)" :srcset="slideSrcset(slide, 'webp')" sizes="100vw"
            :alt="slide.alt" :style="{ objectPosition: slide.position }" :width="slide.width ?? 1600" :height="slide.height ?? 1200"
            loading="lazy" decoding="async" @load="loaded.add(index)"
          />
        </picture>
      </div>
      <figcaption class="court-panel">
        <div class="court-controls">
          <span class="court-count">0{{ activeIndex + 1 }} / 0{{ slides.length }}</span>
          <span class="court-name">{{ current.name }}</span>
          <button type="button" aria-label="上一張場地介紹" @click="changeSlide(-1)"><CaretLeft :size="18" /></button>
          <button type="button" aria-label="下一張場地介紹" @click="changeSlide(1)"><CaretRight :size="18" /></button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div :key="current.image" class="court-caption">
            <h2>{{ current.title }}</h2>
            <p>{{ current.description }}</p>
          </div>
        </div>
      </figcaption>
    </figure>
  </section>
</template>

<style scoped>
.court-story { position: relative; background: #fff; scroll-margin-top: var(--nav-height); }
.court-panorama { width: 100%; margin: 0; }
.court-media { position: relative; width: 100%; aspect-ratio: 4 / 3; max-height: clamp(280px, 72svh, 900px); overflow: hidden; background: #dfe7e2; touch-action: pan-y pinch-zoom; }
.court-picture { position: absolute; inset: 0; display: block; opacity: 0; }
.court-picture.is-current { z-index: 1; opacity: 1; }
.court-picture img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 64%; }
.court-panel { position: relative; z-index: 2; max-width: 740px; padding: 18px clamp(16px, 4.5vw, 36px) 44px; margin: auto; background: #fff; color: var(--text); }
.court-controls { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--accent-strong); }
.court-count { font-size: .85rem; font-variant-numeric: tabular-nums; }
.court-name { margin-right: auto; border-left: 1px solid var(--line); padding-left: 10px; font-weight: 600; letter-spacing: .05em; }
.court-controls button { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line); color: inherit; background: #fff; }
.court-controls button:hover { background: var(--accent-soft); }
.court-caption h2 { margin: 0; font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.32; letter-spacing: -.035em; text-wrap: balance; }
.court-caption p { margin: 12px 0 0; color: var(--text-soft); font-size: 1rem; line-height: 1.72; }
.is-pinned { height: 300svh; scroll-margin-top: 0; }
.is-pinned .court-panorama { position: sticky; top: 0; height: 100svh; }
.is-pinned .court-media { height: 100%; max-height: none; aspect-ratio: auto; }
.is-pinned .court-panel {
  position: absolute;
  top: calc(var(--nav-height) + clamp(22px, 5svh, 64px));
  left: max(28px, calc((100% - 1240px) / 2));
  width: clamp(320px, 28vw, 410px);
  border-radius: 16px;
  padding: clamp(20px, 3svh, 32px);
  box-shadow: 0 20px 56px rgb(19 38 30 / .14);
}
.is-pinned .court-caption h2 { font-size: clamp(1.375rem, 1.9vw, 1.81rem); }
.is-pinned .court-caption p { font-size: clamp(.94rem, 1.15vw, 1rem); }
@media (max-height: 500px) and (min-width: 620px) {
  .court-panorama { display: grid; grid-template-columns: 1fr 1fr; align-items: stretch; }
  .court-media { height: 100%; min-height: calc(100svh - var(--nav-height)); max-height: none; aspect-ratio: auto; }
  .court-panel { margin: 0; padding: clamp(18px, 8svh, 40px) 22px 18px; }
  .court-caption h2 { font-size: 1.5rem; }
  .court-caption p { font-size: .94rem; }
}
@media (prefers-reduced-motion: no-preference) {
  .court-picture { transition: opacity 0s .5s; }
  .court-picture.is-current { transition: opacity .5s ease; }
  .court-caption { animation: caption-in .2s ease-out; }
  @keyframes caption-in { from { opacity: 0; } }
}
</style>
