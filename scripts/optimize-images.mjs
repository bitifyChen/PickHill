import { mkdir, access } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const root = process.cwd()
const sourceDir = path.join(root, 'src/assets/images/source')
const outputDir = path.join(root, 'public/images')

const assets = [
  { name: 'hero', width: 1920, height: 1080, position: 'centre' },
  { name: 'hero-venue', width: 1920, height: 1440, position: 'centre' },
  { name: 'hero-venue-hd', source: 'hero-venue', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88 },
  { name: 'court', width: 1600, height: 1200, position: 'centre' },
  { name: 'social', width: 1200, height: 1500, position: 'centre' },
  { name: 'equipment', width: 1400, height: 1050, position: 'centre' },
  { name: 'venue-standard', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-lawn', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-lihpao', width: 1600, height: 1200, position: 'centre' },
  { name: 'service-afternoon-tea', width: 1600, height: 1200, position: 'centre' },
  { name: 'service-food-truck', width: 1600, height: 1200, position: 'centre' },
  { name: 'service-drinks', width: 1600, height: 1200, position: 'centre' },
  { name: 'footer-landscape', width: 1920, height: 640, position: 'centre' },
  { name: 'footer-far', width: 1920, height: 640, position: 'centre' },
  { name: 'footer-middle', width: 1920, height: 640, position: 'centre' },
  { name: 'footer-front', width: 1920, height: 640, position: 'centre' },
  { name: 'line-app-icon', width: 256, height: 256, position: 'centre' },
  { name: 'venue-map', width: 1600, height: 1600, position: 'centre' },
  { name: 'venue-map-flat', width: 1600, height: 1600, position: 'centre' },
  { name: 'venue-map-court', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-map-court-hd', source: 'venue-map-court', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88 },
  { name: 'venue-map-courtside', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-map-courtside-hd', source: 'venue-map-courtside', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88 },
  { name: 'venue-map-lawn', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-map-lawn-hd', source: 'venue-map-lawn', width: 3200, height: 2400, position: 'centre' },
  { name: 'venue-map-ktv', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-map-ktv-hd', source: 'venue-map-ktv', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88 },
  { name: 'venue-map-paving', width: 1448, height: 1086, position: 'centre', avifQuality: 66, webpQuality: 88 },
  { name: 'venue-map-paving-hd', source: 'venue-map-paving', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88, allowEnlargement: true },
  { name: 'venue-map-road', width: 1600, height: 1200, position: 'centre' },
  { name: 'venue-map-road-hd', source: 'venue-map-road', width: 3200, height: 2400, position: 'centre', avifQuality: 66, webpQuality: 88 },
]

await mkdir(outputDir, { recursive: true })

for (const asset of assets) {
  const input = path.join(sourceDir, `${asset.source ?? asset.name}.png`)
  try {
    await access(input)
  } catch {
    console.warn(`[images] 略過缺少的來源：${input}`)
    continue
  }

  const pipeline = sharp(input).resize(asset.width, asset.height, {
    fit: 'cover',
    position: asset.position,
    withoutEnlargement: !asset.allowEnlargement,
  })

  await pipeline.clone().webp({ quality: asset.webpQuality ?? 82, smartSubsample: true }).toFile(path.join(outputDir, `${asset.name}.webp`))
  await pipeline.clone().avif({ quality: asset.avifQuality ?? 55, effort: 5 }).toFile(path.join(outputDir, `${asset.name}.avif`))
  console.log(`[images] ${asset.name} 已輸出 WebP 與 AVIF`)
}
