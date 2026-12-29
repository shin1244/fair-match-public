// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { makeCandidates } from '../mocks/fixtures'
import { CandidatesScreen } from './candidates'

afterEach(cleanup)

it('열어 보지 않은 후보도 첫 사진 카드에 키와 체형이 보인다', () => {
  const candidate = { ...makeCandidates()[0]!, height_cm: 171, body_type: 'athletic' as const, viewed: false }
  const onOpen = vi.fn()
  render(
    <CandidatesScreen
      candidates={[candidate]}
      footerNote=""
      actionLabel="관심 보내기"
      onAction={vi.fn()}
      onOpen={onOpen}
      onBack={vi.fn()}
      onRules={vi.fn()}
    />,
  )
  const tile = screen.getByRole('button', { name: /프로필 보기, 171cm · 탄탄한 편/ })
  expect(within(tile).getByText('171cm · 탄탄한 편')).toBeTruthy()
  expect(onOpen).not.toHaveBeenCalled()
})
