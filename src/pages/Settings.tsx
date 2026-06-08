import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toast } from 'sonner';
import {
  User, Mail, Save, Loader2, Plus, X, Target, Rocket, Flag, Check, Trash2,
} from 'lucide-react';
import { z } from 'zod';
import { useInvalidate } from '@/hooks/useAppData';

interface Goal {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long'),
  bio: z.string().max(500, 'Bio must be less than 500 characters').optional(),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSkillNames(raw: any): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => (typeof s === 'string' ? s : s?.name)).filter(Boolean);
}

export default function Settings() {
  const { user } = useAuth();
  const inv = useInvalidate();
  const [loading, setLoading] = useState(true);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [targetRole, setTargetRole] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [savingCareer, setSavingCareer] = useState(false);

  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalInput, setGoalInput] = useState('');
  const [addingGoal, setAddingGoal] = useState(false);

  useEffect(() => {
    if (user) loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const loadAll = async () => {
    try {
      const [{ data: prof }, { data: cp }, { data: gs }] = await Promise.all([
        supabase.from('profiles').select('full_name, bio, avatar_url').eq('user_id', user!.id).single(),
        supabase.from('career_profile').select('target_role, skills').eq('user_id', user!.id).maybeSingle(),
        supabase.from('goals').select('id, title, status, created_at').eq('user_id', user!.id).order('created_at', { ascending: false }),
      ]);
      if (prof) { setFullName(prof.full_name || ''); setBio(prof.bio || ''); setAvatarUrl(prof.avatar_url ?? null); }
      if (cp) { setTargetRole(cp.target_role || ''); setSkills(toSkillNames(cp.skills)); }
      setGoals((gs as Goal[]) || []);
    } catch (err) {
      console.error('Error loading settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const saveProfile = async () => {
    try {
      profileSchema.parse({ fullName, bio });
    } catch (err) {
      if (err instanceof z.ZodError) { toast.error(err.errors[0].message); return; }
    }
    setSavingProfile(true);
    try {
      const { error } = await supabase.from('profiles').update({ full_name: fullName, bio: bio || null }).eq('user_id', user!.id);
      if (error) throw error;
      inv.profile();
      toast.success('Profile saved');
    } catch { toast.error('Failed to save profile'); } finally { setSavingProfile(false); }
  };

  const addSkill = () => {
    const v = skillInput.trim();
    if (!v) return;
    if (skills.some((s) => s.toLowerCase() === v.toLowerCase())) { setSkillInput(''); return; }
    setSkills((prev) => [...prev, v]);
    setSkillInput('');
  };
  const removeSkill = (s: string) => setSkills((prev) => prev.filter((x) => x !== s));

  const saveCareer = async () => {
    if (!user) return;
    setSavingCareer(true);
    try {
      const { error } = await supabase.from('career_profile').upsert(
        { user_id: user.id, target_role: targetRole.trim() || null, skills: skills.map((name) => ({ name })) },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
      inv.careerProfile();
      toast.success('Skills & role saved');
    } catch { toast.error('Failed to save'); } finally { setSavingCareer(false); }
  };

  const addGoal = async () => {
    const title = goalInput.trim();
    if (!title || !user) return;
    setAddingGoal(true);
    try {
      const { data, error } = await supabase.from('goals').insert({ user_id: user.id, title }).select('id, title, status, created_at').single();
      if (error) throw error;
      setGoals((prev) => [data as Goal, ...prev]);
      setGoalInput('');
    } catch { toast.error('Failed to add goal'); } finally { setAddingGoal(false); }
  };

  const toggleGoal = async (goal: Goal) => {
    const next = goal.status === 'achieved' ? 'active' : 'achieved';
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, status: next } : g)));
    try {
      await supabase.from('goals').update({ status: next }).eq('id', goal.id);
    } catch { toast.error('Failed to update goal'); loadAll(); }
  };

  const deleteGoal = async (goal: Goal) => {
    setGoals((prev) => prev.filter((g) => g.id !== goal.id));
    try {
      await supabase.from('goals').delete().eq('id', goal.id);
    } catch { toast.error('Failed to delete goal'); loadAll(); }
  };

  const initials = fullName ? fullName.substring(0, 2).toUpperCase() : (user?.email?.substring(0, 2).toUpperCase() ?? 'U');

  if (loading) {
    return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
      </div>

      <div className="container mx-auto max-w-3xl px-4 py-10">
        <header className="mb-10">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary">Settings</p>
          <h1 className="mt-2 font-display text-4xl font-extrabold md:text-5xl">Manage everything</h1>
          <p className="mt-1 text-muted-foreground">Your profile, skills, target role, and goals — all in one place.</p>
        </header>

        {/* Personal info */}
        <SectionHeader label="Profile" />
        <div className="mb-12 space-y-6 rounded-2xl border border-white/10 p-6 md:p-7">
          <div className="flex items-center gap-5">
            <Avatar className="h-16 w-16 border border-white/15">
              <AvatarImage src={avatarUrl || ''} />
              <AvatarFallback className="bg-gradient-brand font-display text-xl font-bold text-primary-foreground">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold">{fullName || 'No name set'}</p>
              <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <Field id="fullName" label="Full name" icon={User}>
            <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" className="h-11 pl-10 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
          </Field>
          <Field id="email" label="Email" icon={Mail}>
            <Input id="email" value={user?.email || ''} disabled className="h-11 pl-10 bg-white/[0.02] border-white/10 opacity-60" />
          </Field>
          <div className="space-y-2">
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell us about yourself…" className="min-h-[100px] bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
          </div>
          <Button onClick={saveProfile} disabled={savingProfile} className="font-semibold glow-coral">
            {savingProfile ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save profile
          </Button>
        </div>

        {/* Skills & role */}
        <SectionHeader label="Skills & target role" />
        <div className="mb-12 space-y-5 rounded-2xl border border-white/10 p-6 md:p-7">
          <Field id="targetRole" label="Target role" icon={Target}>
            <Input id="targetRole" value={targetRole} onChange={(e) => setTargetRole(e.target.value)} placeholder="e.g. Software Engineer" className="h-11 pl-10 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
          </Field>
          <div className="space-y-2">
            <Label className="flex items-center gap-2"><Rocket className="h-4 w-4 text-accent" /> Skills</Label>
            <div className="flex gap-2">
              <Input value={skillInput} onChange={(e) => setSkillInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); } }} placeholder="Type a skill and press Enter" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
              <Button type="button" variant="outline" onClick={addSkill} className="h-11 border-white/15"><Plus className="h-4 w-4" /></Button>
            </div>
            {skills.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {skills.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent/10 py-1 pl-3 pr-1.5 text-sm text-accent">
                    {s}
                    <button type="button" onClick={() => removeSkill(s)} className="rounded-full p-0.5 hover:bg-white/10"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            ) : <p className="pt-1 text-sm text-muted-foreground">No skills yet — add a few, or analyze a résumé to auto-fill them.</p>}
          </div>
          <Button onClick={saveCareer} disabled={savingCareer} className="font-semibold glow-coral">
            {savingCareer ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save skills & role
          </Button>
        </div>

        {/* Goals */}
        <SectionHeader label="Goals" />
        <div className="rounded-2xl border border-white/10 p-6 md:p-7">
          <div className="flex gap-2">
            <Input value={goalInput} onChange={(e) => setGoalInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGoal(); } }} placeholder="Add a goal — e.g. Land a SWE internship by August" className="h-11 bg-white/[0.03] border-white/10 focus-visible:ring-primary" />
            <Button onClick={addGoal} disabled={addingGoal || !goalInput.trim()} className="h-11 font-semibold glow-coral">
              {addingGoal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </Button>
          </div>
          {goals.length > 0 ? (
            <div className="mt-5 space-y-2">
              {goals.map((g) => (
                <div key={g.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-3.5">
                  <button onClick={() => toggleGoal(g)} className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border transition-colors ${g.status === 'achieved' ? 'border-primary bg-primary text-primary-foreground' : 'border-white/20 hover:border-primary/50'}`}>
                    {g.status === 'achieved' && <Check className="h-4 w-4" />}
                  </button>
                  <span className={`flex-1 text-sm ${g.status === 'achieved' ? 'text-muted-foreground line-through' : ''}`}>{g.title}</span>
                  <button onClick={() => deleteGoal(g)} className="text-muted-foreground transition-colors hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-5 flex flex-col items-center rounded-xl border border-dashed border-white/10 py-10 text-center">
              <Flag className="h-8 w-8 text-muted-foreground/40" />
              <p className="mt-2 text-sm text-muted-foreground">No goals yet — add your first one above.</p>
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

function Field({ id, label, icon: Icon, children }: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        {children}
      </div>
    </div>
  );
}
