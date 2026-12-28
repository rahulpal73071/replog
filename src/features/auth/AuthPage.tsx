import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Dumbbell, Lock, Mail, User as UserIcon, ArrowRight, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const signInSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const signUpSchema = z.object({
  fullName: z.string().min(2, 'Enter your name (at least 2 characters)'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Use at least 8 characters for your password'),
})

const resetSchema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type AuthMode = 'signin' | 'signup' | 'forgot'

export function AuthPage() {
  const { user, loading } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<AuthMode>('signin')
  const [submitting, setSubmitting] = useState(false)
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null)

  const signInForm = useForm<z.infer<typeof signInSchema>>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })

  const signUpForm = useForm<z.infer<typeof signUpSchema>>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  })

  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  })

  if (!loading && user) {
    const dest = (location.state as { from?: { pathname: string } } | null)?.from?.pathname || '/'
    return <Navigate to={dest} replace />
  }

  const handleSignIn = async (values: z.infer<typeof signInSchema>) => {
    setSubmitting(true)
    setConfirmationMessage(null)
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email.trim(),
      password: values.password,
    })
    setSubmitting(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success('Signed in to REPLOG')
  }

  const handleSignUp = async (values: z.infer<typeof signUpSchema>) => {
    setSubmitting(true)
    setConfirmationMessage(null)
    const { data, error } = await supabase.auth.signUp({
      email: values.email.trim(),
      password: values.password,
      options: {
        data: { full_name: values.fullName.trim() },
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    setSubmitting(false)
    if (error) {
      toast.error(error.message)
      return
    }
    if (data.session) {
      toast.success('Account created! Welcome to REPLOG.')
    } else {
      setConfirmationMessage(
        'Check your email inbox for a confirmation link to activate your account, then sign in.'
      )
      toast.success('Verification email sent')
    }
  }

  const handleResetRequest = async (values: z.infer<typeof resetSchema>) => {
    setSubmitting(true)
    setConfirmationMessage(null)
    const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSubmitting(false)
    if (error) {
      toast.error(error.message)
      return
    }
    setConfirmationMessage(
      'If an account exists for that email, a password reset link has been sent.'
    )
    toast.success('Password reset instructions sent')
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C5F36A] text-[#090B0F] shadow-lg">
            <Dumbbell className="h-6 w-6 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">REPLOG</h1>
            <p className="text-sm text-muted-foreground">Personal Fitness Operating System</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {mode === 'signin' && 'Sign in to your training log'}
              {mode === 'signup' && 'Create your private account'}
              {mode === 'forgot' && 'Reset your password'}
            </CardTitle>
            <CardDescription>
              {mode === 'signin' && 'Your workouts, PRs, macros, and body metrics are strictly isolated to your account.'}
              {mode === 'signup' && 'For 1–5 household or training partners. The first account becomes household owner.'}
              {mode === 'forgot' && 'Enter your account email and we will send a secure reset link.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {confirmationMessage && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#C5F36A]/30 bg-[#C5F36A]/10 p-3 text-xs text-foreground">
                <CheckCircle2 className="h-4 w-4 text-[#4B720B] dark:text-[#C5F36A] shrink-0 mt-0.5" />
                <span>{confirmationMessage}</span>
              </div>
            )}

            {mode === 'signin' && (
              <form onSubmit={signInForm.handleSubmit(handleSignIn)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="signin-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signin-email"
                      type="email"
                      placeholder="you@example.com"
                      className="pl-9"
                      {...signInForm.register('email')}
                    />
                  </div>
                  {signInForm.formState.errors.email && (
                    <p className="text-xs text-destructive">{signInForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="signin-password">Password</Label>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmationMessage(null)
                        setMode('forgot')
                      }}
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signin-password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      {...signInForm.register('password')}
                    />
                  </div>
                  {signInForm.formState.errors.password && (
                    <p className="text-xs text-destructive">{signInForm.formState.errors.password.message}</p>
                  )}
                </div>

                <Button type="submit" variant="lime" className="w-full" disabled={submitting}>
                  {submitting ? 'Signing in...' : 'Sign in'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={signUpForm.handleSubmit(handleSignUp)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name">Full Name</Label>
                  <div className="relative">
                    <UserIcon className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-name"
                      placeholder="Alex Mercer"
                      className="pl-9"
                      {...signUpForm.register('fullName')}
                    />
                  </div>
                  {signUpForm.formState.errors.fullName && (
                    <p className="text-xs text-destructive">{signUpForm.formState.errors.fullName.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="you@example.com"
                      className="pl-9"
                      {...signUpForm.register('email')}
                    />
                  </div>
                  {signUpForm.formState.errors.email && (
                    <p className="text-xs text-destructive">{signUpForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="signup-password"
                      type="password"
                      placeholder="Minimum 8 characters"
                      className="pl-9"
                      {...signUpForm.register('password')}
                    />
                  </div>
                  {signUpForm.formState.errors.password && (
                    <p className="text-xs text-destructive">{signUpForm.formState.errors.password.message}</p>
                  )}
                </div>

                <Button type="submit" variant="lime" className="w-full" disabled={submitting}>
                  {submitting ? 'Creating account...' : 'Create account'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={resetForm.handleSubmit(handleResetRequest)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">Account Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="you@example.com"
                      className="pl-9"
                      {...resetForm.register('email')}
                    />
                  </div>
                  {resetForm.formState.errors.email && (
                    <p className="text-xs text-destructive">{resetForm.formState.errors.email.message}</p>
                  )}
                </div>

                <Button type="submit" variant="lime" className="w-full" disabled={submitting}>
                  {submitting ? 'Sending link...' : 'Send reset link'}
                </Button>
              </form>
            )}

            <div className="pt-2 border-t border-border text-center text-xs text-muted-foreground">
              {mode === 'signin' && (
                <span>
                  New to REPLOG?{' '}
                  <button
                    type="button"
                    className="font-medium text-foreground underline underline-offset-4 cursor-pointer"
                    onClick={() => {
                      setConfirmationMessage(null)
                      setMode('signup')
                    }}
                  >
                    Create an account
                  </button>
                </span>
              )}
              {mode !== 'signin' && (
                <span>
                  Already have an account?{' '}
                  <button
                    type="button"
                    className="font-medium text-foreground underline underline-offset-4 cursor-pointer"
                    onClick={() => {
                      setConfirmationMessage(null)
                      setMode('signin')
                    }}
                  >
                    Back to sign in
                  </button>
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
