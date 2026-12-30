// 안내 화면(시안 없음): 오류, 없는 주소, 쓸 수 없는 가입 링크, 피드백을 마친 뒤처럼 글과 단추만 있는 화면.
import type { Tip } from '../logic/tips'
import { Body, Button, Eyebrow, Lead, Screen, Stack, TipSlot, Title, TopBar } from '../ui'

export interface MessageAction {
  label: string
  onClick: () => void
}

export function MessageScreen(p: {
  eyebrow?: string
  title: string
  lead?: string
  primary?: MessageAction
  secondary?: MessageAction
  tip?: Tip | null
  onBack?: () => void
}) {
  return (
    <Screen
      top={p.onBack ? <TopBar onBack={p.onBack} /> : undefined}
      footer={
        p.primary || p.secondary ? (
          <>
            {p.primary && <Button onClick={p.primary.onClick}>{p.primary.label}</Button>}
            {p.secondary && (
              <Button variant="text" onClick={p.secondary.onClick}>
                {p.secondary.label}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <Body top={p.onBack ? undefined : 72} gap={12}>
        <Stack gap={12}>
          {p.eyebrow && <Eyebrow>{p.eyebrow}</Eyebrow>}
          <Title>{p.title}</Title>
          {p.lead && <Lead>{p.lead}</Lead>}
        </Stack>
        <TipSlot tip={p.tip} />
      </Body>
    </Screen>
  )
}
