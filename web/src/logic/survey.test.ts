import { describe, expect, it } from 'vitest'
import type { SurveyQuestion } from '../api/types'
import { canSubmit, chooseValue, firstUnanswered, setHidden, setMustMatch, sortQuestions, toggleAccept } from './survey'

const cond: SurveyQuestion = {
  key: 'drinking',
  position: 4,
  kind: 'condition',
  sensitive: false,
  prompt: '술은?',
  options: [
    { value: 1, label: '안 마셔요' },
    { value: 2, label: '가끔' },
    { value: 3, label: '자주' },
  ],
}
const talk: SurveyQuestion = { ...cond, key: 'weekend', position: 7, kind: 'conversation' }
const religion: SurveyQuestion = { ...cond, key: 'religion', position: 5, sensitive: true }

describe('설문 답 고치기', () => {
  it('처음 고르면 스위치는 꺼진 채로', () => {
    expect(chooseValue(null, 2)).toEqual({ value: 2, must_match: false, accept: [], hidden: false })
  })

  it('스위치를 켜면 괜찮은 답이 내 답 하나로 시작하고, 끄면 비운다', () => {
    const on = setMustMatch(chooseValue(null, 2), true)
    expect(on.accept).toEqual([2])
    expect(setMustMatch(on, false)).toEqual({ value: 2, must_match: false, accept: [], hidden: false })
  })

  it('내 답을 바꿔도 이미 고른 괜찮은 답은 그대로', () => {
    const a = toggleAccept(cond, setMustMatch(chooseValue(null, 1), true), 2)
    expect(chooseValue(a, 3).accept).toEqual([1, 2])
  })

  it('스위치를 켰는데 괜찮은 답을 다 뺐다가 내 답을 고르면 그 답을 넣는다', () => {
    const empty = toggleAccept(cond, setMustMatch(chooseValue(null, 1), true), 1)
    expect(empty.accept).toEqual([])
    expect(chooseValue(empty, 3).accept).toEqual([3])
  })

  it('괜찮은 답은 보기 순서로 정리되고, 스위치가 꺼져 있으면 바뀌지 않는다', () => {
    let a = setMustMatch(chooseValue(null, 3), true)
    a = toggleAccept(cond, a, 1)
    expect(a.accept).toEqual([1, 3])
    const off = chooseValue(null, 1)
    expect(toggleAccept(cond, off, 2)).toBe(off)
  })

  it('숨기기', () => {
    expect(setHidden(chooseValue(null, 1), true).hidden).toBe(true)
  })
})

describe('canSubmit', () => {
  it('답이 없거나 보기에 없는 값이면 안 됨', () => {
    expect(canSubmit(cond, null)).toBe(false)
    expect(canSubmit(cond, chooseValue(null, 9))).toBe(false)
  })
  it('스위치를 켰으면 괜찮은 답이 하나 이상', () => {
    const on = setMustMatch(chooseValue(null, 1), true)
    expect(canSubmit(cond, on)).toBe(true)
    expect(canSubmit(cond, toggleAccept(cond, on, 1))).toBe(false)
  })
  it('대화 거리 문항은 스위치를 켤 수 없음', () => {
    expect(canSubmit(talk, setMustMatch(chooseValue(null, 1), true))).toBe(false)
    expect(canSubmit(talk, chooseValue(null, 1))).toBe(true)
  })
})

describe('firstUnanswered', () => {
  const qs = [talk, religion, cond] // 위치 순서: drinking(4), religion(5), weekend(7)
  it('위치 순서로 처음 답하지 않은 문항', () => {
    expect(sortQuestions(qs).map((q) => q.key)).toEqual(['drinking', 'religion', 'weekend'])
    expect(firstUnanswered(qs, [])).toBe(0)
    expect(firstUnanswered(qs, ['drinking'])).toBe(2)
  })
  it('민감 문항은 건너뛰고, 다 답했으면 -1', () => {
    expect(firstUnanswered(qs, new Set(['drinking', 'weekend']))).toBe(-1)
  })
})
