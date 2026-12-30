# db

시즌 1 회원 DB의 스키마입니다. PostgreSQL 13 이상에서 씁니다. 표의 구조와 제약만 있고 회원 데이터는 없습니다. 테스트에 나오는 사람, 날짜, 코드는 모두 지어낸 값입니다.

[서버](../server/README.md)가 이 스키마를 씁니다. 마이그레이션은 서버가 올리지 않으므로 직접 올립니다.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0001_init.up.sql
```

| 파일 | 내용 |
| --- | --- |
| [`migrations/0001_init.up.sql`](migrations/0001_init.up.sql) | 테이블 17개, 뷰 2개 |
| [`migrations/0001_init.down.sql`](migrations/0001_init.down.sql) | 되돌리기 |
| [`test/schema_test.sql`](test/schema_test.sql) | DB가 막아야 하는 것과 지운 뒤 남는 것 129가지. 끝에 ROLLBACK 합니다 |
| [`test/run.sh`](test/run.sh) | 빈 DB에 up → 테스트 → down → up → down |

```sh
createdb fm_test
DATABASE_URL=postgres:///fm_test db/test/run.sh
```

2026-12-30 PostgreSQL 16.16에서 모두 통과했습니다.

## 개인정보를 다루는 방식

| 항목 | 방식 | 스키마 |
| --- | --- | --- |
| 전화번호 | 원문을 저장하지 않고 서버 비밀 키로 만든 HMAC만 둡니다 | `*_hmac` |
| 제외·지목한 사람의 번호 | HMAC과, 본인이 알아볼 수 있게 끝 네 자리만 둡니다 | `phone_hint` |
| 생년월일 | 모집하는 나이(시즌 1은 만 20~39세)인지 확인하는 데만 쓰고 출생 연도만 남깁니다 | `users.birth_year` |
| 만 19세 이상 | 생년월일 입력과 동의로 확인합니다. | `consents.kind = 'adult'` |
| 연락처 | 서버가 암호화한 값만 둡니다 | `contacts.ciphertext` |
| 프로필·사진·연락처 보관 | 시즌 정리 때 지웁니다. 따로 동의한 사람만 마지막 참가 뒤 1년까지 보관합니다 | `consents.kind = 'retention'`, `users.last_season_at` |
| 상대의 순위 | 후보와 순위를 읽는 뷰에 상대가 매긴 순위와 상대가 고른 내 사진이 없습니다 | `candidate_views` |
| 사진에 받은 표 | 누가 골랐는지 없이 사진별 합만 읽습니다. 표 수도 내보내지 않고 가장 많은 사진만 알립니다. 시즌 정리 때 지웁니다 | `photo_votes` |

전화번호는 가짓수가 적어서 HMAC 키가 새면 원래 번호를 찾아낼 수 있습니다. HMAC 키와 연락처 암호화 키는 DB나 저장소에 두지 말고 따로 보관해야 합니다.

## 테이블

| 묶음 | 테이블 | 지워지는 때 |
| --- | --- | --- |
| 회원 정보 | `users`, `consents` | 탈퇴 |
| 회원 정보 | `profiles`, `photos`, `contacts` | 시즌 정리(보관 동의가 있으면 마지막 참가 뒤 1년) 또는 탈퇴 |
| 시즌 참가 | `seasons` | 남김 |
| 시즌 참가 | `entries`, `exclusions`, `crushes` | 시즌 정리 또는 탈퇴 |
| 매칭 | `match_runs` | 남김(`input`은 시즌 정리 때 비움) |
| 매칭 | `candidate_pairs`, `matches`, `feedback` | 시즌 정리 또는 탈퇴 |
| 알림 | `notifications` | 탈퇴 |
| 안전 | `reports`, `banned_identities` | 남김. 보관 기한은 아직 정하지 않았습니다 |
| 안전 | `blocks` | 차단한 사람이 탈퇴할 때 |

설문 문항과 모집 지역 범위는 테이블에 두지 않고 Go 코드에 둘 예정입니다. 시즌이 쓴 문항은 `seasons.survey_version`으로 찾습니다. 다음 시즌 우선권(`users.priority_granted_at`)은 좌석 추첨에서 빠진 사람에게만 줍니다.

## 서버가 확인할 것

DB가 막는 규칙은 테스트 파일에서 볼 수 있습니다. 아래는 시각이나 다른 테이블을 봐야 해서 서버가 확인합니다.

- 가입할 때 모집하는 나이(시즌 1은 만 20~39세)인지, `banned_identities`에 같은 번호가 있는지
- 참가를 확정할 때 회사 메일, 필수 동의(`terms`, `privacy`, `adult`), 프로필, 사진 3장 이상, 연락처가 있는지
- 마감 시각과 단계. `match_runs.published_at` 전에는 결과를 내보내지 않기
- `entries.survey`의 문항 키와 값, 민감 문항의 동의 여부
- 순위가 1부터 빈틈없이 이어지는지, `candidates_k` 이하인지
- 순위에 넣은 사람마다 그 사람의 볼 수 있는 사진을 한 장 골랐는지(`rules.CheckRanking`)
- 사진 결과는 재매칭의 수락 마감(`rematch_at + accept_window`)이 지난 뒤부터 시즌 정리 전까지만 내보내기. 두 표 이상 받은 사진만 알리기(`rules.TopPhotos`)
- 후보와 순위는 `candidate_views`로 읽기. `interest_to_me`는 관심 마감 뒤에만 내보내기
- 피드백을 답할 수 있는 기간인지(`rules.FeedbackOpensAt`), 그 사람에게 묻는 문항인지(`rules.FeedbackKeys`). 참가를 확정한 사람이면 짝을 찾지 못했어도 답합니다
- `meet_again`(이 분을 또 만나고 싶은지)의 답은 둘 다 '네'여도 상대에게 알리지 않기

사진 자리와 순위의 유일 제약은 커밋할 때 검사합니다. 겹치면 `UPDATE`가 아니라 `COMMIT`이 `23505`로 실패하므로 그 오류를 처리해야 합니다. `ON CONFLICT`의 대상으로도 쓸 수 없습니다.

## 시즌 정리

`seasons.purge_at`이 지나면 한 트랜잭션에서 차례로 합니다. 테스트가 같은 문장을 돌립니다.

1. 참가자 수, 매칭률, 피드백 합계를 `seasons.stats`에 넣고 `phase`를 `closed`로 바꿉니다.
2. `UPDATE match_runs SET input = NULL WHERE season_id = $1`: 참가자 ID, 설문 조건, 순위의 사본을 지웁니다.
3. `DELETE FROM entries WHERE season_id = $1`: 시즌 개인정보가 함께 지워집니다.
4. 아래에 해당하는 회원의 `photos`, `contacts`, `profiles`를 지웁니다. 사진 파일은 저장소에서도 지워야 하므로 `storage_key`를 먼저 읽어 둡니다.

```sql
SELECT u.id FROM users u
 WHERE NOT EXISTS (SELECT 1 FROM entries e WHERE e.user_id = u.id)
   AND (NOT EXISTS (SELECT 1 FROM consents c
                     WHERE c.user_id = u.id AND c.kind = 'retention' AND c.withdrawn_at IS NULL)
        OR coalesce(u.last_season_at, u.created_at) < now() - interval '1 year');
```

4번은 하루에 한 번도 돌립니다. 그래야 1년이 지난 사람과 동의를 철회한 사람의 정보가 지워집니다.
