import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useResume, useInvalidate } from '@/hooks/useAppData';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import {
  Loader2, ArrowLeft, Sparkles, Download, TrendingUp, AlertTriangle, Lightbulb,
  Target, FileText, Check, X, Copy, PenLine,
} from 'lucide-react';
import { readinessLabel } from '@/lib/readiness';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Insights = any;

interface Resume {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  insights: Insights | null;
  ats_score: number | null;
  analyzed_at: string | null;
}

export default function ResumeAnalysis() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const inv = useInvalidate();

  const { data: resume, isLoading: loading } = useResume(id);
  const [analyzing, setAnalyzing] = useState(false);
  const [jobDescription, setJobDescription] = useState('');
  const [generating, setGenerating] = useState(false);
  const [coverLetter, setCoverLetter] = useState('');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fnError = async (error: any, fallback: string) => {
    try {
      const ctx = error?.context;
      if (ctx && typeof ctx.json === 'function') {
        const b = await ctx.json();
        if (b?.error) return b.error as string;
      }
    } catch { /* ignore */ }
    return fallback;
  };

  const analyze = async () => {
    if (!resume) return;
    setAnalyzing(true);
    try {
      const jd = jobDescription.trim();
      const { error } = await supabase.functions.invoke('analyze-resume', {
        body: { resumeId: resume.id, jobDescription: jd || undefined },
      });
      if (error) {
        toast.error(await fnError(error, 'Analysis failed. Please try again.'));
        return;
      }
      toast.success(jd ? 'Analyzed against the job description!' : 'Résumé analyzed!');
      if (id) inv.resume(id);
      inv.resumes();
      inv.careerProfile();
    } catch (err) {
      console.error(err);
      toast.error('Analysis failed. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const generateCover = async () => {
    if (!resume) return;
    setGenerating(true);
    setCoverLetter('');
    try {
      const jd = jobDescription.trim();
      const { data, error } = await supabase.functions.invoke('generate-cover-letter', {
        body: { resumeId: resume.id, jobDescription: jd || undefined },
      });
      if (error) {
        toast.error(await fnError(error, 'Could not generate the cover letter.'));
        return;
      }
      setCoverLetter(data?.coverLetter ?? '');
    } catch (err) {
      console.error(err);
      toast.error('Could not generate the cover letter.');
    } finally {
      setGenerating(false);
    }
  };

  const downloadResume = async () => {
    if (!resume) return;
    try {
      const { data, error } = await supabase.storage.from('resumes').download(resume.file_path);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = resume.file_name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download résumé');
    }
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast.success('Copied to clipboard'),
      () => toast.error('Could not copy'),
    );
  };

  if (loading) {
    return (
      <div className="grid min-h-[calc(100vh-4rem)] place-items-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!resume) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-muted-foreground">Résumé not found.</p>
        <Link to="/profile" className="mt-4 inline-block text-primary underline">Back to profile</Link>
      </div>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const insights: any = resume.insights;
  const atsScore = resume.ats_score ?? insights?.ats_score ?? null;
  const analyzed = insights != null && atsScore != null;
  const strengths: string[] = Array.isArray(insights?.strengths) ? insights.strengths : [];
  const weaknesses: string[] = Array.isArray(insights?.weaknesses) ? insights.weaknesses : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sections: any[] = Array.isArray(insights?.sections) ? insights.sections : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const suggestions: any[] = Array.isArray(insights?.suggestions) ? insights.suggestions : [];
  const matched: string[] = Array.isArray(insights?.keyword_coverage?.matched) ? insights.keyword_coverage.matched : [];
  const missing: string[] = Array.isArray(insights?.keyword_coverage?.missing) ? insights.keyword_coverage.missing : [];

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-4xl px-4 py-10">
        <Link to="/profile" className="mb-6 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to profile
        </Link>

        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Résumé analysis</p>
          <h1 className="mt-2 flex items-center gap-3 font-display text-3xl font-extrabold md:text-4xl">
            <FileText className="h-7 w-7 shrink-0 text-primary" />
            <span className="truncate">{resume.file_name}</span>
          </h1>
        </header>

        {/* Hero / score */}
        {analyzed ? (
          <section className="relative mb-10 overflow-hidden rounded-3xl border border-white/10 p-7 md:p-9">
            <div className="absolute inset-0 -z-10 bg-gradient-brand opacity-[0.06]" />
            <div className="flex flex-col gap-7 lg:flex-row lg:items-center">
              <ScoreRing value={atsScore!} />
              <div className="flex-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">ATS readiness</p>
                <p className="mt-1.5 font-display text-3xl font-bold">{readinessLabel(atsScore!)}</p>
                {insights?.summary && <p className="mt-2 max-w-xl text-sm text-muted-foreground">{insights.summary}</p>}
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button onClick={analyze} disabled={analyzing} className="font-semibold glow-coral">
                    {analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                    Re-analyze
                  </Button>
                  <Button variant="outline" onClick={downloadResume} className="border-white/15">
                    <Download className="mr-2 h-4 w-4" /> Download
                  </Button>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="mb-10 rounded-3xl border border-dashed border-white/15 p-9 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-primary" />
            <h2 className="mt-4 font-display text-2xl font-bold">Analyze this résumé</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Get an ATS score (0–100), a section-by-section breakdown, keyword coverage, and line-level rewrite suggestions.
            </p>
            <Button onClick={analyze} disabled={analyzing} className="mt-6 font-semibold glow-coral">
              {analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              Run analysis
            </Button>
          </section>
        )}

        {/* Section scores */}
        {analyzed && sections.length > 0 && (
          <>
            <SectionHeader label="Section breakdown" />
            <div className="mb-10 grid gap-3 sm:grid-cols-2">
              {sections.map((s, i) => (
                <div key={i} className="rounded-xl border border-white/10 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{s.name}</span>
                    {s.score != null && <span className="font-display text-xl font-extrabold tabular-nums">{s.score}</span>}
                  </div>
                  {s.score != null && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-brand" style={{ width: `${s.score}%` }} />
                    </div>
                  )}
                  {s.feedback && <p className="mt-2 text-xs text-muted-foreground">{s.feedback}</p>}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Strengths / weaknesses */}
        {analyzed && (strengths.length > 0 || weaknesses.length > 0) && (
          <>
            <SectionHeader label="Strengths & gaps" />
            <div className="mb-10 grid gap-4 sm:grid-cols-2">
              {strengths.length > 0 && (
                <div className="rounded-xl border border-white/10 p-5">
                  <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                    <TrendingUp className="h-3.5 w-3.5" /> What works
                  </p>
                  <ul className="space-y-2">
                    {strengths.map((s, i) => (
                      <li key={i} className="flex gap-2 text-sm text-muted-foreground"><span className="text-accent">•</span>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {weaknesses.length > 0 && (
                <div className="rounded-xl border border-white/10 p-5">
                  <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                    <AlertTriangle className="h-3.5 w-3.5" /> Areas to improve
                  </p>
                  <ul className="space-y-2">
                    {weaknesses.map((s, i) => (
                      <li key={i} className="flex gap-2 text-sm text-muted-foreground"><span className="text-primary">•</span>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}

        {/* Keyword coverage */}
        {analyzed && (matched.length > 0 || missing.length > 0) && (
          <>
            <SectionHeader label="Keyword coverage" />
            <div className="mb-10 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 p-5">
                <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                  <Check className="h-3.5 w-3.5" /> Matched ({matched.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {matched.length ? matched.map((k, i) => (
                    <span key={i} className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs text-accent">{k}</span>
                  )) : <span className="text-sm text-muted-foreground">—</span>}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 p-5">
                <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
                  <X className="h-3.5 w-3.5" /> Missing ({missing.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {missing.length ? missing.map((k, i) => (
                    <span key={i} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-muted-foreground">{k}</span>
                  )) : <span className="text-sm text-muted-foreground">—</span>}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Rewrite suggestions */}
        {analyzed && suggestions.length > 0 && (
          <>
            <SectionHeader label="Rewrite suggestions" />
            <div className="mb-10 space-y-3">
              {suggestions.map((sug, i) => (
                <div key={i} className="rounded-xl border border-white/10 p-4">
                  {sug.original && <p className="text-sm text-muted-foreground line-through">{sug.original}</p>}
                  {sug.improved && (
                    <div className="mt-2 flex items-start justify-between gap-3">
                      <p className="text-sm text-foreground">{sug.improved}</p>
                      <button onClick={() => copy(sug.improved)} className="shrink-0 text-muted-foreground transition-colors hover:text-primary" title="Copy">
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {sug.reason && <p className="mt-2 text-xs italic text-muted-foreground">{sug.reason}</p>}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Tailor to a job */}
        <SectionHeader label="Tailor to a job" />
        <div className="mb-10 rounded-2xl border border-white/10 p-6">
          <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Target className="h-4 w-4 text-primary" />
            Paste a job description to score your résumé against it and surface the keywords you're missing.
          </p>
          <Textarea
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste the job description here…"
            className="min-h-[140px] bg-white/[0.03] border-white/10 focus-visible:ring-primary"
          />
          <Button onClick={analyze} disabled={analyzing || !jobDescription.trim()} className="mt-3 font-semibold glow-coral">
            {analyzing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Target className="mr-2 h-4 w-4" />}
            Analyze against this job
          </Button>
        </div>

        {/* Cover letter */}
        <SectionHeader label="Cover letter" />
        <div className="rounded-2xl border border-white/10 p-6">
          <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
            <PenLine className="h-4 w-4 text-primary" />
            Generate a tailored cover letter from your résumé{jobDescription.trim() ? ' and the job description above' : ''}.
          </p>
          <Button onClick={generateCover} disabled={generating} className="font-semibold glow-coral">
            {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PenLine className="mr-2 h-4 w-4" />}
            {coverLetter ? 'Regenerate cover letter' : 'Generate cover letter'}
          </Button>

          {coverLetter && (
            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.02] p-5">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Draft</span>
                <button onClick={() => copy(coverLetter)} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary">
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{coverLetter}</p>
            </div>
          )}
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

function ScoreRing({ value, size = 150, stroke = 12 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, value)) / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="atsGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="hsl(var(--accent))" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="hsl(var(--muted))" strokeWidth={stroke} fill="none" opacity={0.4} />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="url(#atsGrad)" strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={offset} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl font-extrabold tabular-nums">{value}</span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">/ 100</span>
      </div>
    </div>
  );
}
