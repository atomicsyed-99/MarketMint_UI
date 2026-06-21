"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import { BACKEND_URL, fetchChatMessages, fetchHeygenJob } from "@/lib/api";
import type { Message, Part, SendOpts, AgentUtilityEvent, ImageEvent, VideoEvent, ArtifactEvent, SuggestionItem, UgcStoryboardsEvent, UgcShotsEvent, UgcRenderCompleteEvent } from "@/lib/stream-types";
import MessageList from "./message-list";
import ChatInput from "./chat-input";
import Header from "./header";

export default function ChatPage({ chatId }: { chatId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // Mirror of isStreaming for async callbacks (closures capture stale state).
  const isStreamingRef = useRef(false);
  // Background UGC render jobs we're polling, by job id (idempotent; cleared on chat change).
  const activeJobsRef = useRef<Set<string>>(new Set());
  // Set when a reconcile is requested mid-stream; flushed when the stream ends.
  const pendingReconcileRef = useRef(false);
  // Always holds the current chatId so async callbacks can detect a chat switch and avoid
  // clobbering the new chat with a stale chat's history.
  const chatIdRef = useRef(chatId);
  chatIdRef.current = chatId;

  // Restore persisted history when opening a chat. Don't clobber an in-progress
  // new chat (empty history) — only hydrate when there are stored messages.
  useEffect(() => {
    let cancelled = false;
    fetchChatMessages(chatId).then((history) => {
      if (!cancelled && history.length > 0) setMessages(history);
    });
    return () => {
      cancelled = true;
    };
  }, [chatId]);

  // Stop polling any jobs from a previous chat when the chat changes / unmounts.
  useEffect(() => {
    const active = activeJobsRef.current;
    return () => {
      active.clear();
    };
  }, [chatId]);

  // Pull the canonical message list from the server. Async tools (UGC video render) deliver
  // their result as a brand-new persisted message after the live stream is gone, so the only
  // way to surface it — and to recover from a dropped stream — is to refetch history. Server
  // ids are authoritative, so a straight replace reconciles cleanly (the user + assistant
  // turns are persisted server-side under their own ids).
  const reconcileFromServer = useCallback(async () => {
    const target = chatId;
    const history = await fetchChatMessages(target);
    // Bail if the user switched chats while the fetch was in flight.
    if (chatIdRef.current !== target) return false;
    if (history.length > 0) setMessages(history);
    return history.length > 0;
  }, [chatId]);

  // Defer the reconcile if a stream is live so we don't clobber optimistic in-flight
  // messages; the stream's finally block flushes the pending reconcile when it ends.
  const maybeReconcile = useCallback(async () => {
    if (isStreamingRef.current) {
      pendingReconcileRef.current = true;
      return;
    }
    await reconcileFromServer();
  }, [reconcileFromServer]);

  // Poll a background UGC render job until it reaches a terminal state, then reconcile so the
  // finished video + render-complete card appear without a manual refresh. The setTimeout
  // chain is independent of the SSE stream, so it survives a mid-turn stream drop.
  const pollHeygenJob = useCallback(
    (jobId: string) => {
      if (!jobId || activeJobsRef.current.has(jobId)) return;
      activeJobsRef.current.add(jobId);
      let attempts = 0;
      const MAX_ATTEMPTS = 160; // ~40 min at 15s — generous ceiling over the 10–30 min render
      const tick = async () => {
        if (!activeJobsRef.current.has(jobId)) return; // cancelled (chat changed)
        attempts++;
        const job = await fetchHeygenJob(jobId);
        if (job && (job.status === "completed" || job.status === "failed")) {
          activeJobsRef.current.delete(jobId);
          await maybeReconcile();
          return;
        }
        if (attempts >= MAX_ATTEMPTS) {
          activeJobsRef.current.delete(jobId);
          return;
        }
        setTimeout(tick, 15_000);
      };
      setTimeout(tick, 15_000);
    },
    [maybeReconcile],
  );

  const upsertPart = useCallback((messageId: string, part: Part) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const existing = m.parts.findIndex((p) => {
          if (p.type !== part.type) return false;
          if (part.type === "agent-utility" && p.type === "agent-utility") {
            return p.data.id === (part.data as AgentUtilityEvent).id;
          }
          if (part.type === "artifact" && p.type === "artifact") {
            return p.data.id === (part.data as ArtifactEvent).id;
          }
          if (part.type === "ugc-storyboards" && p.type === "ugc-storyboards") {
            return p.data.id === (part.data as UgcStoryboardsEvent).id;
          }
          if (part.type === "ugc-shots" && p.type === "ugc-shots") {
            return p.data.id === (part.data as UgcShotsEvent).id;
          }
          if (part.type === "ugc-render-complete" && p.type === "ugc-render-complete") {
            return p.data.id === (part.data as UgcRenderCompleteEvent).id;
          }
          return false;
        });
        if (existing === -1) {
          return { ...m, parts: [...m.parts, part] };
        }
        const newParts = [...m.parts];
        newParts[existing] = part;
        return { ...m, parts: newParts };
      })
    );
  }, []);

  const appendText = useCallback((messageId: string, chunk: string) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) return m;
        const parts = [...m.parts];
        const lastIdx = parts.length - 1;
        if (lastIdx >= 0 && parts[lastIdx].type === "text") {
          parts[lastIdx] = { type: "text", text: (parts[lastIdx] as { type: "text"; text: string }).text + chunk };
        } else {
          parts.push({ type: "text", text: chunk });
        }
        return { ...m, parts };
      })
    );
  }, []);

  const sendMessage = useCallback(async (userText: string, opts?: SendOpts) => {
    const assets = opts?.assets ?? [];
    if (!userText.trim() && assets.length === 0) return;
    const userMsgId = uuidv4();
    const assistantMsgId = uuidv4();

    // Uploaded images ride as tagged chat attachments; a Cast pick isn't re-uploaded —
    // it travels as a text directive (the same phrasing that works when typed by hand),
    // so the agent resolves the saved creator by name.
    const uploadAttachments = assets
      .filter((a) => a.kind === "upload")
      .map((a) => ({ url: a.url, tag: a.tag }));
    const castDirective = assets
      .filter((a) => a.kind === "cast" && a.role === "model")
      .map((a) => `Use ${a.name} as the model/presenter.`)
      .join(" ");

    // The visible bubble shows only userText (+ chips); the directive and any hidden
    // payload travel in the wire content the agents read.
    const baseText = [userText, castDirective].filter(Boolean).join("\n\n");
    const wireContent = opts?.hidden
      ? `${baseText}\n\n<hidden>${JSON.stringify(opts.hidden)}</hidden>`
      : baseText;

    const userMsg: Message = {
      id: userMsgId,
      role: "user",
      parts: userText.trim() ? [{ type: "text", text: userText }] : [],
      createdAt: new Date(),
      attachments: assets.length ? assets : undefined,
    };

    const assistantMsg: Message = {
      id: assistantMsgId,
      role: "assistant",
      parts: [],
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);
    isStreamingRef.current = true;

    try {
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const resp = await fetch(`${BACKEND_URL}/cowork/v3/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          messages: [{ role: "user", content: wireContent }],
          attachments: uploadAttachments.length ? uploadAttachments : undefined,
          version: "v3",
        }),
        signal: ctrl.signal,
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => "Unknown error");
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, parts: [{ type: "error", message: `${resp.status}: ${errText}` }] }
              : m
          )
        );
        return;
      }

      const reader = resp.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw || raw === "[DONE]") continue;

          try {
            const parsed = JSON.parse(raw);
            handleStreamEvent(parsed, assistantMsgId);
          } catch {
            // partial JSON or non-JSON line — skip
          }
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
      // A dropped stream isn't data loss — the turn's parts are persisted server-side per
      // part. Quietly reconcile from the DB instead of the old scary red error box; only if
      // the refetch surfaces nothing do we show a soft, non-destructive notice.
      console.warn("stream interrupted; reconciling from server", err);
      const recovered = await reconcileFromServer();
      if (!recovered) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, parts: [...m.parts, { type: "error", message: "Connection dropped — reconnecting…" }] }
              : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      isStreamingRef.current = false;
      abortRef.current = null;
      // A poller may have deferred a reconcile while the stream was live — flush it now that
      // optimistic in-flight messages are settled.
      if (pendingReconcileRef.current) {
        pendingReconcileRef.current = false;
        void reconcileFromServer();
      }
      // Let the sidebar pick up the new chat / generated title.
      window.dispatchEvent(new CustomEvent("chats-updated"));
    }

    function handleStreamEvent(event: Record<string, unknown>, msgId: string) {
      const type = event.type as string | undefined;
      if (!type) return;

      // Text delta — AI SDK v6 uses `delta`; older builds used `textDelta`.
      if (type === "text-delta") {
        const delta = (event.delta as string) ?? (event.textDelta as string) ?? "";
        if (delta) appendText(msgId, delta);
        return;
      }

      // Reasoning (thinking) — AI SDK v6 emits `reasoning-delta` with `delta`.
      if (type === "reasoning-delta" || type === "reasoning") {
        const text = (event.delta as string) ?? (event.textDelta as string) ?? "";
        if (!text) return;
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== msgId) return m;
            const parts = [...m.parts];
            const lastIdx = parts.length - 1;
            if (lastIdx >= 0 && parts[lastIdx].type === "reasoning") {
              parts[lastIdx] = { type: "reasoning", text: (parts[lastIdx] as { type: "reasoning"; text: string }).text + text };
            } else {
              parts.push({ type: "reasoning", text });
            }
            return { ...m, parts };
          })
        );
        return;
      }

      // Agent utility cards
      if (type === "data-agent-utility") {
        const data = (event.data ?? event) as AgentUtilityEvent;
        // Async UGC render: the tool emits a jobId on its running card. Start polling so the
        // finished video lands without a manual refresh, even if this stream later drops.
        if (data.jobId) pollHeygenJob(data.jobId);
        upsertPart(msgId, { type: "agent-utility", data });
        return;
      }

      // Images
      if (type === "data-image") {
        const data = (event.data ?? event) as ImageEvent;
        upsertPart(msgId, { type: "image", data });
        return;
      }

      // Videos
      if (type === "data-video" || type === "data-final_video_output") {
        const data = (event.data ?? event) as VideoEvent;
        upsertPart(msgId, { type: "video", data });
        return;
      }

      // Artifacts
      if (type === "data-artifact") {
        const data = (event.data ?? event) as ArtifactEvent;
        upsertPart(msgId, { type: "artifact", data });
        return;
      }

      // UGC pipeline: storyboard picker (stage 1) and shot grid (stage 2)
      if (type === "data-ugc-storyboards") {
        const data = (event.data ?? event) as UgcStoryboardsEvent;
        upsertPart(msgId, { type: "ugc-storyboards", data });
        return;
      }
      if (type === "data-ugc-shots") {
        const data = (event.data ?? event) as UgcShotsEvent;
        upsertPart(msgId, { type: "ugc-shots", data });
        return;
      }
      if (type === "data-ugc-render-complete") {
        const data = (event.data ?? event) as UgcRenderCompleteEvent;
        upsertPart(msgId, { type: "ugc-render-complete", data });
        return;
      }

      // Suggestions (finisher tool output)
      if (type === "data-suggestions" || type === "tool-result") {
        const toolName = event.toolName as string | undefined;
        if (toolName === "finisherTool") {
          const output = event.result as { suggestions?: SuggestionItem[] } | undefined;
          if (output?.suggestions?.length) {
            upsertPart(msgId, { type: "suggestions", items: output.suggestions });
          }
        }
        return;
      }

      // Error event
      if (type === "data-error") {
        const data = event.data as { message?: string } | undefined;
        if (data?.message) {
          upsertPart(msgId, { type: "error", message: data.message });
        }
        return;
      }
    }
  }, [chatId, appendText, upsertPart, pollHeygenJob, reconcileFromServer]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    isStreamingRef.current = false;
  }, []);

  // UGC picker buttons (storyboard select / shot approval) send a visible line
  // plus a <hidden> action payload — see components/chat/ugc-cards.tsx.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ text: string; hidden?: Record<string, unknown> }>).detail;
      if (!detail?.text) return;
      sendMessage(detail.text, { hidden: detail.hidden });
    };
    window.addEventListener("ugc-action", handler);
    return () => window.removeEventListener("ugc-action", handler);
  }, [sendMessage]);

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-neutral-900">
      <Header />
      <MessageList messages={messages} isStreaming={isStreaming} />
      <ChatInput
        onSend={sendMessage}
        onStop={stopStreaming}
        isStreaming={isStreaming}
        disabled={false}
      />
    </div>
  );
}
