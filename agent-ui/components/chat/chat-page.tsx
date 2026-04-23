"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import { BACKEND_URL } from "@/lib/api";
import type { Message, Part, AgentUtilityEvent, ImageEvent, VideoEvent, ArtifactEvent, SuggestionItem } from "@/lib/stream-types";
import MessageList from "./message-list";
import ChatInput from "./chat-input";
import Header from "./header";

export default function ChatPage({ chatId }: { chatId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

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

  const sendMessage = useCallback(async (userText: string, files?: File[]) => {
    if (!userText.trim() && !files?.length) return;
    const userMsgId = uuidv4();
    const assistantMsgId = uuidv4();

    const userMsg: Message = {
      id: userMsgId,
      role: "user",
      parts: [{ type: "text", text: userText }],
      createdAt: new Date(),
    };

    const assistantMsg: Message = {
      id: assistantMsgId,
      role: "assistant",
      parts: [],
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setIsStreaming(true);

    try {
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const resp = await fetch(`${BACKEND_URL}/api/v3/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          messages: [{ role: "user", content: userText }],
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
      console.error("stream error", err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, parts: [...m.parts, { type: "error", message: "Stream interrupted. Please try again." }] }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }

    function handleStreamEvent(event: Record<string, unknown>, msgId: string) {
      const type = event.type as string | undefined;
      if (!type) return;

      // Text delta
      if (type === "text-delta") {
        const delta = (event.textDelta as string) ?? "";
        if (delta) appendText(msgId, delta);
        return;
      }

      // Reasoning (thinking)
      if (type === "reasoning") {
        const text = (event.textDelta as string) ?? "";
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
  }, [chatId, appendText, upsertPart]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  return (
    <div className="flex flex-col h-screen bg-white">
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
