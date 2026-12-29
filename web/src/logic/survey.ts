// 설문 한 문항의 답을 고치는 규칙(PUT /seasons/{id}/entry/survey/{key} 명세를 따름).
// 모든 함수는 답을 고치지 않고 새 값을 돌려줍니다.
import type { SurveyAnswerInput, SurveyQuestion } from '../api/types'

/** position 순서로 */
export function sortQuestions(questions: readonly SurveyQuestion[]): SurveyQuestion[] {
  return [...questions].sort((a, b) => a.position - b.position)
}

/**
 * 내 답을 고릅니다. 처음 고르면 스위치는 꺼진 채로 시작합니다.
 * 스위치가 켜져 있는데 괜찮은 답이 비어 있으면 방금 고른 답을 넣어 둡니다.
 */
export function chooseValue(answer: SurveyAnswerInput | null, value: number): SurveyAnswerInput {
  if (!answer) return { value, must_match: false, accept: [], hidden: false }
  const accept = answer.must_match && answer.accept.length === 0 ? [value] : answer.accept
  return { ...answer, value, accept }
}

/** '꼭 맞아야 해요'. 켜면 괜찮은 답을 내 답 하나로 시작하고, 끄면 비웁니다(명세: 끄면 accept 는 빈 배열). */
export function setMustMatch(answer: SurveyAnswerInput, on: boolean): SurveyAnswerInput {
  return { ...answer, must_match: on, accept: on ? [answer.value] : [] }
}

/** 괜찮은 상대 답 하나를 넣거나 뺍니다. 보기 순서를 유지합니다. */
export function toggleAccept(question: SurveyQuestion, answer: SurveyAnswerInput, value: number): SurveyAnswerInput {
  if (!answer.must_match) return answer
  const next = answer.accept.includes(value) ? answer.accept.filter((v) => v !== value) : [...answer.accept, value]
  const order = question.options.map((o) => o.value)
  return { ...answer, accept: next.sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
}

export function setHidden(answer: SurveyAnswerInput, hidden: boolean): SurveyAnswerInput {
  return { ...answer, hidden }
}

/**
 * 이 답으로 '다음'을 누를 수 있는지.
 * - 답을 골라야 함
 * - 스위치를 켰으면 괜찮은 답이 하나 이상
 * - 대화 거리 문항은 스위치를 켤 수 없음
 */
export function canSubmit(question: SurveyQuestion, answer: SurveyAnswerInput | null): answer is SurveyAnswerInput {
  if (!answer) return false
  if (!question.options.some((o) => o.value === answer.value)) return false
  if (question.kind === 'conversation' && answer.must_match) return false
  return !answer.must_match || answer.accept.length > 0
}

/**
 * 이어서 할 문항 번호(0부터). 민감 문항(종교)은 답하지 않아도 되므로 건너뜁니다.
 * 필수 문항을 모두 답했으면 -1.
 */
export function firstUnanswered(
  questions: readonly SurveyQuestion[],
  answered: ReadonlySet<string> | readonly string[],
): number {
  const has = (key: string) => (Array.isArray(answered) ? answered.includes(key) : (answered as ReadonlySet<string>).has(key))
  return sortQuestions(questions).findIndex((q) => !q.sensitive && !has(q.key))
}
