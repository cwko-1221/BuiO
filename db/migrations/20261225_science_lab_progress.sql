-- Wonder Lab progress: one row per student and experiment. Session holds the
-- resumable experiment state exactly as the page wrote it (JSON, not JSONB, so
-- key order survives and an unchanged session is not mistaken for a new one).
CREATE TABLE IF NOT EXISTS ScienceLabProgress (
  StudentID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
  ExperimentID VARCHAR(40) NOT NULL,
  Completed BOOLEAN NOT NULL DEFAULT FALSE,
  BestScore SMALLINT NOT NULL DEFAULT 0 CHECK (BestScore BETWEEN 0 AND 3),
  CompletedAt TIMESTAMPTZ,
  StepsDone SMALLINT NOT NULL DEFAULT 0,
  StepsTotal SMALLINT NOT NULL DEFAULT 0,
  Session JSON,
  SessionAt TIMESTAMPTZ,
  LastPlayedAt TIMESTAMPTZ,
  UpdatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (StudentID, ExperimentID)
);
ALTER TABLE ScienceLabProgress ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON ScienceLabProgress FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON ScienceLabProgress FROM authenticated;
  END IF;
END $$;
