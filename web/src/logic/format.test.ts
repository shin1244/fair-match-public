import { describe, expect, it } from 'vitest'
import type { Season } from '../api/types'
import {
  birthYearsLabel,
  candidatesNote,
  contactText,
  countWord,
  fieldMessage,
  formatPhone,
  homeDates,
  particle,
  scheduleItems,
  statsNote,
  verifiedNote,
} from './format'

const season: Season = {
  id: 1,
  name: 'SEASON 01',
  phase: 'browsing',
  candidates_k: 8,
  recruit_area: null,
  invites_open: true,
  region_scope: [],
  schedule: {
    recruit_ends_at: '2026-12-27T21:00:00+09:00',
    interest_ends_at: '2026-12-30T21:00:00+09:00',
    rank_ends_at: '2027-01-02T21:00:00+09:00',
    announce_at: '2027-01-03T20:00:00+09:00',
    accept_ends_at: '2027-01-05T20:00:00+09:00',
    rematch_at: '2027-01-06T20:00:00+09:00',
    purge_at: '2027-02-03T00:00:00+09:00',
  },
  stats: { participants: 124, women: 60, men: 64, expected_match_pct: 70.6 },
}
const kst = (s: string) => new Date(`${s}+09:00`)

describe('홈 날짜', () => {
  it('둘러보기면 관심 마감까지 D-n', () => {
    const d = homeDates(season, { kind: 'browse', deadline: season.schedule.interest_ends_at, candidates: 8, viewed: 0, interestSent: false }, kst('2026-12-28T10:00:00'))
    expect(d.dday).toBe('D-2')
    expect(d.interestEnds).toBe('12월 30일 (수) 오후 9시')
    expect(d.announce).toBe('1월 3일 (일) 오후 8시')
  })
  it('모집 중이면 모집 마감까지, 기다리는 상태면 없음', () => {
    expect(homeDates(season, { kind: 'recruiting', recruitEndsAt: '', canInvite: true }, kst('2026-12-27T09:00:00')).dday).toBe('D-day')
    expect(homeDates(season, { kind: 'waiting_announce', announceAt: '' }, kst('2026-12-28T09:00:00')).dday).toBeNull()
  })
})

describe('시즌 일정', () => {
  it('지난 단계는 done, 진행 중 하나는 now', () => {
    const items = scheduleItems(season, kst('2027-01-01T12:00:00'))
    expect(items.map((i) => i.state)).toEqual(['done', 'done', 'now', 'later', 'later', 'later'])
    expect(items[0]!.sub).toBe('12월 27일 (일) 오후 9시 마감')
  })
  it('다 끝나면 모두 done', () => {
    expect(scheduleItems(season, kst('2027-02-01T00:00:00')).every((i) => i.state === 'done')).toBe(true)
  })
  it('참가자 수와 확률', () => {
    expect(statsNote(season)).toBe('참가자 124명 · 여 60 · 남 64 · 예상 매칭 확률 71%')
    expect(statsNote({ ...season, stats: { ...season.stats, expected_match_pct: null } })).toBe('참가자 124명 · 여 60 · 남 64')
    expect(statsNote({ ...season, stats: { participants: 0, women: 0, men: 0, expected_match_pct: null } })).toBe('')
  })
})

describe('글 만들기', () => {
  it('나이대', () => {
    expect(birthYearsLabel({ birth_year_min: 1993, birth_year_max: 1999 })).toBe('1993년생부터 1999년생까지')
    expect(birthYearsLabel({ birth_year_min: null, birth_year_max: 1999 })).toBe('1999년생까지')
    expect(birthYearsLabel({ birth_year_min: 1993, birth_year_max: null })).toBe('1993년생부터')
    expect(birthYearsLabel({ birth_year_min: null, birth_year_max: null })).toBe('나이 제한 없어요')
  })
  it('전화번호와 연락처', () => {
    expect(formatPhone('01012345678')).toBe('010-1234-5678')
    expect(formatPhone('0111234567')).toBe('011-123-4567')
    expect(contactText({ kind: 'phone', value: '010 1234 5678' })).toBe('010-1234-5678')
    expect(contactText({ kind: 'kakao', value: 'demo_user_02' })).toBe('카카오톡 demo_user_02')
    expect(contactText({ kind: 'instagram', value: '@seo' })).toBe('인스타그램 @seo')
    expect(contactText({ kind: 'other', value: '라인 seo' })).toBe('라인 seo')
  })
  it('인증 표시', () => {
    expect(verifiedNote({ identity: { verified: true, gender: 'male', birth_year: 1995 }, organization: { kind: 'company', name: 'x' } })).toBe('본인 인증 · 회사 인증 완료')
    expect(verifiedNote({ identity: { verified: true, gender: 'male', birth_year: 1995 }, organization: null })).toBe('본인 인증 완료')
    expect(verifiedNote({ identity: { verified: false, gender: null, birth_year: null }, organization: null })).toBe('인증 전')
  })
  it('받침에 맞는 조사', () => {
    expect(particle('이름', '을', '를')).toBe('을')
    expect(particle('연락처', '을', '를')).toBe('를')
    expect(particle('ID', '을', '를')).toBe('를')
    expect(fieldMessage({ field: 'display_name', code: 'required' }, '이름')).toBe('이름을 적어 주세요.')
    expect(fieldMessage({ field: 'value', code: 'invalid' }, '연락처')).toBe('연락처를 다시 확인해 주세요.')
    expect(fieldMessage({ field: 'intro', code: 'too_long', max: 500 }, '소개')).toBe('500자까지 적을 수 있어요.')
  })
})

describe('countWord', () => {
  it('한 명부터 여덟 명은 말로, 그 밖은 숫자로', () => {
    expect(countWord(1)).toBe('한 명')
    expect(countWord(3)).toBe('세 명')
    expect(countWord(8)).toBe('여덟 명')
    expect(countWord(0)).toBe('0명')
    expect(countWord(12)).toBe('12명')
  })
})

describe('candidatesNote', () => {
  it('둘러보기: 본 사람 수와 관심 마감', () => {
    expect(candidatesNote('browsing', 3, false, 'D-2')).toBe('세 명을 봤어요 · 관심 마감 D-2')
    expect(candidatesNote('browsing', 0, false, 'D-day')).toBe('아직 아무도 보지 않았어요 · 관심 마감 D-day')
    expect(candidatesNote('browsing', 8, true, 'D-1')).toBe('여덟 명을 봤어요 · 관심 보냄 · 관심 마감 D-1')
  })
  it('순위 단계: 순위 마감만', () => {
    expect(candidatesNote('ranking', 8, true, 'D-2')).toBe('순위 마감 D-2')
  })
})
