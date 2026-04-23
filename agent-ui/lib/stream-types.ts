/** All SSE event types emitted by the backend agent stream */

export type UtilityStep = {
  id: string;
  label?: string;
  title?: string;
  status: "running" | "completed" | "failed" | "skipped";
  error?: string;
  description?: string;
};

export type AgentUtilityEvent = {
  id: string;
  name: string;
  status: "running" | "completed" | "failed";
  category?: string;
  title?: string;
  description?: string;
  steps?: UtilityStep[];
  duration_ms?: number;
  error?: string;
};

export type ImageEvent = {
  url: string;
  id: string;
  tag?: string;
};

export type VideoEvent = {
  url: string;
  id: string;
  tag?: string;
};

export type ArtifactEvent = {
  id: string;
  kind: "html" | "markdown" | "code" | "json" | "csv" | "pdf" | "presentation";
  status: "loading" | "completed" | "failed";
  title: string;
  description?: string;
  url?: string;
  content?: string;
  error?: string;
};

export type SuggestionItem = {
  label: string;
  prompt: string;
};

/** A rendered part in a message */
export type Part =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "image"; data: ImageEvent }
  | { type: "video"; data: VideoEvent }
  | { type: "artifact"; data: ArtifactEvent }
  | { type: "agent-utility"; data: AgentUtilityEvent }
  | { type: "suggestions"; items: SuggestionItem[] }
  | { type: "error"; message: string };

export type Message = {
  id: string;
  role: "user" | "assistant";
  parts: Part[];
  createdAt: Date;
};
