// S03b 거리와 지낼 곳 고르기에 보여 줄 값을 만듭니다.
import type { Region, RegionReach, Season } from '../api/types'

export interface DistanceOption {
  level: 1 | 2 | 3 | 4 | 5
  label: string
  /** 오른쪽 작은 글자. 예: '같은 구', '30분 안쪽' */
  note: string
  /** 이 단계에 들어가는 시군구 이름(짧은 이름). 5단계처럼 전체면 null */
  regions: string[] | null
}

/** 단계별 오른쪽 작은 글자. 30분·1시간은 예시 값입니다. 5단계는 시즌 범위 이름을 씁니다. */
const NOTES: Record<1 | 2 | 3 | 4, string> = { 1: '같은 구', 2: '맞닿은 구', 3: '30분 안쪽', 4: '1시간 안쪽' }

/** '서울특별시' → '서울', '경기도' → '경기', '인천광역시' → '인천' */
export function shortSido(name: string): string {
  return name.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '')
}

/** 시즌 지역 범위. 예: '서울·경기·인천' */
export function scopeLabel(season: Pick<Season, 'region_scope'>): string {
  return season.region_scope.map((r) => shortSido(r.sido_name)).join('·')
}

/** 시작 화면에 적을 모집 지역. 따로 정하지 않은 시즌이면 지역 범위 */
export function recruitLabel(season: Pick<Season, 'recruit_area' | 'region_scope'>): string {
  return season.recruit_area?.name ?? scopeLabel(season)
}

/** 단계 이름. 지낼 곳을 고르기 전에도 선택지를 보여 주려고 둡니다. 서버가 보낸 이름이 있으면 그것을 씁니다. */
export const LEVEL_LABELS: Record<DistanceOption['level'], string> = {
  1: '가까운 게 좋아요',
  2: '이웃 동네까지 괜찮아요',
  3: '대중교통으로 짧게',
  4: '조금 멀어도 괜찮아요',
  5: '멀어도 좋아요',
}

/** 지낼 곳을 아직 고르지 않았을 때의 선택지(동네 이름 없이) */
export function placeholderOptions(scope: string): DistanceOption[] {
  return ([1, 2, 3, 4, 5] as const).map((level) => ({
    level,
    label: LEVEL_LABELS[level],
    note: level === 5 ? `${scope} 어디든` : NOTES[level],
    regions: null,
  }))
}

/** GET /regions/{code}/reach 응답을 화면의 선택지로 */
export function distanceOptions(reach: RegionReach, scope: string): DistanceOption[] {
  return [...reach.levels]
    .sort((a, b) => a.level - b.level)
    .filter((l): l is typeof l & { level: DistanceOption['level'] } => l.level >= 1 && l.level <= 5)
    .map((l) => ({
      level: l.level,
      label: l.label,
      note: l.level === 5 ? `${scope} 어디든` : NOTES[l.level as 1 | 2 | 3 | 4],
      regions: l.all_regions ? null : uniqueNames(l.regions),
    }))
}

function uniqueNames(regions: readonly Region[]): string[] {
  return [...new Set(regions.map((r) => r.short_name))]
}

export interface RegionTab {
  sidoCode: string
  /** 예: '서울' */
  label: string
  regions: Region[]
}

/**
 * 지낼 곳 고르기의 탭(시도 탭 + 시군구 목록).
 * 탭 순서는 시즌 지역 범위 순서, 탭 안은 이름 가나다순.
 */
export function regionTabs(regions: readonly Region[], season: Pick<Season, 'region_scope'>): RegionTab[] {
  return season.region_scope
    .map((s) => ({
      sidoCode: s.sido_code,
      label: shortSido(s.sido_name),
      regions: regions.filter((r) => r.code.startsWith(s.sido_code)).sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    }))
    .filter((t) => t.regions.length > 0)
}
