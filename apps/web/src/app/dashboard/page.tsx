"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

const API_URL = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";

interface IdentityUser {
  id: string;
  email: string;
}

interface PracticeScenario {
  id: string;
  slug: string;
  title: string;
  prompt: string;
  context: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
}

interface PracticeSession {
  id: string;
  status: string;
  scenario: PracticeScenario;
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

type DashboardState =
  | { status: "loading" }
  | {
      status: "ready";
      user: IdentityUser;
      scenarios: PracticeScenario[];
      sessions: PracticeSession[];
    }
  | { status: "error"; message: string };

function isIdentityUserResponse(
  value: unknown,
): value is { user: IdentityUser } {
  if (typeof value !== "object" || value === null || !("user" in value)) {
    return false;
  }
  const user = value.user;
  return (
    typeof user === "object" &&
    user !== null &&
    "id" in user &&
    typeof user.id === "string" &&
    "email" in user &&
    typeof user.email === "string"
  );
}

function isPracticeScenario(value: unknown): value is PracticeScenario {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "slug" in value &&
    typeof value.slug === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "prompt" in value &&
    typeof value.prompt === "string" &&
    "context" in value &&
    typeof value.context === "string" &&
    "difficulty" in value &&
    (value.difficulty === "BEGINNER" ||
      value.difficulty === "INTERMEDIATE" ||
      value.difficulty === "ADVANCED")
  );
}

function isPracticeSession(value: unknown): value is PracticeSession {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "status" in value &&
    typeof value.status === "string" &&
    "scenario" in value &&
    isPracticeScenario(value.scenario) &&
    "startedAt" in value &&
    typeof value.startedAt === "string" &&
    "completedAt" in value &&
    (typeof value.completedAt === "string" || value.completedAt === null) &&
    "createdAt" in value &&
    typeof value.createdAt === "string"
  );
}

function isScenarioListResponse(
  value: unknown,
): value is { data: PracticeScenario[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray(value.data) &&
    value.data.every(isPracticeScenario)
  );
}

function isSessionListResponse(
  value: unknown,
): value is { data: PracticeSession[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "data" in value &&
    Array.isArray(value.data) &&
    value.data.every(isPracticeSession)
  );
}

