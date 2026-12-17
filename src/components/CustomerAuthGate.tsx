import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck, UserCheck, UserPlus } from 'lucide-react';
import type { CustomerAuthResponse } from '../types.ts';

interface CustomerAuthGateProps {
  mode?: 'order_gate' | 'standalone';
  initialTab?: 'login' | 'register';
  onAuthenticated: (auth: CustomerAuthResponse) => void;
  onCancel?: () => void;
}

export function CustomerAuthGate({
  mode = 'order_gate',
  initialTab = 'login',
  onAuthenticated,
  onCancel,
}: CustomerAuthGateProps) {
  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [city, setCity] = useState('Pune');
  const [pincode, setPincode] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!loginEmail.trim() || !loginPassword) {
      setError('Please enter your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to sign in.');
      }
      onAuthenticated(data as CustomerAuthResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !phone.trim() || !registerEmail.trim()) {
      setError('Full Name, Contact Number, and Email Address are required.');
      return;
    }
    if (registerPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (registerPassword !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: registerEmail.trim(),
          city: city.trim() || 'Pune',
          pincode: pincode.trim(),
          password: registerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to create account.');
      }
      onAuthenticated(data as CustomerAuthResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left info panel explaining why login/register is required */}
        <section className="lg:col-span-5 rounded-3xl bg-[#252525] p-7 text-white shadow-sm">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FF684A] text-white">
            <Lock className="h-5 w-5" />
          </div>
          <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-[#FFD166]">
            {mode === 'order_gate' ? 'Account Required Before Ordering' : 'WEAVER Customer Account'}
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {mode === 'order_gate'
              ? 'Sign in or register to start your order'
              : 'Save your details & track every print'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/75">
            {mode === 'order_gate'
              ? 'Creating or logging into a WEAVER account is required before placing an order. All your contact info, shipping addresses, and order history stay saved every time you log in.'
              : 'Sign in or create an account to unlock ordering, auto-fill your saved address, and view every print order in one place.'}
          </p>

          <ul className="mt-6 space-y-3 text-sm text-white/85">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8CC9B5]" />
              <span>Your name, phone, city, PIN code, and shipping address auto-fill on future orders.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8CC9B5]" />
              <span>Every custom 3D print request and quotation stays saved under your account.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#8CC9B5]" />
              <span>Access live 8-stage progress, uploaded files, and payment links anytime.</span>
            </li>
          </ul>

          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="mt-7 inline-flex items-center rounded-xl border border-white/20 px-4 py-2 text-xs font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
            >
              Back to Home
            </button>
          )}
        </section>

        {/* Right Auth Card */}
        <section className="lg:col-span-7 rounded-3xl border border-[#252525]/10 bg-white p-6 sm:p-8 shadow-sm">
          <div
            role="tablist"
            aria-label="Account authentication options"
            className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F4EFE6] p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                tab === 'login'
                  ? 'bg-[#252525] text-white shadow-sm'
                  : 'text-[#252525]/70 hover:text-[#252525]'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                tab === 'register'
                  ? 'bg-[#FF684A] text-white shadow-sm'
                  : 'text-[#252525]/70 hover:text-[#252525]'
              }`}
            >
              Register New Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="mt-6 space-y-5">
              <div>
                <label htmlFor="auth-login-email" className="block text-sm font-medium text-[#252525]">
                  Email Address <span className="text-[#FF684A]">*</span>
                </label>
                <input
                  id="auth-login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-login-password"
                  className="block text-sm font-medium text-[#252525]"
                >
                  Password <span className="text-[#FF684A]">*</span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="auth-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 pr-11 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#252525]/60 hover:text-[#252525] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#FF684A] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#e8573b] disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? 'Signing in...'
                  : mode === 'order_gate'
                    ? 'Login & Unlock Order Form'
                    : 'Login to My Account'}
              </button>

              <p className="text-center text-xs text-[#252525]/65">
                New to WEAVER?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError(null);
                  }}
                  className="font-semibold text-[#FF684A] underline-offset-4 hover:underline cursor-pointer"
                >
                  Register an account to order
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="auth-reg-name" className="block text-sm font-medium text-[#252525]">
                    Full Name <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="auth-reg-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Kulkarni"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-phone" className="block text-sm font-medium text-[#252525]">
                    Phone / WhatsApp <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="auth-reg-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-email" className="block text-sm font-medium text-[#252525]">
                    Email Address <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="auth-reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={registerEmail}
                    onChange={(e) => setRegisterEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-city" className="block text-sm font-medium text-[#252525]">
                    City
                  </label>
                  <input
                    id="auth-reg-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Pune"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-reg-pin" className="block text-sm font-medium text-[#252525]">
                    PIN Code
                  </label>
                  <input
                    id="auth-reg-pin"
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="411038"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 font-mono text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-reg-password"
                    className="block text-sm font-medium text-[#252525]"
                  >
                    Password <span className="text-[#FF684A]">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 pr-11 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#252525]/60 hover:text-[#252525] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-reg-confirm"
                    className="block text-sm font-medium text-[#252525]"
                  >
                    Confirm Password <span className="text-[#FF684A]">*</span>
                  </label>
                  <input
                    id="auth-reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-1.5 w-full rounded-xl border border-[#252525]/15 bg-[#F4EFE6]/40 px-4 py-3 text-sm text-[#252525] focus:border-[#FF684A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#FF684A] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#e8573b] disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? 'Creating account...'
                  : mode === 'order_gate'
                    ? 'Register & Start Ordering'
                    : 'Create Account'}
              </button>

              <p className="text-center text-xs text-[#252525]/65">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError(null);
                  }}
                  className="font-semibold text-[#FF684A] underline-offset-4 hover:underline cursor-pointer"
                >
                  Sign in instead
                </button>
              </p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
