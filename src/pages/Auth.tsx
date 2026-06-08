import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { ArrowRight, Mail, Lock, User, Sparkles, MessagesSquare, FileSearch, Mic } from 'lucide-react';
import { z } from 'zod';

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const signupSchema = loginSchema.extend({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long'),
});

const PANEL_POINTS = [
  { icon: MessagesSquare, text: 'A coach that actually knows your résumé & goals' },
  { icon: FileSearch, text: 'Instant ATS résumé scoring with rewrites' },
  { icon: Mic, text: 'Voice mock interviews with scored feedback' },
];

export default function Auth() {
  const [searchParams] = useSearchParams();
  const [isSignUp, setIsSignUp] = useState(searchParams.get('mode') === 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { user, signIn, signUp } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/home');
    }
  }, [user, navigate]);

  const validateForm = () => {
    try {
      if (isSignUp) {
        signupSchema.parse({ email, password, fullName });
      } else {
        loginSchema.parse({ email, password });
      }
      setErrors({});
      return true;
    } catch (err) {
      if (err instanceof z.ZodError) {
        const newErrors: Record<string, string> = {};
        err.errors.forEach((error) => {
          if (error.path[0]) {
            newErrors[error.path[0] as string] = error.message;
          }
        });
        setErrors(newErrors);
      }
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setLoading(true);

    try {
      if (isSignUp) {
        const { error } = await signUp(email, password, fullName);
        if (error) {
          if (error.message.includes('already registered')) {
            toast.error('This email is already registered. Please sign in instead.');
          } else {
            toast.error(error.message);
          }
        } else {
          toast.success('Account created successfully! Welcome to AspireX.');
          navigate('/home');
        }
      } else {
        const { error } = await signIn(email, password);
        if (error) {
          if (error.message.includes('Invalid login credentials')) {
            toast.error('Invalid email or password. Please try again.');
          } else {
            toast.error(error.message);
          }
        } else {
          toast.success('Welcome back!');
          navigate('/home');
        }
      }
    } catch (err) {
      toast.error('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* ---------- Brand panel (desktop) ---------- */}
      <div className="relative hidden overflow-hidden lg:flex flex-col justify-between p-12">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-gradient-brand opacity-[0.10]" />
          <div className="absolute inset-0 bg-grid bg-grid-fade opacity-60" />
          <div className="absolute -bottom-32 -left-20 h-[30rem] w-[30rem] rounded-full bg-primary/20 blur-[120px] animate-float" />
          <div className="absolute -top-24 right-0 h-[26rem] w-[26rem] rounded-full bg-accent/20 blur-[120px] animate-float" style={{ animationDelay: '1.4s' }} />
          <div className="absolute inset-0 bg-noise opacity-[0.05] mix-blend-overlay" />
        </div>

        <Link to="/" className="inline-flex items-center gap-2 w-fit">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-bold">AspireX</span>
        </Link>

        <div className="max-w-md">
          <h2 className="font-display text-4xl font-extrabold leading-tight text-balance">
            Your AI copilot from <span className="gradient-text">“what now?”</span> to the offer.
          </h2>
          <ul className="mt-8 space-y-4">
            {PANEL_POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.06] border border-white/10">
                  <p.icon className="h-5 w-5 text-primary" />
                </span>
                <span className="text-muted-foreground">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} AspireX</p>
      </div>

      {/* ---------- Form panel ---------- */}
      <div className="relative flex items-center justify-center p-6 sm:p-10">
        <div className="pointer-events-none absolute inset-0 -z-10 lg:hidden">
          <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/20 blur-[110px]" />
        </div>

        <div className="w-full max-w-sm animate-fade-in">
          {/* mobile logo */}
          <Link to="/" className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold">AspireX</span>
          </Link>

          <h1 className="font-display text-3xl font-bold">
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {isSignUp ? 'Start building your Offer-Readiness Score today.' : 'Sign in to pick up where you left off.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            {isSignUp && (
              <Field id="fullName" label="Full name" error={errors.fullName} icon={User}>
                <Input
                  id="fullName"
                  type="text"
                  placeholder="Jane Doe"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-11 pl-10 bg-white/[0.03] border-white/10 focus-visible:ring-primary"
                  disabled={loading}
                />
              </Field>
            )}

            <Field id="email" label="Email" error={errors.email} icon={Mail}>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 pl-10 bg-white/[0.03] border-white/10 focus-visible:ring-primary"
                disabled={loading}
              />
            </Field>

            <Field id="password" label="Password" error={errors.password} icon={Lock}>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 pl-10 bg-white/[0.03] border-white/10 focus-visible:ring-primary"
                disabled={loading}
              />
            </Field>

            <Button type="submit" className="group h-11 w-full text-base font-semibold glow-coral" disabled={loading}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                  {isSignUp ? 'Creating account…' : 'Signing in…'}
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  {isSignUp ? 'Create account' : 'Sign in'}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              )}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => { setIsSignUp(!isSignUp); setErrors({}); }}
            className="mt-6 w-full text-center text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {isSignUp ? (
              <>Already have an account? <span className="font-medium text-primary">Sign in</span></>
            ) : (
              <>New to AspireX? <span className="font-medium text-primary">Create an account</span></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  id, label, error, icon: Icon, children,
}: {
  id: string;
  label: string;
  error?: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        {children}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
