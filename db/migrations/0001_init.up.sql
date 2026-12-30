-- 0001_init: 시즌 1 운영 스키마(테이블 17개, 뷰 2개)
--
-- 원칙
--   * 시즌에 딸린 개인정보(설문 답, 제외·지목 목록, 후보, 순위, 매칭, 피드백)는
--     entries 를 거쳐 ON DELETE CASCADE 로 묶는다. entries 를 지우면 모두 지워진다.
--   * 후보와 매칭은 man_id, woman_id 로 저장하고, 복합 외래 키로 남성 칸에는
--     그 시즌의 남성 참가자만 들어가게 한다.
--   * 전화번호 원문은 저장하지 않는다. 서버 비밀 키로 만든 HMAC-SHA256 만 둔다(*_hmac).
--     상대가 아직 가입하지 않았거나 이미 탈퇴했을 수 있어 외래 키로 묶지 않고 값으로 비교한다.
--   * 신고와 차단은 시즌 정리와 탈퇴 뒤에도 남긴다(ON DELETE SET NULL).
--   * 한 행 안에서 확인할 수 있는 규칙은 CHECK 로 두고, 시각이나 단계처럼 다른
--     테이블을 봐야 하는 규칙은 서버가 확인한다(../README.md).
--
-- PostgreSQL 13 이상. 확장 기능은 쓰지 않는다.

BEGIN;

-- ─── 회원 정보 ────────────────────────────────────────────────────────────

-- 휴대폰 인증을 마치고 모집하는 나이(시즌 1은 만 20~39세)인 것을 확인한 뒤에 만든다.
CREATE TABLE users (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Firebase Authentication 의 uid. 같은 번호의 uid 가 바뀌면 phone_hmac 으로 찾아 고친다.
    auth_subject         text NOT NULL UNIQUE,
    phone_hmac           bytea NOT NULL UNIQUE,  -- 인증한 번호의 HMAC. 한 번호에 계정 하나
    -- 단계 알림을 받는 주소. 로그인에 쓰지 않으므로 겹쳐도 된다. 참가를 확정할 때는 있어야 한다.
    email                text CHECK (email = lower(email) AND email ~ '^[^@\s]+@[^@\s]+$'),
    -- area 는 가입 때 현재 위치를 확인한 사람, invite 는 운영자가 보낸 링크로 온 사람
    route                text NOT NULL CHECK (route IN ('area', 'invite')),
    -- 성별과 생년월일은 본인이 적는다. 휴대폰 인증으로는 확인되지 않는다.
    -- 생년월일은 모집하는 나이인지 보는 데만 쓰고 출생 연도만 남긴다.
    gender               text NOT NULL CHECK (gender IN ('male', 'female')),
    birth_year           smallint NOT NULL CHECK (birth_year BETWEEN 1900 AND 2100),
    status               text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    notify_email         boolean NOT NULL DEFAULT true,
    -- 마지막으로 시즌에 참가한 시각. entries 는 시즌 정리 때 지워지므로 따로 둔다.
    -- 보관에 동의한 사람의 프로필을 1년 뒤에 지울 때 쓴다.
    last_season_at       timestamptz,
    -- 다음 시즌 우선권. 좌석 추첨에서 빠진 사람에게만 준다. 쓰면 NULL 로 되돌린다.
    priority_granted_at  timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE profiles (
    user_id       uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    display_name  text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 12),
    height_cm     smallint NOT NULL CHECK (height_cm BETWEEN 50 AND 275),
    body_type     text NOT NULL
                  CHECK (body_type IN ('slim', 'average', 'athletic', 'muscular', 'full')),
    headline      text CHECK (char_length(headline) BETWEEN 1 AND 20),  -- 직업·전공 한 줄(선택)
    intro         text NOT NULL DEFAULT '' CHECK (char_length(intro) <= 500),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 사진 파일은 비공개 저장소에 두고 여기에는 위치만 적는다. position 1 이 대표 사진이다.
CREATE TABLE photos (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    position     smallint NOT NULL CHECK (position BETWEEN 1 AND 6),
    storage_key  text NOT NULL UNIQUE,
    -- uploading 올리는 중, ready 후보에게 보임, hidden 신고 처리로 숨김
    status       text NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'ready', 'hidden')),
    width        int CHECK (width > 0),
    height       int CHECK (height > 0),
    created_at   timestamptz NOT NULL DEFAULT now(),
    -- 순서를 맞바꿀 수 있게 커밋할 때 검사한다.
    CONSTRAINT photos_user_position UNIQUE (user_id, position) DEFERRABLE INITIALLY DEFERRED,
    CHECK (status = 'uploading' OR (width IS NOT NULL AND height IS NOT NULL))
);

