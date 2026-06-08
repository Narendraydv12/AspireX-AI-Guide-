import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from './AppSidebar';
import { Button } from '@/components/ui/button';
import { Sparkles } from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

// Routes that get their own full-bleed chrome (no nav at all).
const BARE_ROUTES = ['/auth'];

export function Layout({ children }: LayoutProps) {
  const { pathname } = useLocation();
  const { user } = useAuth();

  if (BARE_ROUTES.includes(pathname)) {
    return <main className="min-h-screen bg-background">{children}</main>;
  }

  // Signed-in app: collapsible sidebar shell.
  if (user) {
    return (
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="bg-background">
          <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 bg-background/70 px-4 backdrop-blur-xl">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
            <Link to="/home" className="flex items-center gap-2 md:hidden">
              <Sparkles className="h-5 w-5 text-primary" />
              <span className="font-display font-bold">Aspire<span className="gradient-text">X</span></span>
            </Link>
          </div>
          {children}
        </SidebarInset>
      </SidebarProvider>
    );
  }

  // Public (logged-out) marketing pages: slim top header.
  return (
    <div className="min-h-screen bg-background">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-background/70 backdrop-blur-xl">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">Aspire<span className="gradient-text">X</span></span>
          </Link>
          <div className="flex items-center gap-4">
            <Link to="/auth" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground">
              Sign in
            </Link>
            <Link to="/auth?mode=signup">
              <Button className="h-10 px-5 font-semibold glow-coral">Get started</Button>
            </Link>
          </div>
        </div>
      </header>
      <main className="pt-16">{children}</main>
    </div>
  );
}
