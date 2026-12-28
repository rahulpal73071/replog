import { useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  Award,
  BarChart3,
  Bot,
  Calendar as CalendarIcon,
  CalendarRange,
  Database,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Scale,
  Settings,
  Sparkles,
  Sun,
  Utensils,
  Wifi,
  WifiOff,
  PlayCircle,
  MoreHorizontal,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { useTheme } from '@/features/theme/ThemeProvider'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, mobilePrimary: true },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell, mobilePrimary: true },
  { to: '/planner', label: 'Workout Planner', icon: CalendarRange, mobilePrimary: false },
  { to: '/exercises', label: 'Exercises', icon: Activity, mobilePrimary: false },
  { to: '/prs', label: 'Personal Records', icon: Award, mobilePrimary: false },
  { to: '/nutrition', label: 'Nutrition', icon: Utensils, mobilePrimary: true },
  { to: '/foods', label: 'Food Database', icon: Database, mobilePrimary: false },
  { to: '/body', label: 'Body Metrics', icon: Scale, mobilePrimary: false },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, mobilePrimary: false },
  { to: '/calendar', label: 'Calendar', icon: CalendarIcon, mobilePrimary: true },
  { to: '/ai-coach', label: 'AI Coach', icon: Sparkles, mobilePrimary: false },
  { to: '/ai-settings', label: 'AI Settings', icon: Bot, mobilePrimary: false },
  { to: '/settings', label: 'Settings', icon: Settings, mobilePrimary: false },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, isOnline, signOut, refreshProfileData } = useAuth()
  const { resolvedTheme, setTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false)

  // Check if there is an active or paused workout session
  const activeWorkoutQuery = useQuery({
    queryKey: ['active-workout-summary', user?.id],
    enabled: !!user?.id,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!user?.id) return null
      const { data } = await supabase
        .from('workouts')
        .select('id, title, status, started_at')
        .eq('user_id', user.id)
        .in('status', ['in_progress', 'paused'])
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return data ?? null
    },
  })

  const activeWorkout = activeWorkoutQuery.data

  const toggleTheme = async () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    if (user?.id) {
      await supabase.from('user_preferences').update({ theme: next }).eq('user_id', user.id)
      await refreshProfileData()
    }
  }

  const primaryMobileNav = NAV_ITEMS.filter((n) => n.mobilePrimary)
  const secondaryMobileNav = NAV_ITEMS.filter((n) => !n.mobilePrimary)

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-card/80 backdrop-blur-sm">
        <div className="flex items-center justify-between px-5 h-16 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C5F36A] text-[#090B0F]">
              <Dumbbell className="h-4 w-4 stroke-[2.4]" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-base">REPLOG</span>
              <span className="block text-[10px] uppercase tracking-widest text-muted-foreground leading-none">
                Fitness OS
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        {activeWorkout && (
          <div className="px-3 pt-3">
            <button
              type="button"
              onClick={() => navigate(`/workouts/live/${activeWorkout.id}`)}
              className="w-full flex items-center justify-between gap-2 rounded-xl border border-[#C5F36A]/40 bg-[#C5F36A]/10 px-3 py-2 text-left transition hover:bg-[#C5F36A]/15 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#4B720B] dark:text-[#C5F36A]">
                  <span className="h-2 w-2 rounded-full bg-[#C5F36A] animate-pulse" />
                  {activeWorkout.status === 'paused' ? 'Paused Workout' : 'Live Workout'}
                </div>
                <div className="text-xs font-medium truncate text-foreground mt-0.5">
                  {activeWorkout.title}
                </div>
              </div>
              <PlayCircle className="h-4 w-4 shrink-0 text-[#4B720B] dark:text-[#C5F36A]" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isExactOverview = item.to === '/' && location.pathname === '/'
            const isNestedMatch = item.to !== '/' && location.pathname.startsWith(item.to)
            const active = isExactOverview || isNestedMatch

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <div className="flex items-center justify-between px-2 py-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-[#4B720B] dark:text-[#C5F36A]" />
                  <span>Supabase Synced</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span>Offline Mode</span>
                </>
              )}
            </span>
            {profile?.role && (
              <Badge variant={profile.role === 'owner' ? 'lime' : 'secondary'} className="text-[10px] uppercase">
                {profile.role}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate text-foreground">
                {profile?.display_name || user?.email?.split('@')[0] || 'Athlete'}
              </p>
              <p className="text-[11px] truncate text-muted-foreground">{profile?.email || user?.email}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={signOut} title="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 border-b border-border bg-background/90 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#C5F36A] text-[#090B0F]">
              <Dumbbell className="h-4 w-4 stroke-[2.3]" />
            </div>
            <span className="font-bold tracking-tight">REPLOG</span>
            {!isOnline && (
              <Badge variant="outline" className="text-[10px] border-amber-500/40 text-amber-400">
                Offline
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {activeWorkout && (
              <Button
                variant="lime"
                size="sm"
                className="h-8 px-2.5 text-xs"
                onClick={() => navigate(`/workouts/live/${activeWorkout.id}`)}
              >
                <span className="h-2 w-2 rounded-full bg-[#090B0F] animate-pulse" />
                Resume
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="flex flex-col">
                <div className="flex items-center gap-2.5 pb-4 border-b border-border">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#C5F36A] text-[#090B0F]">
                    <Dumbbell className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{profile?.display_name || 'Athlete'}</p>
                    <p className="text-xs text-muted-foreground">{profile?.email}</p>
                  </div>
                </div>
                <div className="flex-1 py-4 space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                          )
                        }
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </NavLink>
                    )
                  })}
                </div>
                <Button variant="outline" className="w-full justify-start" onClick={signOut}>
                  <LogOut className="h-4 w-4" />
                  Sign out
                </Button>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {primaryMobileNav.map((item) => {
            const Icon = item.icon
            const isExactOverview = item.to === '/' && location.pathname === '/'
            const isNestedMatch = item.to !== '/' && location.pathname.startsWith(item.to)
            const active = isExactOverview || isNestedMatch
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                  active ? 'text-[#4B720B] dark:text-[#C5F36A]' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}

          <Sheet open={mobileMoreOpen} onOpenChange={setMobileMoreOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className={cn(
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer',
                  secondaryMobileNav.some((s) => location.pathname.startsWith(s.to))
                    ? 'text-[#4B720B] dark:text-[#C5F36A]'
                    : 'text-muted-foreground'
                )}
              >
                <MoreHorizontal className="h-5 w-5" />
                <span>More</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom">
              <div className="mb-3">
                <h3 className="text-sm font-semibold">All Sections</h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {secondaryMobileNav.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileMoreOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-xl border border-border px-3 py-3 text-sm font-medium',
                          isActive ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary/40 text-foreground'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  )
}