-- 연락처가 열릴 때 상대에게 보여 줄 값. 서버가 암호화해서 넣는다.
CREATE TABLE contacts (
    user_id     uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('phone', 'kakao', 'instagram', 'other')),
    ciphertext  bytea NOT NULL CHECK (octet_length(ciphertext) > 0),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- terms 이용 약관, privacy 개인정보 처리, adult 만 19세 이상 확인,
-- sensitive 민감정보(종교 문항, 선택), retention 프로필·사진·연락처를 마지막 참가 뒤 1년까지 보관(선택)
CREATE TABLE consents (
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    kind          text NOT NULL
                  CHECK (kind IN ('terms', 'privacy', 'adult', 'sensitive', 'retention')),
    version       text NOT NULL CHECK (char_length(version) BETWEEN 1 AND 32),
    agreed_at     timestamptz NOT NULL DEFAULT now(),
    withdrawn_at  timestamptz,
    PRIMARY KEY (user_id, kind, version),
    CHECK (withdrawn_at >= agreed_at)
);

-- ─── 시즌 참가 ────────────────────────────────────────────────────────────

--   draft → recruiting → browsing(둘러보기·관심) → ranking → announced → closed
CREATE TABLE seasons (
    id                  int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                text NOT NULL UNIQUE,
    phase               text NOT NULL DEFAULT 'draft'
                        CHECK (phase IN ('draft', 'recruiting', 'browsing', 'ranking', 'announced', 'closed')),
    candidates_k        smallint NOT NULL DEFAULT 7 CHECK (candidates_k BETWEEN 1 AND 20),
    survey_version      text NOT NULL CHECK (char_length(survey_version) BETWEEN 1 AND 32),  -- 문항은 Go 코드에 있다
    -- 운영자가 직접 보내는 가입 링크의 코드. 헷갈리는 글자(I, O, 0, 1)는 쓰지 않는다.
    invite_code         text UNIQUE CHECK (invite_code ~ '^[A-HJ-NP-Z2-9]{10}$'),
    recruit_ends_at     timestamptz NOT NULL,
    interest_ends_at    timestamptz NOT NULL,
    rank_ends_at        timestamptz NOT NULL,
    announce_at         timestamptz NOT NULL,
    accept_window       interval NOT NULL DEFAULT '48 hours',
    rematch_at          timestamptz NOT NULL,
    feedback_after      interval NOT NULL DEFAULT '14 days',
    purge_at            timestamptz NOT NULL,
    expected_match_pct  numeric(5, 2) CHECK (expected_match_pct BETWEEN 0 AND 100),
    -- 시즌 정리 뒤에 남기는 익명 집계(참가자 수, 매칭률, 피드백 합계)
    stats               jsonb CHECK (jsonb_typeof(stats) = 'object'),
    created_at          timestamptz NOT NULL DEFAULT now(),

    CHECK (recruit_ends_at < interest_ends_at
       AND interest_ends_at < rank_ends_at
       AND rank_ends_at <= announce_at
       AND announce_at + accept_window <= rematch_at
       -- 재매칭으로 만난 사람도 정리 전에 피드백을 낼 수 있어야 한다
       AND rematch_at + accept_window + feedback_after < purge_at)
);
-- 진행 중인 시즌은 하나뿐이다.
CREATE UNIQUE INDEX seasons_one_open ON seasons ((true)) WHERE phase NOT IN ('draft', 'closed');

