import { auth, emulated } from '../firebase';
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { localMode, emails, mode } from '../services/cloud';
import { createSeedState } from '../data/seedData';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import { ROLE_META, type UserRole } from '../types/models';
import { cn } from '../utils/format';

const ROLE_ORDER: UserRole[] = ['corporate_admin', 'mine_manager', 'safety_officer', 'regulator'];

export function LoginPage() {
  return localMode ? <PracticeLogin /> : <Access />;
}
function PracticeLogin() {
  const app = useApp();
  return <Access practice={app} />;
}
function Access({ practice }: { practice?: ReturnType<typeof useApp> }) {
  const [state] = useState(() => practice?.state ?? createSeedState());
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  async function login(google = false) {
    lock(true);
    fail('');
    try {
      if (google) await signInWithPopup(auth, new GoogleAuthProvider());
      else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      const code = (e as { code: string }).code;
      fail(
        code === 'auth/invalid-credential'
          ? 'Check your email and password.'
          : code === 'auth/unauthorized-domain'
            ? 'Authorize this domain in Firebase Authentication settings.'
            : 'Sign-in failed · ' + code,
      );
    } finally {
      lock(false);
    }
  }
  const { notify } = useUi();
  const navigate = useNavigate();

  const [email, setEmail] = useState(localMode ? 'anita.rao@mineguard.demo' : '');
  const [password, setPassword] = useState(localMode ? 'demo' : '');
  const [show, toggle] = useState(false);

  const handleRoleEntry = (role: UserRole) => {
    if (!practice) {
      setEmail(emails[role]);
      setPassword('');
      fail('');
      document.querySelector<HTMLInputElement>('#password')?.focus();
      return;
    }
    const user = practice.loginAsRole(role);
    notify('Session Initialized', `Signed in as ${user.name} · ${ROLE_META[role].label}`, 'success');
    navigate(ROLE_META[role].homePath);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!practice) {
      void login();
      return;
    }
    if (password !== 'demo') return notify('Demo password', 'Enter demo or choose a role below.', 'warning');
    const user = practice.loginWithEmail(email);
    if (!user) {
      notify(
        'Account Not Found',
        'Select one of the demo role credentials below or enter a seeded demo email.',
        'error',
      );
      return;
    }
    notify('Signed In', `${user.name} (${ROLE_META[user.role].label})`, 'success');
    navigate(ROLE_META[user.role].homePath);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-limestone text-carbon">
      {/* Left cinematic architectural photography panel */}
      <div className="relative lg:col-span-6 xl:col-span-7 min-h-[260px] lg:min-h-screen overflow-hidden bg-carbon flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <img
          src="/images/login-mine.jpg"
          alt="Stepped open-cast coal mine benches at dawn"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-95"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(24,26,23,0.72) 0%, rgba(24,26,23,0.08) 40%, rgba(24,26,23,0.88) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <BrandLogo variant="light" />
          <div className="hidden sm:flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-limestone-200 border border-white/25 px-3 py-1.5 bg-carbon/40">
            <span className="w-1.5 h-1.5 bg-ember rounded-full" />
            <span>23.7461° N / 86.4212° E</span>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65 }}
          className="relative z-10 max-w-2xl mt-16 lg:mt-0"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-ember mb-3">
            Intelligent Mining Governance &amp; Compliance System
          </p>
          <h1 className="font-display text-5xl sm:text-6xl xl:text-8xl font-bold uppercase text-paper leading-[0.9] tracking-[-0.02em]">
            Every site.
            <br />
            Every standard.
            <br />
            <span className="text-ember">Every shift.</span>
          </h1>
          <p className="hidden sm:block mt-5 text-sm sm:text-base text-limestone-200/90 max-w-xl leading-relaxed">
            Follow field reports from first observation to verified closure across the coal network.
          </p>

          <div className="mt-8 pt-6 border-t border-white/20 hidden sm:grid grid-cols-3 gap-6 font-mono">
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-paper tabular-nums leading-none">
                {state.mines.length}
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-limestone-300 mt-1">
                Active Collieries
              </div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-paper tabular-nums leading-none">
                {state.zones.length}
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-limestone-300 mt-1">
                Monitored Zones
              </div>
            </div>
            <div>
              <div className="font-display text-3xl sm:text-4xl font-bold text-ember tabular-nums leading-none">
                {state.subsidiaries.length}
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-limestone-300 mt-1">
                Subsidiaries
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Right clean Swiss editorial sign-in surface */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center p-6 sm:p-10 lg:p-12 xl:px-16 xl:py-8 bg-paper">
        <div className="max-w-md w-full mx-auto">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-limestone-600 mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-ember" />
            <span>
              {practice ? 'Local practice' : emulated ? 'Firebase emulator' : 'Firebase authentication'}
            </span>
          </div>
          <h2 className="font-display text-4xl font-bold uppercase tracking-tight text-carbon leading-none">
            Sign in
          </h2>
          <p className="text-sm text-carbon/70 mt-2">
            {practice
              ? 'Isolated demo on this device.'
              : 'Enter your assigned credentials or use a linked Google account.'}
          </p>

          <form onSubmit={handleFormSubmit} className="mt-6 space-y-3.5">
            <div className="relative">
              <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-carbon/70 mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-limestone-50 border border-carbon/20 px-3.5 py-2.5 text-sm text-carbon focus:outline-none focus:border-ember transition-colors"
              />
            </div>
            <div className="relative">
              <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-carbon/70 mb-1.5">
                {practice ? 'Password · use demo' : 'Password'}
              </label>
              <input
                id="password"
                type={show ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-limestone-50 border border-carbon/20 px-3.5 py-2.5 text-sm text-carbon focus:outline-none focus:border-ember transition-colors"
              />
              <button
                type="button"
                aria-label={show ? 'Hide password' : 'Show password'}
                className="absolute right-3 bottom-3"
                onClick={() => toggle(!show)}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <button
              disabled={busy}
              type="submit"
              className="w-full bg-carbon text-paper py-3 px-4 text-xs font-semibold uppercase tracking-[0.16em] hover:bg-ember transition-colors flex items-center justify-center gap-2"
            >
              <span>Sign In to Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {error && (
              <p role="alert" className="text-sm text-critical">
                {error}
              </p>
            )}
          </form>
          {!practice && (
            <button
              className="w-full mt-3 py-3 text-sm font-bold border border-carbon/30 hover:bg-limestone"
              disabled={busy}
              onClick={() => login(true)}
            >
              Continue with Google
            </button>
          )}

          {/* Demo Role Access Matrix */}
          <div className="mt-5 pt-4 hairline-t">
            <div className="flex items-center justify-between mb-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-carbon font-semibold">
                {practice ? 'One-click demo access' : 'Fill account email'}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-limestone-500">
                {practice ? 'Local only' : 'Password required'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {ROLE_ORDER.map((role) => {
                const meta = ROLE_META[role];
                const user = state.users.find((u) => u.role === role);
                return (
                  <button
                    key={role}
                    onClick={() => handleRoleEntry(role)}
                    className={cn(
                      'group text-left p-3.5 border border-carbon/15 bg-limestone-50 hover:border-ember hover:bg-white transition-all flex flex-col justify-between min-h-[104px]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-ember font-semibold">
                        {meta.badge}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-limestone-500 group-hover:text-ember group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <div className="mt-2">
                      <div className="font-display text-xl font-bold uppercase leading-none text-carbon">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-limestone-600 mt-1 truncate">
                        {practice ? user?.name : emails[role]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="mt-5 font-mono text-[10px] text-limestone-500 leading-relaxed">
              <button className="link" onClick={() => mode(!localMode)}>
                {practice ? 'Return to Firebase login →' : 'Open isolated local practice →'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
