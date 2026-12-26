<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { animate, AnimatePresence, motion } from 'motion-v'
import { ReducedMotionConfig, transition, useShouldReduceMotion, useTempoTransition } from '@animate-ui/vue/utils/motion'
import { PhArrowCounterClockwise, PhCaretLeft, PhCaretRight, PhMagnifyingGlassPlus, PhPlus, PhX } from '@phosphor-icons/vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { venueMapAreas, venueMapOverview } from '@/config/venueMap'

const emit = defineEmits(['contact'])
const expanded = ref(false)
const sectionRef = ref(null)
const viewportRef = ref(null)
const canvasHostRef = ref(null)
const panelRef = ref(null)
const panelScrollbarRef = ref(null)
const overviewButtonRef = ref(null)
const mobileNavigationRef = ref(null)
const photoDialogRef = ref(null)
const previewArea = shallowRef(null)
const selectedId = ref(null)
const selectedArea = computed(() => venueMapAreas.find(area => area.id === selectedId.value))
const compactMap = useMediaQuery('(max-width: 1023px), (max-height: 500px) and (pointer: coarse)')
const paragraphs = computed(() => (selectedArea.value ?? venueMapOverview).paragraphs)
const showDetails = computed(() => !compactMap.value || expanded.value)
const sceneIds = [null, ...venueMapAreas.map(area => area.id)]
const showAreaPhoto = computed(() => selectedArea.value && selectedArea.value.id !== 'private')
const imageFailed = ref(false)
const webglReady = ref(false)
const cameraMoving = ref(false)
const activityAreaIds = new Set(['court', 'lawn', 'courtside', 'ktv', 'road', 'paving'])
const mapInView = ref(false)
const pageVisible = ref(true)
const size = shallowRef({ width: 0, height: 0, mapSize: 0, centerX: 0 })
const overviewPose = { x: 0.5, y: 0.52, zoom: 1, elevation: Math.PI / 2 - .015, azimuth: 0, lift: 0 }
const pose = shallowRef({ ...overviewPose })
const projectedMarkers = shallowRef({})
const reduceMotion = useShouldReduceMotion()
const cameraTransition = useTempoTransition(() => ({ ...transition.panelHeight, duration: .9 }))
const areaTransition = useTempoTransition(() => ({ ...transition.panelHeight, duration: .56 }))
const fadeTransition = useTempoTransition(() => transition.fade)
const assetBase = `${import.meta.env.BASE_URL}images/venue-map-flat`
// 圖片版保留俯視導覽；立體版的標籤由實際鏡頭投影取得。
const azimuth = 0
const tilt = 0
const projection = {
  a: Math.cos(azimuth),
  b: Math.sin(azimuth) * Math.cos(tilt),
  c: -Math.sin(azimuth),
  d: Math.cos(azimuth) * Math.cos(tilt),
}
let venueScene
let resizeObserver, visibilityObserver, activityObserver, animation
let activityFrame = 0
let activityTime = 0
let lastActivityFrame = null
let initializing = false
let disposed = false
let lastTrigger = null
let previewTrigger = null

function photoUrl(area, format, highResolution = false) {
  return `${import.meta.env.BASE_URL}images/${area.photo.image}${highResolution ? '-hd' : ''}.${format}`
}

function previewSrcset(area, format) {
  return `${photoUrl(area, format)} ${area.photo.width ?? 1600}w, ${photoUrl(area, format, true)} 3200w`
}

async function openPhotoPreview(area, event) {
  if (photoDialogRef.value?.open) return
  previewTrigger = event.currentTarget
  previewArea.value = area
  await nextTick()
  photoDialogRef.value?.showModal()
}

function closePhotoPreview() {
  photoDialogRef.value?.close()
}

function clearPhotoPreview() {
  previewArea.value = null
  previewTrigger?.focus({ preventScroll: true })
  previewTrigger = null
}

const pixelsPerUnit = computed(() => size.value.mapSize * pose.value.zoom)
const imagePosition = computed(() => ({
  x: size.value.centerX - (projection.a * pose.value.x + projection.c * pose.value.y) * pixelsPerUnit.value,
  y: size.value.height / 2 - (projection.b * pose.value.x + projection.d * pose.value.y) * pixelsPerUnit.value,
}))
const fallbackStyle = computed(() => ({
  width: `${size.value.mapSize}px`,
  height: `${size.value.mapSize}px`,
  transform: `matrix(${projection.a * pose.value.zoom}, ${projection.b * pose.value.zoom}, ${projection.c * pose.value.zoom}, ${projection.d * pose.value.zoom}, ${imagePosition.value.x}, ${imagePosition.value.y})`,
}))

