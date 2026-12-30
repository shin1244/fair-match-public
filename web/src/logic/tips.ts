// 연구 TIP. 내용은 content/tips.json 한 파일에 모으고, 여기서는 화면에 맞는 하나를 고르기만 합니다.
import data from '../content/tips.json'
import type { HomeState } from './home'
import { seoulDayNumber } from './time'

/**
 * TIP 을 보여 주는 자리.
 * 순위, 관심, 수락처럼 상대를 고르는 화면과 설문에는 넣지 않습니다. 답과 시즌 연구 결과에 영향을 줄 수 있습니다.
 * 상대를 고르는 행동에 대한 연구는 매칭이 모두 끝난 뒤의 자리인 'after' 에만 넣습니다.
 */
export const TIP_PLACES = [
  'area', // S02 위치 확인
  'phone', // S02c 휴대폰 인증, 로그인
  'consent', // 새 시즌 참가 신청
  'age', // S03 나이대
  'photos', // S04 사진
  'waiting', // S06 홈에서 기다리는 동안(모집 중, 준비 중, 발표 전)
  'after', // 매칭이 모두 끝난 뒤: S16 설문을 마친 화면, S17 사진 결과, 시즌이 끝난 홈
] as const
export type TipPlace = (typeof TIP_PLACES)[number]

export interface Tip {
  id: string
  text: string
  source: {
    /** 화면에 보일 출처. 예: 'Joel 외 (2017)' */
    label: string
    url: string
    /** docs/research.md 의 확인 수준. 미확인 논문은 넣지 않습니다 */
    checked: '원문' | '원문 일부' | '초록'
  }
  places: TipPlace[]
}

export const TIPS = data.tips as Tip[]

/** 그 자리의 TIP 하나. 여러 개면 한국 날짜가 바뀔 때마다 파일에 적힌 순서대로 돌아갑니다. 없으면 null */
export function tipFor(place: TipPlace, now: Date, tips: readonly Tip[] = TIPS): Tip | null {
  const here = tips.filter((t) => t.places.includes(place))
  return here[seoulDayNumber(now.getTime()) % here.length] ?? null
}

/** 홈에서 TIP 을 고를 자리. 할 일이 있거나 이번 시즌에 참가하지 못한 상태면 null */
export function homeTipPlace(state: HomeState): TipPlace | null {
  switch (state.kind) {
    case 'recruiting':
    case 'preparing':
    case 'waiting_announce':
      return 'waiting'
    case 'season_closed':
      return 'after'
    default:
      return null
  }
}
