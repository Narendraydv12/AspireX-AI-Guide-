import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Sparkles, LayoutDashboard, MessagesSquare, ClipboardCheck, FileText,
  Settings, LogOut, Shield, Route, Briefcase,
} from 'lucide-react';

const NAV = [
  { to: '/home', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/chat', label: 'Coach', icon: MessagesSquare },
  { to: '/interview', label: 'Interview', icon: ClipboardCheck },
  { to: '/profile', label: 'Résumé', icon: FileText },
  { to: '/roadmap', label: 'Roadmap', icon: Route },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
];

export function AppSidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin, signOut } = useAuth();

  const items = isAdmin ? [...NAV, { to: '/admin', label: 'Admin', icon: Shield }] : NAV;
  const initials = user?.email?.substring(0, 2).toUpperCase() ?? 'U';

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <Sidebar collapsible="icon" className="border-white/10">
      <SidebarHeader>
        <Link
          to="/home"
          className="flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-white/[0.04] group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0"
        >
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-brand text-primary-foreground">
            <Sparkles className="h-[18px] w-[18px]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight group-data-[collapsible=icon]:hidden">
            Aspire<span className="gradient-text">X</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((it) => (
                <SidebarMenuItem key={it.to}>
                  <SidebarMenuButton asChild isActive={pathname === it.to} tooltip={it.label}>
                    <Link to={it.to}>
                      <it.icon />
                      <span>{it.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === '/settings'} tooltip="Settings">
              <Link to="/settings">
                <Settings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleSignOut} tooltip="Sign out" className="text-muted-foreground hover:text-destructive">
              <LogOut />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <div className="mt-1 flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:hidden">
            <Avatar className="h-7 w-7 border border-white/10">
              <AvatarFallback className="bg-white/[0.06] text-[10px] font-medium">{initials}</AvatarFallback>
            </Avatar>
            <span className="truncate text-xs text-muted-foreground">{user?.email}</span>
          </div>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