const markerLayout = computed(() => {
  const width = size.value.centerX * 2
  const height = size.value.height
  const compact = size.value.width <= 480
  const placed = []
  // 優先保留目前區域的位置，其餘標籤貼近投影點，超出鏡頭時收在可視邊緣。
  const ordered = [...venueMapAreas].sort((a, b) => Number(b.id === selectedId.value) - Number(a.id === selectedId.value))
  for (const area of ordered) {
    const [u, v] = area.point
    const screen = webglReady.value ? projectedMarkers.value[area.id] : null
    const rawX = screen?.x ?? imagePosition.value.x + (projection.a * u + projection.c * v) * pixelsPerUnit.value
    const rawY = screen?.y ?? imagePosition.value.y + (projection.b * u + projection.d * v) * pixelsPerUnit.value
    const labelWidth = (area.markerLabel || area.name).length * (compact ? 11 : 13) + (compact ? 32 : 42)
    const minX = labelWidth / 2 + 10, maxX = Math.max(minX, width - minX)
    const minY = selectedId.value ? 90 : 28, maxY = Math.max(minY, height - 28)
    const x = Math.max(minX, Math.min(maxX, rawX)), y = Math.max(minY, Math.min(maxY, rawY))
    // 小螢幕把標籤對齊同一組列，避免零散的間距讓最後一個標籤無處可放。
    const rows = Math.max(1, Math.floor((maxY - minY) / 48))
    const candidates = compact ? [] : [{ x, y }]
    for (let row = 0; row <= rows; row++) {
      const cy = minY + (maxY - minY) * row / rows
      candidates.push({ x, y: cy })
      for (let cx = minX; cx <= maxX; cx += 24) candidates.push({ x: cx, y: cy })
      candidates.push({ x: maxX, y: cy })
    }
    candidates.sort((a, b) => (a.x-x)**2 + (a.y-y)**2 - (b.x-x)**2 - (b.y-y)**2)
    const position = candidates.find(candidate => placed.every(other =>
      Math.abs(candidate.x-other.x) >= (labelWidth+other.width)/2+6 || Math.abs(candidate.y-other.y) >= 47,
    )) || { x, y }
    placed.push({ id: area.id, ...position, width: labelWidth })
  }
  return Object.fromEntries(placed.map(marker => [marker.id, marker]))
})

function markerPosition(area) {
  if (cameraMoving.value) return
  const marker = markerLayout.value[area.id]
  return {
    width: `${marker.width}px`,
    transform: `translate3d(${marker.x}px, ${marker.y}px, 0) translate(-50%, -50%)`,
  }
}

function render() {
  if (!venueScene || !size.value.mapSize) return
  venueScene.render(pose.value)
  if (cameraMoving.value) return
  projectedMarkers.value = Object.fromEntries(venueMapAreas.map(area => {
    // 活動區域的標籤移到邊緣，避免遮住球路或人物。
    const activityAnchors = { court: [.47, .38], lawn: [.79, .56], courtside: [.50, .46], ktv: [.49, .68], road: [.50, 1.065], paving: [.81, .83] }
    const anchorPoint = area.id === selectedId.value && activityAnchors[area.id]
    const anchor = anchorPoint ? { ...area, point: anchorPoint } : area
    return [area.id, venueScene.project(anchor)]
  }))
}

function stopActivity() {
  cancelAnimationFrame(activityFrame)
  activityFrame = 0
  lastActivityFrame = null
}

function syncActivity() {
  stopActivity()
  if (!venueScene) return
  const visible = activityAreaIds.has(selectedId.value)
  venueScene.setActiveArea(selectedId.value)
  venueScene.updateActivity(reduceMotion.value ? 0 : activityTime)
  render()
  if (!visible || !mapInView.value || !pageVisible.value || reduceMotion.value || previewArea.value) return
  const tick = now => {
    if (disposed || !venueScene) return
    if (lastActivityFrame !== null) activityTime += Math.min((now - lastActivityFrame) / 1000, .05)
    lastActivityFrame = now
    venueScene.updateActivity(activityTime)
    // 場景動畫不影響標籤投影，避免每幀更新 Vue 的標籤版面。
    venueScene.render(pose.value)
    activityFrame = requestAnimationFrame(tick)
  }
  activityFrame = requestAnimationFrame(tick)
}

