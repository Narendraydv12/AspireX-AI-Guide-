-- =====================================================================
-- AI Mock Interview Studio
--  Per-user practice interview sessions and their scored turns. Feeds an
--  "Interview" sub-score into the Offer Readiness dashboard.
-- =====================================================================

CREATE TABLE public.interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL,
  question_count INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  overall_score INTEGER,
  summary TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE public.interview_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.interview_sessions(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  idx INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  score INTEGER,
  feedback JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_turns ENABLE ROW LEVEL SECURITY;

-- interview_sessions
CREATE POLICY "Users can view their own interview sessions"
  ON public.interview_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own interview sessions"
  ON public.interview_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own interview sessions"
  ON public.interview_sessions FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own interview sessions"
  ON public.interview_sessions FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all interview sessions"
  ON public.interview_sessions FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- interview_turns
CREATE POLICY "Users can view their own interview turns"
  ON public.interview_turns FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own interview turns"
  ON public.interview_turns FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own interview turns"
  ON public.interview_turns FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own interview turns"
  ON public.interview_turns FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all interview turns"
  ON public.interview_turns FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX idx_interview_turns_session ON public.interview_turns(session_id);
CREATE INDEX idx_interview_sessions_user ON public.interview_sessions(user_id);
