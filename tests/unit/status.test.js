import { describe, expect, it } from 'vitest'
import { canTransitionStatus, getAllowedStatuses, USER_ROLES } from '@/domain/constants'

describe('訂單狀態流程', () => {
  it('管理員與工作人員新增訂單預設為未付款', () => {
    expect(getAllowedStatuses(null, USER_ROLES.ADMIN)).toEqual(['unpaid'])
    expect(getAllowedStatuses(null, USER_ROLES.STAFF)).toEqual(['unpaid'])
  })

  it('staff 只能依正常流程前進或作廢', () => {
    expect(getAllowedStatuses('unconfirmed', USER_ROLES.STAFF)).toEqual(['unpaid', 'void'])
    expect(canTransitionStatus('unpaid', 'confirmed', USER_ROLES.STAFF)).toBe(true)
    expect(canTransitionStatus('confirmed', 'unpaid', USER_ROLES.STAFF)).toBe(false)
    expect(canTransitionStatus('completed', 'void', USER_ROLES.STAFF)).toBe(false)
  })

  it('admin 可例外修正所有狀態', () => {
    expect(canTransitionStatus('void', 'confirmed', USER_ROLES.ADMIN)).toBe(true)
    expect(canTransitionStatus('completed', 'unconfirmed', USER_ROLES.ADMIN)).toBe(true)
  })
})