function updatePageVisibility() {
  pageVisible.value = !document.hidden
}

function updateSize() {
  if (!viewportRef.value) return
  const { width, height } = viewportRef.value.getBoundingClientRect()
  const availableWidth = compactMap.value ? width : width - (panelRef.value?.offsetWidth || 360) - 64
  size.value = {
    width,
    height,
    mapSize: Math.max(1, Math.min(
      (availableWidth - 32) / (Math.abs(projection.a) + Math.abs(projection.c)),
      (height - 64) / (Math.abs(projection.b) + Math.abs(projection.d)),
    )),
    centerX: availableWidth / 2,
  }
  venueScene?.resize(size.value)
  render()
}

function moveCamera(area, immediate = false) {
  animation?.stop()
  const from = { ...pose.value }
  const to = area ? {
    x: area.point[0], y: area.point[1], zoom: Math.min(area.zoom, 2.2) * 1.14,
    elevation: .68,
    azimuth: { court: .8, courtside: 1.2, ktv: 1.25, lawn: .4, paving: .35, private: -.38, road: 0 }[area.id] ?? 0,
    lift: area.id === 'private' ? .65 : area.id === 'ktv' ? .38 : .18,
  } : { ...overviewPose }
  if (immediate || reduceMotion.value) {
    cameraMoving.value = false
    pose.value = to
    render()
    return
  }
  cameraMoving.value = true
  animation = animate(0, 1, {
    ...(area && from.zoom > 1.1 ? areaTransition.value : cameraTransition.value),
    onUpdate: progress => {
      pose.value = {
        x: from.x + (to.x - from.x) * progress,
        y: from.y + (to.y - from.y) * progress,
        zoom: from.zoom + (to.zoom - from.zoom) * progress,
        elevation: from.elevation + (to.elevation - from.elevation) * progress,
        azimuth: from.azimuth + (to.azimuth - from.azimuth) * progress,
        lift: from.lift + (to.lift - from.lift) * progress,
      }
      render()
    },
    onComplete: () => {
      cameraMoving.value = false
      render()
    },
  })
}

function selectArea(area, event) {
  lastTrigger = event?.currentTarget instanceof HTMLButtonElement ? event.currentTarget : null
  selectedId.value = area.id
  moveCamera(area)
}

async function resetView(restoreFocus = false, immediate = false) {
  selectedId.value = null
  moveCamera(null, immediate)
  if (restoreFocus) {
    await nextTick()
    const overviewControl = compactMap.value ? mobileNavigationRef.value?.querySelector('select') : overviewButtonRef.value
    const trigger = lastTrigger?.isConnected && lastTrigger.getClientRects().length ? lastTrigger : overviewControl
    trigger?.focus({ preventScroll: true })
  }
}

async function browseArea(id) {
  if (id === selectedId.value) return
  const area = venueMapAreas.find(item => item.id === id)
  if (area) selectArea(area)
  else resetView()

  await nextTick()
  const viewport = viewportRef.value
  const navigation = mobileNavigationRef.value
  if (!viewport || !navigation) return
  const mapTop = viewport.getBoundingClientRect().top
  if (mapTop < navigation.getBoundingClientRect().bottom - 1 || mapTop >= window.innerHeight) {
    viewport.scrollIntoView({ block: 'start', behavior: reduceMotion.value ? 'instant' : 'smooth' })
  }
}

function stepArea(direction) {
  const index = sceneIds.indexOf(selectedId.value)
  return browseArea(sceneIds[(index + direction + sceneIds.length) % sceneIds.length])
}

function selectFromMap(event) {
  if (event.target.closest('button') || !pixelsPerUnit.value) return
  const bounds = viewportRef.value.getBoundingClientRect()
  if (webglReady.value) {
    const areaId = venueScene.pick(event.clientX - bounds.left, event.clientY - bounds.top)
    const area = venueMapAreas.find(item => item.id === areaId)
    if (area) selectArea(area)
    else resetView()
    return
  }
  const projectedX = (event.clientX - bounds.left - imagePosition.value.x) / pixelsPerUnit.value
  const projectedY = (event.clientY - bounds.top - imagePosition.value.y) / pixelsPerUnit.value
  const determinant = projection.a * projection.d - projection.b * projection.c
  const x = (projection.d * projectedX - projection.c * projectedY) / determinant
  const y = (projection.a * projectedY - projection.b * projectedX) / determinant
  const area = venueMapAreas.find(({ bounds: [left, top, right, bottom] }) => x >= left && x <= right && y >= top && y <= bottom)
  if (area) selectArea(area)
  else resetView()
}

