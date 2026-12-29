import { describe, expect, it } from 'vitest'
import { onlySheetChanged } from './session'

const u = (s: string) => new URL(s, 'http://localhost')

describe('onlySheetChanged', () => {
  it('시트만 열고 닫으면 true', () => {
    expect(onlySheetChanged(u('/home'), u('/home?sheet=schedule'))).toBe(true)
    expect(onlySheetChanged(u('/join/photos?from=me&sheet=rules'), u('/join/photos?from=me'))).toBe(true)
  })
  it('주소가 그대로인 다시 불러오기는 false', () => {
    expect(onlySheetChanged(u('/match'), u('/match'))).toBe(false)
    expect(onlySheetChanged(u('/home?sheet=schedule'), u('/home?sheet=schedule'))).toBe(false)
  })
  it('다른 화면이나 다른 값이 바뀌면 false', () => {
    expect(onlySheetChanged(u('/home'), u('/me?sheet=rules'))).toBe(false)
    expect(onlySheetChanged(u('/join/survey/1'), u('/join/survey/1?from=me&sheet=rules'))).toBe(false)
  })
})
