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
  /** Set by async tools (e.g. ugcVideoRender) so the FE can poll the background job. */
  jobId?: string;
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

/** UGC pipeline: one storyboard script beat (Hook→Problem→Solution→USP→CTA). */
export type UgcBeat = {
  beat: string;
  type: "aroll" | "broll";
  duration_sec: number;
  vo_text: string;
  callout?: string;
  motion_prompt?: string;
};

export type UgcStoryboardVariant = {
  variant: number;
  title: string;
  hook_style: string;
  duration_sec: number;
  ratio?: string;
  tone?: string;
  voice?: { gender?: string; accent?: string; age?: string; speed?: number };
  beats: UgcBeat[];
};

/** `data-ugc-storyboards` — stage 1: the side-by-side storyboard picker. */
export type UgcStoryboardsEvent = {
  id: string;
  storyboard_set_key: string;
  product?: string;
  /** "pick" = fresh set of 3; "revised" = a single updated variant. */
  mode?: "pick" | "revised";
  variants: UgcStoryboardVariant[];
};

export type UgcShot = {
  ref_id: string;
  role: string;
  prompt?: string;
  url?: string;
  status: "completed" | "failed";
};

/** `data-ugc-shots` — stage 2: the rendered shot grid awaiting approval. */
export type UgcShotsEvent = {
  id: string;
  storyboard_set_key: string;
  variant: number;
  title?: string;
  shots: UgcShot[];
};

/**
 * `data-ugc-render-complete` — posted when an async UGC render finishes. Carries the
 * finished video plus the context the save-to-Cast / edit buttons need. `presenterUnsaved`
 * is false when the render reused a saved Cast creator (so we skip the "save" offer).
 */
export type UgcRenderCompleteEvent = {
  id: string;
  videoId: string;
  videoUrl: string;
  label?: string;
  aspectRatio?: string;
  jobId: string;
  storyboardSetKey?: string;
  variant?: number;
  presenterUnsaved: boolean;
  presenterName?: string;
  /** Beats of the rendered video — powers the per-shot "redo" edit buttons. */
  beats?: { beat: string; type: "aroll" | "broll" }[];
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
  | { type: "ugc-storyboards"; data: UgcStoryboardsEvent }
  | { type: "ugc-shots"; data: UgcShotsEvent }
  | { type: "ugc-render-complete"; data: UgcRenderCompleteEvent }
  | { type: "error"; message: string };

/**
 * An image staged in the upload sheet and attached to a chat turn. `kind:"upload"`
 * items become real chat attachments (sent as {url, tag}); `kind:"cast"` items are a
 * saved creator pick that rides as a text directive instead of a re-uploaded image.
 */
export type StagedAsset = {
  kind: "upload" | "cast";
  role: "model" | "product";
  url: string;
  name: string;
  tag?: "model_image" | "product_image";
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  parts: Part[];
  createdAt: Date;
  /** Model/asset images shown as chips/thumbnails on a user turn. */
  attachments?: StagedAsset[];
};

/** Options carried alongside a sent message (hidden UGC payloads, staged assets). */
export type SendOpts = {
  hidden?: Record<string, unknown>;
  assets?: StagedAsset[];
};