function formatStatus(status: string): string {
  return status.replaceAll("_", " ").toLowerCase();
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function DashboardPage() {
  const router = useRouter();
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const userResponse = await fetch(`${API_URL}/api/v1/auth/me`, {
          credentials: "include",
          cache: "no-store",
        });
        if (userResponse.status === 401) {
          router.replace("/login");
          return;
        }
        if (!userResponse.ok) {
          throw new Error("Could not verify your session.");
        }

        const userResult: unknown = await userResponse.json();
        if (!isIdentityUserResponse(userResult)) {
          throw new Error("The API returned an invalid session response.");
        }

        const [scenariosResponse, sessionsResponse] = await Promise.all([
          fetch(`${API_URL}/api/v1/scenarios?page=1&pageSize=50`, {
            credentials: "include",
            cache: "no-store",
          }),
          fetch(`${API_URL}/api/v1/sessions?page=1&pageSize=20`, {
            credentials: "include",
            cache: "no-store",
          }),
        ]);
        if (
          scenariosResponse.status === 401 ||
          sessionsResponse.status === 401
        ) {
          router.replace("/login");
          return;
        }
        if (!scenariosResponse.ok || !sessionsResponse.ok) {
          throw new Error("Could not load scenarios or session history.");
        }

        const [scenarioResult, sessionResult]: [unknown, unknown] =
          await Promise.all([
            scenariosResponse.json(),
            sessionsResponse.json(),
          ]);
        if (
          !isScenarioListResponse(scenarioResult) ||
          !isSessionListResponse(sessionResult)
        ) {
          throw new Error("The API returned invalid practice data.");
        }

        if (active) {
          setState({
            status: "ready",
            user: userResult.user,
            scenarios: scenarioResult.data,
            sessions: sessionResult.data,
          });
          setSelectedScenarioId(scenarioResult.data[0]?.id ?? "");
        }
      } catch (error) {
        if (active) {
          setState({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "Could not load your practice dashboard.",
          });
        }
      }
    }

    void loadDashboard();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleStartSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedScenarioId) {
      setActionMessage("Choose a scenario before starting.");
      return;
    }

    setIsCreating(true);
    setActionMessage("");
    try {
      const response = await fetch(`${API_URL}/api/v1/sessions`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: selectedScenarioId }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error("Could not start this practice session.");
      }

      const result: unknown = await response.json();
      if (!isPracticeSession(result)) {
        throw new Error("The API returned an invalid session response.");
      }

      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              sessions: [
                result,
                ...current.sessions.filter((session) => session.id !== result.id),
              ],
            }
          : current,
      );
      setActionMessage("Session created. Recording is the next step.");
    } catch (error) {
      setActionMessage(
        error instanceof Error
          ? error.message
          : "Could not reach the API to start a session.",
      );
    } finally {
      setIsCreating(false);
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch(`${API_URL}/api/v1/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        setActionMessage("Sign out failed. Please try again.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setActionMessage("Could not reach the API to sign out.");
    }
  }

  if (state.status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-slate-600" role="status">
          Checking your session...
        </p>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-red-700" role="alert">
          {state.message} Check that the API is running.
        </p>
      </main>
    );
  }

  return (
    <main className="flex flex-1 justify-center bg-slate-50 px-6 py-10">
      <div className="w-full max-w-5xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-indigo-600">
              Your learning space
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="mt-1 text-slate-600">{state.user.email}</p>
          </div>
          <button
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => void handleLogout()}
            type="button"
          >
            Sign out
          </button>
        </header>

        <section className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-semibold text-slate-900">
              Start a speaking practice
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Choose a scenario and create a draft practice session.
            </p>
            {state.scenarios.length === 0 ? (
              <p className="mt-6 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
                No active scenarios are available yet. Seed the scenario catalog
                and try again.
              </p>
            ) : (
              <form className="mt-6 space-y-5" onSubmit={handleStartSession}>
                <label className="block">
                          <span className="text-sm font-medium text-slate-700">
                    Scenario
                  </span>
                  <select
                    className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    onChange={(event) =>
                      setSelectedScenarioId(event.currentTarget.value)
                    }
                    value={selectedScenarioId}
                  >
                    {state.scenarios.map((scenario) => (
                      <option key={scenario.id} value={scenario.id}>
                        {scenario.title}
                      </option>
                    ))}
                  </select>
                </label>
                {state.scenarios
                  .filter((scenario) => scenario.id === selectedScenarioId)
                  .map((scenario) => (
                    <div
                      className="rounded-xl bg-slate-50 p-4"
                      key={scenario.id}
                    >
                      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                        {scenario.context} · {scenario.difficulty.toLowerCase()}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-700">
                        {scenario.prompt}
                      </p>
                    </div>
                  ))}
                <button
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isCreating || !selectedScenarioId}
                  type="submit"
                >
                  {isCreating ? "Starting..." : "Start practice"}
                </button>
                {actionMessage ? (
                  <p
                    className="text-sm text-slate-700"
                    role="status"
                    aria-live="polite"
                  >
                    {actionMessage}
                  </p>
                ) : null}
              </form>
            )}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  Session history
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Your recent practice sessions.
                </p>
              </div>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-semibold text-indigo-700">
                {state.sessions.length}
              </span>
            </div>
            {state.sessions.length === 0 ? (
              <p className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                Your sessions will appear here after you start practicing.
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {state.sessions.map((session) => (
                  <li className="py-4 first:pt-0 last:pb-0" key={session.id}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-medium text-slate-900">
                          {session.scenario.title}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {formatDate(session.createdAt)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                        {formatStatus(session.status)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}
