// Pure, client-side computation of the "Offer Readiness" score from a user's
// own Career Graph + résumé data. It's purely motivational (your own data), so
// computing it client-side is fine; move it to a SECURITY DEFINER RPC only when
// it gates Pro features or a public/shareable card.

export interface CareerProfileLite {
  primary_goal: string | null;
  target_role: string | null;
  target_industry: string | null;
  seniority: string | null;
  grad_year: number | null;
  region: string | null;
  skills: unknown;
}

export interface ResumeLite {
  ats_score: number | null;
  analyzed_at: string | null;
  file_name?: string | null;
}

export type ResumeState = "none" | "uploaded" | "analyzed";

export interface NextAction {
  title: string;
  description: string;
  cta: string;
  href: string;
}

export interface ReadinessResult {
  overall: number;
  profile: number;
  skills: number;
  resume: number;
  interview: number;
  resumeState: ResumeState;
  skillCount: number;
  hasInterview: boolean;
  nextAction: NextAction;
}

export function skillNames(skills: unknown): string[] {
  if (!Array.isArray(skills)) return [];
  return skills
    .map((s) =>
      typeof s === "string"
        ? s
        : s && typeof s === "object" && "name" in (s as Record<string, unknown>)
          ? String((s as Record<string, unknown>).name ?? "")
          : "",
    )
    .filter(Boolean);
}

export function readinessLabel(score: number): string {
  if (score >= 90) return "Offer-ready";
  if (score >= 70) return "Almost there";
  if (score >= 40) return "Making progress";
  if (score > 0) return "Just getting started";
  return "Let's begin";
}

export function computeReadiness(
  profile: CareerProfileLite | null,
  latestResume: ResumeLite | null,
  hasAnyResume: boolean,
  interviewScore: number | null = null,
): ReadinessResult {
  // Profile completeness — 6 key Career Graph fields.
  const fields = profile
    ? [
        profile.primary_goal,
        profile.target_role,
        profile.target_industry,
        profile.seniority,
        profile.grad_year,
        profile.region,
      ]
    : [];
  const filled = fields.filter(
    (v) => v !== null && v !== undefined && String(v).trim() !== "",
  ).length;
  const profileScore = Math.round((filled / 6) * 100);

  // Skills — 8 listed skills counts as "full".
  const names = skillNames(profile?.skills);
  const skillCount = names.length;
  const skillsScore = Math.min(100, Math.round((skillCount / 8) * 100));

  // Résumé — uploaded gives a floor; analyzed uses the real ATS score.
  let resumeState: ResumeState = "none";
  let resumeScore = 0;
  if (latestResume?.ats_score != null) {
    resumeState = "analyzed";
    resumeScore = latestResume.ats_score;
  } else if (hasAnyResume) {
    resumeState = "uploaded";
    resumeScore = 25;
  }

  // Interview — best completed mock-interview score (0 until they practice).
  const hasInterview = interviewScore != null;
  const interviewDim = hasInterview ? Math.max(0, Math.min(100, interviewScore!)) : 0;

  // Résumé carries the most weight — it's the concrete external signal.
  const overall = Math.round(
    profileScore * 0.2 + skillsScore * 0.2 + resumeScore * 0.4 + interviewDim * 0.2,
  );

  // Next best action = the weakest dimension.
  const dims: { key: "resume" | "profile" | "skills" | "interview"; score: number }[] = [
    { key: "resume", score: resumeScore },
    { key: "interview", score: interviewDim },
    { key: "profile", score: profileScore },
    { key: "skills", score: skillsScore },
  ];
  dims.sort((a, b) => a.score - b.score);
  const weakest = dims[0].key;

  let nextAction: NextAction;
  if (weakest === "interview") {
    nextAction = {
      title: "Practice a mock interview",
      description: "Run a timed mock interview and get scored feedback on every answer.",
      cta: "Start interview",
      href: "/interview",
    };
  } else if (weakest === "resume") {
    if (resumeState === "none") {
      nextAction = {
        title: "Upload your résumé",
        description: "Add your résumé to unlock an ATS score and tailored fixes.",
        cta: "Upload résumé",
        href: "/profile",
      };
    } else if (resumeState === "uploaded") {
      nextAction = {
        title: "Analyze your résumé",
        description: "Run the AI analysis to see your ATS score and rewrite suggestions.",
        cta: "Analyze now",
        href: "/profile",
      };
    } else {
      nextAction = {
        title: "Strengthen your résumé",
        description: "Apply the rewrite suggestions to raise your ATS score.",
        cta: "See suggestions",
        href: "/profile",
      };
    }
  } else if (weakest === "skills") {
    nextAction = {
      title: "Add more skills",
      description: "List the skills you have so Aspirex can spot your gaps.",
      cta: "Edit profile",
      href: "/onboarding",
    };
  } else {
    nextAction = {
      title: "Complete your profile",
      description: "Fill in your target role and goals for sharper, personalized advice.",
      cta: "Complete profile",
      href: "/onboarding",
    };
  }

  return {
    overall,
    profile: profileScore,
    skills: skillsScore,
    resume: resumeScore,
    interview: interviewDim,
    resumeState,
    skillCount,
    hasInterview,
    nextAction,
  };
}