function disposeScene() {
  stopActivity()
  webglReady.value = false
  venueScene?.dispose()
  venueScene = null
}

function handleContextLost(event) {
  event.preventDefault()
  disposeScene()
}

async function initializeScene() {
  if (initializing || disposed) return
  initializing = true
  try {
    const [THREE, { createVenueMapScene }] = await Promise.all([import('three'), import('./venueMapScene')])
    if (disposed) return
    venueScene = createVenueMapScene(THREE, canvasHostRef.value, venueMapAreas, handleContextLost)
    updateSize()
    webglReady.value = true
  } catch {
    // 不支援 WebGL 或載入失敗時，保留可點選與縮放的圖片版本。
    disposeScene()
  }
}

watch(reduceMotion, value => {
  if (value) moveCamera(selectedArea.value, true)
})

watch(compactMap, updateSize, { flush: 'post' })

watch(selectedId, id => {
  expanded.value = false
  if (id === 'paving') activityTime = 0
  panelScrollbarRef.value?.setScrollTop(0)
})

watch([selectedId, webglReady, mapInView, pageVisible, reduceMotion, previewArea], syncActivity)

onMounted(() => {
  updatePageVisibility()
  document.addEventListener('visibilitychange', updatePageVisibility)
  updateSize()
  resizeObserver = new ResizeObserver(updateSize)
  resizeObserver.observe(viewportRef.value)
  resizeObserver.observe(panelRef.value)
  visibilityObserver = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) initializeScene()
    else if (!compactMap.value && selectedId.value && !sectionRef.value.contains(document.activeElement)) resetView(false, true)
  }, { rootMargin: '160px' })
  visibilityObserver.observe(sectionRef.value)
  activityObserver = new IntersectionObserver(([entry]) => {
    mapInView.value = entry.isIntersecting
  })
  activityObserver.observe(viewportRef.value)
})

onBeforeUnmount(() => {
  disposed = true
  animation?.stop()
  resizeObserver?.disconnect()
  visibilityObserver?.disconnect()
  activityObserver?.disconnect()
  document.removeEventListener('visibilitychange', updatePageVisibility)
  disposeScene()
})
</script>

