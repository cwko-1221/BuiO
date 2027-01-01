-- 「告訴老師」: a pupil tells the teachers about a video (or a reply under it) in 科學探究閣.
-- Not applied by the app itself. Until it is applied, the feature says it is not ready.
CREATE TABLE IF NOT EXISTS ScienceInquiryReports (
  ID UUID PRIMARY KEY,
  VideoID UUID NOT NULL REFERENCES ScienceInquiryVideos(ID) ON DELETE CASCADE,
  CommentID UUID REFERENCES ScienceInquiryComments(ID) ON DELETE CASCADE,
  ReporterID VARCHAR(20) NOT NULL REFERENCES Users(StudentID) ON DELETE CASCADE,
  ReporterName VARCHAR(120) NOT NULL,
  Reason TEXT NOT NULL CHECK (Reason IN ('person', 'unkind', 'unsafe', 'other')),
  Status TEXT NOT NULL DEFAULT 'open' CHECK (Status IN ('open', 'kept', 'hidden')),
  ResolvedBy VARCHAR(20),
  ResolvedAt TIMESTAMPTZ,
  CreatedAt TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- One open report from each pupil for each thing, however often the button is pressed.
CREATE UNIQUE INDEX IF NOT EXISTS idx_science_inquiry_reports_once ON ScienceInquiryReports
  (VideoID, ReporterID, COALESCE(CommentID, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE Status = 'open';
CREATE INDEX IF NOT EXISTS idx_science_inquiry_reports_open ON ScienceInquiryReports(CreatedAt DESC) WHERE Status = 'open';
ALTER TABLE ScienceInquiryReports ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON ScienceInquiryReports FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON ScienceInquiryReports FROM authenticated;
  END IF;
END $$;
