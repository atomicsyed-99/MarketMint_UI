import type { Message, Part, StagedAsset, UgcStoryboardsEvent, UgcShotsEvent, UgcRenderCompleteEvent } from "@/lib/stream-types";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4111";

export { BACKEND_URL };

/** A saved UGC creator (the "Cast") shown in the upload sheet's model picker. */
export type CastMember = {
  id: string;
  name: string;
  faceReferenceUrl?: string;
  gender?: string;
  accent?: string;
  age?: string;
};

/** Load the workspace's saved Cast creators for the model picker. */
export async function fetchCast(): Promise<CastMember[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/cowork/v3/cast`);
    if (!res.ok) return [];
    const json = await res.json();
    return (json.creators ?? []) as CastMember[];
  } catch {
    return [];
  }
}

/**
 * Upload a single model/asset image and get back a fetchable URL the chat turn
 * can attach. `role` is advisory metadata for the backend; the authoritative
 * model/product tag is set when the attachment is sent with the message.
 */
export async function uploadAsset(
  file: File,
  role: "model" | "product",
): Promise<{ url: string; key: string; contentType: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("role", role);
  const res = await fetch(`${BACKEND_URL}/cowork/v3/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => "Upload failed");
    throw new Error(msg || "Upload failed");
  }
  return (await res.json()) as { url: string; key: string; contentType: string };
}

export type ChatSummary = {
  id: string;
  title: string | null;
  last_updated: string | null;
};

/** List the user's chats (most-recent first) for the history sidebar. */
export async function fetchChats(): Promise<ChatSummary[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/cowork/chats/1/50`);
    if (!res.ok) return [];
    const json = await res.json();
    return (json.data ?? []).map((c: Record<string, unknown>) => ({
      id: c.id as string,
      title: (c.title as string) ?? null,
      last_updated: (c.last_updated as string) ?? null,
    }));
  } catch {
    return [];
  }
}

/** UGC buttons embed an action payload the user shouldn't see in the bubble. */
function stripHidden(text: string): string {
  return text.replace(/<hidden>[\s\S]*?<\/hidden>/g, "").trim();
}

/** Convert a persisted message's `content` array into renderable parts. */
function partsFromContent(content: unknown): Part[] {
  if (typeof content === "string") {
    const text = stripHidden(content);
    return text ? [{ type: "text", text }] : [];
  }
  if (!Array.isArray(content)) return [];
  const parts: Part[] = [];
  for (const p of content) {
    if (!p || typeof p !== "object") continue;
    const part = p as Record<string, unknown>;
    // Persisted media parts nest the url under `data` ({type, id, data:{url}});
    // streamed/legacy shapes may put it at the top level. Accept both.
    const data = (part.data as Record<string, unknown>) ?? part;
    const mediaUrl = typeof data.url === "string" ? data.url : "";
    const mediaId = (part.id as string) ?? (data.id as string) ?? "";

    if (part.type === "text" && typeof part.text === "string") {
      const text = stripHidden(part.text);
      if (text) parts.push({ type: "text", text });
    } else if (part.type === "reasoning" && typeof part.text === "string") {
      parts.push({ type: "reasoning", text: part.text });
    } else if (part.type === "image" && mediaUrl) {
      parts.push({ type: "image", data: { url: mediaUrl, id: mediaId } });
    } else if ((part.type === "video" || part.type === "final_video_output") && mediaUrl) {
      parts.push({ type: "video", data: { url: mediaUrl, id: mediaId } });
    } else if (
      (part.type === "ugc-storyboards" || part.type === "data-ugc-storyboards") &&
      Array.isArray(data.variants)
    ) {
      parts.push({ type: "ugc-storyboards", data: data as unknown as UgcStoryboardsEvent });
    } else if (
      (part.type === "ugc-shots" || part.type === "data-ugc-shots") &&
      Array.isArray(data.shots)
    ) {
      parts.push({ type: "ugc-shots", data: data as unknown as UgcShotsEvent });
    } else if (
      (part.type === "ugc-render-complete" ||
        part.type === "data-ugc-render-complete") &&
      typeof data.videoUrl === "string"
    ) {
      parts.push({
        type: "ugc-render-complete",
        data: data as unknown as UgcRenderCompleteEvent,
      });
    } else if (typeof part.text === "string" && part.text) {
      const text = stripHidden(part.text);
      if (text) parts.push({ type: "text", text });
    }
  }
  return parts;
}

/** Map a persisted message's attachments into displayable staged assets. */
function stagedAssetsFromRow(raw: unknown): StagedAsset[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const assets: StagedAsset[] = [];
  for (const a of raw) {
    if (!a || typeof a !== "object") continue;
    const rec = a as Record<string, unknown>;
    const url = typeof rec.url === "string" ? rec.url : "";
    if (!url) continue;
    const tag = typeof rec.tag === "string" ? rec.tag : "";
    const role: "model" | "product" = /model|person|face|portrait/i.test(tag)
      ? "model"
      : "product";
    let name = "";
    try {
      name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
    } catch {
      name = url.split("/").pop() || "";
    }
    assets.push({
      kind: "upload",
      role,
      url,
      name: name || (role === "model" ? "model" : "asset"),
      tag: role === "model" ? "model_image" : "product_image",
    });
  }
  return assets.length ? assets : undefined;
}

export type HeygenJobStatus = {
  id: string;
  chat_id: string;
  status: "submitted" | "polling" | "completed" | "failed";
  final_url?: string;
  error?: string;
};

/**
 * Poll the status of an async UGC render job. The finished video is delivered as a new DB
 * message (the live stream is gone by then), so the chat polls this until a terminal status
 * and then refetches history to surface the video + render-complete card. Returns null on
 * a transient/network error so the caller can simply retry on the next tick.
 */
export async function fetchHeygenJob(jobId: string): Promise<HeygenJobStatus | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/cowork/heygen-jobs/${jobId}`);
    if (!res.ok) return null;
    return (await res.json()) as HeygenJobStatus;
  } catch {
    return null;
  }
}

/** Load the persisted messages for a chat (used to restore history on open). */
export async function fetchChatMessages(chatId: string): Promise<Message[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/cowork/messages/${chatId}`);
    if (!res.ok) return [];
    const json = await res.json();
    const rows: Record<string, unknown>[] = json.messages ?? [];
    return rows
      .map((m) => ({
        id: (m.message_id as string) ?? (m.id as string),
        role: m.role === "ai" ? ("assistant" as const) : ("user" as const),
        parts: partsFromContent(m.content),
        createdAt: m.created_at ? new Date(m.created_at as string) : new Date(),
        attachments: stagedAssetsFromRow(m.attachments),
      }))
      .filter((m) => m.parts.length > 0 || (m.attachments?.length ?? 0) > 0);
  } catch {
    return [];
  }
}
