"use client";

import { useState } from "react";
import type { UgcStoryboardsEvent, UgcStoryboardVariant, UgcShotsEvent, UgcRenderCompleteEvent } from "@/lib/stream-types";
import { cn } from "@/lib/cn";

/**
 * UGC pipeline cards. Buttons dispatch a `ugc-action` CustomEvent with
 * { text, hidden } — ChatPage sends `text` as the visible user message and
 * appends `hidden` as a <hidden> JSON block the agents act on.
 */
function sendUgcAction(text: string, hidden: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent("ugc-action", { detail: { text, hidden } }));
}

const BEAT_LABEL: Record<string, string> = {
  hook: "Hook",
  problem: "Problem",
  solution: "Solution",
  usp: "USP",
  cta: "CTA",
};

export function UgcStoryboardPicker({ data }: { data: UgcStoryboardsEvent }) {
  const isRevision = data.mode === "revised";
  const cols =
    data.variants.length >= 3 ? "md:grid-cols-3" : data.variants.length === 2 ? "md:grid-cols-2" : "";

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-gray-500 dark:text-neutral-400 uppercase tracking-wide">
        {isRevision ? "Revised storyboard" : `Storyboards${data.product ? ` — ${data.product}` : ""}`}
      </p>
      <div className={cn("grid grid-cols-1 gap-3", cols)}>
        {data.variants.map((v) => (
          <StoryboardCard
            key={v.variant}
            variant={v}
            setKey={data.storyboard_set_key}
            isRevision={isRevision}
          />
        ))}
      </div>
    </div>
  );
}

