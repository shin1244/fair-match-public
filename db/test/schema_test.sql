-- 시즌 1 스키마 제약 테스트. db/migrations 의 up 을 적용한 빈 DB 에서 돌린다.
-- 모든 변경은 마지막에 ROLLBACK 하므로 DB 에 남지 않는다.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/test/schema_test.sql
--
-- 실패하면 'FAIL: <이름>' 오류로 멈춘다. 모두 통과하면 마지막에 'PASS n' 을 출력한다.

\set ON_ERROR_STOP 1
\set QUIET 1
SET client_min_messages = warning;

BEGIN;

\o /dev/null

CREATE TEMP TABLE _results (name text PRIMARY KEY);

-- ok(이름, SQL): 오류 없이 실행돼야 한다.
CREATE FUNCTION pg_temp.ok(name text, stmt text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE stmt;
    EXCEPTION WHEN others THEN
        RAISE EXCEPTION 'FAIL: % (예상: 성공, 실제: % %)', name, SQLSTATE, SQLERRM;
    END;
    INSERT INTO _results VALUES (name);
END $$;

-- fails(이름, SQL, SQLSTATE): 해당 오류로 실패해야 한다. 실패한 문장의 효과는 남지 않는다.
CREATE FUNCTION pg_temp.fails(name text, stmt text, state text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE stmt;
    EXCEPTION WHEN others THEN
        IF SQLSTATE <> state THEN
            RAISE EXCEPTION 'FAIL: % (예상: %, 실제: % %)', name, state, SQLSTATE, SQLERRM;
        END IF;
        INSERT INTO _results VALUES (name);
        RETURN;
    END;
    RAISE EXCEPTION 'FAIL: % (예상: %, 실제: 성공)', name, state;
END $$;

-- is(이름, 조회, 기대값): 조회 결과(첫 행 첫 열, text)가 기대값과 같아야 한다.
CREATE FUNCTION pg_temp.is(name text, query text, want text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
    EXECUTE query INTO got;
    IF got IS DISTINCT FROM want THEN
        RAISE EXCEPTION 'FAIL: % (예상: %, 실제: %)', name, want, got;
    END IF;
    INSERT INTO _results VALUES (name);
END $$;

-- SQLSTATE
--   23502 not_null_violation   23503 foreign_key_violation
--   23505 unique_violation     23514 check_violation
--   428C9 generated_always (생성 열에 값을 넣음)
--
-- 사진 자리와 순위의 유일 제약은 커밋할 때 검사한다. 테스트는 커밋하지 않으므로
-- SET CONSTRAINTS ALL IMMEDIATE 로 커밋 때의 검사를 당겨서 한다.

-- ─── 공통 데이터 ──────────────────────────────────────────────────────────
-- 남 a1 a2 a3, 여 b1 b2 b3. 번호 해시는 \xa1 … \xb3. 사람, 날짜, 코드는 모두 지어낸 값이다.

INSERT INTO users (id, auth_subject, email, route, phone_hmac, gender, birth_year)
SELECT ('00000000-0000-0000-0000-0000000000' || k)::uuid, 'uid-' || k, k || '@personal.test', 'area',
       decode(k, 'hex'), CASE left(k, 1) WHEN 'a' THEN 'male' ELSE 'female' END, 1995
  FROM unnest(ARRAY['a1', 'a2', 'a3', 'b1', 'b2', 'b3']) k;

-- 짧은 이름으로 회원 ID 를 쓴다: u('a1')
CREATE FUNCTION pg_temp.u(k text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
$$SELECT ('00000000-0000-0000-0000-0000000000' || k)::uuid$$;

INSERT INTO seasons (id, name, phase, survey_version, invite_code, recruit_ends_at, interest_ends_at,
                     rank_ends_at, announce_at, rematch_at, purge_at)
OVERRIDING SYSTEM VALUE VALUES
    (1, 'SEASON 01', 'recruiting', 'v1', 'ABCDEFGH23',
     '2027-01-10 23:59+09', '2027-01-13 23:59+09', '2027-01-15 23:59+09',
     '2027-01-16 20:00+09', '2027-01-21 20:00+09', '2027-03-31 00:00+09');

INSERT INTO entries (season_id, user_id, gender, status, age_set_at, ready_at)
SELECT 1, id, gender, 'ready', now(), now() FROM users;

INSERT INTO match_runs (id, season_id, kind, round, rule, seed, input, input_sha256, code_version)
OVERRIDING SYSTEM VALUE VALUES
    (1, 1, 'candidates', 0, NULL, 42, '{"participants": ["a1"]}', sha256('in'), '0000000');

INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id) VALUES
    (1, pg_temp.u('a1'), pg_temp.u('b1'), 1, 2, 1),
    (1, pg_temp.u('a1'), pg_temp.u('b2'), 2, 1, 1),
    (1, pg_temp.u('a2'), pg_temp.u('b1'), 2, 1, 1);
-- a2-b2 는 후보가 아니다. a3, b3 은 사전 지목으로 확정돼 후보가 없다.

-- ─── 회원 ─────────────────────────────────────────────────────────────────

SELECT pg_temp.ok('알림 메일은 가입한 뒤에 적어도 된다',
    $$INSERT INTO users (id, auth_subject, phone_hmac, route, gender, birth_year) VALUES
      (pg_temp.u('c1'), 'uid-c1', '\xc1', 'invite', 'female', 1997),
      (pg_temp.u('c2'), 'uid-c2', '\xc2', 'area', 'male', 1996)$$);
SELECT pg_temp.fails('휴대폰 인증 없이는 계정을 만들 수 없다',
    $$INSERT INTO users (auth_subject, route, gender, birth_year) VALUES ('uid-x', 'area', 'male', 1996)$$, '23502');
SELECT pg_temp.fails('성별 없이는 계정을 만들 수 없다',
    $$UPDATE users SET gender = NULL WHERE id = pg_temp.u('c1')$$, '23502');
SELECT pg_temp.fails('출생 연도 없이는 계정을 만들 수 없다',
    $$UPDATE users SET birth_year = NULL WHERE id = pg_temp.u('c1')$$, '23502');
SELECT pg_temp.fails('같은 번호로 계정을 두 개 만들 수 없다',
    $$UPDATE users SET phone_hmac = '\xa1' WHERE id = pg_temp.u('c1')$$, '23505');
SELECT pg_temp.fails('같은 Firebase 계정은 회원 하나',
    $$INSERT INTO users (auth_subject, phone_hmac, route, gender, birth_year) VALUES ('uid-a1', '\xcc', 'area', 'male', 1996)$$, '23505');
SELECT pg_temp.ok('알림 메일은 다른 계정과 겹쳐도 된다',
    $$UPDATE users SET email = 'a1@personal.test' WHERE id = pg_temp.u('c1')$$);
SELECT pg_temp.fails('메일은 소문자로 저장한다',
    $$UPDATE users SET email = 'Up@personal.test' WHERE id = pg_temp.u('c1')$$, '23514');
SELECT pg_temp.fails('시즌 1의 가입 경로는 위치 확인과 운영자 링크뿐',
    $$INSERT INTO users (auth_subject, phone_hmac, route, gender, birth_year) VALUES ('uid-x', '\xcc', 'work', 'male', 1996)$$, '23514');

-- ─── 프로필, 사진, 연락처, 동의 ───────────────────────────────────────────

SELECT pg_temp.ok('프로필 저장',
    $$INSERT INTO profiles (user_id, display_name, height_cm, body_type, intro)
      VALUES (pg_temp.u('a1'), '도윤', 178, 'average', '필름 카메라')$$);
SELECT pg_temp.fails('이름은 12자 이하',
    $$INSERT INTO profiles (user_id, display_name, height_cm, body_type)
      VALUES (pg_temp.u('b1'), repeat('가', 13), 165, 'slim')$$, '23514');
SELECT pg_temp.fails('키는 50~275cm',
    $$UPDATE profiles SET height_cm = 17 WHERE user_id = pg_temp.u('a1')$$, '23514');
SELECT pg_temp.fails('체형은 정해진 값만',
    $$UPDATE profiles SET body_type = 'etc' WHERE user_id = pg_temp.u('a1')$$, '23514');

SELECT pg_temp.ok('사진 1~6번 자리',
    $$INSERT INTO photos (user_id, position, storage_key, status, width, height)
      SELECT pg_temp.u('a1'), p, 'k' || p, 'ready', 1080, 1350 FROM generate_series(1, 6) p;
      SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED$$);
SELECT pg_temp.fails('사진은 6장까지',
    $$INSERT INTO photos (user_id, position, storage_key) VALUES (pg_temp.u('a1'), 7, 'k7')$$, '23514');
SELECT pg_temp.fails('같은 자리에 사진 두 장은 커밋할 수 없다',
    $$INSERT INTO photos (user_id, position, storage_key) VALUES (pg_temp.u('a1'), 1, 'k1b');
      SET CONSTRAINTS ALL IMMEDIATE$$, '23505');
SELECT pg_temp.ok('사진 순서를 맞바꿀 수 있다',
    $$UPDATE photos SET position = 2 WHERE storage_key = 'k1';
      UPDATE photos SET position = 1 WHERE storage_key = 'k2';
      SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED$$);
SELECT pg_temp.fails('두 사진이 같은 파일을 가리킬 수 없다',
    $$INSERT INTO photos (user_id, position, storage_key) VALUES (pg_temp.u('b1'), 1, 'k1')$$, '23505');
SELECT pg_temp.fails('다 올린 사진은 크기를 알아야 한다',
    $$INSERT INTO photos (user_id, position, storage_key, status) VALUES (pg_temp.u('b1'), 1, 'p1', 'ready')$$, '23514');

SELECT pg_temp.ok('연락처는 암호문으로 저장',
    $$INSERT INTO contacts (user_id, kind, ciphertext) VALUES
      (pg_temp.u('a1'), 'kakao', '\x01'), (pg_temp.u('b1'), 'phone', '\x02')$$);
SELECT pg_temp.fails('연락처는 한 사람에 하나',
    $$INSERT INTO contacts (user_id, kind, ciphertext) VALUES (pg_temp.u('a1'), 'phone', '\x03')$$, '23505');
SELECT pg_temp.fails('빈 암호문은 안 된다',
    $$UPDATE contacts SET ciphertext = '' WHERE user_id = pg_temp.u('a1')$$, '23514');

SELECT pg_temp.ok('필수 동의(만 19세 이상 포함)와 1년 보관 동의',
    $$INSERT INTO consents (user_id, kind, version) VALUES
      (pg_temp.u('a1'), 'terms', '2026-12'), (pg_temp.u('a1'), 'privacy', '2026-12'),
      (pg_temp.u('a1'), 'adult', '2026-12'),
      (pg_temp.u('a1'), 'retention', '2026-12'), (pg_temp.u('b2'), 'retention', '2026-12')$$);
SELECT pg_temp.fails('정해지지 않은 동의 종류는 안 된다',
    $$INSERT INTO consents (user_id, kind, version) VALUES (pg_temp.u('a1'), 'marketing', '2026-12')$$, '23514');
SELECT pg_temp.ok('보관 동의를 철회한다',
    $$UPDATE consents SET withdrawn_at = now() WHERE user_id = pg_temp.u('b2') AND kind = 'retention'$$);

-- ─── 시즌, 참가 ───────────────────────────────────────────────────────────

SELECT pg_temp.fails('시즌 일정은 순서대로',
    $$INSERT INTO seasons (name, survey_version, recruit_ends_at, interest_ends_at, rank_ends_at, announce_at, rematch_at, purge_at)
      VALUES ('뒤집힌 일정', 'v1', '2027-02-10', '2027-02-09', '2027-02-11', '2027-02-12', '2027-02-20', '2027-04-01')$$, '23514');
SELECT pg_temp.fails('재매칭은 수락 기간(48시간)이 끝난 뒤',
    $$INSERT INTO seasons (name, survey_version, recruit_ends_at, interest_ends_at, rank_ends_at, announce_at, rematch_at, purge_at)
      VALUES ('짧은 수락', 'v1', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13', '2027-02-14', '2027-04-01')$$, '23514');
SELECT pg_temp.fails('시즌 정리는 재매칭 쌍의 피드백이 열린 뒤(수락 2일 + 14일)',
    $$INSERT INTO seasons (name, survey_version, recruit_ends_at, interest_ends_at, rank_ends_at, announce_at, rematch_at, purge_at)
      VALUES ('이른 정리', 'v1', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13', '2027-02-20', '2027-03-08')$$, '23514');
SELECT pg_temp.fails('진행 중인 시즌은 하나뿐',
    $$INSERT INTO seasons (name, phase, survey_version, recruit_ends_at, interest_ends_at, rank_ends_at, announce_at, rematch_at, purge_at)
      VALUES ('SEASON 02', 'recruiting', 'v1', '2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13', '2027-05-20', '2027-07-01')$$, '23505');
SELECT pg_temp.ok('초안 시즌은 함께 둘 수 있다',
    $$INSERT INTO seasons (name, survey_version, recruit_ends_at, interest_ends_at, rank_ends_at, announce_at, rematch_at, purge_at)
      VALUES ('SEASON 02', 'v1', '2027-05-10', '2027-05-11', '2027-05-12', '2027-05-13', '2027-05-20', '2027-07-01')$$);
SELECT pg_temp.fails('시즌마다 가입 링크 코드가 다르다',
    $$UPDATE seasons SET invite_code = 'ABCDEFGH23' WHERE name = 'SEASON 02'$$, '23505');
SELECT pg_temp.fails('헷갈리는 글자(O, 0, I, 1)는 가입 링크 코드에 쓰지 않는다',
    $$UPDATE seasons SET invite_code = 'ABCDEFGH10' WHERE id = 1$$, '23514');

SELECT pg_temp.fails('한 시즌에 두 번 참가할 수 없다',
    $$INSERT INTO entries (season_id, user_id, gender) VALUES (1, pg_temp.u('a1'), 'male')$$, '23505');
SELECT pg_temp.fails('나이대는 min <= max',
    $$UPDATE entries SET birth_year_min = 2000, birth_year_max = 1990 WHERE user_id = pg_temp.u('a1')$$, '23514');
SELECT pg_temp.fails('나이대를 적으면 정한 시각도 있어야 한다',
    $$INSERT INTO entries (season_id, user_id, gender, birth_year_min) VALUES (1, pg_temp.u('c1'), 'female', 1990)$$, '23514');
SELECT pg_temp.ok('나이대 한쪽만 열어 둘 수 있다',
    $$UPDATE entries SET birth_year_min = NULL, birth_year_max = 1999 WHERE user_id = pg_temp.u('a1')$$);
SELECT pg_temp.fails('참가 완료(ready)는 나이대를 정해야 한다',
    $$UPDATE entries SET age_set_at = NULL WHERE user_id = pg_temp.u('a2')$$, '23514');
SELECT pg_temp.fails('취소 상태와 취소 시각은 함께',
    $$UPDATE entries SET status = 'cancelled' WHERE user_id = pg_temp.u('a2')$$, '23514');
SELECT pg_temp.ok('설문 답은 객체 하나로 저장',
    $$UPDATE entries SET survey = '{"drinking": {"value": 2, "accept": [1, 2]}}' WHERE user_id = pg_temp.u('a1')$$);
SELECT pg_temp.fails('설문 답에 배열은 넣을 수 없다',
    $$UPDATE entries SET survey = '[1, 2]' WHERE user_id = pg_temp.u('a1')$$, '23514');

SELECT pg_temp.ok('좌석 추첨에서 빠진 사람에게 다음 시즌 우선권을 준다',
    $$INSERT INTO entries (season_id, user_id, gender, status) VALUES (1, pg_temp.u('c2'), 'male', 'waitlisted');
      UPDATE users SET priority_granted_at = now()
       WHERE id IN (SELECT user_id FROM entries WHERE season_id = 1 AND status = 'waitlisted')$$);

-- ─── 지인 제외, 사전 지목 ─────────────────────────────────────────────────

SELECT pg_temp.ok('아직 가입하지 않은 번호도 제외할 수 있다',
    $$INSERT INTO exclusions (season_id, user_id, phone_hmac, phone_hint) VALUES (1, pg_temp.u('a1'), '\xee', '1234')$$);
SELECT pg_temp.fails('같은 번호를 두 번 제외할 수 없다',
    $$INSERT INTO exclusions (season_id, user_id, phone_hmac, phone_hint) VALUES (1, pg_temp.u('a1'), '\xee', '1234')$$, '23505');
SELECT pg_temp.fails('번호 힌트는 끝 네 자리 숫자',
    $$INSERT INTO exclusions (season_id, user_id, phone_hmac, phone_hint) VALUES (1, pg_temp.u('a1'), '\xef', '010-1234')$$, '23514');
SELECT pg_temp.fails('시즌에 참가하지 않은 사람은 제외 목록을 둘 수 없다',
    $$INSERT INTO exclusions (season_id, user_id, phone_hmac, phone_hint) VALUES (1, pg_temp.u('c1'), '\xef', '1234')$$, '23503');
SELECT pg_temp.ok('사전 지목 3칸',
    $$INSERT INTO crushes (season_id, user_id, position, phone_hmac, phone_hint) VALUES
      (1, pg_temp.u('a3'), 1, '\xb3', '5678'), (1, pg_temp.u('a3'), 2, '\xd1', '0001'), (1, pg_temp.u('a3'), 3, '\xd2', '0002')$$);
SELECT pg_temp.fails('사전 지목은 3명까지(matchcore.MaxCrushes)',
    $$INSERT INTO crushes (season_id, user_id, position, phone_hmac, phone_hint) VALUES (1, pg_temp.u('a3'), 4, '\xd3', '0003')$$, '23514');
SELECT pg_temp.fails('같은 사람을 두 칸에 적을 수 없다',
    $$UPDATE crushes SET phone_hmac = '\xb3' WHERE user_id = pg_temp.u('a3') AND position = 2$$, '23505');

-- ─── 매칭 실행 ────────────────────────────────────────────────────────────

SELECT pg_temp.ok('본매칭과 재매칭 1, 2회차',
    $$INSERT INTO match_runs (id, season_id, kind, round, rule, seed, input, input_sha256, code_version)
      OVERRIDING SYSTEM VALUE VALUES
      (2, 1, 'crush',   0, 'egalitarian', 42, '{}', sha256('c'), '0000000'),
      (3, 1, 'main',    0, 'egalitarian', 42, '{}', sha256('m'), '0000000'),
      (4, 1, 'rematch', 1, 'egalitarian', 42, '{}', sha256('r'), '0000000'),
      (5, 1, 'rematch', 2, 'egalitarian', 42, '{}', sha256('s'), '0000000')$$);
SELECT pg_temp.fails('같은 회차를 두 번 돌릴 수 없다',
    $$INSERT INTO match_runs (season_id, kind, round, rule, seed, input_sha256, code_version)
      VALUES (1, 'rematch', 2, 'egalitarian', 7, sha256('x'), '0000000')$$, '23505');
SELECT pg_temp.fails('재매칭은 1회차부터',
    $$INSERT INTO match_runs (season_id, kind, round, rule, seed, input_sha256, code_version)
      VALUES (1, 'rematch', 0, 'egalitarian', 1, sha256('x'), '0000000')$$, '23514');
SELECT pg_temp.fails('후보 배정 실행에는 매칭 규칙이 없다',
    $$UPDATE match_runs SET rule = 'egalitarian' WHERE id = 1$$, '23514');
SELECT pg_temp.fails('입력 해시는 SHA-256(32바이트)',
    $$UPDATE match_runs SET input_sha256 = '\x00' WHERE id = 1$$, '23514');

-- ─── 후보, 관심, 순위 ─────────────────────────────────────────────────────

SELECT pg_temp.fails('남성 칸에 여성 참가자를 넣을 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('b2'), pg_temp.u('a2'), 3, 3, 1)$$, '23503');
SELECT pg_temp.fails('여성 칸에 남성 참가자를 넣을 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('a2'), pg_temp.u('a3'), 3, 3, 1)$$, '23503');
SELECT pg_temp.fails('성별 열은 직접 쓸 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_gender, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('a2'), pg_temp.u('b2'), 'female', 3, 3, 1)$$, '428C9');
SELECT pg_temp.fails('한 사람 화면에서 같은 순서에 두 후보를 둘 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('a2'), pg_temp.u('b2'), 2, 2, 1)$$, '23505');
SELECT pg_temp.fails('여성 화면에서도 같은 순서에 두 후보를 둘 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('a2'), pg_temp.u('b2'), 3, 1, 1)$$, '23505');
SELECT pg_temp.fails('없는 실행 기록으로 후보를 만들 수 없다',
    $$INSERT INTO candidate_pairs (season_id, man_id, woman_id, man_order, woman_order, run_id)
      VALUES (1, pg_temp.u('a2'), pg_temp.u('b2'), 3, 3, 999)$$, '23503');

SELECT pg_temp.ok('서로 특별 관심을 보낼 수 있다',
    $$UPDATE candidate_pairs SET man_interest = true, woman_interest = true
       WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b1')$$);
SELECT pg_temp.fails('특별 관심은 한 명에게만(남)',
    $$UPDATE candidate_pairs SET man_interest = true WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b2')$$, '23505');
SELECT pg_temp.fails('특별 관심은 한 명에게만(여)',
    $$UPDATE candidate_pairs SET woman_interest = true WHERE man_id = pg_temp.u('a2') AND woman_id = pg_temp.u('b1')$$, '23505');
SELECT pg_temp.ok('특별 관심 바꾸기: 지우고 새로 보낸다',
    $$UPDATE candidate_pairs SET man_interest = false WHERE man_id = pg_temp.u('a1') AND man_interest;
      UPDATE candidate_pairs SET man_interest = true WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b2')$$);

SELECT pg_temp.ok('양쪽이 각자 순위를 낸다',
    $$UPDATE candidate_pairs SET man_rank = 1, woman_rank = 2 WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b1');
      UPDATE candidate_pairs SET man_rank = 2, woman_rank = 1 WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b2');
      UPDATE candidate_pairs SET man_rank = 1, woman_rank = 1 WHERE man_id = pg_temp.u('a2') AND woman_id = pg_temp.u('b1');
      SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED$$);
SELECT pg_temp.ok('초기화하지 않고 1위와 2위를 맞바꾼다',
    $$UPDATE candidate_pairs SET man_rank = 2 WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b1');
      UPDATE candidate_pairs SET man_rank = 1 WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b2');
      SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED$$);
SELECT pg_temp.is('내 순위를 바꿔도 상대가 매긴 순위는 그대로',
    $$SELECT string_agg(man_rank || '/' || woman_rank, ',' ORDER BY woman_id) FROM candidate_pairs WHERE man_id = pg_temp.u('a1')$$,
    '2/2,1/1');
SELECT pg_temp.fails('같은 순위에 두 사람은 커밋할 수 없다',
    $$UPDATE candidate_pairs SET man_rank = 1 WHERE man_id = pg_temp.u('a1');
      SET CONSTRAINTS ALL IMMEDIATE$$, '23505');
SELECT pg_temp.fails('여성 쪽도 같은 순위에 두 사람은 커밋할 수 없다',
    $$UPDATE candidate_pairs SET woman_rank = 1 WHERE woman_id = pg_temp.u('b1');
      SET CONSTRAINTS ALL IMMEDIATE$$, '23505');
SELECT pg_temp.fails('순위는 1부터',
    $$UPDATE candidate_pairs SET man_rank = 0 WHERE man_id = pg_temp.u('a2')$$, '23514');
SELECT pg_temp.ok('일부만 순위에 넣을 수 있다(나머지는 NULL)',
    $$UPDATE candidate_pairs SET woman_rank = NULL WHERE woman_id = pg_temp.u('b1');
      SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED$$);

SELECT pg_temp.is('뷰는 보는 사람 기준으로 펼친다',
    $$SELECT string_agg(right(candidate_id::text, 2) || ':' || my_rank || ':' || my_interest || ':' || interest_to_me, ',' ORDER BY display_order)
        FROM candidate_views WHERE viewer_id = pg_temp.u('a1')$$,
    'b1:2:false:true,b2:1:true:false');
SELECT pg_temp.is('뷰에 상대가 매긴 순위 열이 없다',
    $$SELECT count(*)::text FROM information_schema.columns
       WHERE table_name = 'candidate_views' AND column_name LIKE '%rank%' AND column_name <> 'my_rank'$$, '0');

-- 사진 고르기. b1 의 사진 두 장을 쓴다.
SELECT pg_temp.ok('순위에 넣은 상대의 사진 한 장을 고른다',
    $$INSERT INTO photos (id, user_id, position, storage_key, status, width, height) VALUES
        ('00000000-0000-0000-0000-0000000000f1', pg_temp.u('b1'), 1, 'vote-1', 'ready', 600, 800),
        ('00000000-0000-0000-0000-0000000000f2', pg_temp.u('b1'), 2, 'vote-2', 'ready', 600, 800);
      UPDATE candidate_pairs SET man_photo_pick = '00000000-0000-0000-0000-0000000000f1'
       WHERE woman_id = pg_temp.u('b1') AND man_rank IS NOT NULL$$);
SELECT pg_temp.fails('순위에 넣지 않은 사람의 사진은 고를 수 없다',
    $$UPDATE candidate_pairs SET woman_photo_pick = '00000000-0000-0000-0000-0000000000f1', woman_rank = NULL
       WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b1')$$, '23514');
SELECT pg_temp.fails('없는 사진은 고를 수 없다',
    $$UPDATE candidate_pairs SET man_photo_pick = '00000000-0000-0000-0000-0000000000ff'
       WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b1')$$, '23503');
SELECT pg_temp.is('사진마다 받은 표를 센다',
    $$SELECT string_agg(right(photo_id::text, 2) || ':' || votes, ',') FROM photo_votes
       WHERE season_id = 1 AND user_id = pg_temp.u('b1')$$, 'f1:2');
SELECT pg_temp.is('표를 세는 뷰에 고른 사람이 없다',
    $$SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns
       WHERE table_name = 'photo_votes'$$, 'season_id,user_id,photo_id,votes');
SELECT pg_temp.ok('b2 를 순위에 넣으면서 b1 의 사진을 적은 잘못된 표',
    $$UPDATE candidate_pairs SET man_photo_pick = '00000000-0000-0000-0000-0000000000f1'
       WHERE man_id = pg_temp.u('a1') AND woman_id = pg_temp.u('b2')$$);
SELECT pg_temp.is('순위에 넣은 사람의 사진이 아니면 세지 않는다',
    $$SELECT string_agg(right(user_id::text, 2) || ':' || votes, ',') FROM photo_votes$$, 'b1:2');
SELECT pg_temp.ok('신고로 숨긴 사진은 세지 않는다',
    $$UPDATE photos SET status = 'hidden' WHERE storage_key = 'vote-1'$$);
SELECT pg_temp.is('숨긴 사진의 표는 뷰에 없다',
    $$SELECT count(*)::text FROM photo_votes WHERE user_id = pg_temp.u('b1')$$, '0');
SELECT pg_temp.ok('고른 사진을 주인이 지울 수 있다', $$DELETE FROM photos WHERE user_id = pg_temp.u('b1')$$);
SELECT pg_temp.is('사진을 지우면 표만 비고 순위는 남는다',
    $$SELECT count(man_photo_pick) || ',' || count(man_rank) FROM candidate_pairs WHERE woman_id = pg_temp.u('b1')$$, '0,2');

-- ─── 매칭 결과, 피드백 ────────────────────────────────────────────────────

SELECT pg_temp.fails('사전 지목 쌍에는 수락 마감이 없다',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 2, pg_temp.u('a3'), pg_temp.u('b3'), 'mutual', now())$$, '23514');
SELECT pg_temp.ok('사전 지목 쌍은 후보가 아니어도 되고 바로 연락처를 연다',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, revealed_at)
      VALUES (1, 2, pg_temp.u('a3'), pg_temp.u('b3'), 'mutual', now())$$);
SELECT pg_temp.fails('사전 지목 쌍에는 수락 응답이 없다',
    $$UPDATE matches SET man_response = 'accepted', man_responded_at = now() WHERE kind = 'mutual'$$, '23514');
SELECT pg_temp.ok('순위로 맺어진 쌍',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 3, pg_temp.u('a1'), pg_temp.u('b2'), 'ranked', '2027-01-18 20:00+09')$$);
SELECT pg_temp.fails('한 실행에서 한 사람은 한 쌍',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 3, pg_temp.u('a1'), pg_temp.u('b1'), 'ranked', now())$$, '23505');
SELECT pg_temp.fails('한 실행에서 한 사람은 한 쌍(여)',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 3, pg_temp.u('a2'), pg_temp.u('b2'), 'ranked', now())$$, '23505');
SELECT pg_temp.fails('매칭도 남성 칸에 여성 참가자를 넣을 수 없다',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 4, pg_temp.u('b1'), pg_temp.u('b3'), 'ranked', now())$$, '23503');
SELECT pg_temp.fails('응답했으면 응답 시각이 있어야 한다',
    $$UPDATE matches SET man_response = 'accepted' WHERE run_id = 3$$, '23514');
SELECT pg_temp.fails('응답했으면 응답 시각이 있어야 한다(여)',
    $$UPDATE matches SET woman_response = 'declined' WHERE run_id = 3$$, '23514');
SELECT pg_temp.ok('무응답 처리에는 응답 시각이 없다',
    $$UPDATE matches SET woman_response = 'no_response' WHERE run_id = 3;
      UPDATE matches SET woman_response = NULL WHERE run_id = 3$$);
SELECT pg_temp.fails('한쪽만 수락하면 연락처를 열 수 없다',
    $$UPDATE matches SET man_response = 'accepted', man_responded_at = now(), revealed_at = now() WHERE run_id = 3$$, '23514');
SELECT pg_temp.ok('둘 다 수락하면 연락처를 연다',
    $$UPDATE matches SET man_response = 'accepted', man_responded_at = now(),
                         woman_response = 'accepted', woman_responded_at = now(), revealed_at = now()
       WHERE run_id = 3$$);
SELECT pg_temp.fails('한 시즌에 연락처가 열리는 짝은 한 사람당 하나',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, revealed_at)
      VALUES (1, 4, pg_temp.u('a1'), pg_temp.u('b1'), 'mutual', now())$$, '23505');
SELECT pg_temp.fails('연락처가 열리는 짝은 여성 쪽도 하나',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, revealed_at)
      VALUES (1, 4, pg_temp.u('a2'), pg_temp.u('b2'), 'mutual', now())$$, '23505');
SELECT pg_temp.fails('시즌 참가자가 아닌 사람과는 매칭할 수 없다',
    $$INSERT INTO matches (season_id, run_id, man_id, woman_id, kind, accept_deadline)
      VALUES (1, 4, pg_temp.u('a2'), pg_temp.u('c1'), 'ranked', now())$$, '23503');

SELECT pg_temp.ok('짝을 찾은 두 사람과 찾지 못한 사람이 각자 피드백을 낸다',
    $$INSERT INTO feedback (season_id, user_id, answers)
      VALUES (1, pg_temp.u('a1'), '{"contacted": 1, "met": 1, "meet_again": 1, "rejoin": 1}'),
             (1, pg_temp.u('b2'), '{"contacted": 1, "met": 1, "meet_again": 1, "rejoin": 0}'),
             (1, pg_temp.u('a3'), '{"contacted": 1, "met": 1, "meet_again": 1}'),
             (1, pg_temp.u('b3'), '{"contacted": 1, "met": 1, "meet_again": 0}'),
             (1, pg_temp.u('b1'), '{"rejoin": 2}')$$);
SELECT pg_temp.fails('한 시즌에 한 사람은 한 번만 낸다(고치기는 UPDATE)',
    $$INSERT INTO feedback (season_id, user_id, answers) VALUES (1, pg_temp.u('a1'), '{"rejoin": 0}')$$, '23505');
SELECT pg_temp.fails('시즌 참가자가 아니면 피드백을 낼 수 없다',
    $$INSERT INTO feedback (season_id, user_id, answers) VALUES (1, pg_temp.u('c1'), '{"rejoin": 1}')$$, '23503');
SELECT pg_temp.fails('빈 피드백은 안 된다',
    $$UPDATE feedback SET answers = '{}' WHERE user_id = pg_temp.u('b1')$$, '23514');
SELECT pg_temp.is('만났고 둘 다 또 만나고 싶다고 답한 쌍을 센다',
    $$SELECT count(*)::text FROM matches m
        JOIN feedback fm ON fm.season_id = m.season_id AND fm.user_id = m.man_id
        JOIN feedback fw ON fw.season_id = m.season_id AND fw.user_id = m.woman_id
       WHERE m.season_id = 1 AND m.revealed_at IS NOT NULL
         AND fm.answers @> '{"met": 1, "meet_again": 1}' AND fw.answers @> '{"met": 1, "meet_again": 1}'$$, '1');

-- ─── 알림 ─────────────────────────────────────────────────────────────────

SELECT pg_temp.ok('알림 예약',
    $$INSERT INTO notifications (user_id, season_id, kind) VALUES (pg_temp.u('a1'), 1, 'results')$$);
SELECT pg_temp.fails('같은 알림은 한 번만',
    $$INSERT INTO notifications (user_id, season_id, kind) VALUES (pg_temp.u('a1'), 1, 'results')$$, '23505');
SELECT pg_temp.ok('재매칭 결과 알림은 회차가 달라 따로 보낸다',
    $$INSERT INTO notifications (user_id, season_id, kind, round) VALUES (pg_temp.u('a1'), 1, 'results', 1)$$);
SELECT pg_temp.ok('실패하면 다시 보낼 시각을 적는다',
    $$UPDATE notifications SET attempts = 1, next_retry_at = now() + interval '5 minutes' WHERE round = 0$$);
SELECT pg_temp.fails('보냈으면 보낸 시각이 있어야 한다',
    $$UPDATE notifications SET status = 'sent', next_retry_at = NULL WHERE round = 0$$, '23514');

-- ─── 신고, 차단, 재가입 제한 ──────────────────────────────────────────────

SELECT pg_temp.ok('신고와 차단',
    $$INSERT INTO reports (id, season_id, reporter_id, target_user_id, target_phone_hmac, reason, block)
      OVERRIDING SYSTEM VALUE VALUES (1, 1, pg_temp.u('b1'), pg_temp.u('a2'), '\xa2', 'photo', true);
      INSERT INTO blocks (blocker_id, blocked_phone_hmac, blocked_user_id, report_id)
      VALUES (pg_temp.u('b1'), '\xa2', pg_temp.u('a2'), 1)$$);
SELECT pg_temp.fails('자기 자신을 신고할 수 없다',
    $$INSERT INTO reports (reporter_id, target_user_id, target_phone_hmac, reason, block)
      VALUES (pg_temp.u('b1'), pg_temp.u('b1'), '\xb1', 'other', false)$$, '23514');
SELECT pg_temp.fails('자기 자신을 차단할 수 없다',
    $$INSERT INTO blocks (blocker_id, blocked_phone_hmac, blocked_user_id) VALUES (pg_temp.u('b1'), '\xb1', pg_temp.u('b1'))$$, '23514');
SELECT pg_temp.fails('처리 끝난 신고는 처리 시각이 있어야 한다',
    $$UPDATE reports SET status = 'actioned' WHERE id = 1$$, '23514');
SELECT pg_temp.ok('번호로 재가입을 막는다',
    $$INSERT INTO banned_identities (phone_hmac, reason) VALUES ('\xa2', '사진 도용')$$);

-- ─── 탈퇴 ─────────────────────────────────────────────────────────────────

SELECT pg_temp.ok('탈퇴하면 계정을 지운다', $$DELETE FROM users WHERE id = pg_temp.u('a2')$$);
SELECT pg_temp.is('탈퇴한 사람의 시즌 데이터는 함께 지워진다',
    $$SELECT ((SELECT count(*) FROM entries WHERE user_id = pg_temp.u('a2'))
            + (SELECT count(*) FROM candidate_pairs WHERE man_id = pg_temp.u('a2')))::text$$, '0');
DELETE FROM users WHERE id = pg_temp.u('b3');
SELECT pg_temp.is('상대가 탈퇴하면 매칭과 상대의 피드백은 지워지고 내 피드백은 남는다',
    $$SELECT (SELECT count(*) FROM matches WHERE man_id = pg_temp.u('a3')) || ',' || (SELECT count(*) FROM feedback WHERE user_id = pg_temp.u('b3'))
          || ',' || (SELECT count(*) FROM feedback WHERE user_id = pg_temp.u('a3'))$$, '0,0,1');
SELECT pg_temp.is('신고는 남고 신고 대상 ID 만 비운다',
    $$SELECT (target_user_id IS NULL) || ',' || encode(target_phone_hmac, 'hex') FROM reports WHERE id = 1$$, 'true,a2');
SELECT pg_temp.is('차단은 번호 해시로 남는다',
    $$SELECT (blocked_user_id IS NULL) || ',' || encode(blocked_phone_hmac, 'hex') FROM blocks$$, 'true,a2');
SELECT pg_temp.ok('프로필, 사진, 알림이 있는 사람도 탈퇴할 수 있다',
    $$INSERT INTO profiles (user_id, display_name, height_cm, body_type) VALUES (pg_temp.u('c1'), '서연', 163, 'slim');
      INSERT INTO photos (user_id, position, storage_key) VALUES (pg_temp.u('c1'), 1, 'c1-1');
      INSERT INTO contacts (user_id, kind, ciphertext) VALUES (pg_temp.u('c1'), 'phone', '\x04');
      INSERT INTO consents (user_id, kind, version) VALUES (pg_temp.u('c1'), 'terms', '2026-12');
      INSERT INTO notifications (user_id, season_id, kind) VALUES (pg_temp.u('c1'), 1, 'results');
      INSERT INTO reports (reporter_id, target_user_id, target_phone_hmac, reason, block)
      VALUES (pg_temp.u('c1'), pg_temp.u('a1'), '\xa1', 'other', true);
      INSERT INTO blocks (blocker_id, blocked_phone_hmac) VALUES (pg_temp.u('c1'), '\xa1');
      DELETE FROM users WHERE id = pg_temp.u('c1')$$);
SELECT pg_temp.is('탈퇴한 사람의 프로필, 사진, 연락처, 동의, 알림, 차단은 지우고 낸 신고는 남긴다',
    $$SELECT ((SELECT count(*) FROM profiles WHERE user_id = pg_temp.u('c1'))
            + (SELECT count(*) FROM photos WHERE user_id = pg_temp.u('c1'))
            + (SELECT count(*) FROM contacts WHERE user_id = pg_temp.u('c1'))
            + (SELECT count(*) FROM consents WHERE user_id = pg_temp.u('c1'))
            + (SELECT count(*) FROM notifications WHERE user_id = pg_temp.u('c1'))
            + (SELECT count(*) FROM blocks WHERE blocker_id = pg_temp.u('c1')))
          || ',' || (SELECT count(*) FROM reports WHERE reporter_id IS NULL AND target_phone_hmac = '\xa1')$$, '0,1');
SELECT pg_temp.is('재가입 제한은 탈퇴 뒤에도 남는다',
    $$SELECT count(*)::text FROM banned_identities WHERE phone_hmac = '\xa2'$$, '1');

-- ─── 시즌 정리 ────────────────────────────────────────────────────────────
-- 아래 문장은 ../README.md 의 '시즌 정리' 순서와 같다.

SELECT pg_temp.ok('집계를 남기고 시즌 개인정보를 지운다',
    $$UPDATE seasons SET phase = 'closed', stats = '{"participants": 5}' WHERE id = 1;
      UPDATE match_runs SET input = NULL WHERE season_id = 1;
      DELETE FROM entries WHERE season_id = 1$$);
SELECT pg_temp.is('시즌 개인정보가 남지 않는다',
    $$SELECT ((SELECT count(*) FROM entries) + (SELECT count(*) FROM exclusions) + (SELECT count(*) FROM crushes)
            + (SELECT count(*) FROM candidate_pairs) + (SELECT count(*) FROM matches) + (SELECT count(*) FROM feedback)
            + (SELECT count(*) FROM match_runs WHERE input IS NOT NULL))::text$$, '0');
SELECT pg_temp.is('실행 해시, 집계, 신고, 차단은 남는다',
    $$SELECT (SELECT count(*) FROM match_runs) || ',' || (SELECT stats ->> 'participants' FROM seasons WHERE id = 1)
          || ',' || (SELECT count(*) FROM reports) || ',' || (SELECT count(*) FROM blocks)$$, '5,5,2,1');
SELECT pg_temp.is('다음 시즌 우선권은 참가 기록이 지워져도 남는다',
    $$SELECT string_agg(right(id::text, 2), ',') FROM users WHERE priority_granted_at IS NOT NULL$$, 'c2');

-- 보관 동의: a1 은 동의함, b1 은 동의한 적 없음, b2 는 철회함
UPDATE users SET last_season_at = '2027-01-01+09' WHERE id = pg_temp.u('a1');
SELECT pg_temp.ok('보관에 동의하지 않은 사람의 프로필, 사진, 연락처를 지운다',
    $$INSERT INTO photos (user_id, position, storage_key) VALUES (pg_temp.u('b2'), 1, 'b2-1');
      CREATE TEMP TABLE _expired ON COMMIT DROP AS
      SELECT u.id FROM users u
       WHERE NOT EXISTS (SELECT 1 FROM entries e WHERE e.user_id = u.id)
         AND (NOT EXISTS (SELECT 1 FROM consents c
                           WHERE c.user_id = u.id AND c.kind = 'retention' AND c.withdrawn_at IS NULL)
              OR coalesce(u.last_season_at, u.created_at) < timestamptz '2027-04-01+09' - interval '1 year');
      DELETE FROM photos   WHERE user_id IN (SELECT id FROM _expired);
      DELETE FROM contacts WHERE user_id IN (SELECT id FROM _expired);
      DELETE FROM profiles WHERE user_id IN (SELECT id FROM _expired)$$);
SELECT pg_temp.is('동의한 사람 것만 남는다',
    $$SELECT (SELECT string_agg(DISTINCT right(user_id::text, 2), ',') FROM photos) || '/'
          || (SELECT string_agg(right(user_id::text, 2), ',') FROM contacts) || '/'
          || (SELECT string_agg(right(user_id::text, 2), ',') FROM profiles)$$, 'a1/a1/a1');
SELECT pg_temp.is('동의했어도 마지막 참가 뒤 1년이 지나면 지울 대상이 된다',
    $$SELECT count(*)::text FROM users u
       WHERE u.id = pg_temp.u('a1') AND u.last_season_at < timestamptz '2028-01-02+09' - interval '1 year'$$, '1');
SELECT pg_temp.is('프로필을 지워도 계정은 남는다',
    $$SELECT count(*)::text FROM users WHERE id IN (pg_temp.u('b1'), pg_temp.u('b2'))$$, '2');

\o
SELECT 'PASS ' || count(*) AS result FROM _results;

ROLLBACK;
