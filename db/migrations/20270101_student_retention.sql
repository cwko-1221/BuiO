-- A change of class is not evidence of a leaving date. Only an explicit
-- administrator entry starts the clock. Re-enrolment invalidates that entry.
CREATE TABLE public.studentretention (
  studentid varchar(20) PRIMARY KEY REFERENCES public.users(studentid) ON DELETE CASCADE,
  lefton date,
  recordedby varchar(20) NOT NULL,
  changedat timestamptz NOT NULL DEFAULT now(),
  revision bigint NOT NULL DEFAULT 1
);
ALTER TABLE public.studentretention ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.studentretention FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.studentretention FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.studentretention FROM authenticated;
  END IF;
END $$;
CREATE FUNCTION public.cancel_retention_on_return() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE public.studentretention SET lefton=NULL, changedat=now(),
    recordedby='system', revision=revision+1
    WHERE studentid=NEW.studentid AND lefton IS NOT NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER student_retention_return AFTER UPDATE OF classname,role ON public.users
FOR EACH ROW WHEN (OLD.classname IS DISTINCT FROM NEW.classname OR OLD.role IS DISTINCT FROM NEW.role)
EXECUTE FUNCTION public.cancel_retention_on_return();