<template>
  <section id="venue-map" ref="sectionRef" class="venue-map-section" aria-labelledby="venue-map-title" @keydown.esc.prevent="resetView(true)">
    <div class="shell">
      <header class="map-heading">
        <h2 id="venue-map-title">場地導覽</h2>
        <p>點選地圖上的區域，看看每個空間。</p>
      </header>

      <div class="map-area-nav public-option-tabs" aria-label="選擇場地區域">
        <button ref="overviewButtonRef" type="button" :aria-pressed="!selectedId" @click="resetView()">全區導覽</button>
        <button v-for="area in venueMapAreas" :key="area.id" type="button" :aria-pressed="selectedId === area.id" aria-controls="venue-map-description" @click="selectArea(area, $event)">{{ area.name }}</button>
      </div>

      <div ref="mobileNavigationRef" class="map-mobile-nav" role="group" aria-label="切換地圖場景">
        <button type="button" aria-label="上一個場景" @click="stepArea(-1)">
          <PhCaretLeft :size="18" aria-hidden="true" />
        </button>
        <select :value="selectedId ?? ''" aria-label="選擇場地區域" aria-controls="venue-map-description" @change="browseArea($event.target.value || null)">
          <option value="">全區導覽</option>
          <option v-for="area in venueMapAreas" :key="area.id" :value="area.id">{{ area.name }}</option>
        </select>
        <button type="button" aria-label="下一個場景" @click="stepArea(1)">
          <PhCaretRight :size="18" aria-hidden="true" />
        </button>
      </div>

      <div :class="['map-stage', { 'has-selection': selectedId }]">
        <div ref="viewportRef" class="map-viewport" role="group" aria-label="森丘場地互動地圖" @click="selectFromMap">
          <picture v-show="!webglReady && !imageFailed" class="map-fallback" :style="fallbackStyle">
            <source :srcset="`${assetBase}.avif`" type="image/avif">
            <img :src="`${assetBase}.webp`" width="1254" height="1254" loading="lazy" decoding="async" alt="森丘場地示意圖：左側由上而下為球場、場旁休息區、KTV 與私人區域；右側為草地與石板區，前方為道路。" @error="imageFailed = true">
          </picture>
          <div v-show="webglReady" ref="canvasHostRef" class="map-canvas"></div>
          <div v-if="imageFailed && !webglReady" class="map-image-error" role="status">地圖暫時無法顯示，仍可透過上方選項閱讀各區介紹。</div>
          <div v-if="size.width && (!imageFailed || webglReady)" :class="['map-markers', { 'is-moving': cameraMoving }]">
            <span
              v-for="area in venueMapAreas"
              :key="area.id"
              class="map-marker-anchor"
              :style="markerPosition(area)"
            >
              <button
                type="button"
                :class="['map-marker', { 'is-selected': selectedId === area.id, 'is-muted': selectedId && selectedId !== area.id }]"
                :aria-label="`查看${area.name}介紹`"
                :aria-pressed="selectedId === area.id"
                aria-controls="venue-map-description"
                @click.stop="selectArea(area, $event)"
              >
                <PhPlus :size="14" aria-hidden="true" />
                <span>{{ area.markerLabel || area.name }}</span>
              </button>
            </span>
          </div>
        </div>

        <button v-if="selectedId" class="map-reset" type="button" @click="resetView(true)">
          <PhArrowCounterClockwise :size="17" aria-hidden="true" /> 返回全圖
        </button>

        <aside id="venue-map-description" ref="panelRef" class="map-detail" aria-label="區域介紹">
          <el-scrollbar ref="panelScrollbarRef" class="map-detail-scroll" :tabindex="compactMap ? undefined : 0" :native="compactMap" :always="!compactMap">
            <ReducedMotionConfig>
              <div class="map-detail-content" aria-live="polite" aria-atomic="true">
                <AnimatePresence mode="wait" :initial="false">
                  <motion.div
                    :key="compactMap ? 'compact' : selectedId || 'overview'"
                    :initial="{ opacity: 0 }"
                    :animate="{ opacity: 1, transition: fadeTransition }"
                    :exit="{ opacity: 0, transition: fadeTransition }"
                  >
                    <template v-if="selectedArea">
                      <button
                        v-if="showAreaPhoto"
                        type="button"
                        class="map-photo-trigger"
                        aria-haspopup="dialog"
                        :aria-label="`放大預覽${selectedArea.name}照片`"
                        @click="openPhotoPreview(selectedArea, $event)"
                      >
                        <picture v-if="selectedArea.photo" :key="selectedArea.id">
                          <source :srcset="photoUrl(selectedArea, 'avif')" type="image/avif">
                          <img :src="photoUrl(selectedArea, 'webp')" alt="" :width="selectedArea.photo.width ?? 1600" :height="selectedArea.photo.height ?? 1200" loading="lazy" decoding="async">
                        </picture>
                        <span v-else class="map-photo-placeholder" aria-hidden="true">照片待補</span>
                        <span class="map-photo-zoom" aria-hidden="true"><PhMagnifyingGlassPlus :size="20" /></span>
                      </button>
                      <header class="map-detail-identity">
                        <div :class="['map-detail-heading-line', { 'has-number': selectedArea.number }]">
                          <span v-if="selectedArea.number" class="map-detail-number">{{ selectedArea.number }}</span>
                          <span v-if="selectedArea.number" class="map-detail-divider" aria-hidden="true"></span>
                          <div class="map-detail-name-group">
                            <h3>{{ selectedArea.name }}</h3>
                            <p v-if="selectedArea.englishName" class="map-detail-english">{{ selectedArea.englishName }}</p>
                            <p v-if="selectedArea.descriptor" class="map-detail-category">{{ selectedArea.descriptor }}</p>
                          </div>
                        </div>
                      </header>
                      <p class="map-detail-intro">{{ selectedArea.subtitle }}</p>
                      <a v-if="selectedArea.id === 'court'" href="#availability" class="button-primary map-cta">查看場次</a>
                      <button
                        v-else-if="selectedArea.number" type="button" class="button-primary map-cta"
                        @click="emit('contact', `您好，想詢問森丘「${selectedArea.name}」的場地安排與費用。`)"
                      >
                        詢問這個空間
                      </button>
                    </template>
                    <template v-else>
                      <h3>{{ venueMapOverview.title }}</h3>
                      <p class="map-overview-english">{{ venueMapOverview.englishLine }}</p>
                      <p class="map-detail-intro">{{ venueMapOverview.subtitle }}</p>
                    </template>
                    <p class="map-detail-paragraph">{{ paragraphs[0] }}</p>
                    <button
                      v-if="compactMap && paragraphs.length > 1" type="button" class="map-detail-toggle"
                      :aria-expanded="expanded" aria-controls="map-more" @click="expanded = !expanded"
                    >
                      {{ expanded ? '收起介紹 −' : '閱讀完整介紹 ＋' }}
                    </button>
                    <div v-show="showDetails" id="map-more">
                      <p v-for="paragraph in paragraphs.slice(1)" :key="paragraph" class="map-detail-paragraph">{{ paragraph }}</p>
                      <p v-if="!selectedArea" class="map-overview-closing">{{ venueMapOverview.closingLine }}</p>
                    </div>
                    <div v-if="selectedArea?.suitableActivities" class="map-detail-suitable">
                      <h4>適合活動</h4>
                      <ul>
                        <li v-for="activity in selectedArea.suitableActivities" :key="activity">{{ activity }}</li>
                      </ul>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </ReducedMotionConfig>
          </el-scrollbar>
        </aside>
      </div>
      <p class="map-caption">場地配置示意，建物外觀與植栽以現場為準。</p>
    </div>
  </section>

  <Teleport to="body">
    <dialog
      ref="photoDialogRef"
      class="map-photo-dialog"
      aria-labelledby="map-photo-title"
      @click.self="closePhotoPreview"
      @close="clearPhotoPreview"
    >
      <div v-if="previewArea" class="map-photo-preview">
        <header>
          <h2 id="map-photo-title">{{ previewArea.name }}</h2>
          <button type="button" aria-label="關閉照片預覽" autofocus @click="closePhotoPreview"><PhX :size="20" /></button>
        </header>
        <picture v-if="previewArea.photo">
          <source :srcset="previewSrcset(previewArea, 'avif')" sizes="(max-width: 932px) calc(100vw - 56px), 852px" type="image/avif">
          <img :src="photoUrl(previewArea, 'webp')" :srcset="previewSrcset(previewArea, 'webp')" sizes="(max-width: 932px) calc(100vw - 56px), 852px" :alt="previewArea.photo.alt" :width="previewArea.photo.width ?? 1600" :height="previewArea.photo.height ?? 1200" decoding="async">
        </picture>
        <div v-else class="map-photo-placeholder">照片待補</div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.venue-map-section { padding-block: clamp(40px, 5vw, 72px); scroll-margin-top: 88px; }
