-- Migration 003: Add project sign-off, postpone audit, and closure checklist fields

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS client_sign_off BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS signed_off_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sign_off_notes TEXT,
  ADD COLUMN IF NOT EXISTS postpone_reason TEXT,
  ADD COLUMN IF NOT EXISTS postponed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS closure_checklist JSONB,
  ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
