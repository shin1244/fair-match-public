// 목 서버와 테스트가 함께 쓰는 예시 데이터. 이름, 소개, 날짜는 모두 예시입니다.
// 실제 일정과 인원은 아직 정하지 않았습니다(시안의 대괄호 값).
import type {
  CandidateDetail,
  CandidateSummary,
  Entry,
  EntryProgress,
  MatchDetail,
  MyMatch,
  Phase,
  PhotoRef,
  RecruitArea,
  Season,
  SurveyQuestion,
} from '../api/types'

export const SCHEDULE: Season['schedule'] = {
  recruit_ends_at: '2026-12-27T21:00:00+09:00',
  interest_ends_at: '2026-12-30T21:00:00+09:00',
  rank_ends_at: '2027-01-02T21:00:00+09:00',
  announce_at: '2027-01-03T20:00:00+09:00',
  accept_ends_at: '2027-01-05T20:00:00+09:00',
  rematch_at: '2027-01-06T20:00:00+09:00',
  purge_at: '2027-02-03T00:00:00+09:00',
}

/**
 * 지금 시각을 기준으로 단계에 맞는 일정을 만듭니다(목 서버용). 각 단계의 마감은 며칠 뒤 오후 9시라서
 * 언제 열어도 그 단계가 진행 중으로 보입니다. 날짜는 한국 시간으로 적습니다.
 */
export function scheduleAround(phase: Phase, now: Date): Season['schedule'] {
  // 단계별로 '오늘'이 각 마감에서 며칠 떨어져 있는지
  const offset: Record<Phase, number> = { recruiting: 0, browsing: 4, ranking: 7, announced: 10, closed: 30 }
  const at = (days: number, hour: number) => seoulAt(now, days - offset[phase], hour)
  return {
    recruit_ends_at: at(3, 21),
    interest_ends_at: at(5, 21),
    rank_ends_at: at(8, 21),
    announce_at: at(9, 20),
    accept_ends_at: at(11, 20),
    rematch_at: at(12, 20),
    purge_at: at(40, 0),
  }
}

/** now 의 한국 날짜에서 days 일 뒤 hour 시(한국 시간)를 '+09:00' 꼴로 */
function seoulAt(now: Date, days: number, hour: number): string {
  const kst = new Date(now.getTime() + 9 * 3600_000)
  const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + days, hour))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00:00+09:00`
}

/** 시즌 1 모집 지역. 역 좌표는 위키백과와 OpenStreetMap, 반지름은 가설 값입니다. 독산역은 가산동 3단지 남쪽을 넣으려고 더했습니다. */
export const RECRUIT_AREA: RecruitArea = {
  name: '구디·가디',
  zones: [
    { name: '구로디지털단지역', latitude: 37.4853, longitude: 126.9016, radius_m: 1500 },
    { name: '가산디지털단지역', latitude: 37.4817, longitude: 126.8825, radius_m: 1500 },
    { name: '독산역', latitude: 37.4656, longitude: 126.8897, radius_m: 1000 },
  ],
}

export function makeSeason(phase: Phase, over: Partial<Season> = {}): Season {
  return {
    id: 1,
    name: 'SEASON 01',
    phase,
    candidates_k: 8,
    recruit_area: RECRUIT_AREA,
    invites_open: false,
    region_scope: [
      { sido_code: '11', sido_name: '서울특별시' },
      { sido_code: '41', sido_name: '경기도' },
      { sido_code: '28', sido_name: '인천광역시' },
    ],
    schedule: SCHEDULE,
    stats: { participants: 0, women: 0, men: 0, expected_match_pct: null },
    ...over,
  }
}

export function makeProgress(over: Partial<EntryProgress> = {}): EntryProgress {
  return {
    candidates: 8,
    viewed: 0,
    interest_sent: false,
    ranking_submitted: false,
    ranking_count: 0,
    ...over,
  }
}

export function makeEntry(over: Partial<Entry> = {}): Entry {
  return {
    season_id: 1,
    status: 'ready',
    gender: 'male',
    age: { birth_year_min: 1993, birth_year_max: 1999 },
    location: {
      region: { code: '41135', sido_name: '경기도', name: '성남시 분당구', short_name: '분당구' },
      distance_level: 3,
    },
    exclude_same_org: true,
    rematch_opt_in: true,
    onboarding: { missing: [], complete: true },
    progress: null,
    ...over,
  }
}

/** 시안의 사진 자리 색(tokens.css --color-photo-1..8) */
export const PHOTO_COLORS = [
  '#E9DDD6',
  '#DCD3DD',
  '#D9DED3',
  '#E7D5D8',
  '#D5DBE3',
  '#E6DFCB',
  '#DDD0C8',
  '#D3DAD7',
] as const

/** 사진 대신 쓰는 실루엣 그림(시안과 같은 모양) */
export function silhouette(i: number, w = 600, h = 800): PhotoRef {
  const color = PHOTO_COLORS[i % PHOTO_COLORS.length]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice">` +
    `<rect width="100" height="100" fill="${color}"/>` +
    `<circle cx="50" cy="42" r="17" fill="rgba(23,22,26,0.14)"/>` +
    `<path d="M16 100c0-21 15-32 34-32s34 11 34 32z" fill="rgba(23,22,26,0.14)"/></svg>`
  return {
    id: `00000000-0000-4000-8000-${String(900 + i).padStart(12, '0')}`,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    url_expires_at: '2099-01-01T00:00:00+09:00',
    width: w,
    height: h,
  }
}

