-- Rollback script for Phase 7 additive MongoOutboxEvent table.
-- Dropping the outbox table leaves all authoritative core tables, interviews, users, orgs, and payments untouched.

DROP INDEX IF EXISTS "MongoOutboxEvent_orgId_createdAt_idx";
DROP INDEX IF EXISTS "MongoOutboxEvent_status_nextAttemptAt_idx";
DROP INDEX IF EXISTS "MongoOutboxEvent_collection_idempotency_key";
DROP TABLE IF EXISTS "MongoOutboxEvent";
