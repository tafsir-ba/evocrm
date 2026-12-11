import Link from "next/link";

import { isGoogleAuthConfigured } from "@/auth.config";
import {
  isSameSiteCallbackPath,
  resolvePostLoginPath,
} from "@/lib/post-login-path";
import { AuthMethodDivider } from "@/components/auth/auth-method-divider";
import { CredentialsLoginForm } from "@/components/auth/credentials-login-form";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { IconLogo } from "@/lib/icons";

export const metadata = { title: "Sign in — EvoHome CRM" };

type LoginPageProps = {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
};

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  AccessDenied:
    "Google sign-in could not be completed. Try again or use email and password.",
  Configuration: "Sign-in is temporarily unavailable. Please try again later.",
  OAuthSignin: "Could not start Google sign-in. Please try again.",
  OAuthCallback: "Google sign-in was interrupted. Please try again.",
  Default: "Sign-in failed. Please try again.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { callbackUrl, error } = await searchParams;
  const redirectTo = resolvePostLoginPath(callbackUrl);
  const signupHref =
    callbackUrl && isSameSiteCallbackPath(callbackUrl)
      ? `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "/signup";
  const googleEnabled = isGoogleAuthConfigured();
  const authErrorMessage = error
    ? (AUTH_ERROR_MESSAGES[error] ?? AUTH_ERROR_MESSAGES.Default)
    : null;

  return (
    <div className="min-h-screen flex bg-white">
      <aside className="hidden lg:flex flex-col justify-between relative w-[44%] xl:w-[48%] overflow-hidden border-r border-[var(--color-line)]">
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=70"
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-tr from-[#0f172a]/55 via-[#0f172a]/15 to-transparent" />
        </div>

        <div className="relative p-10 z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-white"
            aria-label="EvoHome CRM"
          >
            <span
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg backdrop-blur-md"
              style={{ background: "rgba(255,255,255,0.18)" }}
            >
              <IconLogo size={20} />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-bold text-[15px] tracking-tight">EvoHome</span>
              <span className="text-[10.5px] tracking-[0.14em] uppercase opacity-80">
                CRM
              </span>
            </span>
          </Link>
        </div>

        <div className="relative p-10 z-10 text-white max-w-[460px]">
          <p className="text-[12px] uppercase tracking-[0.18em] font-semibold opacity-80 mb-3">
            Real estate workspace
          </p>
          <h2 className="text-[26px] font-bold leading-tight tracking-tight mb-2">
            Run your day from a single calm dashboard.
          </h2>
          <p className="text-[14px] opacity-85 leading-relaxed">
            Leads, properties, pipeline, activities and follow-up drips —
            in one operational space your team actually uses.
          </p>
        </div>
      </aside>

      <section className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[400px]">
          <Link
            href="/"
            className="lg:hidden inline-flex items-center gap-2.5 mb-8"
          >
            <span
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-white"
              style={{ background: "var(--color-brand-600)" }}
            >
              <IconLogo size={20} />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-bold text-[15px] text-[var(--color-ink)] tracking-tight">
                EvoHome
              </span>
              <span className="text-[10.5px] tracking-[0.14em] uppercase text-[var(--color-ink-faint)]">
                CRM
              </span>
            </span>
          </Link>

          <h1 className="text-[24px] font-bold text-[var(--color-ink)] tracking-tight">
            Welcome back
          </h1>
          <p className="text-[13.5px] text-[var(--color-ink-muted)] mt-1.5">
            {googleEnabled
              ? "Use Google or email/password to access your workspace."
              : "Sign in with your email and password to access your workspace."}
          </p>

          {authErrorMessage && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 text-[13px] text-[var(--color-danger-fg)]"
            >
              {authErrorMessage}
            </p>
          )}

          {googleEnabled && <GoogleSignInButton callbackUrl={redirectTo} />}

          {googleEnabled && <AuthMethodDivider label="Or with email" />}

          <div className={googleEnabled ? undefined : "mt-6"}>
            <CredentialsLoginForm callbackUrl={redirectTo} />
          </div>

          <p className="text-[12.5px] text-[var(--color-ink-muted)] mt-6 text-center">
            New to EvoHome?{" "}
            <Link
              href={signupHref}
              className="text-[var(--color-brand-700)] hover:underline focus-ring rounded"
            >
              Create an account
            </Link>
          </p>

          <p className="text-[11.5px] text-[var(--color-ink-faint)] mt-10 text-center">
            By signing in you agree to our Terms and Privacy Notice.
          </p>
        </div>
      </section>
    </div>
  );
}