function StoryboardCard({
  variant: v,
  setKey,
  isRevision,
}: {
  variant: UgcStoryboardVariant;
  setKey: string;
  isRevision: boolean;
}) {
  return (
    <div className="flex flex-col rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden">
      <div className="px-3 py-2.5 border-b border-gray-100 dark:border-neutral-800">
        <p className="text-[10px] font-semibold text-gray-400 dark:text-neutral-500 uppercase tracking-wider">
          Variant {v.variant}
        </p>
        <p className="text-sm font-medium text-gray-800 dark:text-neutral-100 leading-snug">
          “{v.title}”
        </p>
        <p className="text-xs text-gray-400 dark:text-neutral-500 mt-0.5">
          {v.hook_style} hook · {v.duration_sec}s{v.voice?.accent ? ` · ${v.voice.accent} voice` : ""}
        </p>
      </div>

      <div className="flex-1 px-3 py-2 space-y-2.5 max-h-80 overflow-y-auto">
        {v.beats.map((b, i) => (
          <div key={i} className="text-xs">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="font-semibold text-gray-600 dark:text-neutral-300">
                {BEAT_LABEL[b.beat] ?? b.beat}
              </span>
              <span
                className={cn(
                  "px-1.5 py-px rounded-full text-[10px] font-medium",
                  b.type === "aroll"
                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400"
                    : "bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400"
                )}
              >
                {b.type === "aroll" ? "On camera" : "B-roll"}
              </span>
              <span className="text-gray-300 dark:text-neutral-600 ml-auto">{b.duration_sec}s</span>
            </div>
            <p className="text-gray-600 dark:text-neutral-300 leading-relaxed">“{b.vo_text}”</p>
            {b.motion_prompt && (
              <p className="text-gray-400 dark:text-neutral-500 mt-0.5 leading-relaxed">
                <span className="font-medium">Visual:</span> {b.motion_prompt}
              </p>
            )}
            {b.callout && (
              <p className="text-gray-400 dark:text-neutral-500 mt-0.5">
                <span className="font-medium">On-screen:</span> “{b.callout}”
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="px-3 py-2.5 border-t border-gray-100 dark:border-neutral-800">
        <button
          onClick={() =>
            sendUgcAction(
              isRevision
                ? `Storyboard approved — make the shots for variant ${v.variant}.`
                : `Produce variant ${v.variant} — “${v.title}”.`,
              {
                action: "ugc_generate_stills",
                storyboard_set_key: setKey,
                variant: v.variant,
              }
            )
          }
          className="w-full text-xs font-medium rounded-lg px-3 py-2 bg-gray-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-gray-700 dark:hover:bg-neutral-300 transition-colors"
        >
          {isRevision ? "Approve — make the shots" : "Select this storyboard"}
        </button>
      </div>
    </div>
  );
}

export function UgcShotGrid({ data }: { data: UgcShotsEvent }) {
  const completed = data.shots.filter((s) => s.status === "completed" && s.url);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-gray-500 dark:text-neutral-400 uppercase tracking-wide">
        Shots — variant {data.variant}
        {data.title ? ` “${data.title}”` : ""}
      </p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {data.shots.map((s) => (
          <div key={s.ref_id} className="space-y-1">
            {s.url ? (
              <div className="rounded-lg overflow-hidden border border-gray-100 dark:border-neutral-800 aspect-[9/16]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.url} alt={s.role} className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-red-200 dark:border-red-900 aspect-[9/16] flex items-center justify-center">
                <span className="text-[10px] text-red-400">failed</span>
              </div>
            )}
            <p className="text-[10px] text-gray-400 dark:text-neutral-500 text-center capitalize">
              {s.role}
            </p>
          </div>
        ))}
      </div>
      {completed.length > 0 && (
        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={() =>
              sendUgcAction("Shots approved — produce the video.", {
                action: "ugc_render_video",
                storyboard_set_key: data.storyboard_set_key,
                variant: data.variant,
              })
            }
            className="text-xs font-medium rounded-lg px-4 py-2 bg-gray-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-gray-700 dark:hover:bg-neutral-300 transition-colors"
          >
            Approve shots — produce the video
          </button>
          <span className="text-xs text-gray-400 dark:text-neutral-500">
            or describe what to change
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Render-complete card (Aria's voice). Posted right after an async UGC render's finished
 * video, it offers follow-up actions: save the presenter to the Cast (only when they're not
 * already a saved creator) and structured edits — redo a specific shot, change the voice, or
 * freeform. It deliberately does NOT render the video itself — the video arrives as its own
 * `video` content part just above this card, so rendering it here would duplicate it.
 */
export function UgcRenderComplete({ data }: { data: UgcRenderCompleteEvent }) {
  const [name, setName] = useState(data.presenterName ?? "");
  const [saved, setSaved] = useState(false);
  const [editsOpen, setEditsOpen] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const canSave = data.presenterUnsaved && !!data.storyboardSetKey && data.variant != null;
  const beats = data.beats ?? [];

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed || !data.storyboardSetKey || data.variant == null) return;
    sendUgcAction(`Save this creator as "${trimmed}".`, {
      action: "ugc_save_creator",
      storyboard_set_key: data.storyboardSetKey,
      variant: data.variant,
      name: trimmed,
    });
    setSaved(true);
  };

  // Deterministic per-shot redo. jobId pins the exact render so the edit can't drift to a
  // different video (the backend also resolves the latest compose job as a fallback).
  const redoBeat = (beat: string) => {
    sendUgcAction(`Redo the ${BEAT_LABEL[beat] ?? beat} shot.`, {
      action: "ugc_edit_video",
      job_id: data.jobId,
      beat,
    });
    setSubmitted(`Re-rendering the ${BEAT_LABEL[beat] ?? beat} shot…`);
  };

  // Voice change is freeform: the user describes the voice they want; Cleo resolves it to a
  // voice id and calls ugcVideoEdit. (No fixed voice catalog is exposed to the FE.)
  const changeVoice = () => {
    window.dispatchEvent(
      new CustomEvent("ugc-action", {
        detail: { text: "Change the voice on this video — let me describe what I want." },
      }),
    );
    setSubmitted("Tell me the voice you'd like and I'll re-render.");
  };

  return (
    <div className="space-y-2.5 max-w-md">
      <p className="text-sm font-medium text-gray-800 dark:text-neutral-100">
        🎬 Your UGC video is ready
      </p>

      {canSave && !saved && (
        <div className="rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 space-y-2 max-w-md">
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            This presenter isn’t in your Cast yet — save them to reuse the same face and voice
            in future reels.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSave();
              }}
              placeholder="Name this creator (e.g. Maya)"
              className="flex-1 text-xs rounded-lg border border-gray-200 dark:border-neutral-700 bg-transparent px-3 py-2 text-gray-800 dark:text-neutral-100 placeholder:text-gray-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-gray-400 dark:focus:ring-neutral-500"
            />
            <button
              onClick={handleSave}
              disabled={!name.trim()}
              className="text-xs font-medium rounded-lg px-3 py-2 bg-gray-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-gray-700 dark:hover:bg-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              Save to Cast
            </button>
          </div>
        </div>
      )}

      {saved && (
        <p className="text-xs text-green-600 dark:text-green-400">
          Saving “{name.trim()}” to your Cast…
        </p>
      )}

      {submitted ? (
        <p className="text-xs text-blue-600 dark:text-blue-400">{submitted}</p>
      ) : !editsOpen ? (
        <button
          onClick={() => setEditsOpen(true)}
          className="text-xs font-medium text-gray-500 dark:text-neutral-400 hover:text-gray-700 dark:hover:text-neutral-200 transition-colors"
        >
          Make edits →
        </button>
      ) : (
        <div className="rounded-xl border border-gray-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 space-y-2.5">
          <p className="text-xs text-gray-500 dark:text-neutral-400">
            Edit without redoing the whole video — only the part you change is re-rendered.
          </p>
          {beats.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold text-gray-400 dark:text-neutral-500 uppercase tracking-wider">
                Redo a shot
              </p>
              <div className="flex flex-wrap gap-1.5">
                {beats.map((b, i) => (
                  <button
                    key={`${b.beat}-${i}`}
                    onClick={() => redoBeat(b.beat)}
                    className="text-xs rounded-full border border-gray-200 dark:border-neutral-700 px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-neutral-800 text-gray-600 dark:text-neutral-300 transition-colors"
                  >
                    {BEAT_LABEL[b.beat] ?? b.beat}
                    <span className="text-gray-300 dark:text-neutral-600 ml-1">
                      {b.type === "aroll" ? "· on-camera" : "· B-roll"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={changeVoice}
              className="text-xs font-medium rounded-lg px-3 py-1.5 border border-gray-200 dark:border-neutral-700 hover:bg-gray-50 dark:hover:bg-neutral-800 text-gray-600 dark:text-neutral-300 transition-colors"
            >
              Change the voice
            </button>
            <button
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("ugc-action", {
                    detail: { text: "I'd like to make some other edits to this video." },
                  }),
                );
                setSubmitted("Tell me what you'd like to change.");
              }}
              className="text-xs font-medium text-gray-500 dark:text-neutral-400 hover:text-gray-700 dark:hover:text-neutral-200 transition-colors"
            >
              Something else →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
