import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  evaluatePasswordStrength,
  validateEmailFormat,
  validateFullName,
} from '../utils/authValidation';
import { BriefReadyLogo } from './BriefReadyLogo';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthViewsProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const AuthViews: React.FC<AuthViewsProps> = ({
  theme,
  onToggleTheme,
}) => {
  const {
    login,
    signUp,
    signInWithGoogle,
    signInWithGithub,
    requestPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'signup' || hash === 'register') return 'signup';
    if (hash === 'forgot-password') return 'forgot';
    return 'login';
  });

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Sign Up fields
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot Password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [githubSubmitting, setGithubSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
    setResetSuccess(null);
    window.location.hash = next === 'forgot' ? 'forgot-password' : next;
  };

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace('#', '');
      if (h === 'signup' || h === 'register') setMode('signup');
      else if (h === 'forgot-password') setMode('forgot');
      else if (h === 'login') setMode('login');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const strength = evaluatePasswordStrength(signupPassword);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!validateEmailFormat(loginEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: loginEmail, password: loginPassword, rememberMe });
      setSuccessMsg('Signed in successfully. Loading your BriefReady workspace...');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const nameError = validateFullName(fullName);
    if (nameError) {
      setError(nameError);
      return;
    }
    if (!validateEmailFormat(signupEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!strength.isValid) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await signUp({
        fullName,
        email: signupEmail,
        password: signupPassword,
      });
      setSuccessMsg('Account created successfully. Welcome to BriefReady!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSuccess(null);

    if (!validateEmailFormat(resetEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(resetEmail);
      setResetSuccess(
        `If an account exists for ${resetEmail.trim()}, a password reset link has been sent. Please check your inbox and spam folder.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setGoogleSubmitting(true);
    try {
      await signInWithGoogle(mode === 'login' ? rememberMe : true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleGithubSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setGithubSubmitting(true);
    try {
      await signInWithGithub(mode === 'login' ? rememberMe : true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with GitHub.');
    } finally {
      setGithubSubmitting(false);
    }
  };

  const busy = submitting || googleSubmitting || githubSubmitting;

  const renderOAuthButtons = (googleLabel: string) => (
    <div className="space-y-2.5">
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-3 py-2 px-4 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#1A1D4D] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors shadow-xs disabled:opacity-60"
        >
          {googleSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#155EEF]" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
          )}
          <span>{googleSubmitting ? 'Connecting with Google...' : googleLabel}</span>
        </button>

        <button
          type="button"
          onClick={handleGithubSignIn}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-3 py-2 px-4 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-white dark:bg-[#1A1D4D] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-[#F3F6FE] dark:hover:bg-[#2E3480] transition-colors shadow-xs disabled:opacity-60"
        >
          {githubSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#155EEF]" />
          ) : (
            <svg
              className="w-4 h-4 shrink-0 fill-current text-slate-900 dark:text-white"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
              />
            </svg>
          )}
          <span>{githubSubmitting ? 'Connecting with GitHub...' : 'Continue with GitHub'}</span>
        </button>
      </div>

      <div className="relative flex items-center">
        <div className="flex-1 border-t border-[#D9E2F5] dark:border-[#3B4296]" />
        <span className="px-3 text-xs font-medium text-slate-400 dark:text-slate-400">or</span>
        <div className="flex-1 border-t border-[#D9E2F5] dark:border-[#3B4296]" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#F3F6FE] dark:bg-[#1A1D4D] flex flex-col lg:flex-row">
      {/* Compact Top Bar for Mobile / Tablet (< lg) so Sign In is immediately visible without scrolling */}
      <div className="lg:hidden h-14 px-5 bg-gradient-to-r from-[#0638D8] via-[#4C1D95] to-[#D91B73] text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <BriefReadyLogo size={28} />
          <span className="font-display text-lg font-bold tracking-tight text-white">
            BriefReady
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
          className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Left Brand Showcase Panel (Desktop >= lg, fits within 100vh) */}
      <div className="hidden lg:flex lg:w-[44%] xl:w-[46%] lg:h-full bg-gradient-to-br from-[#0638D8] via-[#4C1D95] to-[#D91B73] text-white p-8 xl:p-10 flex-col justify-between relative overflow-hidden">
        <div className="flex items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <BriefReadyLogo size={32} />
            <span className="font-display text-xl font-bold tracking-tight text-white">
              BriefReady
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="space-y-4 relative z-10 max-w-md">
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
            Private Scope Clarity Workspace
          </div>
          <h1 className="font-display text-2xl xl:text-3xl font-bold tracking-tight leading-tight text-white">
            Turn unclear project requests into clear, actionable project briefs.
          </h1>
          <p className="text-sm text-blue-100/90 leading-relaxed">
            Every saved brief, risk report, and version history is isolated strictly to your private account.
          </p>

          <div className="grid grid-cols-1 gap-2.5 pt-1">
            {[
              {
                title: 'Evidence-Linked Requirements',
                desc: 'Every confirmed item links verbatim to the original client phrase.',
                accent: 'bg-[#06B6D4]',
              },
              {
                title: 'Scope Creep Radar & Clarity Score',
                desc: 'Flag ambiguous wording and missing deadlines before build starts.',
                accent: 'bg-[#F59E0B]',
              },
              {
                title: 'Private Per-User Isolation',
                desc: 'Strict server and database rules protect every saved project brief.',
                accent: 'bg-[#F05A28]',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 p-3 rounded-xl bg-white/10 border border-white/15"
              >
                <span className={`w-2.5 h-2.5 rounded-full ${item.accent} mt-1.5 shrink-0`} />
                <div>
                  <div className="text-xs font-semibold text-white">{item.title}</div>
                  <div className="text-[11px] text-blue-100/85 mt-0.5">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-blue-100/80 relative z-10 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" />
          <span>Never turn an assumption into a confirmed requirement.</span>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="flex-1 lg:h-full lg:overflow-y-auto flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#242868] border border-[#D9E2F5] dark:border-[#3B4296] rounded-2xl p-6 sm:p-7 shadow-sm space-y-4">
          {/* Tab Switcher for Login / Sign Up */}
          {mode !== 'forgot' ? (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 rounded-lg text-sm font-semibold transition-all ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 rounded-lg text-sm font-semibold transition-all ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#155EEF] dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          )}

          {/* Header */}
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {mode === 'login'
                ? 'Welcome back'
                : mode === 'signup'
                  ? 'Create your private account'
                  : 'Reset your password'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {mode === 'login'
                ? 'Sign in to access your private BriefReady projects and briefs.'
                : mode === 'signup'
                  ? 'Set up a secure account to save and manage your project briefs.'
                  : 'Enter your registered email address and we will send you a password reset link.'}
            </p>
          </div>

          {/* Alerts */}
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-pink-50 dark:bg-pink-950/40 border border-pink-200 dark:border-pink-800 flex items-start gap-2.5 text-xs text-pink-800 dark:text-pink-200"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D91B73]" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 flex items-start gap-2.5 text-xs text-cyan-900 dark:text-cyan-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0891B2]" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <div className="space-y-3">
              {renderOAuthButtons('Continue with Google')}
              <form onSubmit={handleLoginSubmit} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={busy}
                    className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(loginEmail);
                      switchMode('forgot');
                    }}
                    className="text-xs font-semibold text-[#155EEF] dark:text-blue-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    disabled={busy}
                    className="w-full pl-10 pr-11 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((s) => !s)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#7C3AED]"
                />
                <span>Remember me on this device</span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-sm font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all shadow-sm disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                {submitting ? 'Signing In...' : 'Sign In to Dashboard'}
              </button>

              <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-semibold text-[#D91B73] dark:text-pink-400 hover:underline"
                >
                  Create account
                </button>
              </p>
              </form>
            </div>
          )}

          {/* SIGN UP FORM */}
          {mode === 'signup' && (
            <div className="space-y-3">
              {renderOAuthButtons('Sign up with Google')}
              <form onSubmit={handleSignUpSubmit} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="signup-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    required
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Ananya Sharma"
                    disabled={busy}
                    className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={busy}
                    className="w-full pl-10 pr-4 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="signup-password"
                    type={showSignupPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Create a strong password"
                    disabled={busy}
                    className="w-full pl-10 pr-11 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword((s) => !s)}
                    aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Live Password Strength Meter & Rules */}
                {signupPassword.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-lg bg-[#F3F6FE] dark:bg-[#1A1D4D] border border-[#D9E2F5] dark:border-[#3B4296] space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Password strength</span>
                      <span
                        className={`font-semibold ${
                          strength.isValid
                            ? 'text-[#0891B2] dark:text-cyan-400'
                            : strength.score >= 3
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-[#D91B73] dark:text-pink-400'
                        }`}
                      >
                        {strength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= bar
                              ? strength.isValid
                                ? 'bg-[#0891B2]'
                                : strength.score >= 3
                                  ? 'bg-amber-500'
                                  : 'bg-[#D91B73]'
                              : 'bg-slate-200 dark:bg-[#3B4296]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] pt-0.5">
                      {[
                        { ok: strength.checks.minLength, text: '8+ characters' },
                        { ok: strength.checks.uppercase, text: 'Uppercase letter' },
                        { ok: strength.checks.lowercase, text: 'Lowercase letter' },
                        { ok: strength.checks.number, text: 'Number (0-9)' },
                        { ok: strength.checks.special, text: 'Special character' },
                      ].map((rule) => (
                        <div
                          key={rule.text}
                          className={`flex items-center gap-1.5 ${
                            rule.ok
                              ? 'text-[#0891B2] dark:text-cyan-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {rule.ok ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <X className="w-3 h-3 shrink-0 opacity-60" />
                          )}
                          <span>{rule.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="signup-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    disabled={busy}
                    className="w-full pl-10 pr-11 py-2 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((s) => !s)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {confirmPassword.length > 0 && confirmPassword !== signupPassword && (
                  <p className="mt-1 text-xs text-[#D91B73] dark:text-pink-400">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-gradient-to-r from-[#D91B73] to-[#F05A28] text-white text-sm font-semibold hover:from-[#BE1563] hover:to-[#DC491B] transition-all shadow-sm disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>

              <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#155EEF] dark:text-blue-400 hover:underline"
                >
                  Sign in here
                </button>
              </p>
              </form>
            </div>
          )}

          {/* FORGOT PASSWORD FORM */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4" noValidate>
              {resetSuccess ? (
                <div className="p-4 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-cyan-900 dark:text-cyan-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0891B2]" />
                    <span>{resetSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full py-2 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-xs font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9]"
                  >
                    Return to Sign In
                  </button>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="reset-email"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Registered Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="reset-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        disabled={submitting}
                        className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#D9E2F5] dark:border-[#3B4296] bg-[#F3F6FE] dark:bg-[#1A1D4D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#155EEF]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-gradient-to-r from-[#155EEF] to-[#7C3AED] text-white text-sm font-semibold hover:from-[#1D4ED8] hover:to-[#6D28D9] transition-all shadow-sm disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    {submitting ? 'Sending Reset Link...' : 'Send Password Reset Link'}
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