-- 시즌 참가. 시즌에 딸린 개인정보는 모두 이 행을 통해 지워진다.
CREATE TABLE entries (
    season_id          int  NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    user_id            uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    gender             text NOT NULL CHECK (gender IN ('male', 'female')),  -- 참가 시점 사본
    -- waitlisted 는 좌석 1:1 추첨에서 빠진 사람(다음 시즌 우선권)
    status             text NOT NULL DEFAULT 'onboarding'
                       CHECK (status IN ('onboarding', 'ready', 'waitlisted', 'cancelled', 'removed')),
    -- 원하는 나이대(출생 연도, 양 끝 포함). NULL 은 제한 없음, age_set_at 이 NULL 이면 아직 안 정함.
    birth_year_min     smallint CHECK (birth_year_min BETWEEN 1900 AND 2100),
    birth_year_max     smallint CHECK (birth_year_max BETWEEN 1900 AND 2100),
    age_set_at         timestamptz,
    -- 설문 답. {"문항 키": {"value": 2, "accept": [1, 2], "hidden": false}}
    -- 값이 선택지에 있는지, 민감 문항에 동의가 있는지는 서버가 확인한다.
    survey             jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(survey) = 'object'),
    exclude_same_org   boolean NOT NULL DEFAULT true,
    rematch_opt_in     boolean NOT NULL DEFAULT true,
    -- 순위를 낸 시각. 빈 순위를 낸 것과 내지 않은 것(NULL)을 구분한다.
    rank_submitted_at  timestamptz,
    ready_at           timestamptz,
    cancelled_at       timestamptz,
    created_at         timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (season_id, user_id),
    UNIQUE (season_id, user_id, gender),  -- 남녀 방향 외래 키의 대상
    CHECK (birth_year_min <= birth_year_max),
    CHECK (age_set_at IS NOT NULL OR (birth_year_min IS NULL AND birth_year_max IS NULL)),
    CHECK (status <> 'ready' OR (age_set_at IS NOT NULL AND ready_at IS NOT NULL)),
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX entries_user_id ON entries (user_id);

-- 만나고 싶지 않은 지인. phone_hint 는 화면에 보여 주는 끝 네 자리다.
CREATE TABLE exclusions (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id   int  NOT NULL,
    user_id     uuid NOT NULL,
    phone_hmac  bytea NOT NULL,
    phone_hint  text NOT NULL CHECK (phone_hint ~ '^[0-9]{4}$'),
    created_at  timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (season_id, user_id) REFERENCES entries (season_id, user_id) ON DELETE CASCADE,
    UNIQUE (season_id, user_id, phone_hmac)
);

-- 사전 지목. position 이 작을수록 더 만나고 싶은 사람이다(matchcore Crushes 순서).
CREATE TABLE crushes (
    season_id   int  NOT NULL,
    user_id     uuid NOT NULL,
    position    smallint NOT NULL CHECK (position BETWEEN 1 AND 3),  -- matchcore.MaxCrushes
    phone_hmac  bytea NOT NULL,
    phone_hint  text NOT NULL CHECK (phone_hint ~ '^[0-9]{4}$'),
    agreed_at   timestamptz NOT NULL DEFAULT now(),  -- 우선 매칭과 연락처 공개에 동의한 시각
    PRIMARY KEY (season_id, user_id, position),
    FOREIGN KEY (season_id, user_id) REFERENCES entries (season_id, user_id) ON DELETE CASCADE,
    UNIQUE (season_id, user_id, phone_hmac)
);

-- ─── 매칭 ─────────────────────────────────────────────────────────────────

-- 매칭 코어를 부른 한 번의 기록. 같은 input, seed, code_version 이면 결과가 같아야 한다.
-- input 에는 참가자 ID, 설문 조건, 순위의 사본이 들어가므로 시즌 정리 때 NULL 로 지운다.
CREATE TABLE match_runs (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id     int NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    kind          text NOT NULL CHECK (kind IN ('candidates', 'crush', 'main', 'rematch')),
    round         smallint NOT NULL DEFAULT 0 CHECK (round >= 0),
    rule          text CHECK (rule IN ('men_propose', 'women_propose', 'egalitarian')),
    seed          bigint NOT NULL,  -- uint64 를 비트 그대로 담는다
    input         jsonb,
    input_sha256  bytea NOT NULL CHECK (octet_length(input_sha256) = 32),
    code_version  text NOT NULL CHECK (char_length(code_version) BETWEEN 7 AND 64),
    published_at  timestamptz,  -- 이 시각이 지나야 결과가 참가자에게 보인다
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (season_id, kind, round),  -- 같은 회차를 두 번 돌리지 않는다
    UNIQUE (id, season_id),
    CHECK ((kind = 'candidates') = (rule IS NULL)),
    CHECK ((kind = 'rematch') = (round >= 1))
);

