"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

const API_URL = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";
const MAX_RECORDING_BYTES = 25 * 1024 * 1024;
const MAX_RECORDING_DURATION_SECONDS = 600;
const RECORDING_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/wav",
  "audio/mpeg",
] as const;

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
  recordings: RecordingSummary[];
  startedAt: string;
  completedAt: string | null;
  createdAt: string;
}

interface RecordingSummary {
  id: string;
  mimeType: string;
  byteSize: number;
  durationSeconds: number | null;
  retentionStatus: "AVAILABLE" | "DELETION_PENDING" | "DELETION_FAILED";
  createdAt: string;
}

interface RecordingDraft {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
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

function isRecordingSummary(value: unknown): value is RecordingSummary {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "mimeType" in value &&
    typeof value.mimeType === "string" &&
    "byteSize" in value &&
    typeof value.byteSize === "number" &&
    "durationSeconds" in value &&
    (typeof value.durationSeconds === "number" || value.durationSeconds === null) &&
    "retentionStatus" in value &&
    (value.retentionStatus === "AVAILABLE" ||
      value.retentionStatus === "DELETION_PENDING" ||
      value.retentionStatus === "DELETION_FAILED") &&
    "createdAt" in value &&
    typeof value.createdAt === "string"
  );
}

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
    "recordings" in value &&
    Array.isArray(value.recordings) &&
    value.recordings.every(isRecordingSummary) &&
    "startedAt" in value &&
    typeof value.startedAt === "string" &&
    "completedAt" in value &&
    (typeof value.completedAt === "string" || value.completedAt === null) &&
    "createdAt" in value &&
    typeof value.createdAt === "string"
  );
}

