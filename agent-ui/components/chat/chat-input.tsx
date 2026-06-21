"use client";

import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { Plus, UserRound, Package, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { SendOpts, StagedAsset } from "@/lib/stream-types";
import AssetSheet from "./asset-sheet";

export default function ChatInput({
  onSend,
  onStop,
  isStreaming,
  disabled,
}: {
  onSend: (text: string, opts?: SendOpts) => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled: boolean;
}) {
  const [value, setValue] = useState("");
  const [staged, setStaged] = useState<StagedAsset[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Listen for suggestion clicks
  useEffect(() => {
    const handler = (e: Event) => {
      const prompt = (e as CustomEvent<string>).detail;
      onSend(prompt);
    };
    window.addEventListener("suggestion-click", handler);
    return () => window.removeEventListener("suggestion-click", handler);
  }, [onSend]);

  const handleSend = () => {
    if (isStreaming) { onStop(); return; }
    const text = value.trim();
    if ((!text && staged.length === 0) || disabled) return;
    setValue("");
    onSend(text, staged.length ? { assets: staged } : undefined);
    setStaged([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  };

  const removeStaged = (role: "model" | "product") =>
    setStaged((prev) => prev.filter((a) => a.role !== role));

  const canSend = isStreaming || !!value.trim() || staged.length > 0;

  return (
    <div className="border-t border-gray-100 dark:border-neutral-800 px-4 py-3 bg-white dark:bg-neutral-900">
      <div className="max-w-3xl mx-auto">
        {/* Staged model/asset chips */}
        {staged.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {staged.map((a) => (
              <AssetChip key={a.role} asset={a} onRemove={() => removeStaged(a.role)} />
            ))}
          </div>
        )}

        <div className="flex items-end gap-2 bg-gray-50 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 rounded-2xl px-3 py-2.5 focus-within:border-gray-400 dark:focus-within:border-neutral-500 transition-colors">
          <button
            onClick={() => setSheetOpen(true)}
            disabled={disabled}
            title="Add model & asset images"
            className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-gray-500 dark:text-neutral-400 hover:bg-gray-200 dark:hover:bg-neutral-700 transition-colors disabled:opacity-40"
          >
            <Plus size={18} />
          </button>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKey}
            onInput={handleInput}
            placeholder="Ask anything…"
            rows={1}
            disabled={disabled}
            className="flex-1 resize-none bg-transparent text-sm text-gray-800 dark:text-neutral-100 placeholder-gray-400 dark:placeholder-neutral-500 focus:outline-none max-h-48 leading-relaxed py-1.5"
          />
          <button
            onClick={handleSend}
            disabled={disabled || !canSend}
            className={cn(
              "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all",
              canSend
                ? "bg-gray-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-gray-700"
                : "bg-gray-200 dark:bg-neutral-700 text-gray-400 dark:text-neutral-500 cursor-not-allowed"
            )}
          >
            {isStreaming ? (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
                <rect x="2" y="2" width="10" height="10" rx="2" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M7 11V3M3 7l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>
        <p className="text-center text-xs text-gray-400 dark:text-neutral-500 mt-2">
          AI can make mistakes. Verify important information.
        </p>
      </div>

      <AssetSheet
        open={sheetOpen}
        initial={staged}
        onClose={() => setSheetOpen(false)}
        onConfirm={setStaged}
      />
    </div>
  );
}

function AssetChip({ asset, onRemove }: { asset: StagedAsset; onRemove: () => void }) {
  const isModel = asset.role === "model";
  return (
    <span className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-full bg-gray-100 dark:bg-neutral-800 border border-gray-200 dark:border-neutral-700 text-xs">
      {asset.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={asset.url} alt="" className="w-5 h-5 rounded-full object-cover" />
      ) : isModel ? (
        <UserRound size={13} className="text-violet-500 ml-0.5" />
      ) : (
        <Package size={13} className="text-emerald-500 ml-0.5" />
      )}
      <span className="text-gray-400 dark:text-neutral-500">{isModel ? "Model:" : "Asset:"}</span>
      <span className="text-gray-700 dark:text-neutral-200 max-w-[120px] truncate">{asset.name}</span>
      <button
        onClick={onRemove}
        className="w-4 h-4 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200 dark:hover:bg-neutral-700"
        aria-label="Remove"
      >
        <X size={11} />
      </button>
    </span>
  );
}
