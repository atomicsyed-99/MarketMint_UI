"use client";

import type { Message } from "@/lib/stream-types";
import PartRenderer from "./part-renderer";
import { cn } from "@/lib/cn";

export default function MessageBubble({
  message,
  isStreaming,
}: {
  message: Message;
  isStreaming: boolean;
}) {
  const isUser = message.role === "user";

  if (isUser) {
    const textPart = message.parts.find((p) => p.type === "text");
    const text = textPart?.type === "text" ? textPart.text : "";
    const attachments = message.attachments ?? [];
    return (
      <div className="flex flex-col items-end gap-1.5">
        {attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[80%]">
            {attachments.map((a) => (
              <div
                key={a.role}
                className="flex items-center gap-2 bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-xl p-1.5"
              >
                {a.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.url} alt={a.name} className="w-9 h-9 rounded-lg object-cover" />
                ) : (
                  <span className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-neutral-700 flex items-center justify-center text-xs font-semibold text-gray-500">
                    {a.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="pr-1.5 leading-tight">
                  <div className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-neutral-500">
                    {a.role === "model" ? "Model" : "Asset"}
                  </div>
                  <div className="text-xs text-gray-700 dark:text-neutral-200 max-w-[120px] truncate">
                    {a.name}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {text && (
          <div className="max-w-[80%] bg-gray-900 dark:bg-neutral-700 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
            {text}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex-shrink-0 mt-0.5 flex items-center justify-center text-white text-xs font-semibold">
        AI
      </div>
      <div className="flex-1 min-w-0 space-y-2">
        {message.parts.length === 0 && isStreaming && (
          <div className="flex gap-1 items-center h-5">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        )}
        {message.parts.map((part, i) => (
          <PartRenderer key={i} part={part} />
        ))}
      </div>
    </div>
  );
}