function isRecordingResponse(
  value: unknown,
): value is { recording: RecordingSummary } {
  return (
    typeof value === "object" &&
    value !== null &&
    "recording" in value &&
    isRecordingSummary(value.recording)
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

function formatDuration(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  return `${minutes}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getSupportedRecorderMimeType(): string | null {
  const preferredTypes = [
    "audio/webm;codecs=opus",
    "audio/ogg;codecs=opus",
    "audio/mp4",
    "audio/webm",
  ];
  return (
    preferredTypes.find((mimeType) =>
      MediaRecorder.isTypeSupported(mimeType),
    ) ?? null
  );
}

function normalizeAudioMimeType(value: string): string | null {
  const mediaType = value.split(";", 1)[0]?.trim().toLowerCase();
  const aliases: Record<string, (typeof RECORDING_MIME_TYPES)[number]> = {
    "audio/x-wav": "audio/wav",
    "audio/mp3": "audio/mpeg",
    "audio/m4a": "audio/mp4",
  };
  if (
    mediaType &&
    (RECORDING_MIME_TYPES as readonly string[]).includes(mediaType)
  ) {
    return mediaType;
  }
  if (mediaType && aliases[mediaType]) {
    return aliases[mediaType];
  }

  const extension = value.split(".").pop()?.toLowerCase();
  const extensionMimeTypes: Record<
    string,
    (typeof RECORDING_MIME_TYPES)[number]
  > = {
    webm: "audio/webm",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    mp4: "audio/mp4",
    m4a: "audio/mp4",
    wav: "audio/wav",
    mp3: "audio/mpeg",
  };
  return extension ? extensionMimeTypes[extension] ?? null : null;
}

function readAudioDurationSeconds(file: File): Promise<number> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    audio.preload = "metadata";
    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
    };
    audio.onloadedmetadata = () => {
      const duration = audio.duration;
      cleanup();
      if (!Number.isFinite(duration)) {
        reject(new Error("Audio duration is unavailable."));
        return;
      }
      resolve(Math.ceil(duration));
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error("Audio metadata could not be read."));
    };
    audio.src = objectUrl;
  });
}

function clearRecordingTimers(
  timeoutRef: { current: number | null },
  intervalRef: { current: number | null },
): void {
  if (timeoutRef.current !== null) {
    window.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }
  if (intervalRef.current !== null) {
    window.clearInterval(intervalRef.current);
    intervalRef.current = null;
  }
}

function stopMediaStream(
  streamRef: { current: MediaStream | null },
): void {
  streamRef.current?.getTracks().forEach((track) => track.stop());
  streamRef.current = null;
}

async function getApiErrorMessage(response: Response): Promise<string> {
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
    return "The recording request could not be completed.";
  }
  return "The recording request could not be completed.";
}

export default function DashboardPage() {
  const router = useRouter();
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [recordingSessionId, setRecordingSessionId] = useState<string | null>(
    null,
  );
  const [recordingDraft, setRecordingDraft] = useState<RecordingDraft | null>(
    null,
  );
  const [isRecording, setIsRecording] = useState(false);
  const [isUploadingRecording, setIsUploadingRecording] = useState(false);
  const [deletingRecordingId, setDeletingRecordingId] = useState<string | null>(
    null,
  );
  const [recordingMessage, setRecordingMessage] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const recordingTimeoutRef = useRef<number | null>(null);
  const elapsedIntervalRef = useRef<number | null>(null);
  const previewUrl = useMemo(
    () => (recordingDraft ? URL.createObjectURL(recordingDraft.blob) : null),
    [recordingDraft],
  );

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      clearRecordingTimers(recordingTimeoutRef, elapsedIntervalRef);
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      stopMediaStream(mediaStreamRef);
    };
  }, []);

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
        if (!scenariosResponse.ok) {
          throw new Error(
            `Could not load scenarios (${scenariosResponse.status}): ${await getApiErrorMessage(scenariosResponse)}`,
          );
        }
        if (!sessionsResponse.ok) {
          throw new Error(
            `Could not load session history (${sessionsResponse.status}): ${await getApiErrorMessage(sessionsResponse)}`,
          );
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
    if (isRecording || isUploadingRecording || recordingDraft) {
      setActionMessage(
        "Finish or discard the current recording before starting another session.",
      );
      return;
    }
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
      setRecordingSessionId(result.id);
      setRecordingDraft(null);
      setRecordingMessage("");
      setActionMessage("Session created. Allow microphone access to record.");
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

  async function handleStartRecording() {
    if (!recordingSessionId) {
      setRecordingMessage("Start or select a draft session first.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setRecordingMessage("Audio recording is not supported in this browser.");
      return;
    }

    setRecordingMessage("");
    setRecordingDraft(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const preferredType = getSupportedRecorderMimeType();
      const recorder = preferredType
        ? new MediaRecorder(stream, { mimeType: preferredType })
        : new MediaRecorder(stream);
      recordingChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };
      recorder.onerror = () => {
        stopMediaStream(mediaStreamRef);
        clearRecordingTimers(recordingTimeoutRef, elapsedIntervalRef);
        setIsRecording(false);
        setRecordingMessage("The browser could not record audio. Please try again.");
      };
      recorder.onstop = () => {
        clearRecordingTimers(recordingTimeoutRef, elapsedIntervalRef);
        stopMediaStream(mediaStreamRef);
        const mimeType = normalizeAudioMimeType(
          recorder.mimeType || preferredType || "",
        );
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || mimeType || undefined,
        });
        const durationSeconds = Math.min(
          MAX_RECORDING_DURATION_SECONDS,
          Math.max(
            1,
            Math.ceil((Date.now() - recordingStartedAtRef.current) / 1000),
          ),
        );
        recordingChunksRef.current = [];
        setIsRecording(false);
        if (!mimeType) {
          setRecordingMessage("This browser produced an unsupported audio format.");
          return;
        }
        if (blob.size === 0) {
          setRecordingMessage("No audio was captured. Please record again.");
          return;
        }
        if (blob.size > MAX_RECORDING_BYTES) {
          setRecordingMessage("The recording exceeds the 25 MB upload limit.");
          return;
        }
        setRecordingDraft({ blob, mimeType, durationSeconds });
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setElapsedSeconds(0);
      elapsedIntervalRef.current = window.setInterval(() => {
        setElapsedSeconds(
          Math.min(
            MAX_RECORDING_DURATION_SECONDS,
            Math.floor((Date.now() - recordingStartedAtRef.current) / 1000),
          ),
        );
      }, 1000);
      recordingTimeoutRef.current = window.setTimeout(
        stopRecording,
        MAX_RECORDING_DURATION_SECONDS * 1000,
      );
    } catch {
      stopMediaStream(mediaStreamRef);
      clearRecordingTimers(recordingTimeoutRef, elapsedIntervalRef);
      setIsRecording(false);
      setRecordingMessage(
        "Microphone access was unavailable. Check your browser permission and try again.",
      );
    }
  }

  function stopRecording() {
    clearRecordingTimers(recordingTimeoutRef, elapsedIntervalRef);
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      recorder.stop();
    }
  }

  async function handleAudioFileChange(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) {
      return;
    }
    if (file.size === 0 || file.size > MAX_RECORDING_BYTES) {
      setRecordingMessage("Choose an audio file smaller than 25 MB.");
      return;
    }

    const mimeType = normalizeAudioMimeType(file.type || file.name);
    if (!mimeType) {
      setRecordingMessage(
        "Choose a WebM, Ogg, MP4/M4A, WAV, or MP3 audio file.",
      );
      return;
    }

    try {
      const durationSeconds = await readAudioDurationSeconds(file);
      if (
        durationSeconds < 1 ||
        durationSeconds > MAX_RECORDING_DURATION_SECONDS
      ) {
        setRecordingMessage("Choose an audio recording of 10 minutes or less.");
        return;
      }
      setRecordingDraft({ blob: file, mimeType, durationSeconds });
      setRecordingMessage("");
    } catch {
      setRecordingMessage("The audio duration could not be read.");
    }
  }

  async function handleUploadRecording() {
    if (!recordingSessionId || !recordingDraft) {
      setRecordingMessage("Record or choose an audio file before uploading.");
      return;
    }

    setIsUploadingRecording(true);
    setRecordingMessage("");
    try {
      const response = await fetch(
        `${API_URL}/api/v1/sessions/${recordingSessionId}/recordings`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": recordingDraft.mimeType,
            "X-Recording-Duration-Seconds": String(
              recordingDraft.durationSeconds,
            ),
          },
          body: recordingDraft.blob,
        },
      );
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response));
      }

      const result: unknown = await response.json();
      if (!isRecordingResponse(result)) {
        throw new Error("The API returned invalid recording metadata.");
      }
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              sessions: current.sessions.map((session) =>
                session.id === recordingSessionId
                  ? {
                      ...session,
                      status: "RECORDING_UPLOADED",
                      recordings: [...session.recordings, result.recording],
                    }
                  : session,
              ),
            }
          : current,
      );
      setRecordingDraft(null);
      setRecordingSessionId(null);
      setRecordingMessage("Recording uploaded securely.");
    } catch (error) {
      setRecordingMessage(
        error instanceof Error
          ? error.message
          : "Could not upload the recording. Please try again.",
      );
    } finally {
      setIsUploadingRecording(false);
    }
  }

  async function handleDeleteRecording(
    sessionId: string,
    recordingId: string,
  ) {
    setDeletingRecordingId(recordingId);
    setRecordingMessage("");
    try {
      const response = await fetch(
        `${API_URL}/api/v1/recordings/${recordingId}`,
        {
          method: "DELETE",
          credentials: "include",
        },
      );
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response));
      }

      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              sessions: current.sessions.map((session) =>
                session.id === sessionId
                  ? {
                      ...session,
                      status:
                        session.status === "RECORDING_UPLOADED"
                          ? "DRAFT"
                          : session.status,
                      recordings: session.recordings.filter(
                        (recording) => recording.id !== recordingId,
                      ),
                    }
                  : session,
              ),
            }
          : current,
      );
      setRecordingMessage("Recording deleted.");
    } catch (error) {
      setRecordingMessage(
        error instanceof Error
          ? error.message
          : "Could not delete the recording. Please try again.",
      );
    } finally {
      setDeletingRecordingId(null);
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

  const recordingSession = state.sessions.find(
    (session) => session.id === recordingSessionId,
  );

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

        {recordingMessage && !recordingSession ? (
          <p
            aria-live="polite"
            className="rounded-lg bg-indigo-50 px-4 py-3 text-sm text-indigo-900"
            role="status"
          >
            {recordingMessage}
          </p>
        ) : null}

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
                  disabled={
                    isCreating ||
                    isRecording ||
                    isUploadingRecording ||
                    recordingDraft !== null ||
                    !selectedScenarioId
                  }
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
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {session.status === "DRAFT" ? (
                        <button
                          className="text-sm font-semibold text-indigo-700 hover:text-indigo-900 disabled:cursor-not-allowed disabled:opacity-50"
                          disabled={
                            isRecording ||
                            isUploadingRecording ||
                            recordingDraft !== null
                          }
                          onClick={() => {
                            setRecordingSessionId(session.id);
                            setRecordingDraft(null);
                            setRecordingMessage("");
                          }}
                          type="button"
                        >
                          Record response
                        </button>
                      ) : null}
                      {session.recordings.map((recording) => (
                        <div
                          className="flex flex-wrap items-center gap-2 text-xs text-slate-600"
                          key={recording.id}
                        >
                          <span>
                            Audio · {formatBytes(recording.byteSize)} ·{" "}
                            {recording.durationSeconds
                              ? formatDuration(recording.durationSeconds)
                              : "duration unknown"}
                          </span>
                          {recording.retentionStatus === "DELETION_PENDING" ? (
                            <span role="status">Deleting…</span>
                          ) : (
                            <button
                              className="font-semibold text-red-700 hover:text-red-900 disabled:opacity-50"
                              disabled={deletingRecordingId === recording.id}
                              onClick={() =>
                                void handleDeleteRecording(
                                  session.id,
                                  recording.id,
                                )
                              }
                              type="button"
                            >
                              {deletingRecordingId === recording.id
                                ? "Deleting..."
                                : recording.retentionStatus === "DELETION_FAILED"
                                  ? "Retry delete"
                                  : "Delete recording"}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>

        {recordingSession ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-700">
              Recording practice
            </p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">
              {recordingSession.scenario.title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Your microphone is used only after you start recording. Record up
              to 10 minutes; files are limited to 25 MB.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {!isRecording ? (
                <button
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={isUploadingRecording}
                  onClick={() => void handleStartRecording()}
                  type="button"
                >
                  {recordingDraft ? "Record again" : "Start recording"}
                </button>
              ) : (
                <button
                  className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                  onClick={stopRecording}
                  type="button"
                >
                  Stop recording
                </button>
              )}
              {isRecording ? (
                <p className="self-center text-sm font-medium text-slate-700" role="timer">
                  Recording: {formatDuration(elapsedSeconds)} / 10:00
                </p>
              ) : null}
              {!isRecording && !recordingDraft ? (
                <label className="self-center text-sm font-semibold text-indigo-700 hover:text-indigo-900">
                  Or choose an audio file
                  <input
                    accept="audio/webm,audio/ogg,audio/mp4,audio/wav,audio/mpeg,.m4a,.mp3"
                    className="sr-only"
                    disabled={isUploadingRecording}
                    onChange={(event) => void handleAudioFileChange(event)}
                    type="file"
                  />
                </label>
              ) : null}
            </div>

            {previewUrl ? (
              <div className="mt-5 space-y-3">
                <audio
                  className="w-full"
                  controls
                  src={previewUrl}
                >
                  Your browser does not support audio playback.
                </audio>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    disabled={isUploadingRecording}
                    onClick={() => void handleUploadRecording()}
                    type="button"
                  >
                    {isUploadingRecording ? "Uploading..." : "Upload recording"}
                  </button>
                  <button
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    disabled={isUploadingRecording}
                    onClick={() => setRecordingDraft(null)}
                    type="button"
                  >
                    Discard recording
                  </button>
                  <span className="text-xs text-slate-500">
                    {formatBytes(recordingDraft?.blob.size ?? 0)} ·{" "}
                    {formatDuration(recordingDraft?.durationSeconds ?? 0)}
                  </span>
                </div>
              </div>
            ) : null}
            {recordingMessage ? (
              <p
                aria-live="polite"
                className="mt-4 text-sm text-slate-700"
                role="status"
              >
                {recordingMessage}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  );
}
