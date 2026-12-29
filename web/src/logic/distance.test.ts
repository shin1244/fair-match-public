import { describe, expect, it } from 'vitest'
import type { Region } from '../api/types'
import { distanceOptions, placeholderOptions, regionTabs, scopeLabel, shortSido } from './distance'

const r = (code: string, name: string, sido: string): Region => ({
  code,
  name,
  sido_name: sido,
  short_name: name.split(' ').pop()!,
})
const bundang = r('41135', '성남시 분당구', '경기도')
const sujeong = r('41131', '성남시 수정구', '경기도')
const gangnam = r('11680', '강남구', '서울특별시')
const yeonsu = r('28185', '연수구', '인천광역시')

const season = {
  region_scope: [
    { sido_code: '11', sido_name: '서울특별시' },
    { sido_code: '41', sido_name: '경기도' },
    { sido_code: '28', sido_name: '인천광역시' },
  ],
}

describe('거리 선택지', () => {
  it('시도 이름 줄이기와 범위 이름', () => {
    expect(shortSido('서울특별시')).toBe('서울')
    expect(shortSido('경기도')).toBe('경기')
    expect(shortSido('인천광역시')).toBe('인천')
    expect(scopeLabel(season)).toBe('서울·경기·인천')
  })

  it('단계 순서대로, 5단계는 시군구 없이 범위 이름으로', () => {
    const options = distanceOptions(
      {
        origin: bundang,
        levels: [
          { level: 5, label: '멀어도 좋아요', all_regions: true, regions: [] },
          { level: 1, label: '가까운 게 좋아요', all_regions: false, regions: [bundang] },
          { level: 2, label: '이웃 동네까지 괜찮아요', all_regions: false, regions: [bundang, sujeong, bundang] },
        ],
      },
      '서울·경기·인천',
    )
    expect(options).toEqual([
      { level: 1, label: '가까운 게 좋아요', note: '같은 구', regions: ['분당구'] },
      { level: 2, label: '이웃 동네까지 괜찮아요', note: '맞닿은 구', regions: ['분당구', '수정구'] },
      { level: 5, label: '멀어도 좋아요', note: '서울·경기·인천 어디든', regions: null },
    ])
  })

  it('지낼 곳 탭은 시즌 범위 순서, 안은 가나다순', () => {
    const tabs = regionTabs([bundang, yeonsu, sujeong, gangnam], season)
    expect(tabs.map((t) => t.label)).toEqual(['서울', '경기', '인천'])
    expect(tabs[1]!.regions.map((x) => x.name)).toEqual(['성남시 분당구', '성남시 수정구'])
  })

  it('목록에 없는 시도는 탭을 만들지 않음', () => {
    expect(regionTabs([gangnam], season).map((t) => t.label)).toEqual(['서울'])
  })
})

describe('placeholderOptions', () => {
  it('지낼 곳을 고르기 전에도 다섯 단계를 이름과 함께 보여 준다', () => {
    const o = placeholderOptions('서울·경기·인천')
    expect(o.map((x) => x.level)).toEqual([1, 2, 3, 4, 5])
    expect(o[0]).toEqual({ level: 1, label: '가까운 게 좋아요', note: '같은 구', regions: null })
    expect(o[4]).toEqual({ level: 5, label: '멀어도 좋아요', note: '서울·경기·인천 어디든', regions: null })
  })
})
