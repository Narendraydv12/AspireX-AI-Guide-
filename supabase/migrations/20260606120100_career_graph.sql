-- =====================================================================
-- Career Graph
--  A structured, persistent per-user context store that every AI surface
--  (chat, resume analysis, future dashboard/roadmaps) reads from. This is
--  what turns AspireX from a stateless chatbot into a copilot that "knows
--  me". Also resurrects the dead resumes.insights column as jsonb and adds
--  the scaffolding tables for goals + roadmaps.
-- =====================================================================

-- 1. career_profile (1:1 with auth user) -------------------------------
CREATE TABLE public.career_profile (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  primary_goal TEXT,          -- e.g. "Land first job", "Switch careers"
  target_role TEXT,
  target_industry TEXT,
  seniority TEXT,             -- e.g. "student", "entry", "mid", "senior"
  grad_year INTEGER,
  region TEXT,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,     -- [{ name, level }]
  interests JSONB NOT NULL DEFAULT '[]'::jsonb,  -- ["..."]
  onboarded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 2. goals -------------------------------------------------------------
CREATE TABLE public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'archived')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. roadmaps + milestones (scaffolding for the learning-path feature) --
CREATE TABLE public.roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  target_role TEXT,
  title TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.roadmap_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID REFERENCES public.roadmaps(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  resource_url TEXT,
  estimated_hours INTEGER,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 4. RLS ---------------------------------------------------------------
ALTER TABLE public.career_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_milestones ENABLE ROW LEVEL SECURITY;

-- career_profile: full self CRUD (WITH CHECK guards user_id on writes), admin read
CREATE POLICY "Users can view their own career profile"
  ON public.career_profile FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own career profile"
  ON public.career_profile FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own career profile"
  ON public.career_profile FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all career profiles"
  ON public.career_profile FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- goals
CREATE POLICY "Users can view their own goals"
  ON public.goals FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own goals"
  ON public.goals FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own goals"
  ON public.goals FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own goals"
  ON public.goals FOR DELETE USING (auth.uid() = user_id);

-- roadmaps
CREATE POLICY "Users can view their own roadmaps"
  ON public.roadmaps FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own roadmaps"
  ON public.roadmaps FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own roadmaps"
  ON public.roadmaps FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own roadmaps"
  ON public.roadmaps FOR DELETE USING (auth.uid() = user_id);

-- roadmap_milestones
CREATE POLICY "Users can view their own milestones"
  ON public.roadmap_milestones FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own milestones"
  ON public.roadmap_milestones FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own milestones"
  ON public.roadmap_milestones FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own milestones"
  ON public.roadmap_milestones FOR DELETE USING (auth.uid() = user_id);

-- 5. keep career_profile.updated_at fresh
CREATE TRIGGER update_career_profile_updated_at
  BEFORE UPDATE ON public.career_profile
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 6. Auto-provision a career_profile row on signup (alongside the existing
--    profiles + user_roles provisioning). CREATE OR REPLACE keeps the rest
--    of the trigger behaviour intact.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, email, full_name)
  VALUES (new.id, new.email, new.raw_user_meta_data ->> 'full_name');

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'user');

  INSERT INTO public.career_profile (user_id)
  VALUES (new.id);

  RETURN new;
END;
$$;

-- 7. Resurrect resumes.insights as structured jsonb + add quick-read cols.
--    insights was TEXT and never written, so existing values are NULL/empty.
ALTER TABLE public.resumes
  ALTER COLUMN insights TYPE jsonb
    USING (CASE WHEN insights IS NULL OR insights = '' THEN NULL ELSE insights::jsonb END),
  ADD COLUMN IF NOT EXISTS ats_score INTEGER,
  ADD COLUMN IF NOT EXISTS analyzed_at TIMESTAMP WITH TIME ZONE;

-- Note: resumes intentionally has NO user UPDATE policy. Analysis results
-- are written only by the analyze-resume edge function via the service role,
-- so the AI-generated insights/score cannot be forged by the client.
