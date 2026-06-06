import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Sparkles, User, LogOut, Shield, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { to: '/home', label: 'Home' },
  { to: '/chat', label: 'Chat' },
  { to: '/interview', label: 'Interview' },
  { to: '/profile', label: 'Profile' },
];

export function Navbar() {
  const { user, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const getInitials = (email: string) => email.substring(0, 2).toUpperCase();

  const links = isAdmin
    ? [...NAV_LINKS, { to: '/admin', label: 'Admin' }]
    : NAV_LINKS;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-white/10 bg-background/70 backdrop-blur-xl">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Brand */}
          <Link to="/" className="group flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-brand text-primary-foreground transition-transform group-hover:scale-105">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">
              Aspire<span className="gradient-text">X</span>
            </span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden h-16 items-center gap-7 md:flex">
            {user ? (
              <>
                {links.map((l) => {
                  const active = pathname === l.to;
                  return (
                    <Link
                      key={l.to}
                      to={l.to}
                      className={cn(
                        'relative flex h-16 items-center font-mono text-[11px] uppercase tracking-[0.18em] transition-colors',
                        active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                        l.label === 'Admin' && !active && 'text-accent/80 hover:text-accent',
                      )}
                    >
                      {l.label === 'Admin' && <Shield className="mr-1.5 h-3.5 w-3.5" />}
                      {l.label}
                      {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
                    </Link>
                  );
                })}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-10 w-10 rounded-full p-0">
                      <Avatar className="h-9 w-9 border border-white/15">
                        <AvatarFallback className="bg-white/[0.06] text-foreground text-xs font-medium">
                          {user.email ? getInitials(user.email) : 'U'}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56 border-white/10 bg-popover/95 backdrop-blur-xl" align="end">
                    <div className="flex items-center gap-2 p-2">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-gradient-brand text-primary-foreground text-xs font-semibold">
                          {user.email ? getInitials(user.email) : 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col">
                        <span className="max-w-[180px] truncate text-sm font-medium">{user.email}</span>
                        {isAdmin && <span className="text-xs text-accent">Admin</span>}
                      </div>
                    </div>
                    <DropdownMenuSeparator className="bg-white/10" />
                    <DropdownMenuItem onClick={() => navigate('/profile')}>
                      <User className="mr-2 h-4 w-4" /> Profile
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="bg-white/10" />
                    <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                      <LogOut className="mr-2 h-4 w-4" /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Sign in
                </Link>
                <Link to="/auth?mode=signup">
                  <Button className="h-10 px-5 font-semibold glow-coral">Get started</Button>
                </Link>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button className="text-foreground md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="animate-fade-in border-t border-white/10 py-4 md:hidden">
            {user ? (
              <div className="flex flex-col">
                {links.map((l) => {
                  const active = pathname === l.to;
                  return (
                    <Link
                      key={l.to}
                      to={l.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex items-center gap-2 border-l-2 py-3 pl-4 font-mono text-xs uppercase tracking-[0.18em] transition-colors',
                        active ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {l.label === 'Admin' && <Shield className="h-4 w-4" />}
                      {l.label}
                    </Link>
                  );
                })}
                <button
                  onClick={() => { handleSignOut(); setMobileMenuOpen(false); }}
                  className="flex items-center gap-2 py-3 pl-4 font-mono text-xs uppercase tracking-[0.18em] text-destructive"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 px-1">
                <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full border-white/15">Sign in</Button>
                </Link>
                <Link to="/auth?mode=signup" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full font-semibold glow-coral">Get started</Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
