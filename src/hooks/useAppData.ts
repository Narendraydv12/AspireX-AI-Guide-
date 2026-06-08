import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

// Cached reads for the "basic things" the app fetches constantly. React Query
// dedupes + caches these (see QueryClient defaults in App.tsx), so navigating
// between Dashboard / Résumé / Settings / Interview no longer refetches each time.

export function useProfileRow() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['profile', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user!.id).single();
      if (error) throw error;
      return data;
    },
  });
}

export function useCareerProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['career_profile', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from('career_profile').select('*').eq('user_id', user!.id).maybeSingle();
      return data;
    },
  });
}

export function useResumes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['resumes', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('resumes').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      return data ?? [];
    },
  });
}

export function useResume(id?: string) {
  return useQuery({
    queryKey: ['resume', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('resumes')
        .select('id, file_name, file_path, file_type, insights, ats_score, analyzed_at')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useGoals() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['goals', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('goals').select('id, title, status, created_at').eq('user_id', user!.id).order('created_at', { ascending: false });
      return data ?? [];
    },
  });
}

export function useBestInterviewScore() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['best_interview', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('interview_sessions')
        .select('overall_score')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .not('overall_score', 'is', null)
        .order('overall_score', { ascending: false })
        .limit(1)
        .maybeSingle();
      return data?.overall_score ?? null;
    },
  });
}

export function useRoadmap() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['roadmap', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data: roadmap } = await supabase
        .from('roadmaps').select('*').eq('user_id', user!.id)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!roadmap) return { roadmap: null, milestones: [] };
      const { data: milestones } = await supabase
        .from('roadmap_milestones').select('*').eq('roadmap_id', roadmap.id)
        .order('order_index', { ascending: true });
      return { roadmap, milestones: milestones ?? [] };
    },
  });
}

export function useInterviewSessions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['interview_sessions', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('interview_sessions')
        .select('id, role, status, overall_score, summary, question_count, completed_at, created_at')
        .eq('user_id', user!.id)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false });
      return data ?? [];
    },
  });
}

export function useApplications() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['applications', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('applications').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      return data ?? [];
    },
  });
}

// Invalidation helpers so mutations refresh the cache.
export function useInvalidate() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const uid = user?.id;
  return {
    careerProfile: () => qc.invalidateQueries({ queryKey: ['career_profile', uid] }),
    profile: () => qc.invalidateQueries({ queryKey: ['profile', uid] }),
    resumes: () => qc.invalidateQueries({ queryKey: ['resumes', uid] }),
    goals: () => qc.invalidateQueries({ queryKey: ['goals', uid] }),
    bestInterview: () => qc.invalidateQueries({ queryKey: ['best_interview', uid] }),
    interviewSessions: () => qc.invalidateQueries({ queryKey: ['interview_sessions', uid] }),
    resume: (id: string) => qc.invalidateQueries({ queryKey: ['resume', id] }),
    roadmap: () => qc.invalidateQueries({ queryKey: ['roadmap', uid] }),
    applications: () => qc.invalidateQueries({ queryKey: ['applications', uid] }),
  };
}
