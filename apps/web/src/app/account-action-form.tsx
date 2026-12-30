"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

const API_URL = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";

type AccountAction =
  | "verify-email"
  | "resend-verification"
  | "request-password-reset"
  | "password-reset";

interface AccountActionFormProps {
  action: AccountAction;
}

export function AccountActionForm({ action }: AccountActionFormProps) {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const verificationStarted = useRef<string | null>(null);

  const submitVerification = useCallback(async (verificationToken: string) => {
    try {
      const response = await fetch(`${API_URL}/api/v1/auth/verify-email`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: verificationToken }),
      });
      if (!response.ok) {
        setError(await readApiError(response));
        return;
      }
      setMessage("Your email is verified. You can now sign in.");
    } catch {
      setError("Could not reach the API. Check that the backend is running.");
    }
  }, []);

  useEffect(() => {
    if (
      action === "verify-email" &&
      token &&
      verificationStarted.current !== token
    ) {
      verificationStarted.current = token;
      void submitVerification(token);
    }
  }, [action, submitVerification, token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSubmitting(true);

    const isReset = action === "password-reset";
    const endpoint = isReset
      ? "/api/v1/auth/password-reset/complete"
      : action === "request-password-reset"
        ? "/api/v1/auth/password-reset/request"
        : "/api/v1/auth/resend-verification";
    const body = isReset ? { token, password } : { email };

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(await readApiError(response));
        return;
      }
      if (isReset) {
        setMessage("Your password has been reset. You can sign in now.");
      } else if (action !== "request-password-reset") {
        setMessage(
          "If the account is eligible, we’ll send a verification email.",
        );
      } else {
        setMessage(
          "If an eligible account exists, we’ll send a password reset link.",
        );
      }
    } catch {
      setError("Could not reach the API. Check that the backend is running.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const title = {
    "verify-email": "Verify your email",
    "resend-verification": "Resend verification email",
    "request-password-reset": "Reset your password",
    "password-reset": "Choose a new password",
  }[action];
  const resetTokenMissing = action === "password-reset" && !token;
  const submitLabel = {
    "verify-email": "Send verification email",
    "resend-verification": "Send verification email",
    "request-password-reset": "Send reset link",
    "password-reset": "Reset password",
  }[action];

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-16">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {action === "verify-email" && token
            ? "We’re checking your one-time verification link."
            : action === "password-reset"
              ? "Choose a password with at least 12 characters."
              : "Enter your email. If the account is eligible, we’ll email the next steps."}
        </p>

        {resetTokenMissing ? (
          <p className="mt-5 text-sm text-slate-600" role="alert">
            This reset link is missing.{" "}
            <Link
              className="font-semibold text-indigo-700 hover:text-indigo-800"
              href="/forgot-password"
            >
              Request a new link
            </Link>
            .
          </p>
        ) : null}

        {!(action === "verify-email" && token) && !resetTokenMissing ? (
          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {action !== "password-reset" ? (
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">
                  Email
                </span>
                <input
                  autoComplete="email"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  maxLength={254}
                  onChange={(event) => setEmail(event.currentTarget.value)}
                  required
                  type="email"
                  value={email}
                />
              </label>
            ) : (
              <>
                <input name="token" type="hidden" value={token} />
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">
                    New password
                  </span>
                  <input
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    maxLength={128}
                    minLength={12}
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    required
                    type="password"
                    value={password}
                  />
                </label>
              </>
            )}

            <button
              className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Please wait..." : submitLabel}
            </button>
          </form>
        ) : null}

        {message ? (
          <p
            aria-live="polite"
            className="mt-5 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800"
            role="status"
          >
            {message}
          </p>
        ) : null}
        {error ? (
          <p
            aria-live="assertive"
            className="mt-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        <p className="mt-6 text-center text-sm text-slate-600">
          <Link
            className="font-semibold text-indigo-700 hover:text-indigo-800"
            href="/login"
          >
            Back to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}

async function readApiError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "object" &&
      body.error !== null &&
      "message" in body.error &&
      typeof body.error.message === "string"
    ) {
      return body.error.message;
    }
  } catch {
    return "The request could not be completed.";
  }
  return "The request could not be completed.";
}
