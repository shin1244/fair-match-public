import { describe, expect, it } from 'vitest'
import {
  agesToBirthYears,
  birthYearsToAges,
  charCount,
  checkContact,
  checkProfile,
  maskPhone,
  normalizePhone,
  normalizeProfile,
} from './validate'

describe('charCount', () => {
  it.each([
    ['', 0],
    ['가나다', 3],
    ['abc', 3],
    ['😀', 1],
    ['안녕😀👋', 4],
  ])('%j → %i', (s, n) => {
    expect(charCount(s)).toBe(n)
  })
})

const appearance = { height_cm: 172, body_type: 'average' } as const

describe('normalizeProfile', () => {
  it('앞뒤 공백을 지운다', () => {
    expect(normalizeProfile({ ...appearance, display_name: '  도윤 ', intro: '\n안녕하세요 \n', headline: ' 개발자 ' })).toEqual({
      ...appearance,
      display_name: '도윤',
      intro: '안녕하세요',
      headline: '개발자',
    })
  })

  it('한 줄이 비거나 공백뿐이면 null', () => {
    expect(normalizeProfile({ ...appearance, display_name: '도윤', intro: '', headline: '   ' }).headline).toBeNull()
    expect(normalizeProfile({ ...appearance, display_name: '도윤', intro: '', headline: '' }).headline).toBeNull()
    expect(normalizeProfile({ ...appearance, display_name: '도윤', intro: '', headline: null }).headline).toBeNull()
  })

  it('한 줄을 빼먹은 입력도 null 로 채운다', () => {
    expect(normalizeProfile({ ...appearance, display_name: '도윤', intro: '' }).headline).toBeNull()
  })

  it('가운데 공백과 줄바꿈은 그대로 둔다', () => {
    expect(normalizeProfile({ ...appearance, display_name: '김 도윤', intro: '첫 줄\n\n둘째 줄', headline: null })).toMatchObject({
      display_name: '김 도윤',
      intro: '첫 줄\n\n둘째 줄',
    })
  })
})

describe('checkProfile', () => {
  it('문제가 없으면 빈 배열', () => {
    expect(checkProfile({ ...appearance, display_name: '도윤', intro: '', headline: null })).toEqual([])
    expect(checkProfile({ ...appearance, display_name: '열두글자까지괜찮아요요', intro: '가'.repeat(500), headline: '가'.repeat(20) })).toEqual(
      [],
    )
  })

  it.each([0, 49, 276, 165.5, NaN])('키 %s는 범위 밖이거나 정수가 아니다', (height_cm) => {
    expect(checkProfile({ ...appearance, height_cm, display_name: '도윤', intro: '' })).toEqual([
      { field: 'height_cm', code: 'invalid' },
    ])
  })

  it('이름과 키와 체형을 모두 비우면 세 칸을 함께 안내한다', () => {
    expect(checkProfile({ display_name: '', height_cm: NaN, body_type: '', intro: '' })).toEqual([
      { field: 'display_name', code: 'required' },
      { field: 'height_cm', code: 'invalid' },
      { field: 'body_type', code: 'invalid' },
    ])
  })

  it('이름이 비면 required', () => {
    expect(checkProfile({ ...appearance, display_name: '', intro: '', headline: null })).toEqual([
      { field: 'display_name', code: 'required' },
    ])
  })

  it('한도를 넘으면 too_long 과 max, 순서는 display_name, intro, headline', () => {
    expect(
      checkProfile({ ...appearance, display_name: '가'.repeat(13), intro: '가'.repeat(501), headline: '가'.repeat(21) }),
    ).toEqual([
      { field: 'display_name', code: 'too_long', max: 12 },
      { field: 'intro', code: 'too_long', max: 500 },
      { field: 'headline', code: 'too_long', max: 20 },
    ])
  })

  it('이모지는 한 글자로 센다', () => {
    expect(checkProfile({ ...appearance, display_name: '😀'.repeat(12), intro: '', headline: null })).toEqual([])
  })
})

