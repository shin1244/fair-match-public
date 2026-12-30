// 가입한 사람의 참가 신청 화면 연결: 동의 → S03 나이대 → 설문 → S04 사진 → S04b 소개 → 연락처와 회사 메일 → S05 → S05b.
// 각 화면은 저장에 성공해야 다음으로 갑니다. 내 정보에서 고치러 왔으면(?from=me) 그 묶음만 돌고 돌아갑니다.
import { useState } from 'react'
import { redirect, useLoaderData, useNavigate, type LoaderFunctionArgs } from 'react-router'
import type { ConsentKind, Contact, Crush, Exclusion, OnboardingStep, Photo, SurveyAnswerInput } from '../../api/types'
import { isBodyType } from '../../logic/appearance'
import { resumePath } from '../../logic/flow'
import { birthYearsLabel, fieldMessage } from '../../logic/format'
import { canRemovePhoto, MAX_PHOTOS, MIN_PHOTOS } from '../../logic/photos'
import { isEmail } from '../../logic/signup'
import { canSubmit, chooseValue, setHidden, setMustMatch, sortQuestions, toggleAccept } from '../../logic/survey'
import { seoulYear } from '../../logic/time'
import { tipFor } from '../../logic/tips'
import { agesToBirthYears, AGE_MAX, AGE_MIN, birthYearsToAges, checkContact, checkProfile, maskPhone, normalizePhone, normalizeProfile } from '../../logic/validate'
import {
  AgeScreen,
  ConsentScreen,
  ContactScreen,
  CrushScreen,
  ExcludeScreen,
  IntroScreen,
  PhotosScreen,
  type ProfileField,
  SurveyScreen,
} from '../../screens/onboarding'
import { ConfirmSheet, Toast } from '../../ui'
import { api, requireSeason, sid, unwrap } from '../api'
import { useFlowNav } from '../flowNav'
import { paths } from '../paths'
import { loadEntry, useMe, useRun, useSeason, useSheet } from '../session'
import { openDoc, SeasonRulesSheet } from './common'

/** 참가 신청을 시작한 사람만. 시작 전이면 동의 화면으로 */
async function requireEntry() {
  const season = await requireSeason()
  const entry = await loadEntry(season)
  if (!entry || entry.status === 'cancelled') throw redirect(paths.consent)
  return { season, entry }
}

// ─── 참가 신청 시작 ──────────────────────────────────────

export async function consentLoader() {
  return unwrap(api.GET('/consents/current'))
}

/** 이미 가입한 사람이 새 시즌에 신청하는 곳. 처음 가입한 사람은 가입할 때 동의해서 거치지 않습니다. */
export function ConsentRoute() {
  const { documents } = useLoaderData<typeof consentLoader>()
  const me = useMe()
  const season = useSeason()
  const navigate = useNavigate()
  const nav = useFlowNav('consent')
  const { busy, error, run } = useRun()
  const missing = documents.filter((d) => d.required && !me.consents.some((c) => c.kind === d.kind && c.version === d.version))
  const [checked, setChecked] = useState<ConsentKind[]>([])

  const start = () =>
    run(async () => {
      if (missing.length > 0) {
        await unwrap(api.POST('/me/consents', { body: { items: missing.map((d) => ({ kind: d.kind, version: d.version })) } }))
      }
      const entry = await unwrap(api.POST('/seasons/{season_id}/entry', { params: { path: sid(season) } }))
      navigate(entry.status === 'onboarding' ? resumePath(entry.onboarding.missing) : paths.home, { replace: true })
    })

  return (
    <ConsentScreen
      seasonName={season.name}
      consents={missing.map((d) => ({ kind: d.kind, title: d.title, required: d.required, checked: checked.includes(d.kind) }))}
      busy={busy}
      error={error}
      tip={tipFor('consent', new Date())}
      onToggle={(kind) => setChecked((ks) => (ks.includes(kind) ? ks.filter((k) => k !== kind) : [...ks, kind]))}
      onView={(kind) => openDoc(missing.find((d) => d.kind === kind)!.url)}
      onNext={() => void start()}
      onBack={() => nav.back(paths.home)}
    />
  )
}

// ─── S03 나이대 ─────────────────────────────────────────

export const ageLoader = requireEntry