// 시안(design/screens/S08)과 같은 순서와 사진 자리 색
const WOMEN = [
  ['서연', 1996, '수지구', '연구원', 164, 'athletic'],
  ['지우', 1997, '서초구', '기획자', 168, 'average'],
  ['하린', 1996, '분당구', '디자이너', 161, 'slim'],
  ['민서', 1999, '수정구', '대학원생', 166, 'full'],
  ['유진', 1996, '용산구', '데이터 분석가', 172, 'muscular'],
  ['수아', 1998, '강남구', null, 159, 'average'],
  ['다은', 1998, '마포구', null, 163, 'athletic'],
  ['채원', 1995, '송파구', '개발자', 166, 'slim'],
] as const

export const userId = (i: number) => `00000000-0000-4000-8000-${String(100 + i).padStart(12, '0')}`

export function makeCandidates(opts: { revealed?: boolean } = {}): CandidateSummary[] {
  return WOMEN.map(([name, year, region, headline, height_cm, body_type], i) => ({
    user_id: userId(i),
    display_order: i + 1,
    display_name: name,
    height_cm,
    body_type,
    birth_year: year,
    region_name: region,
    headline,
    cover_photo: silhouette(i),
    viewed: i < 3,
    interest_to_me: opts.revealed ? i === 4 : null,
  }))
}

export function makeCandidateDetail(i: number): CandidateDetail {
  const base = makeCandidates()[i]
  if (!base) throw new Error(`후보 ${i} 없음`)
  return {
    ...base,
    intro: '주말엔 동네 빵집을 찾아다니고, 평일 저녁엔 천천히 달리기를 해요. 좋아하는 걸 오래 좋아하는 편이에요.',
    photos: [silhouette(i), silhouette(i + 1), silhouette(i + 2)],
    common_answers: [
      { question_key: 'weekend', tag: '주말엔 집에서' },
      { question_key: 'drinking', tag: '술은 가끔' },
      { question_key: 'pet', tag: '고양이파' },
    ],
  }
}

export function makeMatchDetail(over: Partial<MatchDetail> = {}): MatchDetail {
  const partner = makeCandidateDetail(0)
  return {
    id: 1,
    kind: 'ranked',
    partner: {
      user_id: partner.user_id,
      display_name: partner.display_name,
      height_cm: partner.height_cm,
      body_type: partner.body_type,
      birth_year: partner.birth_year,
      region_name: partner.region_name,
      headline: partner.headline,
      intro: partner.intro,
      photos: partner.photos,
      common_answers: partner.common_answers,
    },
    my_response: null,
    accept_deadline: SCHEDULE.accept_ends_at,
    contact: null,
    revealed_at: null,
    feedback_available_at: null,
    ...over,
  }
}

export function makeMyMatch(over: Partial<MyMatch> = {}): MyMatch {
  return { status: 'waiting', round: 0, match: null, rematch: null, ...over }
}

