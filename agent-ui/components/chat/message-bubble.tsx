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
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
          {text}
        </div>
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