-- 대칭으로 배정한 후보 쌍에 두 사람의 관심과 순위를 함께 둔다.
-- 상대의 순위가 섞여 나가지 않도록 읽을 때는 아래 candidate_views 를 쓴다.
CREATE TABLE candidate_pairs (
    season_id        int  NOT NULL,
    man_id           uuid NOT NULL,
    woman_id         uuid NOT NULL,
    man_gender       text NOT NULL GENERATED ALWAYS AS ('male') STORED,
    woman_gender     text NOT NULL GENERATED ALWAYS AS ('female') STORED,
    run_id           bigint NOT NULL,
    man_order        smallint NOT NULL CHECK (man_order >= 1),    -- 남성 화면에서 이 여성의 순서
    woman_order      smallint NOT NULL CHECK (woman_order >= 1),
    man_viewed_at    timestamptz,
    woman_viewed_at  timestamptz,
    man_interest     boolean NOT NULL DEFAULT false,              -- 남성이 특별 관심을 보냄
    woman_interest   boolean NOT NULL DEFAULT false,
    man_rank         smallint CHECK (man_rank BETWEEN 1 AND 20),  -- 남성이 매긴 순위. NULL 은 넣지 않음
    woman_rank       smallint CHECK (woman_rank BETWEEN 1 AND 20),
    -- 순위에 넣으면서 고른, 상대의 가장 괜찮은 사진. 순위를 낼 때 꼭 고른다(서버가 확인한다).
    -- 상대가 그 사진을 지우면 순위는 남고 표만 NULL 이 된다. 누가 골랐는지는 상대에게 알리지 않는다.
    man_photo_pick   uuid REFERENCES photos (id) ON DELETE SET NULL,  -- 남성이 고른 이 여성의 사진
    woman_photo_pick uuid REFERENCES photos (id) ON DELETE SET NULL,

    PRIMARY KEY (season_id, man_id, woman_id),
    FOREIGN KEY (season_id, man_id, man_gender)
        REFERENCES entries (season_id, user_id, gender) ON DELETE CASCADE,
    FOREIGN KEY (season_id, woman_id, woman_gender)
        REFERENCES entries (season_id, user_id, gender) ON DELETE CASCADE,
    FOREIGN KEY (run_id, season_id) REFERENCES match_runs (id, season_id) ON DELETE CASCADE,
    UNIQUE (season_id, man_id, man_order),
    UNIQUE (season_id, woman_id, woman_order),
    -- 순위를 맞바꿀 수 있게 커밋할 때 검사한다. NULL 끼리는 겹치는 것으로 보지 않는다.
    CONSTRAINT candidate_pairs_man_rank   UNIQUE (season_id, man_id, man_rank)     DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT candidate_pairs_woman_rank UNIQUE (season_id, woman_id, woman_rank) DEFERRABLE INITIALLY DEFERRED,
    CHECK (man_photo_pick   IS NULL OR man_rank   IS NOT NULL),
    CHECK (woman_photo_pick IS NULL OR woman_rank IS NOT NULL)
);
-- 특별 관심은 한 사람이 한 명에게만 보낸다.
CREATE UNIQUE INDEX candidate_pairs_one_interest_man   ON candidate_pairs (season_id, man_id)   WHERE man_interest;
CREATE UNIQUE INDEX candidate_pairs_one_interest_woman ON candidate_pairs (season_id, woman_id) WHERE woman_interest;

-- 보는 사람 기준으로 펼친 뷰. 상대가 매긴 순위와 상대가 고른 내 사진은 넣지 않는다.
-- interest_to_me 는 관심 마감 전에 내보내면 안 된다(서버가 시각을 확인한다).
CREATE VIEW candidate_views AS
    SELECT season_id, man_id AS viewer_id, woman_id AS candidate_id,
           man_order AS display_order, man_viewed_at AS viewed_at,
           man_interest AS my_interest, man_rank AS my_rank, man_photo_pick AS my_photo_pick,
           woman_interest AS interest_to_me
      FROM candidate_pairs
    UNION ALL
    SELECT season_id, woman_id, man_id,
           woman_order, woman_viewed_at,
           woman_interest, woman_rank, woman_photo_pick,
           man_interest
      FROM candidate_pairs;

