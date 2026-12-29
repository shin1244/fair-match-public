// 여러 화면이 함께 쓰는 시트와 도우미.
import { useState } from 'react'
import { useNavigate } from 'react-router'
import type { ReportReason } from '../../api/types'
import { formatSeoul } from '../../logic/time'
import { RulesSheet } from '../../screens/candidates'
import { ReportSheet } from '../../screens/match'
import type { Tab } from '../../ui'
import { api, unwrap } from '../api'
import { paths } from '../paths'
import { useRun, useSeason, useSheet } from '../session'

/** 정적 문서(동의서, 매칭 방식)를 새 창으로 */
export function openDoc(url: string) {
  window.open(url, '_blank', 'noopener')
}

export const RULES_DOC = '/docs/rules.html'

/** ?sheet=rules 로 여는 이번 시즌 규칙(S08b). 어느 화면에서나 같은 내용 */
export function SeasonRulesSheet() {
  const season = useSeason()
  const { sheet, close } = useSheet()
  return <RulesSheet open={sheet === 'rules'} interestEnds={formatSeoul(season.schedule.interest_ends_at, 'datetime')} invitesOpen={season.invites_open} onClose={close} onMore={() => openDoc(RULES_DOC)} />
}

/** 하단 탭 이동 */
export function useTabs() {
  const navigate = useNavigate()
  return (t: Tab) => navigate(t === 'home' ? paths.home : t === 'invite' ? paths.invites : paths.me)
}

/** 지금 모집 중인지(모집 단계이고 마감 전) */
export function recruitOpen(season: { phase: string; schedule: { recruit_ends_at: string } }, now = new Date()): boolean {
  return season.phase === 'recruiting' && now.getTime() < Date.parse(season.schedule.recruit_ends_at)
}

/** 글을 클립보드에 복사합니다. 실패하면 false(그때는 화면에 주소를 보여 줌) */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** JSON 을 파일로 내려받기(내 데이터) */
export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * ?sheet=report 로 여는 신고(S14). 후보 프로필과 매칭 결과 화면이 함께 씁니다.
 * 제출하면 시트를 닫고 onDone 으로 알립니다.
 */
export function ReportFlow({ targetId, targetName, onDone }: { targetId: string; targetName: string; onDone: (message: string) => void }) {
  const season = useSeason()
  const { sheet, close } = useSheet()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [detail, setDetail] = useState('')
  const [block, setBlock] = useState(false)
  const { busy, error, run } = useRun()
  const submit = () =>
    run(async () => {
      if (!reason) return
      const text = detail.trim()
      await unwrap(api.POST('/reports', { body: { season_id: season.id, target_user_id: targetId, reason, block, ...(text ? { detail: text } : {}) } }))
      setReason(null)
      setDetail('')
      setBlock(false)
      close()
      onDone('신고를 받았어요. 처리 결과는 내 정보의 신고 내역에서 볼 수 있어요.')
    })
  return (
    <ReportSheet
      open={sheet === 'report'}
      targetName={targetName}
      reason={reason}
      detail={detail}
      block={block}
      busy={busy}
      error={error}
      onReason={setReason}
      onDetail={setDetail}
      onBlock={setBlock}
      onSubmit={() => void submit()}
      onClose={close}
    />
  )
}
