// 목 서버가 쓰는 수도권 시군구 예시 목록과 거리 단계.
// 실제 목록과 거리 단계는 서버의 regions·region_reach 표에 운영자가 넣습니다(db/migrations/0001).
// 코드는 행정표준코드 시군구 5자리입니다. 2026-07-01 인천 개편으로 생긴 제물포구·영종구·서해구·검단구와
// 2026-02 화성시 일반구 4개는 코드를 확인하지 못해 이 예시에서 뺐습니다.
import type { Region, RegionReach } from '../api/types'

const SIDO = { '11': '서울특별시', '28': '인천광역시', '41': '경기도' } as const

// [코드, 이름]. 구가 있는 시는 '시 이름 + 구 이름'으로 적습니다.
const LIST: [string, string][] = [
  ['11110', '종로구'], ['11140', '중구'], ['11170', '용산구'], ['11200', '성동구'], ['11215', '광진구'],
  ['11230', '동대문구'], ['11260', '중랑구'], ['11290', '성북구'], ['11305', '강북구'], ['11320', '도봉구'],
  ['11350', '노원구'], ['11380', '은평구'], ['11410', '서대문구'], ['11440', '마포구'], ['11470', '양천구'],
  ['11500', '강서구'], ['11530', '구로구'], ['11545', '금천구'], ['11560', '영등포구'], ['11590', '동작구'],
  ['11620', '관악구'], ['11650', '서초구'], ['11680', '강남구'], ['11710', '송파구'], ['11740', '강동구'],
  ['28177', '미추홀구'], ['28185', '연수구'], ['28200', '남동구'], ['28237', '부평구'], ['28245', '계양구'],
  ['28710', '강화군'], ['28720', '옹진군'],
  ['41111', '수원시 장안구'], ['41113', '수원시 권선구'], ['41115', '수원시 팔달구'], ['41117', '수원시 영통구'],
  ['41131', '성남시 수정구'], ['41133', '성남시 중원구'], ['41135', '성남시 분당구'], ['41150', '의정부시'],
  ['41171', '안양시 만안구'], ['41173', '안양시 동안구'], ['41192', '부천시 원미구'], ['41194', '부천시 소사구'],
  ['41196', '부천시 오정구'], ['41210', '광명시'], ['41220', '평택시'], ['41250', '동두천시'],
  ['41271', '안산시 상록구'], ['41273', '안산시 단원구'], ['41281', '고양시 덕양구'], ['41285', '고양시 일산동구'],
  ['41287', '고양시 일산서구'], ['41290', '과천시'], ['41310', '구리시'], ['41360', '남양주시'],
  ['41370', '오산시'], ['41390', '시흥시'], ['41410', '군포시'], ['41430', '의왕시'], ['41450', '하남시'],
  ['41461', '용인시 처인구'], ['41463', '용인시 기흥구'], ['41465', '용인시 수지구'], ['41480', '파주시'],
  ['41500', '이천시'], ['41550', '안성시'], ['41570', '김포시'], ['41610', '광주시'], ['41630', '양주시'],
  ['41650', '포천시'], ['41670', '여주시'], ['41800', '연천군'], ['41820', '가평군'], ['41830', '양평군'],
]

export const REGIONS: Region[] = LIST.map(([code, name]) => {
  const sido = code.slice(0, 2) as keyof typeof SIDO
  const parts = name.split(' ')
  return { code, sido_name: SIDO[sido], name, short_name: parts[parts.length - 1]! }
})

export function findRegion(code: string): Region | undefined {
  return REGIONS.find((r) => r.code === code)
}

const LABELS = ['가까운 게 좋아요', '이웃 동네까지 괜찮아요', '대중교통으로 짧게', '조금 멀어도 괜찮아요', '멀어도 좋아요']

/**
 * 거리 단계 예시. 실제 값(맞닿은 구, 30분, 1시간)은 운영자가 계산해 넣을 것이라
 * 여기서는 목록 순서로 가까운 곳을 흉내만 냅니다. 단계는 누적입니다.
 */
export function reachOf(origin: Region): RegionReach {
  const i = REGIONS.findIndex((r) => r.code === origin.code)
  const near = (n: number) =>
    REGIONS.filter((_, j) => Math.abs(j - i) <= n)
  const sameCity = (r: Region) => r.name.split(' ')[0] === origin.name.split(' ')[0]
  const level2 = REGIONS.filter((r, j) => sameCity(r) || (Math.abs(j - i) <= 2 && r.sido_name === origin.sido_name))
  const level3 = uniq([...level2, ...near(5)])
  const level4 = uniq([...level3, ...near(12)])
  const levels = [[origin], level2, level3, level4]
  return {
    origin,
    levels: [
      ...levels.map((regions, k) => ({ level: k + 1, label: LABELS[k]!, all_regions: false, regions })),
      { level: 5, label: LABELS[4]!, all_regions: true, regions: [] },
    ],
  }
}

function uniq(list: Region[]): Region[] {
  return list.filter((r, i) => list.findIndex((x) => x.code === r.code) === i)
}