-- 내 사진마다 받은 표. 누가 골랐는지는 넣지 않는다. 표 수도 나를 순위에 넣은 사람 수를 짐작하게
-- 하므로 그대로 내보내지 않고, 서버가 rules.TopPhotos 로 가장 많은 사진만 고른다.
CREATE VIEW photo_votes AS
    SELECT v.season_id, p.user_id, p.id AS photo_id, count(*) AS votes
      FROM (SELECT season_id, woman_id AS owner_id, man_photo_pick AS photo_id FROM candidate_pairs
            UNION ALL
            SELECT season_id, man_id, woman_photo_pick FROM candidate_pairs) v
      JOIN photos p ON p.id = v.photo_id AND p.user_id = v.owner_id AND p.status = 'ready'
     GROUP BY v.season_id, p.user_id, p.id;

-- mutual 은 사전 지목으로 먼저 확정된 쌍이다. 수락 단계가 없고 발표 때 연락처를 연다.
-- ranked 는 순위로 맺어진 쌍이고 양쪽이 수락해야 연다.
-- mutual 쌍은 후보로 배정되지 않으므로 candidate_pairs 가 아니라 entries 를 참조한다.
CREATE TABLE matches (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id              bigint NOT NULL,
    season_id           int  NOT NULL,
    man_id              uuid NOT NULL,
    woman_id            uuid NOT NULL,
    man_gender          text NOT NULL GENERATED ALWAYS AS ('male') STORED,
    woman_gender        text NOT NULL GENERATED ALWAYS AS ('female') STORED,
    kind                text NOT NULL CHECK (kind IN ('mutual', 'ranked')),
    accept_deadline     timestamptz,
    man_response        text CHECK (man_response IN ('accepted', 'declined', 'no_response')),
    woman_response      text CHECK (woman_response IN ('accepted', 'declined', 'no_response')),
    man_responded_at    timestamptz,
    woman_responded_at  timestamptz,
    revealed_at         timestamptz,  -- 연락처가 열린 시각
    created_at          timestamptz NOT NULL DEFAULT now(),

    FOREIGN KEY (run_id, season_id) REFERENCES match_runs (id, season_id) ON DELETE CASCADE,
    FOREIGN KEY (season_id, man_id, man_gender)
        REFERENCES entries (season_id, user_id, gender) ON DELETE CASCADE,
    FOREIGN KEY (season_id, woman_id, woman_gender)
        REFERENCES entries (season_id, user_id, gender) ON DELETE CASCADE,
    UNIQUE (run_id, man_id),
    UNIQUE (run_id, woman_id),
    CHECK ((kind = 'mutual') = (accept_deadline IS NULL)),
    CHECK (kind = 'ranked' OR (man_response IS NULL AND woman_response IS NULL)),
    CHECK (coalesce(man_response IN ('accepted', 'declined'), false) = (man_responded_at IS NOT NULL)),
    CHECK (coalesce(woman_response IN ('accepted', 'declined'), false) = (woman_responded_at IS NOT NULL)),
    CHECK (revealed_at IS NULL OR kind = 'mutual'
       OR (man_response IS NOT DISTINCT FROM 'accepted'
           AND woman_response IS NOT DISTINCT FROM 'accepted'))
);
-- 한 시즌에 연락처가 열리는 짝은 한 사람당 하나다.
CREATE UNIQUE INDEX matches_one_revealed_man   ON matches (season_id, man_id)   WHERE revealed_at IS NOT NULL;
CREATE UNIQUE INDEX matches_one_revealed_woman ON matches (season_id, woman_id) WHERE revealed_at IS NOT NULL;
CREATE INDEX matches_man   ON matches (season_id, man_id);
CREATE INDEX matches_woman ON matches (season_id, woman_id);

