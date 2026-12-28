import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { ThemeProvider } from '@/features/theme/ThemeProvider'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { AuthPage } from '@/features/auth/AuthPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { AppShell } from '@/components/layout/AppShell'
import { OverviewPage } from '@/features/overview/OverviewPage'
import { WorkoutsPage } from '@/features/workouts/WorkoutsPage'
import { LiveWorkoutPage } from '@/features/workouts/LiveWorkoutPage'
import { WorkoutDetailPage } from '@/features/workouts/WorkoutDetailPage'
import { WorkoutPlannerPage } from '@/features/planner/WorkoutPlannerPage'
import { ExercisesPage } from '@/features/exercises/ExercisesPage'
import { PersonalRecordsPage } from '@/features/prs/PersonalRecordsPage'
import { NutritionPage } from '@/features/nutrition/NutritionPage'
import { FoodsPage } from '@/features/foods/FoodsPage'
import { BodyMetricsPage } from '@/features/body/BodyMetricsPage'
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage'
import { CalendarPage } from '@/features/calendar/CalendarPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AiCoachPage } from '@/features/ai/AiCoachPage'
import { AiSettingsPage } from '@/features/ai/AiSettingsPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function ProtectedShell({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/"
                element={
                  <ProtectedShell>
                    <OverviewPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/workouts"
                element={
                  <ProtectedShell>
                    <WorkoutsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/workouts/live/:workoutId"
                element={
                  <ProtectedShell>
                    <LiveWorkoutPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/workouts/:workoutId"
                element={
                  <ProtectedShell>
                    <WorkoutDetailPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/planner"
                element={
                  <ProtectedShell>
                    <WorkoutPlannerPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/exercises"
                element={
                  <ProtectedShell>
                    <ExercisesPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/prs"
                element={
                  <ProtectedShell>
                    <PersonalRecordsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/nutrition"
                element={
                  <ProtectedShell>
                    <NutritionPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/foods"
                element={
                  <ProtectedShell>
                    <FoodsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/body"
                element={
                  <ProtectedShell>
                    <BodyMetricsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/analytics"
                element={
                  <ProtectedShell>
                    <AnalyticsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/calendar"
                element={
                  <ProtectedShell>
                    <CalendarPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/ai-coach"
                element={
                  <ProtectedShell>
                    <AiCoachPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/ai-settings"
                element={
                  <ProtectedShell>
                    <AiSettingsPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedShell>
                    <SettingsPage />
                  </ProtectedShell>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
