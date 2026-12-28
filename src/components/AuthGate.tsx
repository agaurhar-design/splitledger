"use client";

import { useState } from "react";
import { ArrowRight, Check, Lock } from "lucide-react";

interface AuthGateProps {
  isFirebaseConfigured: boolean;
  error: string | null;
  busy: boolean;
  onGoogleSignIn: () => Promise<void>;
  onEmailAuth: (mode: "signin" | "signup", email: string, password: string, name: string) => Promise<void>;
  onContinueLocal: () => void;
}

export function AuthGate({
  isFirebaseConfigured,
  error,
  busy,
  onGoogleSignIn,
  onEmailAuth,
  onContinueLocal,
}: AuthGateProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onEmailAuth(mode, email.trim(), password, name.trim());
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] grid lg:grid-cols-12">
      {/* Left editorial ledger column */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between p-12 border-r border-[var(--border-hairline)] bg-[#F2F0EA]">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded bg-[var(--ink-primary)] flex items-center justify-center text-white text-xs font-semibold tracking-tight">
            SL
          </div>
          <span className="text-sm font-semibold tracking-tight">SplitLedger</span>
        </div>

        <div className="max-w-lg space-y-8">
          <div className="space-y-4">
            <h1 className="font-display text-5xl leading-[1.08] tracking-tight text-[var(--ink-primary)]">
              Shared expenses, settled without rounding drift.
            </h1>
            <p className="text-[15px] leading-relaxed text-[var(--ink-secondary)]">
              A calm, double-entry-minded ledger for flatmates, trips, and couples.
              Split by equal, exact, percentage, shares, or adjustments—then collapse
              tangled group debts into the fewest transfers.
            </p>
          </div>

          {/* Real sample ledger table preview (not marketing card slop) */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              <span>Sample simplification · North Goa</span>
              <span>3 → 2 transfers</span>
            </div>
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              <div className="px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-[var(--ink-primary)]">Rohan pays You</p>
                  <p className="text-xs text-[var(--ink-muted)]">Villa + dinner net balance</p>
                </div>
                <span className="tabular-nums font-medium text-[var(--owed-fg)]">₹3,240.00</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-[var(--ink-primary)]">Ananya pays You</p>
                  <p className="text-xs text-[var(--ink-muted)]">Direct after fuel offset</p>
                </div>
                <span className="tabular-nums font-medium text-[var(--owed-fg)]">₹1,860.00</span>
              </div>
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-[13px] text-[var(--ink-secondary)]">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[var(--owed-fg)] shrink-0" />
              Integer paise / cent math
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[var(--owed-fg)] shrink-0" />
              Multi-currency isolation
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[var(--owed-fg)] shrink-0" />
              Firebase Auth &amp; Firestore
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[var(--owed-fg)] shrink-0" />
              RFC-4180 CSV export
            </li>
          </ul>
        </div>

        <p className="text-xs text-[var(--ink-muted)]">
          Clean-room expense ledger · Built for real-world group settlements
        </p>
      </div>

      {/* Right auth column */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm mx-auto space-y-6">
          <div className="flex lg:hidden items-center gap-2.5 mb-2">
            <div className="h-7 w-7 rounded bg-[var(--ink-primary)] flex items-center justify-center text-white text-xs font-semibold">
              SL
            </div>
            <span className="text-sm font-semibold tracking-tight">SplitLedger</span>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display text-3xl tracking-tight">
              {mode === "signin" ? "Sign in to your ledger" : "Create your account"}
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              {isFirebaseConfigured
                ? "Sync groups, expenses, and settlements securely via Firebase."
                : "Connect Firebase keys in .env.local for live Google Sign-In, or open the local workspace right away."}
            </p>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded border border-[#f5c2c0] bg-[#fef2f2] text-xs text-[var(--danger-fg)]">
              {error}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={busy || !isFirebaseConfigured}
              onClick={onGoogleSignIn}
              className="w-full h-10 px-4 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition-colors duration-150 flex items-center justify-center gap-2.5 text-sm font-medium text-[var(--ink-primary)] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border-hairline)]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-[var(--bg-canvas)] px-2 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  or with email
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <div className="space-y-1">
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--ink-secondary)]">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full h-10 px-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm focus:border-[var(--ink-primary)] outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--ink-secondary)]">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm focus:border-[var(--ink-primary)] outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--ink-secondary)]">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-10 px-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm focus:border-[var(--ink-primary)] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy || !isFirebaseConfigured}
                className="w-full h-10 px-4 rounded bg-[var(--ink-primary)] hover:bg-[#2b2b29] text-white text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy
                  ? "Signing in..."
                  : mode === "signin"
                    ? "Sign in"
                    : "Create account"}
              </button>
            </form>

            <div className="text-center text-xs text-[var(--ink-secondary)]">
              {mode === "signin" ? (
                <>
                  New to SplitLedger?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("signup")}
                    className="font-medium text-[var(--ink-primary)] underline underline-offset-2"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => setMode("signin")}
                    className="font-medium text-[var(--ink-primary)] underline underline-offset-2"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5">
            <button
              type="button"
              onClick={onContinueLocal}
              className="w-full h-10 px-4 rounded border border-[var(--border-hairline)] bg-[#F2F0EA] hover:bg-[#eae7df] text-sm font-medium text-[var(--ink-primary)] flex items-center justify-center gap-2 transition-colors duration-150"
            >
              Open local workspace
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <p className="text-[11px] text-[var(--ink-muted)] flex items-center justify-center gap-1.5 text-center">
              <Lock className="h-3 w-3 shrink-0" />
              {isFirebaseConfigured
                ? "Local workspace keeps data only in this browser."
                : "Firebase env vars not detected yet — local preview works offline."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
