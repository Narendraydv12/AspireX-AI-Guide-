import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import { Loader2, Route, Sparkles, Check, ExternalLink, Clock, RotateCcw } from 'lucide-react';
import { useRoadmap, useInvalidate } from '@/hooks/useAppData';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fnError(error: any, fallback: string) {
  try {
    const ctx = error?.context;
    if (ctx && typeof ctx.json === 'function') {
      const b = await ctx.json();
      if (b?.error) return b.error as string;
    }
  } catch { /* ignore */ }
  return fallback;
}

export default function Roadmap() {
  const { data, isLoading: loading } = useRoadmap();
  const inv = useInvalidate();
  const [generating, setGenerating] = useState(false);

  const roadmap = data?.roadmap ?? null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const milestones: any[] = data?.milestones ?? [];
  const done = milestones.filter((m) => m.status === 'done').length;
  const pct = milestones.length ? Math.round((done / milestones.length) * 100) : 0;

  const generate = async () => {
    setGenerating(true);
    try {
      const { error } = await supabase.functions.invoke('generate-roadmap', { body: {} });
      if (error) { toast.error(await fnError(error, 'Could not generate a roadmap.')); return; }
      toast.success('Roadmap generated!');
      inv.roadmap();
    } catch {
      toast.error('Could not generate a roadmap.');
    } finally {
      setGenerating(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toggle = async (m: any) => {
    const next = m.status === 'done' ? 'todo' : 'done';
    try {
      await supabase.from('roadmap_milestones').update({ status: next }).eq('id', m.id);
      inv.roadmap();
    } catch {
      toast.error('Failed to update milestone');
    }
  };

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-3xl px-4 py-10">
        <header className="mb-8">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Roadmap</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Your learning roadmap</h1>
          <p className="mt-1 text-muted-foreground">A sequenced plan to close your gaps and get job-ready.</p>
        </header>

        {!roadmap ? (
          <div className="rounded-3xl border border-dashed border-white/15 p-10 text-center">
            <Route className="mx-auto h-10 w-10 text-primary" />
            <h2 className="mt-4 font-display text-2xl font-bold">Generate your roadmap</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              We'll build a milestone-by-milestone plan from your target role, your skills, and the gaps found in your résumé analysis.
            </p>
            <Button onClick={generate} disabled={generating} className="mt-6 font-semibold glow-coral">
              {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              {generating ? 'Building your plan…' : 'Generate my roadmap'}
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-8 rounded-2xl border border-white/10 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Plan</p>
                  <h2 className="mt-1 font-display text-xl font-bold">{roadmap.title}</h2>
                </div>
                <Button variant="outline" size="sm" onClick={generate} disabled={generating} className="border-white/15">
                  {generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                  Regenerate
                </Button>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <Progress value={pct} className="h-2 flex-1" />
                <span className="font-display text-sm font-bold tabular-nums">{done}/{milestones.length}</span>
              </div>
            </div>

            <div className="space-y-3">
              {milestones.map((m, i) => (
                <div key={m.id} className="flex gap-4 rounded-xl border border-white/10 p-4">
                  <button
                    onClick={() => toggle(m)}
                    className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors ${m.status === 'done' ? 'border-primary bg-primary text-primary-foreground' : 'border-white/20 hover:border-primary/50'}`}
                  >
                    {m.status === 'done' && <Check className="h-4 w-4" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={`font-medium ${m.status === 'done' ? 'text-muted-foreground line-through' : ''}`}>
                        <span className="mr-2 font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
                        {m.title}
                      </p>
                      {m.estimated_hours != null && (
                        <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" /> {m.estimated_hours}h
                        </span>
                      )}
                    </div>
                    {m.description && <p className="mt-1 text-sm text-muted-foreground">{m.description}</p>}
                    {m.resource_url && (
                      <a href={m.resource_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline">
                        Open resource <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
