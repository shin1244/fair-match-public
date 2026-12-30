// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { silhouette } from '../mocks/fixtures'
import { PhotoPickSheet, RankScreen, type RankPerson } from './candidates'
import { PhotoResultScreen } from './match'

// jsdom 에는 dialog 를 여닫는 메서드가 없습니다.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
})
afterEach(cleanup)

const person = (userId: string, name: string): RankPerson => ({ userId, name, photo: null, tone: 0, interestToMe: false })

it('꽂지 않은 사람을 누르면 사진 고르기로, 꽂은 사람을 누르면 바꾸기로', () => {
  const onPlace = vi.fn()
  const onEdit = vi.fn()
  render(
    <RankScreen
      placed={[person('a', '서연')]}
      pool={[person('b', '지우')]}
      slots={2}
      deadlineNote=""
      submitLabel="순위 제출"
      onPlace={onPlace}
      onEdit={onEdit}
      onSubmit={vi.fn()}
      onBack={vi.fn()}
      onRules={vi.fn()}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: /지우, 눌러서 사진을 고르고/ }))
  expect(onPlace).toHaveBeenCalledWith('b')
  fireEvent.click(screen.getByRole('button', { name: /1위 서연, 눌러서 사진을 바꾸거나 빼기/ }))
  expect(onEdit).toHaveBeenCalledWith('a')
})

it('사진 시트는 누른 사진의 id 를 넘기고, 꽂은 사람에게만 빼기를 보여 준다', () => {
  const photos = [silhouette(0), silhouette(1), silhouette(2)]
  const onPick = vi.fn()
  const sheet = (onRemove?: () => void) => (
    <PhotoPickSheet open name="서연" photos={photos} tone={0} selectedId={photos[0]!.id} onPick={onPick} onRemove={onRemove} onClose={vi.fn()} />
  )
  const { rerender } = render(sheet())
  expect(screen.getByRole('button', { name: '1번째 사진 고르기' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByRole('button', { name: '순위에서 빼기' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '2번째 사진 고르기' }))
  expect(onPick).toHaveBeenCalledWith(photos[1]!.id)

  const onRemove = vi.fn()
  rerender(sheet(onRemove))
  fireEvent.click(screen.getByRole('button', { name: '순위에서 빼기' }))
  expect(onRemove).toHaveBeenCalled()
})

it('사진 결과는 몇 명이 골랐는지 보여 주지 않는다', () => {
  const result = (n: number) => <PhotoResultScreen photos={Array.from({ length: n }, (_, i) => silhouette(i))} until="2월 3일 (수)" onHome={vi.fn()} onBack={vi.fn()} />
  const { rerender } = render(result(1))
  expect(screen.getByText(/몇 명이 골랐는지는 알려 드리지 않아요/)).toBeTruthy()
  rerender(result(0))
  expect(screen.getByText(/한 사진에 모이지 않았어요/)).toBeTruthy()
})
