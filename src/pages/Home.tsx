import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Loader2, ArrowRight, ArrowUpRight, MessagesSquare, FileText, UserCircle, Rocket,
  TrendingUp, ClipboardCheck,
} from 'lucide-react';
import {
  computeReadiness, readinessLabel,
  type CareerProfileLite, type ResumeLite,
} from '@/lib/readiness';
import { useCareerProfile, useResumes, useBestInterviewScore } from '@/hooks/useAppData';

export default function Home() {
  const navigate = useNavigate();
  const { data: cp, isLoading: l1 } = useCareerProfile();
  const { data: resumes, isLoading: l2 } = useResumes();
  const { data: interviewScore, isLoading: l3 } = useBestInterviewScore();
  const loading = l1 || l2 || l3;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const resumeList: any[] = (resumes as any[]) ?? [];
  const analyzed = [...resumeList]
    .filter((r) => r.ats_score != null)
    .sort((a, b) => (b.analyzed_at || '').localeCompare(a.analyzed_at || ''));
  const latestResume = (analyzed[0] as ResumeLite | undefined) ?? null;
  const latestResumeId: string | null = resumeList[0]?.id ?? null;

  const readiness = useMemo(
    () => computeReadiness((cp as CareerProfileLite) ?? null, latestResume, resumeList.length > 0, interviewScore ?? null),
    [cp, latestResume, resumeList.length, interviewScore],
  );

  const [ring, setRing] = useState(0);
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => setRing(readiness.overall), 120);
    return () => clearTimeout(t);
  }, [loading, readiness.overall]);

  if (loading) {
    return (
      <div className="grid min-h-[calc(100vh-4rem)] place-items-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const goalLine = (cp as CareerProfileLite | null)?.target_role
    ? `On your path to ${(cp as CareerProfileLite).target_role}`
    : 'Your personalized career command center';

  const resumeHint =
    readiness.resumeState === 'analyzed'
      ? `Analyzed${latestResume?.file_name ? ` · ${latestResume.file_name}` : ''}`
      : readiness.resumeState === 'uploaded' ? 'Uploaded — analyze it' : 'Not uploaded';

  const breakdown = [
    { icon: UserCircle, label: 'Profile', value: readiness.profile, hint: 'Goals & target role' },
    { icon: Rocket, label: 'Skills', value: readiness.skills, hint: `${readiness.skillCount} skill${readiness.skillCount === 1 ? '' : 's'} listed` },
    { icon: FileText, label: 'Résumé', value: readiness.resume, hint: resumeHint },
    { icon: ClipboardCheck, label: 'Interview', value: readiness.interview, hint: readiness.hasInterview ? 'Best mock interview' : 'Not practiced yet' },
  ];

  const actions = [
    { icon: MessagesSquare, title: 'Ask the coach', desc: 'Personalized guidance', href: '/chat' },
    { icon: ClipboardCheck, title: 'Mock interview', desc: 'Practice with feedback', href: '/interview' },
    { icon: FileText, title: 'Résumé analysis', desc: 'Score & improve it', href: latestResumeId ? `/resume/${latestResumeId}` : '/profile' },
    { icon: TrendingUp, title: 'Update goals', desc: 'Refine role & skills', href: '/onboarding' },
  ];

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-6xl px-4 py-10">
        {/* Header */}
        <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Dashboard</p>
            <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Welcome back 👋</h1>
            <p className="mt-1 text-muted-foreground">{goalLine}</p>
          </div>
          <span className="font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
            {readinessLabel(readiness.overall)}
          </span>
        </header>

        {/* Readiness hero — ring + status + next move unified */}
        <section className="relative mb-12 overflow-hidden rounded-3xl border border-white/10">
          <div className="absolute inset-0 -z-10 bg-gradient-brand opacity-[0.06]" />
          <div className="flex flex-col gap-8 p-7 md:p-9 lg:flex-row lg:items-center">
            <div className="flex items-center gap-7">
              <ScoreRing value={ring} />
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Offer Readiness</p>
                <p className="mt-1.5 font-display text-3xl font-bold">{readinessLabel(readiness.overall)}</p>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                  One score across your profile, skills, résumé and interviews. Close the gaps to push it up.
                </p>
              </div>
            </div>

            <div className="lg:ml-auto lg:max-w-xs lg:border-l lg:border-white/10 lg:pl-8">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
                <TrendingUp className="h-3.5 w-3.5" /> Next best move
              </p>
              <p className="mt-2 font-display text-2xl font-bold">{readiness.nextAction.title}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{readiness.nextAction.description}</p>
              <Button className="mt-5 font-semibold glow-coral group" onClick={() => navigate(readiness.nextAction.href)}>
                {readiness.nextAction.cta}
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Button>
            </div>
          </div>
        </section>

        {/* Breakdown */}
        <SectionHeader label="Your breakdown" />
        <div className="mb-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 lg:grid-cols-4">
          {breakdown.map((b) => (
            <div key={b.label} className="bg-background p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  <b.icon className="h-3.5 w-3.5 text-primary" /> {b.label}
                </span>
                <span className="font-display text-2xl font-extrabold tabular-nums">{b.value}</span>
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-gradient-brand transition-[width] duration-700" style={{ width: `${b.value}%` }} />
              </div>
              <p className="mt-2.5 truncate text-xs text-muted-foreground">{b.hint}</p>
            </div>
          ))}
        </div>

        {/* Quick actions */}
        <SectionHeader label="Jump back in" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {actions.map((a) => (
            <button
              key={a.title}
              type="button"
              onClick={() => navigate(a.href)}
              className="group rounded-2xl border border-white/10 p-5 text-left transition-all hover:border-primary/40 hover:bg-white/[0.025]"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 transition-colors group-hover:border-primary/40 group-hover:text-primary">
                  <a.icon className="h-5 w-5" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <p className="mt-4 font-display text-lg font-semibold">{a.title}</p>
              <p className="text-sm text-muted-foreground">{a.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div className="mb-4 flex items-center gap-4">
      <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">{label}</h2>
      <div className="h-px flex-1 bg-white/10" />
    </div>
  );
}

function ScoreRing({ value, size = 184, stroke = 12 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, value));
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="hsl(var(--accent))" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(var(--muted))" strokeWidth={stroke} fill="none" opacity={0.4} />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          stroke="url(#ringGrad)" strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-5xl font-extrabold tabular-nums">{value}</span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">/ 100</span>
      </div>
    </div>
  );
}
