import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  ArrowUpRight, ArrowRight, MessagesSquare, FileSearch, Mic, Gauge, Route, ShieldCheck, Sparkles,
} from 'lucide-react';

const FEATURES = [
  { icon: MessagesSquare, title: 'AI Career Coach', desc: 'Grounded in your résumé, goals and skills — not a generic chatbot.' },
  { icon: FileSearch, title: 'Résumé ATS Analysis', desc: 'A 0–100 score, section breakdown, and line-level rewrites from a PDF.' },
  { icon: Mic, title: 'AI Mock Interviews', desc: 'Practice out loud with voice; get STAR-scored feedback per answer.' },
  { icon: Gauge, title: 'Offer-Readiness Score', desc: 'One living number that always points at your next best move.' },
  { icon: Route, title: 'Personalized Roadmaps', desc: 'Your target role, broken into a sequenced plan of milestones.' },
  { icon: ShieldCheck, title: 'Private by Design', desc: 'Row-level security and authenticated AI. Your data stays yours.' },
];

const STEPS = [
  { n: '01', title: 'Map your goal', desc: 'A 60-second onboarding builds your Career Graph.' },
  { n: '02', title: 'Analyze & rehearse', desc: 'Score your résumé, run mock interviews, get coached.' },
  { n: '03', title: 'Move the number', desc: 'One readiness score climbs as you close the gaps.' },
];

