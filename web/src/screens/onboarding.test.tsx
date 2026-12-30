// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { CrushScreen, ExcludeScreen, StartScreen } from './onboarding'

// jsdom은 dialog의 열기·닫기 메서드를 제공하지 않는다.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function () {
  this.open = false
}

afterEach(cleanup)

it('사전 지목은 번호마다 우선 매칭과 연락처 공개에 동의해야 저장된다', () => {
  const save = vi.fn()
  function Form() {
    const [editing, setEditing] = useState<number | null>(null)
    const [phone, setPhone] = useState('')
    return (
      <CrushScreen
        slots={[null, null, null]}
        editing={editing}
        phone={phone}
        onOpen={setEditing}
        onPhone={setPhone}
        onSave={save}
        onCancel={() => setEditing(null)}
        onComplete={vi.fn()}
        onRemove={vi.fn()}
        onSkip={vi.fn()}
        onBack={vi.fn()}
      />
    )
  }
  render(<Form />)
  fireEvent.click(screen.getByRole('button', { name: '1순위 전화번호로 추가' }))
  const input = screen.getByLabelText('전화번호')
  const agree = screen.getByRole('checkbox', { name: /추가 수락 없이/ })
  const submit = screen.getByRole('button', { name: '1순위로 적기' })
  fireEvent.change(input, { target: { value: '010-0000-0001' } })
  fireEvent.click(submit)
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(agree)
  fireEvent.change(input, { target: { value: '010-0000-0002' } })
  fireEvent.click(submit)
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(agree)
  fireEvent.click(submit)
  expect(save).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))
  fireEvent.click(screen.getByRole('button', { name: '2순위 전화번호로 추가' }))
  expect(screen.getByRole('checkbox', { checked: false })).toBeTruthy()
})

it('저장한 번호가 남아 있으면 건너뛰기로 오해할 수 있는 선택지를 숨긴다', () => {
  render(
    <CrushScreen
      slots={['010-****-0001', null, null]}
      editing={null}
      phone=""
      onOpen={vi.fn()}
      onPhone={vi.fn()}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      onComplete={vi.fn()}
      onRemove={vi.fn()}
      onSkip={vi.fn()}
      onBack={vi.fn()}
    />,
  )
  expect(screen.queryByText(/건너뛸게요/)).toBeNull()
  expect(screen.getByRole('button', { name: /1순위.*지우기/ })).toBeTruthy()
})

it('시작 화면은 참가자가 있을 때만 남녀 수를 보여 준다', () => {
  const start = (women: number, men: number) => (
    <StartScreen seasonName="SEASON 01" recruitArea="구디·가디" recruitNote="" women={women} men={men} onJoin={vi.fn()} onLogin={vi.fn()} onRules={vi.fn()} />
  )
  const { rerender } = render(start(0, 0))
  expect(screen.queryByText(/지금 참가자는/)).toBeNull()
  rerender(start(0, 3))
  expect(screen.getByText('지금 참가자는 여자 0명, 남자 3명이에요.')).toBeTruthy()
})

function renderExclude(companyDomain: string | null) {
  const answer = vi.fn()
  const changeEmail = vi.fn()
  render(
    <ExcludeScreen
      companyDomain={companyDomain}
      excludeSameOrg
      phone=""
      excluded={[]}
      onExcludeSameOrg={answer}
      onChangeEmail={changeEmail}
      onPhone={vi.fn()}
      onAdd={vi.fn()}
      onRemove={vi.fn()}
      onNext={vi.fn()}
      onBack={vi.fn()}
      onRules={vi.fn()}
    />,
  )
  return { answer, changeEmail }
}

it('회사 메일을 적은 사람에게 그 도메인을 보여 주며 같은 회사 사람을 뺄지 묻는다', () => {
  const { answer } = renderExclude('example.co.kr')
  expect(screen.getByText('@example.co.kr 메일을 적은 사람을 모두 뺄까요?')).toBeTruthy()
  expect(screen.getByRole('button', { name: '빼 주세요', pressed: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '괜찮아요', pressed: false }))
  expect(answer).toHaveBeenCalledWith(false)
})

it('개인 메일이면 묻지 않고 회사 메일로 바꾸는 길을 보여 준다', () => {
  const { changeEmail } = renderExclude(null)
  expect(screen.queryByRole('button', { name: '빼 주세요' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '회사 메일로 바꾸기' }))
  expect(changeEmail).toHaveBeenCalledOnce()
})
