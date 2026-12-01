import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const DATASET_PAGE = 'https://data.gov.tw/dataset/14718'
const outputPath = path.resolve('src/data/taiwan-holidays.json')
const currentYear = new Date().getFullYear()
const targetYears = [currentYear, currentYear + 1]
const knownUrls = {
  2026: 'https://www.dgpa.gov.tw/FileConversion?filename=dgpa%2Ffiles%2F202506%2Fa52331bd-a189-466b-b0f0-cae3062bbf74.csv&name=115%E5%B9%B4%E4%B8%AD%E8%8F%AF%E6%B0%91%E5%9C%8B%E6%94%BF%E5%BA%9C%E8%A1%8C%E6%94%BF%E6%A9%9F%E9%97%9C%E8%BE%A6%E5%85%AC%E6%97%A5%E6%9B%86%E8%A1%A8.csv&nfix=',
  2027: 'https://www.dgpa.gov.tw/FileConversion?filename=dgpa%2Ffiles%2F202607%2Ff538b1ff-ba60-4c63-9477-10db8e6612d1.csv&name=116%E5%B9%B4%E4%B8%AD%E8%8F%AF%E6%B0%91%E5%9C%8B%E6%94%BF%E5%BA%9C%E8%A1%8C%E6%94%BF%E6%A9%9F%E9%97%9C%E8%BE%A6%E5%85%AC%E6%97%A5%E6%9B%86%E8%A1%A8_utf8bom.csv&nfix=',
}

function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    const next = text[index + 1]
    if (char === '"' && quoted && next === '"') {
      cell += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(cell.trim())
      cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }

  if (cell || row.length) {
    row.push(cell.trim())
    rows.push(row)
  }

  const headers = rows.shift().map((header) => header.replace(/^\uFEFF/, '').toLowerCase())
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])))
}

function normalizeDate(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (digits.length !== 8) return null
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
}

function decodeHtml(value) {
  return value.replaceAll('&amp;', '&').replaceAll('&#x3D;', '=').replaceAll('&#x2F;', '/')
}

async function resolveYearUrls() {
  const envUrls = process.env.TW_HOLIDAY_DATA_URLS
    ? Object.fromEntries(process.env.TW_HOLIDAY_DATA_URLS.split(',').map((entry) => entry.split('|', 2)))
    : {}
  const urls = { ...knownUrls, ...envUrls }
  const missingYears = targetYears.filter((year) => !urls[year])
  if (!missingYears.length) return urls

  const response = await fetch(DATASET_PAGE, { headers: { 'user-agent': 'pickleball-court-booking/1.0' } })
  if (!response.ok) throw new Error(`資料集頁面 HTTP ${response.status}`)
  const html = await response.text()
  for (const year of missingYears) {
    const rocYear = year - 1911
    const resourcePattern = new RegExp(`href="([^"]*FileConversion[^"]+)"[^>]*>[\\s\\S]{0,260}?${rocYear}年中華民國政府行政機關辦公日曆表(?!_Google)`, 'i')
    const match = html.match(resourcePattern)
    if (match) urls[year] = decodeHtml(match[1])
  }
  return urls
}

async function fetchCalendar(url, year) {
  const response = await fetch(url, { headers: { 'user-agent': 'pickleball-court-booking/1.0' } })
  if (!response.ok) throw new Error(`${year} 年官方資料 HTTP ${response.status}`)
  return parseCsv(await response.text()).map((row) => {
    const date = normalizeDate(row['西元日期'] || row.date || row['日期'])
    const rawHoliday = row['是否放假'] ?? row.isholiday ?? row.holiday
    const description = row['備註'] || row.description || ''
    return {
      date,
      year,
      name: description,
      isHoliday: ['1', '2', 'true', '是'].includes(String(rawHoliday).toLowerCase()),
      category: row['星期'] || row.week || '',
      description,
    }
  }).filter((record) => record.date?.startsWith(`${year}-`))
}

async function fallbackExists() {
  try {
    const parsed = JSON.parse(await readFile(outputPath, 'utf8'))
    return Array.isArray(parsed.records) && parsed.records.length > 0
  } catch {
    return false
  }
}

try {
  const urls = await resolveYearUrls()
  const missingYears = targetYears.filter((year) => !urls[year])
  if (missingYears.length) throw new Error(`找不到 ${missingYears.join('、')} 年官方 CSV`)
  const records = (await Promise.all(targetYears.map((year) => fetchCalendar(urls[year], year))))
    .flat()
    .sort((left, right) => left.date.localeCompare(right.date))

  const expectedMinimum = targetYears.length * 365
  if (records.length < expectedMinimum) throw new Error(`官方資料筆數異常：${records.length}`)

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify({
    source: DATASET_PAGE,
    sourceName: '行政院人事行政總處政府行政機關辦公日曆表',
    syncedAt: new Date().toISOString(),
    years: targetYears,
    records,
  }, null, 2)}\n`, 'utf8')
  console.log(`[holidays] 已同步 ${records.length} 筆 ${targetYears.join('、')} 年官方資料`)
} catch (error) {
  if (await fallbackExists()) {
    console.warn(`[holidays] 官方同步失敗，沿用既有快照：${error.message}`)
    process.exit(0)
  }
  throw error
}