export default function Landing() {
  return (
    <div className="relative">
      {/* faint backdrop only — no glow blobs */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-grid bg-grid-fade opacity-40" />
        <div className="absolute inset-0 bg-noise opacity-[0.04] mix-blend-overlay" />
      </div>

      {/* ───────── Hero ───────── */}
      <section className="container mx-auto px-4">
        <div className="grid grid-cols-12 gap-y-10 pt-12 pb-16 md:pt-16 md:pb-24">
          <div className="col-span-12 lg:col-span-11">
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-primary animate-fade-in">
              ‹ 01 — Introducing AspireX ›
            </p>
            <h1 className="mt-6 font-display font-extrabold uppercase leading-[0.85] tracking-tight animate-fade-in" style={{ animationDelay: '0.05s' }}>
              <span className="block text-[15vw] sm:text-[12vw] lg:text-[9.5rem]">Land the</span>
              <span className="block text-[15vw] sm:text-[12vw] lg:text-[9.5rem]">
                <span className="gradient-text animate-gradient">offer</span>
                <span className="text-muted-foreground">.</span>
              </span>
              <span
                className="mt-2 block text-[7vw] text-transparent sm:text-[5vw] lg:text-6xl"
                style={{ WebkitTextStroke: '1.5px hsl(var(--foreground) / 0.5)' }}
              >
                Not just the interview.
              </span>
            </h1>
          </div>

          {/* lower hero row: manifesto + actions, split by a rule */}
          <div className="col-span-12 mt-4 grid gap-8 border-t border-white/10 pt-8 md:grid-cols-12">
            <p className="md:col-span-6 lg:col-span-5 text-lg leading-relaxed text-muted-foreground animate-fade-in" style={{ animationDelay: '0.15s' }}>
              AspireX is an AI career operating system. It reads your résumé, coaches you, runs
              voice mock interviews, and folds it all into a single{' '}
              <span className="text-foreground">Offer-Readiness Score</span> — so you always know the next move.
            </p>
            <div className="md:col-span-6 md:col-start-8 lg:col-start-9 flex flex-col items-start gap-4 md:items-end animate-fade-in" style={{ animationDelay: '0.25s' }}>
              <Link to="/auth?mode=signup" className="w-full md:w-auto">
                <Button size="lg" className="group h-14 w-full px-8 text-base font-semibold md:w-auto">
                  Start free
                  <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <a href="#index" className="group inline-flex items-center gap-1 font-mono text-sm uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground">
                See the index
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Stat band ───────── */}
      <section className="border-y border-white/10">
        <div className="container mx-auto grid grid-cols-2 px-4 md:grid-cols-4">
          {[
            { k: '4-in-1', v: 'Coach · Résumé · Interviews · Roadmap' },
            { k: '0–100', v: 'ATS résumé scoring' },
            { k: 'STAR', v: 'Scored interview feedback' },
            { k: '1', v: 'Score for your whole journey' },
          ].map((s, i) => (
            <div key={s.k} className={`border-white/10 py-8 md:px-6 ${i % 2 === 0 ? 'border-r pr-6' : ''} ${i < 2 ? 'border-b md:border-b-0' : ''} ${i === 2 ? 'md:border-r' : ''}`}>
              <p className="font-display text-4xl font-extrabold md:text-5xl">{s.k}</p>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ───────── Features as an index ───────── */}
      <section id="index" className="container mx-auto px-4 py-20 md:py-28">
        <div className="flex items-end justify-between gap-6 border-b border-white/10 pb-6">
          <h2 className="font-display text-3xl font-bold uppercase tracking-tight md:text-5xl">The index</h2>
          <p className="hidden max-w-xs text-right text-sm text-muted-foreground sm:block">
            Six tools, one system. Each action makes the next one smarter.
          </p>
        </div>

        <div>
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className="group relative grid grid-cols-12 items-center gap-4 border-b border-white/10 py-7 transition-colors hover:bg-white/[0.025] animate-fade-in"
              style={{ animationDelay: `${i * 0.04}s` }}
            >
              {/* sliding accent bar */}
              <span className="absolute left-0 top-0 h-full w-px bg-primary scale-y-0 transition-transform duration-300 ease-out group-hover:scale-y-100" />
              <span className="col-span-2 font-mono text-sm text-muted-foreground md:col-span-1">0{i + 1}</span>
              <div className="col-span-10 md:col-span-4">
                <h3 className="font-display text-2xl font-bold transition-transform duration-300 group-hover:translate-x-1 md:text-3xl">
                  {f.title}
                </h3>
              </div>
              <p className="col-span-12 pl-[16.66%] text-muted-foreground md:col-span-5 md:pl-0">{f.desc}</p>
              <div className="col-span-12 flex justify-end md:col-span-2">
                <span className="grid h-11 w-11 place-items-center rounded-full border border-white/10 text-muted-foreground transition-colors group-hover:border-primary/50 group-hover:text-primary">
                  <f.icon className="h-5 w-5" />
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ───────── How it works ───────── */}
      <section className="border-t border-white/10">
        <div className="container mx-auto px-4 py-20 md:py-28">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent">‹ 02 — How it works ›</p>
          <div className="mt-10 grid gap-px md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="md:px-8 md:first:pl-0">
                <span
                  className="font-display text-7xl font-extrabold text-transparent md:text-8xl"
                  style={{ WebkitTextStroke: '1.5px hsl(var(--primary) / 0.5)' }}
                >
                  {s.n}
                </span>
                <h3 className="mt-4 font-display text-2xl font-bold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Closing statement ───────── */}
      <section className="border-t border-white/10">
        <div className="container mx-auto px-4 py-24 text-center md:py-32">
          <h2 className="mx-auto max-w-4xl font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight text-balance md:text-7xl">
            Your next role is <span className="gradient-text">closer</span> than you think.
          </h2>
          <Link to="/auth?mode=signup" className="mt-10 inline-block">
            <Button size="lg" className="group h-14 px-10 text-base font-semibold">
              Build your readiness score
              <ArrowRight className="ml-2 h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Button>
          </Link>
          <p className="mt-5 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Free to start · No credit card
          </p>
        </div>
      </section>

      {/* ───────── Footer ───────── */}
      <footer className="border-t border-white/10">
        <div className="container mx-auto flex flex-col items-center justify-between gap-4 px-4 py-8 font-mono text-xs uppercase tracking-widest text-muted-foreground md:flex-row">
          <span className="flex items-center gap-2 text-foreground">
            <Sparkles className="h-4 w-4 text-primary" /> Aspire<span className="text-primary">X</span>
          </span>
          <span>© {new Date().getFullYear()} — AI Career Operating System</span>
        </div>
      </footer>
    </div>
  );
}
