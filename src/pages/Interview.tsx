import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Loader2, Sparkles, ArrowRight, ClipboardCheck, RotateCcw,
  Lightbulb, TrendingUp, AlertTriangle, LayoutDashboard, Volume2, VolumeX, Mic, MicOff, ChevronRight,
} from 'lucide-react';
import { readinessLabel } from '@/lib/readiness';
import { speak, stopSpeaking, getRecognitionCtor, speechInputSupported } from '@/lib/speech';
import { useCareerProfile, useInvalidate, useInterviewSessions } from '@/hooks/useAppData';

interface Feedback {
  score: number | null;
  star?: { situation?: number; task?: number; action?: number; result?: number };
  strengths?: string[];
  improvements?: string[];
  model_answer?: string;
}

interface Question {
  question: string;
  type: string;
}

type Phase = 'setup' | 'active' | 'scoring' | 'report';

export default function Interview() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: careerProfile } = useCareerProfile();
  const { data: pastSessions } = useInterviewSessions();
  const inv = useInvalidate();
  const [loadingPast, setLoadingPast] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>('setup');
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [focus, setFocus] = useState('Balanced');
  const [questionCount, setQuestionCount] = useState(5);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [results, setResults] = useState<Feedback[]>([]);
  const [report, setReport] = useState<{ overall: number; summary: string } | null>(null);

  const [starting, setStarting] = useState(false);
  const [scoring, setScoring] = useState(false);

  // Voice (progressive enhancement)
  const [voiceOn, setVoiceOn] = useState(false);
  const [listening, setListening] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (careerProfile?.target_role) setRole((r) => r || careerProfile.target_role!);
  }, [careerProfile]);

  useEffect(() => () => { stopSpeaking(); try { recognitionRef.current?.stop(); } catch { /* no-op */ } }, []);

  const currentAnswer = answers[index] ?? '';
  const setCurrentAnswer = (val: string) =>
    setAnswers((prev) => { const copy = [...prev]; copy[index] = val; return copy; });

  const toggleVoice = () => {
    setVoiceOn((v) => {
      const next = !v;
      if (next && questions[index]?.question) speak(questions[index].question);
      else stopSpeaking();
      return next;
    });
  };

  const startListening = () => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    stopSpeaking();
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    const base = currentAnswer;
    let finalText = '';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const seg = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += seg + ' ';
        else interim += seg;
      }
      setCurrentAnswer(`${base ? base + ' ' : ''}${finalText}${interim}`.trimStart());
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    try { rec.start(); setListening(true); } catch { setListening(false); }
  };
  const stopListening = () => { try { recognitionRef.current?.stop(); } catch { /* no-op */ } setListening(false); };
  const toggleListening = () => (listening ? stopListening() : startListening());

  const invokeMI = async (payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('mock-interview', { body: payload });
    if (error) {
      let msg = 'Something went wrong. Please try again.';
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ctx = (error as any).context;
        if (ctx && typeof ctx.json === 'function') {
          const b = await ctx.json();
          if (b?.error) msg = b.error;
        }
      } catch { /* ignore */ }
      throw new Error(msg);
    }
    return data;
  };

  const start = async () => {
    const r = role.trim();
    if (r.length < 2) { toast.error('Enter a role to interview for.'); return; }
    if (!user) return;
    setStarting(true);
    try {
      const { data: sess, error } = await supabase
        .from('interview_sessions')
        .insert({ user_id: user.id, role: r, question_count: questionCount })
        .select()
        .single();
      if (error) throw error;

      const data = await invokeMI({
        action: 'questions',
        role: r,
        company,
        jobDescription,
        focus: focus === 'Balanced' ? '' : focus,
        count: questionCount,
      });
      const qs: Question[] = Array.isArray(data?.questions) ? data.questions : [];
      if (!qs.length) { toast.error('Could not generate questions. Try again.'); return; }

      setSessionId(sess.id);
      setQuestions(qs);
      setAnswers(Array(qs.length).fill(''));
      setIndex(0);
      setResults([]);
      setPhase('active');
      if (voiceOn) speak(qs[0].question);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to start the interview.');
    } finally {
      setStarting(false);
    }
  };

  const next = () => {
    if (currentAnswer.trim().length < 10) { toast.error('Write a bit more so we can give useful feedback.'); return; }
    stopListening();
    stopSpeaking();
    if (index < questions.length - 1) {
      const ni = index + 1;
      setIndex(ni);
      if (voiceOn) speak(questions[ni].question);
    } else {
      finishInterview();
    }
  };

  const finishInterview = async () => {
    if (!user || !sessionId) return;
    stopListening();
    stopSpeaking();
    setPhase('scoring');
    try {
      const data = await invokeMI({
        action: 'scoreAll',
        role,
        jobDescription,
        qa: questions.map((q, i) => ({ question: q.question, answer: answers[i] || '' })),
      });
      const res: Feedback[] = Array.isArray(data?.results) ? data.results : [];
      const overall: number = typeof data?.overall === 'number' ? data.overall : 0;
      const summary: string = data?.summary || 'Nice work completing the interview — keep practicing.';

      // Persist all turns + the completed session.
      await supabase.from('interview_turns').insert(
        questions.map((q, i) => ({
          session_id: sessionId,
          user_id: user.id,
          idx: i,
          question: q.question,
          answer: answers[i] || '',
          score: res[i]?.score ?? null,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          feedback: (res[i] ?? null) as any,
        })),
      );
      await supabase.from('interview_sessions').update({
        status: 'completed', overall_score: overall, summary, completed_at: new Date().toISOString(),
      }).eq('id', sessionId);

      inv.bestInterview();
      inv.interviewSessions();
      setResults(res);
      setReport({ overall, summary });
      setPhase('report');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to score the interview.');
      setPhase('active'); // let them retry Finish
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const viewSession = async (s: any) => {
    setLoadingPast(s.id);
    try {
      const { data: turns } = await supabase
        .from('interview_turns').select('*').eq('session_id', s.id).order('idx', { ascending: true });
      const t = turns ?? [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setQuestions(t.map((x: any) => ({ question: x.question, type: 'behavioral' })));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setResults(t.map((x: any) => (x.feedback ?? {}) as Feedback));
      setRole(s.role);
      setReport({ overall: s.overall_score ?? 0, summary: s.summary ?? '' });
      setPhase('report');
    } catch {
      toast.error('Could not load that interview.');
    } finally {
      setLoadingPast(null);
    }
  };

  const reset = () => {
    stopSpeaking();
    stopListening();
    setPhase('setup');
    setSessionId(null);
    setQuestions([]);
    setAnswers([]);
    setResults([]);
    setIndex(0);
    setReport(null);
  };

  const isLast = index >= questions.length - 1;

  // ---------------------------------------------------------------- render
  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <div className="flex items-center gap-2 mb-6">
        <div className="relative">
          <ClipboardCheck className="h-6 w-6 text-primary" />
          <div className="absolute inset-0 blur-lg bg-primary/30" />
        </div>
        <h1 className="text-2xl font-display font-bold gradient-text">Mock Interview</h1>
      </div>

      {phase === 'setup' && (
        <div className="space-y-6">
        <Card className="glass-strong border-white/10">
          <CardHeader>
            <CardTitle>Set up your mock interview</CardTitle>
            <CardDescription>
              Paste a job description and the questions come straight from it. We generate them all up front, so there's no waiting between questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="role">Role *</Label>
                <Input id="role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Frontend Engineer" className="bg-background/50 border-white/10" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company">Company <span className="text-muted-foreground">(optional)</span></Label>
                <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Stripe" className="bg-background/50 border-white/10" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="jd">Job description <span className="text-muted-foreground">(recommended — questions are drawn from this)</span></Label>
              <Textarea id="jd" value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Paste the job description here…" className="min-h-[160px] bg-background/50 border-white/10" />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Focus</Label>
                <div className="flex flex-wrap gap-2">
                  {['Balanced', 'Behavioral', 'Technical'].map((f) => (
                    <button key={f} type="button" onClick={() => setFocus(f)}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-all ${focus === f ? 'border-primary bg-primary/10 text-primary' : 'border-white/10 bg-muted/30 text-muted-foreground hover:bg-white/5'}`}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Questions</Label>
                <div className="flex flex-wrap gap-2">
                  {[3, 5, 8].map((n) => (
                    <button key={n} type="button" onClick={() => setQuestionCount(n)}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-all ${questionCount === n ? 'border-primary bg-primary/10 text-primary' : 'border-white/10 bg-muted/30 text-muted-foreground hover:bg-white/5'}`}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Button onClick={start} disabled={starting} className="glow-coral">
              {starting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Sparkles className="h-4 w-4 mr-2" />}
              {starting ? 'Preparing questions…' : 'Start interview'}
            </Button>
          </CardContent>
        </Card>

        {pastSessions && pastSessions.length > 0 && (
          <div>
            <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Past interviews
            </h2>
            <div className="space-y-2">
              {pastSessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => viewSession(s)}
                  disabled={loadingPast === s.id}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 p-3 text-left transition-colors hover:bg-white/[0.03] disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{s.role}</p>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      {new Date(s.completed_at || s.created_at).toLocaleDateString()} · {s.question_count} questions
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {s.overall_score != null && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[11px] text-accent">
                        {s.overall_score}/100
                      </span>
                    )}
                    {loadingPast === s.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        </div>
      )}

      {phase === 'active' && questions[index] && (
        <div className="space-y-5">
          <div>
            <div className="flex justify-between text-xs text-muted-foreground mb-2">
              <span>Question {index + 1} of {questions.length}</span>
              <span className="truncate max-w-[200px]">{role}</span>
            </div>
            <Progress value={(index / questions.length) * 100} className="h-1.5" />
          </div>

          <Card className="glass-strong border-white/10">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between gap-3">
                <p className="text-lg font-medium">{questions[index].question}</p>
                <Button variant="ghost" size="icon" onClick={toggleVoice}
                  title={voiceOn ? 'Mute question audio' : 'Read question aloud'}
                  className="shrink-0 text-muted-foreground hover:text-foreground">
                  {voiceOn ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4" />}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-3">
            <Textarea
              value={currentAnswer}
              onChange={(e) => setCurrentAnswer(e.target.value)}
              placeholder="Type or speak your answer. Use the STAR method for behavioral questions (Situation, Task, Action, Result)."
              className="min-h-[180px] bg-muted/50 border-white/10"
            />
            <div className="flex items-center gap-3 flex-wrap">
              <Button onClick={next} className="glow-coral">
                {isLast ? <Sparkles className="h-4 w-4 mr-2" /> : <ArrowRight className="h-4 w-4 mr-2" />}
                {isLast ? 'Finish & get results' : 'Next question'}
              </Button>
              {speechInputSupported && (
                <Button type="button" variant="outline" onClick={toggleListening}
                  className={`border-white/20 ${listening ? 'border-primary text-primary' : ''}`}>
                  {listening ? <MicOff className="h-4 w-4 mr-2" /> : <Mic className="h-4 w-4 mr-2" />}
                  {listening ? 'Stop' : 'Speak'}
                </Button>
              )}
              {listening && <span className="text-xs text-primary animate-pulse">Listening…</span>}
            </div>
          </div>
        </div>
      )}

      {phase === 'scoring' && (
        <Card className="glass-strong border-white/10">
          <CardContent className="py-16 flex flex-col items-center text-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="mt-4 font-display text-lg font-semibold">Analyzing your answers…</p>
            <p className="mt-1 text-sm text-muted-foreground">Scoring all {questions.length} responses and writing your report.</p>
          </CardContent>
        </Card>
      )}

      {phase === 'report' && report && (
        <div className="space-y-5">
          <Card className="glass-strong border-white/10">
            <CardContent className="pt-6 flex items-center gap-6">
              <div className="text-center shrink-0">
                <div className="text-5xl font-display font-bold gradient-text">{report.overall}</div>
                <div className="text-xs text-muted-foreground">/ 100</div>
              </div>
              <div>
                <p className="text-lg font-display font-semibold">{readinessLabel(report.overall)}</p>
                <p className="text-sm text-muted-foreground mt-1">{report.summary}</p>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-3">
            {questions.map((q, i) => (
              <Card key={i} className="glass border-white/10">
                <CardContent className="pt-5 space-y-3">
                  <div className="flex justify-between gap-3">
                    <p className="font-medium text-sm">Q{i + 1}. {q.question}</p>
                    {results[i]?.score != null && (
                      <Badge variant="secondary" className="bg-accent/15 text-accent border-accent/20 shrink-0">
                        {results[i].score}/100
                      </Badge>
                    )}
                  </div>
                  {results[i] && <FeedbackCard feedback={results[i]} />}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex gap-3">
            <Button onClick={reset} className="glow-coral">
              <RotateCcw className="h-4 w-4 mr-2" /> Practice again
            </Button>
            <Button variant="outline" onClick={() => navigate('/home')} className="border-white/20">
              <LayoutDashboard className="h-4 w-4 mr-2" /> Back to dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FeedbackCard({ feedback }: { feedback: Feedback }) {
  const star = feedback.star || {};
  const strengths = Array.isArray(feedback.strengths) ? feedback.strengths : [];
  const improvements = Array.isArray(feedback.improvements) ? feedback.improvements : [];
  const starRows: { label: string; value?: number }[] = [
    { label: 'Situation', value: star.situation },
    { label: 'Task', value: star.task },
    { label: 'Action', value: star.action },
    { label: 'Result', value: star.result },
  ];

  return (
    <div className="space-y-4 rounded-lg border border-white/5 bg-background/30 p-4">
      {starRows.some((r) => typeof r.value === 'number') && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
          {starRows.map((r) => (
            <div key={r.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{r.label}</span>
                <span>{typeof r.value === 'number' ? r.value : '—'}</span>
              </div>
              <Progress value={typeof r.value === 'number' ? r.value : 0} className="h-1" />
            </div>
          ))}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {strengths.length > 0 && (
          <div>
            <p className="text-sm font-medium flex items-center gap-1.5 mb-2"><TrendingUp className="h-4 w-4 text-accent" /> What worked</p>
            <ul className="space-y-1.5">
              {strengths.map((s, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><span className="text-accent">•</span>{s}</li>)}
            </ul>
          </div>
        )}
        {improvements.length > 0 && (
          <div>
            <p className="text-sm font-medium flex items-center gap-1.5 mb-2"><AlertTriangle className="h-4 w-4 text-primary" /> To improve</p>
            <ul className="space-y-1.5">
              {improvements.map((s, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><span className="text-primary">•</span>{s}</li>)}
            </ul>
          </div>
        )}
      </div>

      {feedback.model_answer && (
        <div className="text-xs">
          <p className="text-muted-foreground mb-1 flex items-center gap-1.5"><Lightbulb className="h-3.5 w-3.5 text-yellow-400" /> Model answer</p>
          <p className="text-foreground/90">{feedback.model_answer}</p>
        </div>
      )}
    </div>
  );
}
