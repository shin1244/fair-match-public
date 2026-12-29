BEGIN;

DROP TABLE banned_identities, blocks, reports, notifications;
DROP TABLE feedback, matches;
DROP VIEW candidate_views;
DROP TABLE candidate_pairs, match_runs;
DROP TABLE crushes, exclusions, entries, seasons;
DROP TABLE consents, contacts, photos, profiles, users;

COMMIT;