export function AgeRoute() {
  const { entry } = useLoaderData<typeof ageLoader>()
  const season = useSeason()
  const nav = useFlowNav('age')
  const { open } = useSheet()
  const year = seoulYear(season.schedule.recruit_ends_at)
  const [ages, setAges] = useState(() => birthYearsToAges(entry.age, year))
  const { busy, error, clear, run } = useRun()
  const range = agesToBirthYears(ages.youngest, ages.oldest, year)
  const next = () => {
    if (busy) return
    void run(async () => {
      await unwrap(api.PATCH('/seasons/{season_id}/entry', { params: { path: sid(season) }, body: range }))
      nav.next()
    })
  }
  return (
    <>
      <AgeScreen
        min={AGE_MIN}
        max={AGE_MAX}
        youngest={ages.youngest}
        oldest={ages.oldest}
        birthYearsLabel={birthYearsLabel(range)}
        tip={tipFor('age', new Date())}
        onChange={(youngest, oldest) => setAges({ youngest, oldest })}
        onNext={next}
        onBack={() => nav.back()}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── 설문 (한 화면 한 문항) ──────────────────────────────

export async function surveyLoader({ params }: LoaderFunctionArgs) {
  const { season } = await requireEntry()
  const [survey, answers, consents] = await Promise.all([
    unwrap(api.GET('/seasons/{season_id}/survey', { params: { path: sid(season) } })),
    unwrap(api.GET('/seasons/{season_id}/entry/survey', { params: { path: sid(season) } })),
    unwrap(api.GET('/consents/current')),
  ])
  const questions = sortQuestions(survey.questions)
  const n = Number(params.n)
  if (!Number.isInteger(n) || n < 1 || n > questions.length) throw redirect(paths.survey(1))
  const question = questions[n - 1]!
  const saved = answers.answers.find((a) => a.question_key === question.key)
  const sensitiveDoc = consents.documents.find((d) => d.kind === 'sensitive') ?? null
  return {
    n,
    total: questions.length,
    question,
    saved: saved ? ({ value: saved.value, must_match: saved.must_match, accept: saved.accept, hidden: saved.hidden } satisfies SurveyAnswerInput) : null,
    sensitiveDoc,
  }
}

export function SurveyRoute() {
  const data = useLoaderData<typeof surveyLoader>()
  // 문항마다 상태를 새로 시작
  return <SurveyQuestionRoute key={data.question.key} {...data} />
}

function SurveyQuestionRoute({ n, total, question, saved, sensitiveDoc }: Awaited<ReturnType<typeof surveyLoader>>) {
  const season = useSeason()
  const me = useMe()
  const nav = useFlowNav('survey')
  const { open } = useSheet()
  const [consent, setConsent] = useState(false) // 민감정보 동의 묻기(기록을 남기지 않는 시트)
  const [answer, setAnswer] = useState<SurveyAnswerInput | null>(saved)
  const { busy, error, clear, run } = useRun()
  const path = { params: { path: { ...sid(season), question_key: question.key } } }
  const hasSensitiveConsent = me.consents.some((c) => c.kind === 'sensitive')

  const goNext = () => (n < total ? nav.next(paths.survey(n + 1)) : nav.next())

  const submit = (withConsent = false) =>
    run(async () => {
      if (!canSubmit(question, answer)) return
      if (withConsent && sensitiveDoc) {
        await unwrap(api.POST('/me/consents', { body: { items: [{ kind: 'sensitive', version: sensitiveDoc.version }] } }))
      }
      await unwrap(api.PUT('/seasons/{season_id}/entry/survey/{question_key}', { ...path, body: answer }))
      goNext()
    })

  const skip = () =>
    run(async () => {
      if (saved) await unwrap(api.DELETE('/seasons/{season_id}/entry/survey/{question_key}', path))
      goNext()
    })

  return (
    <>
      <SurveyScreen
        index={n}
        total={total}
        question={question}
        answer={answer}
        onValue={(v) => setAnswer((a) => chooseValue(a, v))}
        onMustMatch={(on) => setAnswer((a) => (a ? setMustMatch(a, on) : a))}
        onToggleAccept={(v) => setAnswer((a) => (a ? toggleAccept(question, a, v) : a))}
        onHidden={(h) => setAnswer((a) => (a ? setHidden(a, h) : a))}
        onNext={() => {
          if (busy) return
          if (question.sensitive && !hasSensitiveConsent) setConsent(true)
          else void submit()
        }}
        onSkip={question.sensitive ? () => !busy && void skip() : undefined}
        onBack={() => (n > 1 ? nav.back(paths.survey(n - 1) + (nav.fromMe ? '?from=me' : '')) : nav.back())}
        onRules={() => open('rules')}
      />
      <ConfirmSheet
        open={consent}
        title="민감정보 처리 동의"
        body={'종교는 민감정보라서 따로 동의를 받아요.\n후보 거르기와 대화 거리에만 쓰고, 동의는 내 정보에서 언제든 거둘 수 있어요.'}
        confirmLabel="동의하고 저장"
        busy={busy}
        error={error}
        onConfirm={() => void submit(true)}
        onClose={() => setConsent(false)}
      />
      <SeasonRulesSheet />
      <Toast message={consent ? null : error} onClose={clear} />
    </>
  )
}

// ─── S04 사진 ───────────────────────────────────────────

export async function photosLoader() {
  const { entry } = await requireEntry()
  const list = await unwrap(api.GET('/me/photos'))
  return { entry, photos: list.photos }
}

export function PhotosRoute() {
  const data = useLoaderData<typeof photosLoader>()
  const nav = useFlowNav('photos')
  const { open } = useSheet()
  const [photos, setPhotos] = useState<Photo[]>(data.photos)
  const { busy, error, run } = useRun()

  const add = (file: File) =>
    run(async () => {
      const form = new FormData()
      form.append('file', file)
      const photo = await unwrap(api.POST('/me/photos', { body: form as never }))
      setPhotos((ps) => [...ps, photo])
    })

  const reorder = (ids: string[]) => {
    const before = photos
    setPhotos(ids.map((id, i) => ({ ...before.find((p) => p.id === id)!, position: i + 1 }))) // 바로 보여 주고
    void run(async () => {
      const r = await unwrap(api.PUT('/me/photos/order', { body: { photo_ids: ids } }))
      setPhotos(r.photos)
    }).then((ok) => !ok && setPhotos(before)) // 실패하면 되돌림
  }

  const remove = (id: string) =>
    run(async () => {
      await unwrap(api.DELETE('/me/photos/{photo_id}', { params: { path: { photo_id: id } } }))
      setPhotos((ps) => ps.filter((p) => p.id !== id).map((p, i) => ({ ...p, position: i + 1 })))
    })

  return (
    <>
      <PhotosScreen
        photos={photos}
        min={MIN_PHOTOS}
        max={MAX_PHOTOS}
        busy={busy}
        error={error}
        canRemove={canRemovePhoto(photos.length, data.entry.status === 'ready')}
        tip={tipFor('photos', new Date())}
        onAdd={(f) => void add(f)}
        onReorder={reorder}
        onRemove={(id) => void remove(id)}
        onNext={() => nav.next()}
        onBack={() => nav.back()}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
    </>
  )
}

// ─── S04b 소개 ──────────────────────────────────────────

const PROFILE_LABEL: Record<ProfileField, string> = { display_name: '이름', height_cm: '키', body_type: '체형', headline: '하는 일이나 전공', intro: '소개' }
const isProfileField = (f: string): f is ProfileField => f in PROFILE_LABEL

export async function introLoader() {
  await requireEntry()
  return { profile: await unwrap(api.GET('/me/profile')) }
}

export function IntroRoute() {
  const { profile } = useLoaderData<typeof introLoader>()
  const nav = useFlowNav('intro')
  const { open } = useSheet()
  const [v, setV] = useState({
    display_name: profile.display_name ?? '',
    height_cm: profile.height_cm?.toString() ?? '',
    body_type: profile.body_type ?? '',
    headline: profile.headline ?? '',
    intro: profile.intro ?? '',
  })
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({})
  const { busy, error, clear, run } = useRun()

  const next = () => {
    if (busy) return
    const height = /^\d{2,3}$/.test(v.height_cm.trim()) ? Number(v.height_cm) : NaN
    const input = normalizeProfile({ ...v, height_cm: height })
    const found = checkProfile(input)
    const { body_type } = input
    if (found.length > 0 || !isBodyType(body_type)) {
      const messages: Partial<Record<ProfileField, string>> = {}
      for (const e of found) {
        if (!isProfileField(e.field)) continue
        if (e.field === 'height_cm') messages.height_cm = '50~275cm 사이의 정수를 적어 주세요.'
        else if (e.field === 'body_type') messages.body_type = '체형을 선택해 주세요.'
        else messages[e.field] = fieldMessage(e, PROFILE_LABEL[e.field])
      }
      setErrors(messages)
      return
    }
    void run(
      async () => {
        await unwrap(api.PUT('/me/profile', { body: { ...input, body_type } }))
        nav.next()
      },
      (e) => {
        const fields = e.fields.filter((f) => isProfileField(f.field))
        if (fields.length === 0) return false
        setErrors(Object.fromEntries(fields.map((f) => [f.field, e.message])))
        return true
      },
    )
  }

  return (
    <>
      <IntroScreen
        displayName={v.display_name}
        heightCm={v.height_cm}
        bodyType={v.body_type}
        headline={v.headline}
        intro={v.intro}
        errors={errors}
        onChange={(f, value) => {
          setV((o) => ({ ...o, [f]: value }))
          setErrors((e) => ({ ...e, [f]: undefined }))
        }}
        onNext={next}
        onBack={() => nav.back()}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── 연락처와 회사 메일 ─────────────────────────────────────────────

const CONTACT_LABEL: Record<Contact['kind'], string> = { phone: '전화번호', kakao: '카카오톡 ID', instagram: '인스타그램', other: '연락처' }

export const contactLoader = introLoader

export function ContactRoute() {
  const { profile } = useLoaderData<typeof contactLoader>()
  const me = useMe()
  const nav = useFlowNav('contact')
  const { open } = useSheet()
  const [kind, setKind] = useState<Contact['kind']>(profile.contact?.kind ?? 'phone')
  const [value, setValue] = useState(profile.contact?.value ?? '')
  const [email, setEmail] = useState(me.email ?? '')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const { busy, error, clear, run } = useRun()

  const next = () => {
    if (busy) return
    const c = { kind, value: value.trim() }
    const found = checkContact(c)
    if (found[0]) return setFieldError(fieldMessage(found[0], CONTACT_LABEL[kind]))
    const mail = email.trim()
    if (!isEmail(mail)) return setEmailError('메일 주소를 다시 확인해 주세요.')
    const body = kind === 'phone' ? { kind, value: normalizePhone(c.value)! } : c
    void run(
      async () => {
        await unwrap(api.PUT('/me/contact', { body }))
        if (mail !== me.email) await unwrap(api.PATCH('/me', { body: { email: mail } }))
        nav.next()
      },
      (e) => {
        // 개인 메일이나 임시 메일처럼 서버만 아는 이유로 거절하면 메일 칸 아래에 보여 줍니다.
        if (!e.fields.some((f) => f.field === 'email')) return false
        setEmailError(e.message)
        return true
      },
    )
  }

  return (
    <>
      <ContactScreen
        kind={kind}
        value={value}
        error={fieldError}
        email={email}
        emailError={emailError}
        onKind={(k) => {
          setKind(k)
          setFieldError(null)
        }}
        onValue={(v) => {
          setValue(v)
          setFieldError(null)
        }}
        onEmail={(v) => {
          setEmail(v)
          setEmailError(null)
        }}
        onNext={next}
        onBack={() => nav.back()}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── S05 피하고 싶은 사람 ────────────────────────────────

export async function excludeLoader() {
  const { season, entry } = await requireEntry()
  const list = await unwrap(api.GET('/seasons/{season_id}/entry/exclusions', { params: { path: sid(season) } }))
  return { entry, sameOrg: list.exclude_same_org, items: list.items }
}

export function ExcludeRoute() {
  const data = useLoaderData<typeof excludeLoader>()
  const season = useSeason()
  const me = useMe()
  const nav = useFlowNav('exclude')
  const { open } = useSheet()
  const [sameOrg, setSameOrg] = useState(data.sameOrg)
  const [items, setItems] = useState<Exclusion[]>(data.items)
  const [phone, setPhone] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const { error, clear, run } = useRun()
  const path = { params: { path: sid(season) } }

  const changeSameOrg = (on: boolean) => {
    if (on === sameOrg) return
    setSameOrg(on)
    void run(() => unwrap(api.PATCH('/seasons/{season_id}/entry', { ...path, body: { exclude_same_org: on } }))).then((ok) => !ok && setSameOrg(!on))
  }

  const add = () => {
    const n = normalizePhone(phone)
    if (!n) return setFieldError('전화번호를 다시 확인해 주세요.')
    void run(async () => {
      const item = await unwrap(api.POST('/seasons/{season_id}/entry/exclusions', { ...path, body: { phone: n } }))
      setItems((xs) => [...xs, item])
      setPhone('')
    })
  }

  const remove = (id: number) =>
    run(async () => {
      await unwrap(api.DELETE('/seasons/{season_id}/entry/exclusions/{exclusion_id}', { params: { path: { ...sid(season), exclusion_id: id } } }))
      setItems((xs) => xs.filter((x) => x.id !== id))
    })

  return (
    <>
      <ExcludeScreen
        companyDomain={me.company_domain}
        excludeSameOrg={sameOrg}
        phone={phone}
        error={fieldError}
        excluded={items.map((x) => ({ id: x.id, masked: maskPhone(x.phone_hint) }))}
        onExcludeSameOrg={changeSameOrg}
        onAddEmail={() => nav.next(paths.contact)}
        onPhone={(v) => {
          setPhone(v)
          setFieldError(null)
        }}
        onAdd={add}
        onRemove={(id) => void remove(id)}
        onNext={() => nav.next()}
        onBack={() => nav.back()}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── S05b 만나고 싶었던 사람 ─────────────────────────────

export async function crushLoader() {
  const { season, entry } = await requireEntry()
  const list = await unwrap(api.GET('/seasons/{season_id}/entry/crushes', { params: { path: sid(season) } }))
  return { entry, items: list.items }
}

export function CrushRoute() {
  const data = useLoaderData<typeof crushLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const nav = useFlowNav('crush')
  const [items, setItems] = useState<Crush[]>(data.items)
  const [editing, setEditing] = useState<number | null>(null)
  const [phone, setPhone] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const { busy, error, clear, run } = useRun()

  const save = () => {
    const n = normalizePhone(phone)
    if (!n || editing === null) return setFieldError('전화번호를 다시 확인해 주세요.')
    const position = editing
    void run(
      async () => {
        const item = await unwrap(api.PUT('/seasons/{season_id}/entry/crushes/{position}', { params: { path: { ...sid(season), position } }, body: { phone: n } }))
        setItems((xs) => [...xs.filter((x) => x.position !== position), item].sort((a, b) => a.position - b.position))
        setEditing(null)
        setPhone('')
      },
      (e) => {
        setFieldError(e.message)
        return true
      },
    )
  }

  const remove = (position: number) =>
    run(async () => {
      await unwrap(api.DELETE('/seasons/{season_id}/entry/crushes/{position}', { params: { path: { ...sid(season), position } } }))
      setItems((xs) => xs.filter((x) => x.position !== position))
    })

  // 참가 신청 완료. 내 정보에서 고치러 왔거나 이미 확정이면 저장만 하고 돌아갑니다.
  const complete = () => {
    if (busy) return
    if (nav.fromMe) return navigate(paths.me)
    if (data.entry.status !== 'onboarding') return navigate(paths.home)
    void run(
      async () => {
        await unwrap(api.POST('/seasons/{season_id}/entry/complete', { params: { path: sid(season) } }))
        navigate(paths.home, { replace: true })
      },
      (e) => {
        if (e.code !== 'onboarding_incomplete') return false
        navigate(resumePath(e.fields.map((f) => f.field as OnboardingStep)))
        return true
      },
    )
  }

  return (
    <>
      <CrushScreen
        busy={busy}
        slots={[1, 2, 3].map((pos) => {
          const c = items.find((x) => x.position === pos)
          return c ? maskPhone(c.phone_hint) : null
        })}
        editing={editing}
        phone={phone}
        error={fieldError}
        onOpen={(pos) => {
          setEditing(pos)
          setPhone('')
          setFieldError(null)
        }}
        onRemove={(pos) => void remove(pos)}
        onPhone={(v) => {
          setPhone(v)
          setFieldError(null)
        }}
        onSave={save}
        onCancel={() => setEditing(null)}
        onComplete={complete}
        onSkip={complete}
        onBack={() => nav.back()}
      />
      <Toast message={error} onClose={clear} />
    </>
  )
}
