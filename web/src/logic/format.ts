// 화면에 보일 글을 만드는 도우미. 날짜는 모두 한국 시간(time.ts)으로 적습니다.
import type { Contact, Gender, Me, Season } from '../api/types'
import type { TimelineItem } from '../ui'
import type { HomeState } from './home'
import { ddayLabel, formatSeoul } from './time'
import type { FieldError } from './validate'

/** 홈 카드에 넣을 날짜(screens/home.tsx 의 HomeDates 와 같은 모양) */
export interface HomeDatesText {
  dday: string | null
  recruitEnds: string
  interestEnds: string
  rankEnds: string
  announce: string
}

export function homeDates(season: Season, state: HomeState, now: Date): HomeDatesText {
  const s = season.schedule
  const deadline =
    state.kind === 'join' || state.kind === 'onboarding' || state.kind === 'recruiting'
      ? s.recruit_ends_at
      : state.kind === 'browse' || state.kind === 'rank'
        ? state.deadline
        : null
  return {
    dday: deadline ? ddayLabel(deadline, now) : null,
    recruitEnds: formatSeoul(s.recruit_ends_at, 'datetime'),
    interestEnds: formatSeoul(s.interest_ends_at, 'datetime'),
    rankEnds: formatSeoul(s.rank_ends_at, 'datetime'),
    announce: formatSeoul(s.announce_at, 'datetime'),
  }
}

/**
 * S06b 시즌 일정. 마감이 지난 단계는 done, 처음으로 아직 안 끝난 단계가 now.
 */
export function scheduleItems(season: Season, now: Date): TimelineItem[] {
  const s = season.schedule
  const steps: { title: string; sub: string; end: string }[] = [
    { title: '모집', sub: `${formatSeoul(s.recruit_ends_at, 'datetime')} 마감`, end: s.recruit_ends_at },
    { title: '둘러보기와 관심 보내기', sub: `${formatSeoul(s.interest_ends_at, 'datetime')}까지`, end: s.interest_ends_at },
    { title: '순위 정하기', sub: `${formatSeoul(s.rank_ends_at, 'datetime')}까지`, end: s.rank_ends_at },
    { title: '매칭 발표', sub: `${formatSeoul(s.announce_at, 'datetime')}, 모두에게 같은 시각에`, end: s.announce_at },
    { title: '수락', sub: `${formatSeoul(s.accept_ends_at, 'datetime')}까지`, end: s.accept_ends_at },
    { title: '재매칭', sub: formatSeoul(s.rematch_at, 'datetime'), end: s.rematch_at },
  ]
  const t = now.getTime()
  const current = steps.findIndex((x) => t < Date.parse(x.end))
  return steps.map((x, i) => ({
    title: x.title,
    sub: x.sub,
    state: current === -1 || i < current ? 'done' : i === current ? 'now' : 'later',
  }))
}

/** '참가자 124명 · 여 60 · 남 64 · 예상 매칭 확률 71%'. 확률이 없으면 빼고, 참가자가 없으면 빈 글 */
export function statsNote(season: Season): string {
  const st = season.stats
  if (st.participants === 0) return ''
  const parts = [`참가자 ${st.participants}명`, `여 ${st.women}`, `남 ${st.men}`]
  if (st.expected_match_pct !== null) parts.push(`예상 매칭 확률 ${Math.round(st.expected_match_pct)}%`)
  return parts.join(' · ')
}

/** S03 나이대 슬라이더 아래 글 */
export function birthYearsLabel(range: { birth_year_min: number | null; birth_year_max: number | null }): string {
  const { birth_year_min: min, birth_year_max: max } = range
  if (min === null && max === null) return '나이 제한 없어요'
  if (min === null) return `${max}년생까지`
  if (max === null) return `${min}년생부터`
  return `${min}년생부터 ${max}년생까지`
}

/** 숫자만 남은 휴대폰 번호에 하이픈. '01012345678' → '010-1234-5678', '0111234567' → '011-123-4567' */
export function formatPhone(digits: string): string {
  if (/^\d{11}$/.test(digits)) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
  if (/^\d{10}$/.test(digits)) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
  return digits
}

const CONTACT_LABEL: Record<Contact['kind'], string> = {
  phone: '전화번호',
  kakao: '카카오톡',
  instagram: '인스타그램',
  other: '연락처',
}

/** S12 연락처 공개에 보일 글. 예: '카카오톡 demo_user_02', '010-1234-5678' */
export function contactText(c: Contact): string {
  switch (c.kind) {
    case 'phone':
      return formatPhone(c.value.replace(/\D/g, ''))
    case 'instagram':
      return `${CONTACT_LABEL.instagram} @${c.value.replace(/^@/, '')}`
    case 'kakao':
      return `${CONTACT_LABEL.kakao} ${c.value}`
    case 'other':
      return c.value
  }
}

export function genderLabel(g: Gender): string {
  return g === 'female' ? '여성' : '남성'
}

/** S15 이름 아래 글. 예: '본인 인증 · 회사 인증 완료' */
export function verifiedNote(me: Pick<Me, 'identity' | 'organization'>): string {
  const parts: string[] = []
  if (me.identity.verified) parts.push('본인 인증')
  if (me.organization) parts.push(me.organization.kind === 'company' ? '회사 인증' : '학교 인증')
  return parts.length ? `${parts.join(' · ')} 완료` : '인증 전'
}

/** 마지막 글자에 받침이 있으면 a, 없으면 b. 한글이 아니면 b */
export function particle(word: string, withFinal: string, withoutFinal: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code > 11171) return withoutFinal
  return code % 28 === 0 ? withoutFinal : withFinal
}

/** 입력 칸 아래에 보일 문장. label 은 칸 이름(예: '이름') */
export function fieldMessage(e: FieldError, label: string): string {
  switch (e.code) {
    case 'required':
      return `${label}${particle(label, '을', '를')} 적어 주세요.`
    case 'too_long':
      return `${e.max}자까지 적을 수 있어요.`
    case 'invalid':
      return `${label}${particle(label, '을', '를')} 다시 확인해 주세요.`
  }
}

const KOREAN_COUNT = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']

/** 사람 수를 말로. 1~8명은 '세 명'처럼, 그 밖은 숫자로 */
export function countWord(n: number): string {
  return n >= 1 && n <= 8 ? `${KOREAN_COUNT[n]} 명` : `${n}명`
}

/** S08 아래 작은 글. 예: '세 명을 봤어요 · 관심 마감 D-2' */
export function candidatesNote(phase: Season['phase'], viewed: number, interestSent: boolean, dday: string): string {
  if (phase === 'ranking') return `순위 마감 ${dday}`
  const seen = viewed === 0 ? '아직 아무도 보지 않았어요' : `${countWord(viewed)}을 봤어요`
  return [seen, interestSent ? '관심 보냄' : null, `관심 마감 ${dday}`].filter(Boolean).join(' · ')
}
