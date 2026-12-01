import { getDay, parseISO } from 'date-fns'
import holidayData from '@/data/taiwan-holidays.json'

const officialMap = new Map(holidayData.records.map((record) => [record.date, record]))

function normalizeOverrides(overrides) {
  if (overrides instanceof Map) return overrides
  if (Array.isArray(overrides)) return new Map(overrides.map((item) => [item.date, item]))
  return new Map(Object.entries(overrides || {}))
}

export function getHolidayInfo(date, overrides = []) {
  const override = normalizeOverrides(overrides).get(date)
  if (override) {
    return {
      isHoliday: Boolean(override.isHoliday),
      name: override.name || (override.isHoliday ? '特殊假日' : '特殊工作日'),
      source: 'adminOverride',
    }
  }

  const official = officialMap.get(date)
  if (official) {
    return {
      isHoliday: Boolean(official.isHoliday),
      name: official.name || official.description || (official.isHoliday ? '假日' : '工作日'),
      source: 'officialCalendar',
    }
  }

  const day = getDay(parseISO(date))
  const isWeekend = day === 0 || day === 6
  return {
    isHoliday: isWeekend,
    name: isWeekend ? '週末' : '',
    source: 'weekendFallback',
  }
}

export function getHolidayDatasetMeta() {
  return {
    source: holidayData.source,
    sourceName: holidayData.sourceName,
    syncedAt: holidayData.syncedAt,
    years: holidayData.years,
    hasOfficialData: holidayData.records.length > 0,
  }
}

