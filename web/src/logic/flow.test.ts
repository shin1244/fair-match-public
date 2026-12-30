import { describe, expect, it } from 'vitest'
import { paths } from '../app/paths'
import { FLOW, flowPath, homeActionPath, nextScreen, prevScreen, resumePath, stepScreen } from './flow'
import { ONBOARDING_ORDER } from './home'

describe('온보딩 순서', () => {
  it('남은 단계마다 보여 줄 화면이 있고, 그 순서가 화면 순서와 어긋나지 않는다', () => {
    const screens = ONBOARDING_ORDER.map(stepScreen)
    expect(screens).toEqual(['consent', 'age', 'survey', 'photos', 'intro', 'contact', 'contact'])
    const positions = screens.map((s) => FLOW.indexOf(s))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(stepScreen('extras')).toBe('exclude')
  })

  it('앞뒤 화면', () => {
    expect(nextScreen('consent')).toBe('age')
    expect(nextScreen('contact')).toBe('exclude')
    expect(nextScreen('crush')).toBeNull()
    expect(prevScreen('age')).toBe('consent')
    expect(prevScreen('consent')).toBeNull()
  })

  it('설문 주소는 문항 번호를 담는다', () => {
    expect(flowPath('survey', 4)).toBe('/join/survey/4')
    expect(flowPath('intro')).toBe(paths.intro)
  })

  it('이어서 할 화면', () => {
    expect(resumePath(['email', 'survey'])).toBe('/join/survey/1')
    expect(resumePath(['email'])).toBe(paths.contact)
    expect(resumePath([])).toBe(paths.exclude)
  })
})

describe('홈 버튼이 갈 곳', () => {
  it('상태마다', () => {
    expect(homeActionPath({ kind: 'join', recruitEndsAt: '' })).toBe(paths.consent)
    expect(homeActionPath({ kind: 'onboarding', next: 'survey', recruitEndsAt: '' }, 3)).toBe('/join/survey/3')
    expect(homeActionPath({ kind: 'onboarding', next: 'extras', recruitEndsAt: '' })).toBe(paths.exclude)
    expect(homeActionPath({ kind: 'browse', deadline: '', candidates: 7, viewed: 0, interestSent: false })).toBe(paths.candidates)
    expect(homeActionPath({ kind: 'rank', deadline: '', candidates: 7, submitted: false, count: 0 })).toBe(paths.ranking)
    expect(homeActionPath({ kind: 'result' })).toBe(paths.match)
  })
  it('기다리는 상태에는 버튼이 없다', () => {
    expect(homeActionPath({ kind: 'recruiting', recruitEndsAt: '' })).toBeNull()
    expect(homeActionPath({ kind: 'waiting_announce', announceAt: '' })).toBeNull()
    expect(homeActionPath({ kind: 'preparing', after: 'recruit' })).toBeNull()
    expect(homeActionPath({ kind: 'season_closed' })).toBeNull()
  })
})
