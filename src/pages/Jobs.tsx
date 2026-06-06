import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { Loader2, Plus, Sparkles, Trash2, ExternalLink, Briefcase, ChevronDown, ChevronUp } from 'lucide-react';
import { useApplications, useInvalidate } from '@/hooks/useAppData';

const STATUSES = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
];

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

export default function Jobs() {
  const { user } = useAuth();
  const inv = useInvalidate();
  const { data, isLoading: loading } = useApplications();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const apps: any[] = (data as any[]) ?? [];

  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [adding, setAdding] = useState(false);
  const [scoringId, setScoringId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const addJob = async () => {
    if (!title.trim() || !user) { toast.error('Add a job title.'); return; }
    setAdding(true);
    try {
      const { error } = await supabase.from('applications').insert({
        user_id: user.id,
        title: title.trim(),
        company: company.trim() || null,
        location: location.trim() || null,
        url: url.trim() || null,
        description: description.trim() || null,
        status: 'saved',
      });
      if (error) throw error;
      setTitle(''); setCompany(''); setLocation(''); setUrl(''); setDescription('');
      inv.applications();
      toast.success('Job added');
    } catch {
      toast.error('Failed to add job');
    } finally {
      setAdding(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const changeStatus = async (app: any, status: string) => {
    try {
      await supabase.from('applications').update({ status }).eq('id', app.id);
      inv.applications();
    } catch { toast.error('Failed to update status'); }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scoreMatch = async (app: any) => {
    setScoringId(app.id);
    try {
      const { error } = await supabase.functions.invoke('match-job', { body: { applicationId: app.id } });
      if (error) { toast.error(await fnError(error, 'Could not score this job.')); return; }
      inv.applications();
      setExpandedId(app.id);
      toast.success('Match scored');
    } catch {
      toast.error('Could not score this job.');
    } finally {
      setScoringId(null);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const deleteApp = async (app: any) => {
    try {
      await supabase.from('applications').delete().eq('id', app.id);
      inv.applications();
    } catch { toast.error('Failed to delete'); }
  };

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-6xl px-4 py-10">
        <header className="mb-8">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Jobs</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Application tracker</h1>
          <p className="mt-1 text-muted-foreground">Save roles, score how well they fit you, and track each application's stage.</p>
        </header>

        {/* Add job */}
        <div className="mb-10 rounded-2xl border border-white/10 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="title">Job title *</Label>
              <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Frontend Engineer" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Stripe" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Remote · Bengaluru" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="url">Link</Label>
              <Input id="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <Label htmlFor="desc">Job description <span className="text-muted-foreground">(paste to enable match scoring)</span></Label>
            <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Paste the JD here…" className="min-h-[110px] bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
          </div>
          <Button onClick={addJob} disabled={adding} className="mt-4 font-semibold glow-coral">
            {adding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Add job
          </Button>
        </div>

        {/* Board */}
        {loading ? (
          <div className="grid min-h-[20vh] place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
        ) : apps.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 py-14 text-center">
            <Briefcase className="mx-auto h-10 w-10 text-muted-foreground/40" />
            <p className="mt-3 font-medium">No jobs yet</p>
            <p className="text-sm text-muted-foreground">Add a role above, paste its description, and score how well it fits you.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {STATUSES.map((col) => {
              const colApps = apps.filter((a) => a.status === col.value);
              return (
                <div key={col.value} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{col.label}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">{colApps.length}</span>
                  </div>
                  {colApps.map((app) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const notes: any = app.match_notes;
                    const expanded = expandedId === app.id;
                    return (
                      <div key={app.id} className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-sm">{app.title}</p>
                            {(app.company || app.location) && (
                              <p className="truncate text-xs text-muted-foreground">
                                {[app.company, app.location].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>
                          {app.match_score != null && (
                            <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary">{app.match_score}%</span>
                          )}
                        </div>

                        <Select value={app.status} onValueChange={(v) => changeStatus(app, v)}>
                          <SelectTrigger className="h-8 bg-background/50 border-white/10 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                          </SelectContent>
                        </Select>

                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => scoreMatch(app)} disabled={scoringId === app.id} className="h-7 flex-1 justify-start px-2 text-xs text-primary hover:bg-primary/10">
                            {scoringId === app.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1.5 h-3.5 w-3.5" />}
                            {app.match_score != null ? 'Re-score' : 'Score fit'}
                          </Button>
                          {notes && (
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground" onClick={() => setExpandedId(expanded ? null : app.id)}>
                              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </Button>
                          )}
                          {app.url && (
                            <a href={app.url} target="_blank" rel="noreferrer" className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:text-foreground">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => deleteApp(app)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        {expanded && notes && (
                          <div className="space-y-2 border-t border-white/10 pt-2 text-xs">
                            {notes.rationale && <p className="text-muted-foreground">{notes.rationale}</p>}
                            {Array.isArray(notes.matched) && notes.matched.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {notes.matched.map((k: string, i: number) => <span key={i} className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] text-accent">{k}</span>)}
                              </div>
                            )}
                            {Array.isArray(notes.missing) && notes.missing.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {notes.missing.map((k: string, i: number) => <span key={i} className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-muted-foreground">{k}</span>)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
