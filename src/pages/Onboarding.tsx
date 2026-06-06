import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import {
  Sparkles, ArrowRight, ArrowLeft, Check, Loader2, X, Plus,
  Briefcase, GraduationCap, TrendingUp, Compass, Rocket, FileText, Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useInvalidate } from '@/hooks/useAppData';

const GOALS = [
  { value: 'Land my first job', icon: Briefcase },
  { value: 'Switch careers', icon: ArrowRight },
  { value: 'Get promoted', icon: TrendingUp },
  { value: 'Choose a field of study', icon: GraduationCap },
  { value: 'Build new skills', icon: Rocket },
];

const STAGES = ['Student', 'Entry-level', 'Mid-level', 'Senior'];

const TOTAL_STEPS = 5;

export default function Onboarding() {
  const { user, refreshOnboarding } = useAuth();
  const navigate = useNavigate();
  const inv = useInvalidate();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [primaryGoal, setPrimaryGoal] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [targetIndustry, setTargetIndustry] = useState('');
  const [seniority, setSeniority] = useState('');
  const [gradYear, setGradYear] = useState('');
  const [region, setRegion] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [resume, setResume] = useState<{ id: string; name: string } | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Preload any existing Career Graph so this screen also works as the editor.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const { data } = await supabase
          .from('career_profile')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle();
        if (data) {
          setPrimaryGoal(data.primary_goal || '');
          setTargetRole(data.target_role || '');
          setTargetIndustry(data.target_industry || '');
          setSeniority(data.seniority || '');
          setGradYear(data.grad_year != null ? String(data.grad_year) : '');
          setRegion(data.region || '');
          const existing = Array.isArray(data.skills)
            ? (data.skills as unknown[])
                .map((s) => (typeof s === 'string' ? s : (s as { name?: string })?.name))
                .filter((s): s is string => !!s)
            : [];
          setSkills(existing);
          setIsEditing(!!data.onboarded);
        }
      } catch (err) {
        console.error('Error loading career profile:', err);
      } finally {
        setLoaded(true);
      }
    })();
  }, [user]);

  const addSkill = () => {
    const v = skillInput.trim();
    if (!v) return;
    if (skills.some((s) => s.toLowerCase() === v.toLowerCase())) {
      setSkillInput('');
      return;
    }
    setSkills((prev) => [...prev, v]);
    setSkillInput('');
  };

  const removeSkill = (s: string) => setSkills((prev) => prev.filter((x) => x !== s));

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (file.type !== 'application/pdf') {
      toast.error('Please upload a PDF résumé.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }
    setUploadingResume(true);
    try {
      const filePath = `${user.id}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('resumes').upload(filePath, file);
      if (upErr) throw upErr;
      const { data, error: insErr } = await supabase
        .from('resumes')
        .insert({ user_id: user.id, file_name: file.name, file_path: filePath, file_type: file.type, file_size: file.size })
        .select('id')
        .single();
      if (insErr) throw insErr;
      setResume({ id: data.id, name: file.name });
      toast.success('Résumé added');
    } catch (err) {
      console.error('Resume upload error:', err);
      toast.error('Failed to upload résumé');
    } finally {
      setUploadingResume(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const canAdvance = () => {
    if (step === 0) return !!primaryGoal;
    if (step === 1) return targetRole.trim().length >= 2 && !!seniority;
    return true; // skills & review are optional
  };

  const next = () => {
    if (step < TOTAL_STEPS - 1) setStep((s) => s + 1);
  };
  const back = () => {
    if (step > 0) setStep((s) => s - 1);
  };

  const finish = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const gy = parseInt(gradYear, 10);
      const { error } = await supabase
        .from('career_profile')
        .upsert(
          {
            user_id: user.id,
            primary_goal: primaryGoal || null,
            target_role: targetRole.trim() || null,
            target_industry: targetIndustry.trim() || null,
            seniority: seniority || null,
            grad_year: Number.isFinite(gy) ? gy : null,
            region: region.trim() || null,
            skills: skills.map((name) => ({ name })),
            onboarded: true,
          },
          { onConflict: 'user_id' },
        );

      if (error) throw error;

      // Seed a starter goal from the primary goal (best-effort, non-blocking).
      if (primaryGoal) {
        try {
          await supabase.from('goals').insert({ user_id: user.id, title: primaryGoal });
        } catch { /* ignore */ }
      }

      // If they added a résumé, analyze it so skills + ATS auto-populate.
      if (resume?.id) {
        try {
          await supabase.functions.invoke('analyze-resume', { body: { resumeId: resume.id } });
        } catch { /* best-effort */ }
      }

      inv.careerProfile();
      inv.resumes();
      await refreshOnboarding();
      toast.success(
        isEditing
          ? 'Profile updated.'
          : "You're all set! Aspirex now tailors advice to your goals.",
      );
      navigate('/home', { replace: true });
    } catch (err) {
      console.error('Onboarding save error:', err);
      toast.error('Could not save your profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="relative">
            <Sparkles className="h-6 w-6 text-primary" />
            <div className="absolute inset-0 blur-lg bg-primary/30" />
          </div>
          <h1 className="font-display font-bold text-xl gradient-text">
            {isEditing ? 'Update your profile' : "Let's personalize Aspirex"}
          </h1>
        </div>

        <div className="mb-6">
          <div className="flex justify-between text-xs text-muted-foreground mb-2">
            <span>Step {step + 1} of {TOTAL_STEPS}</span>
            <span>{Math.round(((step + 1) / TOTAL_STEPS) * 100)}%</span>
          </div>
          <Progress value={((step + 1) / TOTAL_STEPS) * 100} className="h-1.5" />
        </div>

        <Card className="glass-strong border-white/10">
          {/* Step 1 — Goal */}
          {step === 0 && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Compass className="h-5 w-5 text-primary" /> What's your main goal?
                </CardTitle>
                <CardDescription>This shapes the advice Aspirex gives you.</CardDescription>
              </CardHeader>
              <CardContent className="grid sm:grid-cols-2 gap-3">
                {GOALS.map(({ value, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setPrimaryGoal(value)}
                    className={cn(
                      'flex items-center gap-3 p-4 rounded-lg border text-left transition-all hover-lift',
                      primaryGoal === value
                        ? 'border-primary bg-primary/10 glow-coral'
                        : 'border-white/10 bg-muted/30 hover:bg-white/5',
                    )}
                  >
                    <Icon className={cn('h-5 w-5', primaryGoal === value ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="text-sm font-medium">{value}</span>
                  </button>
                ))}
              </CardContent>
            </>
          )}

          {/* Step 2 — Field & stage */}
          {step === 1 && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-primary" /> Where are you headed?
                </CardTitle>
                <CardDescription>Tell us the role and stage you're targeting.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="targetRole">Target role *</Label>
                  <Input
                    id="targetRole"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Software Engineer, Data Analyst, UX Designer"
                    className="bg-background/50 border-white/10"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="targetIndustry">Industry <span className="text-muted-foreground">(optional)</span></Label>
                  <Input
                    id="targetIndustry"
                    value={targetIndustry}
                    onChange={(e) => setTargetIndustry(e.target.value)}
                    placeholder="e.g. Tech, Finance, Healthcare"
                    className="bg-background/50 border-white/10"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Career stage *</Label>
                  <div className="flex flex-wrap gap-2">
                    {STAGES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSeniority(s)}
                        className={cn(
                          'px-3 py-1.5 rounded-full text-sm border transition-all',
                          seniority === s
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-white/10 bg-muted/30 text-muted-foreground hover:bg-white/5',
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="gradYear">Graduation year <span className="text-muted-foreground">(optional)</span></Label>
                    <Input
                      id="gradYear"
                      type="number"
                      inputMode="numeric"
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      placeholder="e.g. 2026"
                      className="bg-background/50 border-white/10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="region">Location <span className="text-muted-foreground">(optional)</span></Label>
                    <Input
                      id="region"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="e.g. Bengaluru, India"
                      className="bg-background/50 border-white/10"
                    />
                  </div>
                </div>
              </CardContent>
            </>
          )}

          {/* Step 3 — Skills */}
          {step === 2 && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Rocket className="h-5 w-5 text-primary" /> What are your top skills?
                </CardTitle>
                <CardDescription>Add a few — Aspirex uses these to spot your gaps. (optional)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSkill();
                      }
                    }}
                    placeholder="Type a skill and press Enter (e.g. Python)"
                    className="bg-background/50 border-white/10"
                  />
                  <Button type="button" variant="outline" onClick={addSkill} className="border-white/20">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                {skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {skills.map((s) => (
                      <Badge key={s} variant="secondary" className="gap-1 pl-3 pr-1.5 py-1.5 bg-accent/15 text-accent border-accent/20">
                        {s}
                        <button type="button" onClick={() => removeSkill(s)} className="rounded-full hover:bg-white/10 p-0.5">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No skills added yet — you can always add them later.</p>
                )}
              </CardContent>
            </>
          )}

          {/* Step 4 — Résumé (optional) */}
          {step === 3 && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" /> Add your résumé
                </CardTitle>
                <CardDescription>Optional — upload a PDF and we'll auto-fill your skills and score it.</CardDescription>
              </CardHeader>
              <CardContent>
                <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" onChange={handleResumeUpload} className="hidden" />
                {resume ? (
                  <div className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4">
                    <FileText className="h-5 w-5 text-primary" />
                    <span className="flex-1 truncate text-sm font-medium">{resume.name}</span>
                    <Check className="h-4 w-4 text-primary" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingResume}
                    className="flex w-full items-center justify-center gap-3 rounded-lg border border-dashed border-white/15 bg-muted/30 py-8 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:opacity-60"
                  >
                    {uploadingResume ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
                    Upload a PDF résumé (max 10MB)
                  </button>
                )}
                {resume && (
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-3 text-xs text-muted-foreground hover:text-foreground">
                    Replace file
                  </button>
                )}
              </CardContent>
            </>
          )}

          {/* Step 5 — Review */}
          {step === 4 && (
            <>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Check className="h-5 w-5 text-accent" /> Looks good?
                </CardTitle>
                <CardDescription>Aspirex will use this to personalize every answer.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <ReviewRow label="Goal" value={primaryGoal} />
                <ReviewRow label="Target role" value={targetRole} />
                <ReviewRow label="Industry" value={targetIndustry} />
                <ReviewRow label="Stage" value={seniority} />
                <ReviewRow label="Graduation" value={gradYear} />
                <ReviewRow label="Location" value={region} />
                <ReviewRow label="Skills" value={skills.join(', ')} />
                <ReviewRow label="Résumé" value={resume ? resume.name : ''} />
              </CardContent>
            </>
          )}

          <div className="flex items-center justify-between p-6 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={back}
              disabled={step === 0 || saving}
              className="text-muted-foreground"
            >
              <ArrowLeft className="h-4 w-4 mr-2" /> Back
            </Button>

            {step < TOTAL_STEPS - 1 ? (
              <Button type="button" onClick={next} disabled={!canAdvance()} className="glow-coral">
                Continue <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            ) : (
              <Button type="button" onClick={finish} disabled={saving} className="glow-coral">
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                Finish
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-white/5 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value && value.trim() ? value : '—'}</span>
    </div>
  );
}
