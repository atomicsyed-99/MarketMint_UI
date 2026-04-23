"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Part, UtilityStep, SuggestionItem } from "@/lib/stream-types";
import { cn } from "@/lib/cn";

export default function PartRenderer({ part }: { part: Part }) {
  switch (part.type) {
    case "text":
      return (
        <div className="prose prose-sm max-w-none text-gray-800 text-sm leading-relaxed">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{part.text}</ReactMarkdown>
        </div>
      );

    case "reasoning":
      return (
        <details className="group">
          <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-600 select-none mb-1">
            Thinking…
          </summary>
          <div className="text-xs text-gray-500 leading-relaxed pl-3 border-l border-gray-200 italic whitespace-pre-wrap mt-1">
            {part.text}
          </div>
        </details>
      );

    case "agent-utility":
      return <AgentUtilityCard data={part.data} />;

    case "image":
      return (
        <div className="rounded-xl overflow-hidden border border-gray-100 max-w-md">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={part.data.url}
            alt="Generated image"
            className="w-full h-auto block"
          />
        </div>
      );

    case "video":
      return (
        <div className="rounded-xl overflow-hidden border border-gray-100 max-w-md">
          <video src={part.data.url} controls className="w-full h-auto block" />
        </div>
      );

    case "artifact":
      return <ArtifactCard data={part.data} />;

    case "suggestions":
      return <SuggestionsRenderer items={part.items} />;

    case "error":
      return (
        <div className="text-xs text-red-500 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {part.message}
        </div>
      );

    default:
      return null;
  }
}

function AgentUtilityCard({ data }: { data: Part extends { type: "agent-utility"; data: infer D } ? D : never }) {
  const isRunning = data.status === "running";
  const isFailed = data.status === "failed";

  return (
    <div className={cn(
      "rounded-lg border px-3 py-2 text-xs",
      isRunning ? "border-blue-100 bg-blue-50" : isFailed ? "border-red-100 bg-red-50" : "border-gray-100 bg-gray-50"
    )}>
      <div className="flex items-center gap-2">
        {isRunning && (
          <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse flex-shrink-0" />
        )}
        <span className={cn(
          "font-medium",
          isRunning ? "text-blue-700" : isFailed ? "text-red-700" : "text-gray-600"
        )}>
          {data.title ?? data.name}
        </span>
        {!isRunning && data.duration_ms && (
          <span className="text-gray-400 ml-auto">{(data.duration_ms / 1000).toFixed(1)}s</span>
        )}
      </div>
      {data.description && (
        <p className="text-gray-500 mt-0.5 ml-4">{data.description}</p>
      )}
      {data.steps && data.steps.length > 0 && (
        <div className="mt-1.5 ml-4 space-y-1">
          {data.steps.map((step: UtilityStep) => (
            <div key={step.id} className="flex items-center gap-1.5">
              <StepIcon status={step.status} />
              <span className="text-gray-500">{step.label ?? step.title}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StepIcon({ status }: { status: UtilityStep["status"] }) {
  if (status === "running") return <span className="text-blue-400">◌</span>;
  if (status === "completed") return <span className="text-green-500">✓</span>;
  if (status === "failed") return <span className="text-red-400">✗</span>;
  return <span className="text-gray-300">–</span>;
}

function ArtifactCard({ data }: { data: Part extends { type: "artifact"; data: infer D } ? D : never }) {
  if (data.status === "loading") {
    return (
      <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-400 animate-pulse">
        Generating {data.title}…
      </div>
    );
  }

  if (data.status === "failed") {
    return (
      <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-500">
        Failed to generate: {data.title}
      </div>
    );
  }

  // HTML artifact — render in iframe
  if (data.kind === "html" && data.content) {
    return (
      <div className="rounded-xl overflow-hidden border border-gray-200">
        <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <span className="text-xs font-medium text-gray-600">{data.title}</span>
          <button
            onClick={() => {
              const w = window.open("", "_blank");
              w?.document.write(data.content!);
            }}
            className="text-xs text-blue-500 hover:underline"
          >
            Open
          </button>
        </div>
        <iframe
          srcDoc={data.content}
          className="w-full"
          style={{ height: "400px", border: "none" }}
          sandbox="allow-scripts"
          title={data.title}
        />
      </div>
    );
  }

  // Markdown / text artifacts
  if (data.content) {
    return (
      <div className="rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <span className="text-xs font-medium text-gray-600">{data.title}</span>
          <button
            onClick={() => {
              const blob = new Blob([data.content!], { type: "text/plain" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = data.title.replace(/\s+/g, "-").toLowerCase() + ".md";
              a.click();
            }}
            className="text-xs text-blue-500 hover:underline"
          >
            Download
          </button>
        </div>
        <div className="px-4 py-3 prose prose-sm max-w-none text-sm max-h-80 overflow-y-auto">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.content}</ReactMarkdown>
        </div>
      </div>
    );
  }

  // URL-only artifact (PDF, PPTX, etc.)
  if (data.url) {
    return (
      <div className="rounded-xl border border-gray-200 px-4 py-3 flex items-center justify-between">
        <span className="text-sm text-gray-700">{data.title}</span>
        <a
          href={data.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-500 hover:underline"
        >
          Download
        </a>
      </div>
    );
  }

  return null;
}

function SuggestionsRenderer({ items }: { items: SuggestionItem[] }) {
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {items.map((item, i) => (
        <button
          key={i}
          className="text-xs border border-gray-200 rounded-full px-3 py-1.5 hover:bg-gray-50 text-gray-600 transition-colors"
          onClick={() => {
            // Dispatch a custom event that ChatPage can listen to for auto-send
            window.dispatchEvent(new CustomEvent("suggestion-click", { detail: item.prompt }));
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
