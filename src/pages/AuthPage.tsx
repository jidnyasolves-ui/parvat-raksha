import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  LogIn,
  Mail,
  Shield,
  UserPlus,
} from 'lucide-react';
import { AuthSplitLayout } from '../components/AuthSplitLayout';
import {
  loginUserApi,
  registerUserApi,
  requestPasswordResetApi,
  type AuthUserProfile,
} from '../lib/api';
import { setAppSessionToken, signInWithGoogle } from '../lib/firebase';
import type { PageId } from '../types/parvatraksha';

interface AuthPageProps {
  mode: 'login' | 'signup';
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onAuthenticated: (user: AuthUserProfile) => Promise<void>;
  onGoogleAuthenticated: () => Promise<void>;
  onContinueAsGuest: () => void;
  onNavigate: (page: PageId) => void;
}

type ActiveView = 'login' | 'signup' | 'forgot';

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.4Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.6C4.7 19.8 8.1 22 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H3C2.4 8.9 2 10.4 2 12s.4 3.1 1 4.5l3.3-2.6Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.3 2.6C7.1 7.7 9.3 5.9 12 5.9Z"
      />
    </svg>
  );
}

export function AuthPage({
  mode,
  onSwitchMode,
  onAuthenticated,
  onGoogleAuthenticated,
  onContinueAsGuest,
  onNavigate,
}: AuthPageProps) {
  const [view, setView] = useState<ActiveView>(mode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Sync external route mode changes cleanly (e.g. /login vs /signup)
  const effectiveView: ActiveView = view === 'forgot' ? 'forgot' : mode;

  const switchTab = (next: 'login' | 'signup') => {
    setError(null);
    setNotice(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setView(next);
    onSwitchMode(next);
  };

  const openForgotPassword = () => {
    setError(null);
    setNotice(null);
    setView('forgot');
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (effectiveView === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        effectiveView === 'signup'
          ? await registerUserApi({ name: name.trim(), email: email.trim(), password })
          : await loginUserApi({ email: email.trim(), password });
      setAppSessionToken(res.token);
      setNotice(
        effectiveView === 'signup'
          ? 'Account created. Opening your dashboard…'
          : 'Signed in successfully. Opening your dashboard…'
      );
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Please enter your account email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestPasswordResetApi(email.trim());
      setNotice(res.message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Automated password-reset email delivery is not configured on this server yet.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      setAppSessionToken(null);
      await signInWithGoogle();
      setNotice('Google sign-in verified. Loading dashboard…');
      await onGoogleAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      onNavigate={onNavigate}
      variant="user"
      eyebrow="Northeast India · Landslide Early Warning"
      headline="Predicting Risks. Protecting Lives."
      description="Explore risk maps and satellite imagery openly as a guest, or sign in to submit hazard reports with photos and GPS coordinates."
    >
      <div
        key={effectiveView}
        className="auth-fade-in bg-white border border-[#D9DED8] rounded-xl shadow-[0_12px_36px_rgba(24,61,50,0.06)] p-7 sm:p-8 space-y-5"
      >
        {/* Header */}
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#183D32]">
            {effectiveView === 'forgot'
              ? 'Reset Password'
              : effectiveView === 'signup'
                ? 'Create Account'
                : 'Welcome Back'}
          </h2>
          <p className="text-[13px] text-[#4B5B52] leading-relaxed">
            {effectiveView === 'forgot'
              ? 'Enter your email address to request account recovery guidance.'
              : effectiveView === 'signup'
                ? 'New accounts receive regular user access for reporting hazards and tracking verification.'
                : 'Sign in to submit field reports, upload photos, and manage alert preferences.'}
          </p>
        </div>

        {/* Segmented Tabs (Login / Sign Up) */}
        {effectiveView !== 'forgot' && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECE8DD] rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`h-9 rounded-md transition-all duration-150 whitespace-nowrap ${
                effectiveView === 'login'
                  ? 'bg-white text-[#183D32] shadow-sm'
                  : 'text-[#4B5B52] hover:text-[#183D32]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchTab('signup')}
              className={`h-9 rounded-md transition-all duration-150 whitespace-nowrap ${
                effectiveView === 'signup'
                  ? 'bg-white text-[#183D32] shadow-sm'
                  : 'text-[#4B5B52] hover:text-[#183D32]'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {/* Inline Feedback Messages */}
        {error && (
          <div
            role="alert"
            className="p-3 bg-[#FBF0F0] border border-[#C94040]/30 rounded-lg text-xs text-[#8E2424] flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 text-[#C94040] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="p-3 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-xs text-[#1F5437] flex items-start gap-2.5 leading-relaxed"
          >
            <CheckCircle2 className="w-4 h-4 text-[#3D9565] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {/* Forgot Password Sub-View */}
        {effectiveView === 'forgot' ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4 text-xs">
            <div>
              <label htmlFor="reset-email" className="block font-medium text-[#1D2B24] mb-1.5">
                Email Address
              </label>
              <input
                id="reset-email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 bg-[#477A5C] hover:bg-[#3A664C] disabled:opacity-55 text-white font-semibold text-[13.5px] rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              {submitting ? 'Checking recovery service…' : 'Request Reset Instructions'}
            </button>

            <p className="text-[11.5px] text-[#6C7B72] leading-relaxed">
              Note: Automated email delivery requires an SMTP, Resend, or SendGrid integration on the backend. Google Sign-In users recover passwords through Google.
            </p>

            <button
              type="button"
              onClick={() => switchTab('login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#477A5C] hover:text-[#183D32] pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Sign In
            </button>
          </form>
        ) : (
          <>
            {/* Email & Password Form */}
            <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
              {effectiveView === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block font-medium text-[#1D2B24] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    required
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full h-11 px-3.5 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block font-medium text-[#1D2B24] mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="auth-password" className="font-medium text-[#1D2B24]">
                    Password
                  </label>
                  {effectiveView === 'login' && (
                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="text-[11.5px] font-medium text-[#477A5C] hover:text-[#183D32] hover:underline whitespace-nowrap"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={effectiveView === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      effectiveView === 'signup' ? 'At least 8 characters' : 'Enter your password'
                    }
                    className="w-full h-11 pl-3.5 pr-11 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#6C7B72] hover:text-[#183D32] hover:bg-[#ECE8DD]/70 transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {effectiveView === 'signup' && (
                <div>
                  <label htmlFor="auth-confirm" className="block font-medium text-[#1D2B24] mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm"
                      required
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full h-11 pl-3.5 pr-11 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#6C7B72] hover:text-[#183D32] hover:bg-[#ECE8DD]/70 transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#183D32] hover:bg-[#214F41] disabled:opacity-55 text-[#F5F2E9] font-semibold text-[13.5px] rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {effectiveView === 'signup' ? (
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                )}
                {submitting
                  ? 'Please wait…'
                  : effectiveView === 'signup'
                    ? 'Create Regular Account'
                    : 'Sign In'}
              </button>
            </form>

            {/* Divider */}
            <div className="relative py-0.5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#D9DED8]" />
              </div>
              <div className="relative flex justify-center text-[11px] text-[#6C7B72]">
                <span className="bg-white px-2.5">or continue with</span>
              </div>
            </div>

            {/* Google + Continue as Guest */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogle()}
                className="w-full h-11 bg-white hover:bg-[#FAF8F2] disabled:opacity-55 border border-[#D9DED8] text-[#1D2B24] font-medium text-[13px] rounded-lg inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
              >
                <GoogleGlyph />
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={onContinueAsGuest}
                className="w-full h-11 bg-[#FAF8F2] hover:bg-[#ECE8DD] disabled:opacity-55 border border-[#D9DED8] text-[#183D32] font-semibold text-[13px] rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-[#477A5C]" aria-hidden="true" />
                <span>Continue as Guest</span>
              </button>
            </div>

            <p className="text-[11.5px] text-[#6C7B72] text-center leading-relaxed">
              Guests can explore risk maps, satellite imagery, published warnings, and public datasets.
            </p>
          </>
        )}

        {/* Separate Subtle Admin Login Link */}
        <div className="pt-4 border-t border-[#D9DED8]/75 flex items-center justify-between gap-2 text-[11.5px] text-[#6C7B72]">
          <span>
            {effectiveView === 'login' ? (
              <>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className="text-[#477A5C] font-semibold hover:text-[#183D32] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="text-[#477A5C] font-semibold hover:text-[#183D32] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('admin-login')}
            className="inline-flex items-center gap-1 text-[#6C7B72] hover:text-[#183D32] font-medium transition-colors whitespace-nowrap"
          >
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin Login</span>
          </button>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