/**
 * 설문 12문항 예시(조건 6 + 대화 거리 6). 질문과 보기 글은 예시이고,
 * 실제 문항은 서버의 survey_questions 표에 들어갑니다. 대화 거리 문항의 tag 는 후보 카드의 공통점으로 보입니다.
 */
export const SURVEY_EXAMPLES: SurveyQuestion[] = [
  q('meeting', 1, 'condition', '어떤 만남을\n찾고 있어요?', [
    [1, '진지한 연애', '진지한 연애'],
    [2, '결혼도 생각해요', '결혼 생각'],
    [3, '일단 만나 보고 싶어요', '일단 만나 보기'],
  ]),
  q('children', 2, 'condition', '나중에 아이를\n원해요?', [
    [1, '원해요'],
    [2, '원하지 않아요'],
    [3, '아직 모르겠어요'],
  ]),
  q('smoking', 3, 'condition', '담배를 피워요?\n전자담배도 포함이에요', [
    [1, '안 피워요', '비흡연'],
    [2, '가끔 피워요'],
    [3, '피워요'],
  ]),
  q('drinking', 4, 'condition', '술은\n얼마나 마셔요?', [
    [1, '안 마셔요', '술은 안 마셔요'],
    [2, '가끔 한두 잔', '술은 가끔'],
    [3, '자주 즐겨요', '술을 즐겨요'],
  ]),
  {
    ...q('religion', 5, 'condition', '종교가\n있나요?', [
      [1, '없어요'],
      [2, '기독교'],
      [3, '천주교'],
      [4, '불교'],
      [5, '그 밖의 종교'],
    ]),
    sensitive: true,
  },
  q('pet', 6, 'condition', '반려동물과\n함께 지내도 괜찮아요?', [
    [1, '지금 키우고 있어요', '반려동물과 함께'],
    [2, '좋아요', '동물 좋아해요'],
    [3, '어려워요'],
  ]),
  q('weekend', 7, 'conversation', '쉬는 날엔\n주로 어디에 있어요?', [
    [1, '집에서 쉬어요', '주말엔 집에서'],
    [2, '동네를 걸어요', '주말엔 동네 산책'],
    [3, '멀리 나가요', '주말엔 멀리'],
  ]),
  q('first_place', 8, 'conversation', '처음 만난다면\n어디가 좋아요?', [
    [1, '조용한 카페', '첫 만남은 카페'],
    [2, '밥 먹으면서', '첫 만남은 식사'],
    [3, '걸으면서', '첫 만남은 산책'],
  ]),
  q('travel', 9, 'conversation', '여행은\n어떻게 다녀요?', [
    [1, '계획을 꼼꼼히', '계획 세우는 여행'],
    [2, '그때그때 정해요', '즉흥 여행'],
    [3, '여행보다 집이 좋아요', '여행보다 집'],
  ]),
  q('chronotype', 10, 'conversation', '아침형이에요,\n저녁형이에요?', [
    [1, '아침형', '아침형'],
    [2, '저녁형', '저녁형'],
    [3, '그때그때 달라요', '아침저녁 그때그때'],
  ]),
  q('texting', 11, 'conversation', '연락은\n얼마나 자주 해요?', [
    [1, '틈날 때마다', '연락 자주'],
    [2, '하루 한두 번', '연락은 하루 한두 번'],
    [3, '만나서 이야기해요', '연락보다 만남'],
  ]),
  q('work_talk', 12, 'conversation', '쉬는 날에도\n일이나 전공 이야기를 해요?', [
    [1, '좋아해요', '일 이야기 좋아요'],
    [2, '가끔은요', '일 이야기 가끔'],
    [3, '쉬는 날엔 쉬어요', '쉬는 날엔 쉬기'],
  ]),
]

function q(
  key: string,
  position: number,
  kind: SurveyQuestion['kind'],
  prompt: string,
  options: [number, string, string?][],
): SurveyQuestion {
  return {
    key,
    position,
    kind,
    sensitive: false,
    prompt,
    options: options.map(([value, label, tag]) => (tag ? { value, label, tag } : { value, label })),
  }
}
