import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CalendarDays,
  Heart,
  Home,
  Mail,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Target,
  Tv,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Login from '@/components/Login';
import { useUserInfo } from '@/context/userInfoContext';
import { useSwipeGesture } from '@/hooks/useSwipeGesture';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

const navItems: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/about-sport', label: 'What is Combat Archery', icon: Target },
  { to: '/our-communities', label: 'Where To Play', icon: MapPin },
  { to: '/espn', label: 'ESPN8: All Stars 2026', icon: Tv },
  { to: '/events', label: 'Events', icon: CalendarDays },
  { to: '/donate', label: 'Donate', icon: Heart },
  { to: '/about-icaa', label: 'Who are the ICAA', icon: Users },
  { to: '/contact', label: 'Contact Us', icon: Mail },
  { to: '/admin', label: 'Admin', icon: Shield, adminOnly: true },
];

function NavLinks({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { userInfo, isSuccess } = useUserInfo();
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    // Circuit detail/standings live under the events page.
    if (path === '/events') {
      return (
        location.pathname.startsWith('/events') ||
        location.pathname.startsWith('/circuits')
      );
    }
    return location.pathname.startsWith(path);
  };

  const visibleNavItems = navItems.filter(
    (item) =>
      !item.adminOnly || (isSuccess && userInfo?.roles?.includes('ADMIN')),
  );

  return (
    <ul className="space-y-1">
      {visibleNavItems.map((item) => (
        <li key={item.to}>
          <Link
            to={item.to}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={cn(
              'flex items-center border-l-4 text-white transition-colors',
              collapsed
                ? 'justify-center px-0 py-3'
                : 'px-6 py-4 text-lg font-medium',
              isActive(item.to)
                ? 'border-[var(--primary)] bg-[var(--primary)]/20 font-bold hover:bg-[var(--primary)]/30'
                : 'border-transparent hover:bg-[var(--sidebar-accent)]',
            )}
          >
            {collapsed && <item.icon className="h-5 w-5 shrink-0" />}
            {!collapsed && <span className="min-w-0">{item.label}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav className="min-h-0 flex-1 overflow-auto py-4">
        <NavLinks onNavigate={onNavigate} />
      </nav>
      <div className="px-6 pt-4">
        <Login />
      </div>
    </div>
  );
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export default function Sidebar({
  collapsed,
  onToggleCollapsed,
}: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);

  const openSidebar = () => setIsOpen(true);
  const closeSidebar = () => setIsOpen(false);

  useSwipeGesture({
    onSwipeRight: openSidebar,
    onSwipeLeft: isOpen ? closeSidebar : undefined,
    minSwipeDistance: 100,
    maxStartDistance: 50,
  });

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'fixed top-0 left-0 z-40 hidden h-screen flex-col overflow-hidden bg-[#0a1c4a] transition-[width] duration-200 md:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        {collapsed ? (
          <div className="flex h-full flex-col items-center py-6">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-white/80 hover:bg-white/10 hover:text-white"
              onClick={onToggleCollapsed}
              title="Show menu"
              aria-label="Show menu"
            >
              <PanelLeftOpen className="h-5 w-5" />
            </Button>
            <Link
              to="/"
              className="my-4 flex items-center justify-center"
              title="ICAA home"
            >
              <img
                src="/images/logos/ICAA Logo transparent.png"
                alt="ICAA Logo"
                className="h-10 w-10 object-contain"
              />
            </Link>
            <nav className="min-h-0 w-full flex-1 overflow-y-auto py-2">
              <NavLinks collapsed />
            </nav>
            <div className="flex w-full justify-center px-3 pt-4">
              <Login />
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col py-6">
            <div className="mb-6 flex items-start justify-between gap-2 px-6">
              <Link to="/" className="flex items-center gap-2">
                <img
                  src="/images/logos/ICAA Logo transparent.png"
                  alt="ICAA Logo"
                  className="h-36 w-auto"
                />
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-white/70 hover:bg-white/10 hover:text-white"
                onClick={onToggleCollapsed}
                title="Hide menu"
                aria-label="Hide menu"
              >
                <PanelLeftClose className="h-5 w-5" />
              </Button>
            </div>
            <SidebarContent />
          </div>
        )}
      </aside>

      {/* Mobile Header Bar with Menu */}
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between bg-[#0a1c4a] px-4 md:hidden">
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-white hover:bg-white/10"
            >
              <Menu className="h-6 w-6" />
              <span className="sr-only">Open menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-72 border-r-0 bg-[#0a1c4a] p-0 text-white"
          >
            <div className="flex h-full flex-col py-6">
              <SheetHeader className="mb-6 px-6">
                <SheetTitle asChild>
                  <Link to="/" onClick={closeSidebar}>
                    <img
                      src="/images/logos/ICAA Logo transparent.png"
                      alt="ICAA Logo"
                      className="h-20 w-auto"
                    />
                  </Link>
                </SheetTitle>
              </SheetHeader>
              <SidebarContent onNavigate={closeSidebar} />
            </div>
          </SheetContent>
        </Sheet>

        {/* Mobile Logo */}
        <Link to="/" className="flex items-center">
          <img
            src="/images/logos/ICAA Logo transparent.png"
            alt="ICAA"
            className="h-10 w-auto"
          />
        </Link>

        {/* Spacer to center the logo */}
        <div className="w-9" />
      </header>
    </>
  );
}