describe('normalizePhone', () => {
  it.each([
    ['010-1234-5678', '01012345678'],
    ['010 1234 5678', '01012345678'],
    ['01012345678', '01012345678'],
    ['(010) 1234-5678', '01012345678'],
    ['+82 10-1234-5678', '01012345678'],
    ['+821012345678', '01012345678'],
    [' 010-1234-5678 ', '01012345678'],
    ['011-123-4567', '0111234567'],
    ['016-1234-5678', '01612345678'],
  ])('%j → %s', (raw, want) => {
    expect(normalizePhone(raw)).toBe(want)
  })

  it.each([
    ['', '빈 값'],
    ['02-123-4567', '유선'],
    ['031-123-4567', '유선'],
    ['010-123-4567', '010 은 11자리'],
    ['010-1234-56789', '너무 김'],
    ['011-12-3456', '너무 짧음'],
    ['010-1234-567a', '글자 섞임'],
    ['015-1234-5678', '없는 앞자리'],
  ])('%j → null (%s)', (raw) => {
    expect(normalizePhone(raw)).toBeNull()
  })
})

describe('maskPhone', () => {
  it('끝 네 자리만 보인다', () => {
    expect(maskPhone('1234')).toBe('010-****-1234')
    expect(maskPhone('0007')).toBe('010-****-0007')
  })
})

describe('checkContact', () => {
  it('문제가 없으면 빈 배열', () => {
    expect(checkContact({ kind: 'kakao', value: 'doyun_92' })).toEqual([])
    expect(checkContact({ kind: 'phone', value: '010-1234-5678' })).toEqual([])
  })

  it('비거나 공백뿐이면 required', () => {
    expect(checkContact({ kind: 'instagram', value: '   ' })).toEqual([{ field: 'value', code: 'required' }])
  })

  it('100자 넘으면 too_long', () => {
    expect(checkContact({ kind: 'other', value: 'a'.repeat(101) })).toEqual([
      { field: 'value', code: 'too_long', max: 100 },
    ])
  })

  it('전화번호 꼴이 아니면 invalid', () => {
    expect(checkContact({ kind: 'phone', value: '02-123-4567' })).toEqual([{ field: 'value', code: 'invalid' }])
  })
})

describe('agesToBirthYears', () => {
  it('시안의 예: 27–33세 → 1993–1999년생', () => {
    expect(agesToBirthYears(27, 33, 2026)).toEqual({ birth_year_min: 1993, birth_year_max: 1999 })
  })

  it('양 끝은 제한 없음', () => {
    expect(agesToBirthYears(19, 45, 2026)).toEqual({ birth_year_min: null, birth_year_max: null })
    expect(agesToBirthYears(19, 30, 2026)).toEqual({ birth_year_min: 1996, birth_year_max: null })
    expect(agesToBirthYears(25, 45, 2026)).toEqual({ birth_year_min: null, birth_year_max: 2001 })
  })

  it('한 살 범위도 된다', () => {
    expect(agesToBirthYears(30, 30, 2026)).toEqual({ birth_year_min: 1996, birth_year_max: 1996 })
  })

  it('거꾸로 된 범위는 RangeError', () => {
    expect(() => agesToBirthYears(33, 27, 2026)).toThrow(RangeError)
  })
})

describe('birthYearsToAges', () => {
  it('agesToBirthYears 의 반대', () => {
    expect(birthYearsToAges({ birth_year_min: 1993, birth_year_max: 1999 }, 2026)).toEqual({ youngest: 27, oldest: 33 })
  })

  it('null 은 슬라이더 끝', () => {
    expect(birthYearsToAges({ birth_year_min: null, birth_year_max: null }, 2026)).toEqual({ youngest: 19, oldest: 45 })
  })

  it('범위를 벗어나면 잘라 낸다', () => {
    expect(birthYearsToAges({ birth_year_min: 1960, birth_year_max: 2012 }, 2026)).toEqual({ youngest: 19, oldest: 45 })
  })

  it.each([
    [19, 45],
    [19, 30],
    [27, 33],
    [44, 45],
  ])('왕복: %i–%i세', (y, o) => {
    expect(birthYearsToAges(agesToBirthYears(y, o, 2026), 2026)).toEqual({ youngest: y, oldest: o })
  })
})