.map-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; margin-bottom: 24px; }
.map-heading h2 { margin: 0; font-size: var(--public-section-title-size); line-height: 1.2; letter-spacing: -.045em; }
.map-heading p { margin: 0; color: var(--text-soft); font-size: var(--public-section-body-size); }
.map-area-nav { padding-bottom: 16px; }
.map-mobile-nav { display: none; }
.map-stage { position: relative; overflow: hidden; border-radius: 16px; background: #edf2ef; isolation: isolate; }
.map-viewport { position: relative; height: clamp(540px, 75svh, 680px); overflow: hidden; touch-action: pan-y; }
.map-fallback { position: absolute; top: 0; left: 0; display: block; max-width: none; transform-origin: 0 0; pointer-events: none; }
.map-fallback img { display: block; width: 100%; height: 100%; max-width: none; }
.map-canvas { position: absolute; inset: 0; }
.map-canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.map-markers { position: absolute; inset: 0; opacity: 1; pointer-events: none; transition: opacity 200ms cubic-bezier(.23, 1, .32, 1); }
.map-markers.is-moving { opacity: 0; transition: none; }
.map-markers.is-moving .map-marker { pointer-events: none; }
.map-markers.is-moving .map-marker { pointer-events: none; }
.map-marker-anchor { position: absolute; top: 0; left: 0; transition: none; }
.map-marker { display: flex; align-items: center; justify-content: center; gap: 5px; width: 100%; min-height: 40px; padding: 7px 12px; border: 1px solid rgb(25 74 54 / .15); border-radius: 999px; background: rgb(255 255 255 / .96); color: var(--accent-strong); box-shadow: 0 3px 12px rgb(19 38 30 / .1); font-size: .76rem; font-weight: 600; white-space: nowrap; pointer-events: auto; transition: background-color 180ms ease, border-color 180ms ease; }
.map-marker.is-muted { background: rgb(244 247 242 / .78); color: #53665a; border-color: rgb(74 99 80 / .12); box-shadow: none; font-weight: 500; }
.map-marker:active { transform: none; }
.map-marker.is-selected { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }
.map-detail { position: absolute; top: 50%; right: 28px; display: flex; flex-direction: column; width: clamp(310px, 31%, 380px); max-height: calc(100% - 48px); overflow: hidden; transform: translateY(-50%); border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.map-detail-scroll { display: flex; flex-direction: column; min-height: 0; height: auto; }
.map-detail-scroll :deep(.el-scrollbar__wrap) { min-height: 0; height: auto; }
.map-detail-scroll :deep(.el-scrollbar__wrap:focus-visible) { outline: 2px solid var(--accent-strong); outline-offset: -3px; }
.map-detail-content { padding: 28px; }
.map-photo-trigger { position: relative; display: block; width: 100%; aspect-ratio: 16 / 9; padding: 0; margin-bottom: 16px; overflow: hidden; border: 0; border-radius: 10px; background: #e3ebe4; cursor: zoom-in; }
.map-photo-trigger picture, .map-photo-trigger img { display: block; width: 100%; height: 100%; }
.map-photo-trigger img { object-fit: cover; }
.map-photo-placeholder { display: grid; width: 100%; place-items: center; background: #e3ebe4; color: #40594d; font-size: .84rem; }
.map-photo-trigger .map-photo-placeholder { height: 100%; }
.map-photo-zoom { position: absolute; right: 10px; bottom: 10px; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: #fff; color: #194a36; }
.map-photo-dialog { width: min(calc(100% - 32px), 900px); max-height: calc(100dvh - 32px); margin: auto; padding: 0; border: 0; border-radius: 16px; background: #fff; color: #13261e; }
.map-photo-dialog::backdrop { background: rgb(9 24 17 / .72); }
.map-photo-preview { padding: clamp(12px, 3vw, 24px); }
.map-photo-preview header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.map-photo-preview h2 { margin: 0; font-size: 1.15rem; }
.map-photo-preview button { display: grid; flex: 0 0 40px; width: 40px; height: 40px; place-items: center; padding: 0; border: 0; border-radius: 50%; background: #edf2ef; color: #194a36; }
.map-photo-preview img { display: block; width: 100%; height: auto; max-height: calc(100dvh - 140px); object-fit: contain; }
.map-photo-preview .map-photo-placeholder { aspect-ratio: 16 / 9; max-height: calc(100dvh - 140px); border-radius: 10px; }
:global(body:has(.map-photo-dialog[open])) { overflow: hidden; }
.map-detail-identity { margin: 2px 0 18px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
.map-detail-heading-line.has-number { display: grid; grid-template-columns: 35px 1px minmax(0, 1fr); align-items: start; column-gap: 11px; }
.map-detail-number { padding-top: 9px; color: var(--accent-strong); font-family: 'Cormorant Garamond', Georgia, serif; font-size: .82rem; font-weight: 600; letter-spacing: .14em; line-height: 1.45; }
.map-detail-divider { width: 1px; height: 54px; background: rgb(25 74 54 / .28); }
.map-detail-name-group { min-width: 0; }
.map-detail h3 { margin: 0 0 10px; color: var(--text); font-size: clamp(1.25rem, 1.8vw, 1.55rem); line-height: 1.4; letter-spacing: -.025em; }
.map-detail-identity h3 { margin: 0; font-size: clamp(1.5rem, 2.1vw, 1.8rem); line-height: 1.15; }
.map-detail-english { margin: 5px 0 0; color: var(--accent-strong); font-family: 'Cormorant Garamond', Georgia, serif; font-size: 1.02rem; font-weight: 600; letter-spacing: .12em; line-height: 1.15; text-transform: uppercase; }
.map-detail-category { margin: 5px 0 0; color: var(--text-soft); font-size: .8rem; line-height: 1.35; }
.map-detail-intro { margin: 0 0 18px; color: var(--accent-strong); font-size: .88rem; line-height: 1.6; }
.map-detail-paragraph { margin: 0 0 16px; color: var(--text-soft); font-size: .86rem; line-height: 1.9; text-wrap: pretty; }
.map-detail-paragraph:last-child { margin-bottom: 0; }
.map-overview-english { margin: -4px 0 18px; color: var(--text-soft); font-family: 'Cormorant Garamond', Georgia, serif; font-size: .78rem; letter-spacing: .02em; line-height: 1.6; }
.map-overview-closing { margin: 22px 0 0; color: var(--accent-strong); font-size: .9rem; font-weight: 600; line-height: 1.7; }
.map-cta { width: 100%; margin-bottom: 20px; }
.map-detail-toggle { display: block; min-height: 44px; margin: -10px 0 8px; padding: 0; border: none; background: none; color: var(--accent-strong); font-size: .9rem; font-weight: 600; }
.map-detail-suitable { margin-top: 20px; }
.map-detail-suitable h4 { margin: 0 0 9px; color: var(--accent-strong); font-size: .78rem; font-weight: 600; }
.map-detail-suitable ul { display: flex; flex-wrap: wrap; gap: 7px; margin: 0; padding: 0; list-style: none; }
.map-detail-suitable li { padding: 5px 10px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-strong); font-size: .75rem; line-height: 1.4; }
.map-reset { position: absolute; top: 18px; left: 18px; z-index: 2; display: flex; align-items: center; gap: 7px; min-height: 40px; border: 1px solid var(--line); border-radius: 999px; padding: 8px 15px; background: #fff; color: var(--accent-strong); font-size: .82rem; }
.map-caption { margin: 12px 0 0; color: var(--text-soft); font-size: .75rem; text-align: right; }
.map-image-error { position: absolute; inset: 35% 42% auto 5%; line-height: 1.8; color: var(--text-soft); }
button:focus-visible { outline: 2px solid var(--accent-strong); outline-offset: 3px; }
@media (hover: hover) and (pointer: fine) {
  .map-marker:not(.is-selected):hover, .map-reset:hover { background: var(--accent-soft); }
}
@media (max-width: 1100px) and (min-width: 1024px) {
  .map-detail { right: 20px; }
  .map-detail-content { padding-inline: 24px; }
  .map-marker { gap: 3px; padding-inline: 9px; font-size: .7rem; }
}
@media (max-width: 1023px), (max-height: 500px) and (pointer: coarse) {
  .map-heading { align-items: flex-start; flex-direction: column; gap: 12px; }
  .map-area-nav { display: none; }
  .map-mobile-nav { position: sticky; top: var(--nav-height); z-index: 3; display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px; gap: 8px; padding-block: 8px; background: #fff; }
  .map-mobile-nav button, .map-mobile-nav select { min-width: 0; min-height: 44px; border: 1px solid var(--line); border-radius: 10px; background: #fff; color: var(--accent-strong); }
  .map-mobile-nav button { display: grid; place-items: center; padding: 0; }
  .map-mobile-nav select { padding-inline: 12px; background: var(--accent-soft); font-size: 1rem; font-weight: 600; }
  .map-viewport { height: clamp(280px, min(80vw, 66svh), 520px); scroll-margin-top: calc(var(--nav-height) + 60px); }
  .map-detail { position: relative; top: auto; right: auto; width: auto; max-height: none; margin: 0 20px 20px; transform: none; }
  .map-detail-scroll :deep(.el-scrollbar__wrap) { overflow: visible; }
  .map-detail h3 { font-size: 1.35rem; }
  .map-detail-paragraph { font-size: .96rem; line-height: 1.75; }
  .map-photo-trigger { max-height: 320px; }
  .map-marker, .map-reset { min-height: 44px; }
  .map-detail-english { letter-spacing: .085em; }
  .map-image-error { inset: 35% 10% auto; text-align: center; }
}
@media (max-width: 480px) {
  .map-marker { gap: 3px; padding-inline: 7px; font-size: .65rem; }
  .map-marker svg { width: 12px; }
  .map-detail { margin: 0 12px 12px; }
  .map-detail-content { padding: 16px; }
  .map-detail h3 { margin-top: 10px; }
  .map-detail-identity h3 { margin-top: 0; }
  .map-caption { text-align: left; line-height: 1.6; }
}
@media (max-height: 500px) and (pointer: coarse) {
  .map-viewport { height: max(260px, calc(100svh - var(--nav-height) - 60px)); }
}
</style>
