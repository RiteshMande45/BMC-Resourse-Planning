-- Migration 002: Skill matching categories/levels (0-4) and allocation calculation support

-- 1. Extend employee_skills.level to support 0..4 (None=0, Beginner=1, Intermediate=2, Advanced=3, Expert=4)
ALTER TABLE employee_skills
  DROP CONSTRAINT IF EXISTS employee_skills_level_check;

ALTER TABLE employee_skills
  ADD CONSTRAINT employee_skills_level_check CHECK (level BETWEEN 0 AND 4);

-- 2. Extend project_skills with category ('primary' | 'secondary') and required_level (0..4)
ALTER TABLE project_skills
  ADD COLUMN IF NOT EXISTS category VARCHAR(20) NOT NULL DEFAULT 'primary';

ALTER TABLE project_skills
  DROP CONSTRAINT IF EXISTS project_skills_category_check;

ALTER TABLE project_skills
  ADD CONSTRAINT project_skills_category_check CHECK (category IN ('primary', 'secondary'));

ALTER TABLE project_skills
  ADD COLUMN IF NOT EXISTS required_level SMALLINT NOT NULL DEFAULT 2;

ALTER TABLE project_skills
  DROP CONSTRAINT IF EXISTS project_skills_required_level_check;

ALTER TABLE project_skills
  ADD CONSTRAINT project_skills_required_level_check CHECK (required_level BETWEEN 0 AND 4);

-- 3. Add skill aliases array for matching variants like "ReactJS" <-> "React"
ALTER TABLE skills
  ADD COLUMN IF NOT EXISTS aliases TEXT[] NOT NULL DEFAULT '{}';

-- 4. Add status column to allocations so released allocations do not consume capacity
ALTER TABLE allocations
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE allocations
  DROP CONSTRAINT IF EXISTS allocations_status_check;

ALTER TABLE allocations
  ADD CONSTRAINT allocations_status_check CHECK (status IN ('ACTIVE', 'RELEASED', 'COMPLETED'));

-- 5. Holidays table for working-day (NETWORKDAYS) calculation
CREATE TABLE IF NOT EXISTS holidays (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    holiday_date DATE         UNIQUE NOT NULL,
    name         VARCHAR(200) NOT NULL,
    created_at   TIMESTAMPTZ  DEFAULT NOW()
);