-- 참가를 확정한 사람이면 짝을 찾지 못했어도 답한다. 짝을 찾은 사람에게만 물으면 재참여 의향이 좋게 치우친다.
-- 묻는 문항(rules.FeedbackKeys)과 여는 시각(rules.FeedbackOpensAt)은 서버가 정한다.
-- 매칭이 아니라 참가에 딸려 있어서, 상대가 탈퇴해 매칭이 지워져도 내 답은 남는다.
-- 시즌 정리 때 합계만 seasons.stats 에 남기고 지운다.
CREATE TABLE feedback (
    season_id    int  NOT NULL,
    user_id      uuid NOT NULL,
    answers      jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'object' AND answers <> '{}'),
    answered_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (season_id, user_id),
    FOREIGN KEY (season_id, user_id) REFERENCES entries (season_id, user_id) ON DELETE CASCADE
);

-- ─── 알림과 안전 ──────────────────────────────────────────────────────────

-- 단계 알림 메일의 발송 기록. 모집 마감 알림(recruit_closed)은 후보 수와 관계없이 모두에게
-- 보낸다. 사전 지목으로 확정된 사람이 알림의 유무로 결과를 짐작하지 못하게 하기 위해서다.
-- 사진 결과 알림(photo_result)도 표가 모였는지와 관계없이 참가자 모두에게 보낸다.
-- 보낸 뒤 기록에 실패하면 다시 보낼 수 있으므로, id 를 메일 서비스의 중복 방지 키로 쓴다.
CREATE TABLE notifications (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    season_id      int  NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
    kind           text NOT NULL
                   CHECK (kind IN ('recruit_closed', 'interest_revealed', 'results', 'feedback', 'photo_result')),
    round          smallint NOT NULL DEFAULT 0 CHECK (round >= 0),
    -- pending 은 보내기 전이거나 다시 보낼 것, failed 는 더 보내지 않기로 한 것
    status         text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    attempts       smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_retry_at  timestamptz,
    sent_at        timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, season_id, kind, round),
    CHECK ((status = 'sent') = (sent_at IS NOT NULL)),
    CHECK (status = 'pending' OR next_retry_at IS NULL)
);
CREATE INDEX notifications_pending ON notifications (next_retry_at) WHERE status = 'pending';

-- 신고. 계정이 지워지면 사람 ID 는 NULL 이 되고 target_phone_hmac 으로 확인한다.
CREATE TABLE reports (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    season_id          int  REFERENCES seasons (id) ON DELETE SET NULL,
    reporter_id        uuid REFERENCES users (id) ON DELETE SET NULL,
    target_user_id     uuid REFERENCES users (id) ON DELETE SET NULL,
    target_phone_hmac  bytea NOT NULL,
    reason             text NOT NULL
                       CHECK (reason IN ('photo', 'fake_profile', 'abusive', 'no_show', 'other')),
    detail             text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 1000),
    block              boolean NOT NULL,  -- '이 사람과 다시 만나지 않기'를 함께 골랐는지
    status             text NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open', 'reviewing', 'actioned', 'dismissed')),
    created_at         timestamptz NOT NULL DEFAULT now(),
    resolved_at        timestamptz,
    CHECK ((status IN ('actioned', 'dismissed')) = (resolved_at IS NOT NULL)),
    CHECK (reporter_id <> target_user_id)
);
CREATE INDEX reports_target ON reports (target_phone_hmac);
CREATE INDEX reports_reporter ON reports (reporter_id);

-- 차단. 시즌이 바뀌거나 상대가 다시 가입해도 유지되도록 번호 HMAC 으로 저장한다.
CREATE TABLE blocks (
    blocker_id          uuid  NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    blocked_phone_hmac  bytea NOT NULL,
    blocked_user_id     uuid   REFERENCES users (id) ON DELETE SET NULL,
    report_id           bigint REFERENCES reports (id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_phone_hmac),
    CHECK (blocker_id <> blocked_user_id)
);

-- 다시 가입하지 못하게 막은 번호. 탈퇴로 users 행이 지워져도 남는다.
CREATE TABLE banned_identities (
    phone_hmac  bytea PRIMARY KEY,
    reason      text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 200),
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz,  -- NULL 은 기한 없음. 보관 기한을 정하면 채운다
    CHECK (expires_at > created_at)
);

COMMIT;
