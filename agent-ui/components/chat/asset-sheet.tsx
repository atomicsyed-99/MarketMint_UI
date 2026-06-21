"use client";

import { useEffect, useRef, useState } from "react";
import { Upload, X, UserRound, Package, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { fetchCast, uploadAsset, type CastMember } from "@/lib/api";
import type { StagedAsset } from "@/lib/stream-types";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

/** A model/asset slot inside the sheet: a saved Cast pick, an already-staged
 *  upload (round-tripped from chips), or a freshly picked file pending upload. */
type Slot =
  | { type: "cast"; name: string; faceReferenceUrl?: string }
  | { type: "uploaded"; url: string; name: string }
  | { type: "file"; file: File; preview: string };

function slotPreviewUrl(slot: Slot | null): string | undefined {
  if (!slot) return undefined;
  if (slot.type === "cast") return slot.faceReferenceUrl;
  if (slot.type === "uploaded") return slot.url;
  return slot.preview;
}

function slotLabel(slot: Slot | null): string {
  if (!slot) return "";
  if (slot.type === "cast") return slot.name;
  if (slot.type === "uploaded") return slot.name;
  return slot.file.name;
}

/** Reconstruct slots from already-staged assets so re-opening keeps selections. */
function slotsFromInitial(initial: StagedAsset[] | undefined): {
  model: Slot | null;
  product: Slot | null;
} {
  let model: Slot | null = null;
  let product: Slot | null = null;
  for (const a of initial ?? []) {
    if (a.role === "model") {
      model =
        a.kind === "cast"
          ? { type: "cast", name: a.name, faceReferenceUrl: a.url || undefined }
          : { type: "uploaded", url: a.url, name: a.name };
    } else {
      product = { type: "uploaded", url: a.url, name: a.name };
    }
  }
  return { model, product };
}

export default function AssetSheet({
  open,
  onClose,
  onConfirm,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (assets: StagedAsset[]) => void;
  initial?: StagedAsset[];
}) {
  const [cast, setCast] = useState<CastMember[]>([]);
  const [modelSlot, setModelSlot] = useState<Slot | null>(null);
  const [productSlot, setProductSlot] = useState<Slot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);

  // Reset to the current chips + load Cast each time the sheet opens.
  useEffect(() => {
    if (!open) return;
    const { model, product } = slotsFromInitial(initial);
    setModelSlot(model);
    setProductSlot(product);
    setError(null);
    fetchCast().then(setCast);
  }, [open, initial]);

  // ESC to close.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  // Revoke object URLs for any pending-file previews on unmount.
  useEffect(() => {
    return () => {
      if (modelSlot?.type === "file") URL.revokeObjectURL(modelSlot.preview);
      if (productSlot?.type === "file") URL.revokeObjectURL(productSlot.preview);
    };
  }, [modelSlot, productSlot]);

  if (!open) return null;

  const pickFile = (file: File | undefined, role: "model" | "product") => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError(null);
    const slot: Slot = { type: "file", file, preview: URL.createObjectURL(file) };
    if (role === "model") setModelSlot(slot);
    else setProductSlot(slot);
  };

  const resolveSlot = async (
    slot: Slot | null,
    role: "model" | "product",
  ): Promise<StagedAsset | null> => {
    if (!slot) return null;
    if (slot.type === "cast") {
      return { kind: "cast", role, url: slot.faceReferenceUrl ?? "", name: slot.name };
    }
    if (slot.type === "uploaded") {
      return {
        kind: "upload",
        role,
        url: slot.url,
        name: slot.name,
        tag: role === "model" ? "model_image" : "product_image",
      };
    }
    const { url } = await uploadAsset(slot.file, role);
    return {
      kind: "upload",
      role,
      url,
      name: slot.file.name,
      tag: role === "model" ? "model_image" : "product_image",
    };
  };

  const confirm = async () => {
    if (!modelSlot && !productSlot) {
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const [model, product] = await Promise.all([
        resolveSlot(modelSlot, "model"),
        resolveSlot(productSlot, "product"),
      ]);
      onConfirm([model, product].filter(Boolean) as StagedAsset[]);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={() => !busy && onClose()}
      />
      {/* Panel */}
      <div className="relative w-full sm:max-w-lg bg-white dark:bg-neutral-900 rounded-t-2xl sm:rounded-2xl border border-gray-200 dark:border-neutral-700 shadow-xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-neutral-800 sticky top-0 bg-white dark:bg-neutral-900">
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
              Add model & asset
            </h2>
            <p className="text-xs text-gray-400 dark:text-neutral-500">
              Tell the agent who presents and what to feature.
            </p>
          </div>
          <button
            onClick={() => !busy && onClose()}
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-6">
          {/* Model section */}
          <section>
            <div className="flex items-center gap-2 mb-2">
              <UserRound size={14} className="text-violet-500" />
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
                Model / Presenter
              </span>
            </div>

            {cast.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-2 mb-2">
                {cast.map((m) => {
                  const active = modelSlot?.type === "cast" && modelSlot.name === m.name;
                  return (
                    <button
                      key={m.id}
                      onClick={() =>
                        setModelSlot({
                          type: "cast",
                          name: m.name,
                          faceReferenceUrl: m.faceReferenceUrl,
                        })
                      }
                      className={cn(
                        "flex-shrink-0 w-16 flex flex-col items-center gap-1 rounded-xl p-1.5 border transition-colors",
                        active
                          ? "border-violet-500 bg-violet-50 dark:bg-violet-950/40"
                          : "border-transparent hover:bg-gray-50 dark:hover:bg-neutral-800",
                      )}
                    >
                      <span className="relative w-11 h-11 rounded-full overflow-hidden bg-gray-200 dark:bg-neutral-700 flex items-center justify-center text-xs font-semibold text-gray-500">
                        {m.faceReferenceUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={m.faceReferenceUrl} alt={m.name} className="w-full h-full object-cover" />
                        ) : (
                          m.name.slice(0, 1).toUpperCase()
                        )}
                        {active && (
                          <span className="absolute inset-0 bg-violet-600/30 flex items-center justify-center">
                            <Check size={16} className="text-white" />
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-gray-600 dark:text-neutral-300 truncate w-full text-center">
                        {m.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <UploadTile
              label={cast.length ? "…or upload a new face" : "Upload a face photo"}
              previewUrl={modelSlot?.type !== "cast" ? slotPreviewUrl(modelSlot) : undefined}
              fileName={modelSlot?.type !== "cast" ? slotLabel(modelSlot) : ""}
              onPick={() => modelInputRef.current?.click()}
              onClear={() => setModelSlot(null)}
              onDropFile={(f) => pickFile(f, "model")}
            />
            <input
              ref={modelInputRef}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0], "model")}
            />
          </section>

          {/* Asset section */}
          <section>
            <div className="flex items-center gap-2 mb-2">
              <Package size={14} className="text-emerald-500" />
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
                Product / Asset
              </span>
            </div>
            <UploadTile
              label="Upload the product image"
              previewUrl={slotPreviewUrl(productSlot)}
              fileName={slotLabel(productSlot)}
              onPick={() => assetInputRef.current?.click()}
              onClear={() => setProductSlot(null)}
              onDropFile={(f) => pickFile(f, "product")}
            />
            <input
              ref={assetInputRef}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0], "product")}
            />
          </section>

          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 dark:border-neutral-800 sticky bottom-0 bg-white dark:bg-neutral-900">
          <button
            onClick={() => !busy && onClose()}
            disabled={busy}
            className="px-3 py-1.5 text-sm rounded-lg text-gray-600 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-neutral-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={confirm}
            disabled={busy || (!modelSlot && !productSlot)}
            className="px-4 py-1.5 text-sm rounded-lg bg-gray-900 dark:bg-neutral-100 text-white dark:text-neutral-900 font-medium hover:bg-gray-700 disabled:opacity-40 flex items-center gap-1.5"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {busy ? "Uploading…" : "Add to message"}
          </button>
        </div>
      </div>
    </div>
  );
}

function UploadTile({
  label,
  previewUrl,
  fileName,
  onPick,
  onClear,
  onDropFile,
}: {
  label: string;
  previewUrl?: string;
  fileName?: string;
  onPick: () => void;
  onClear: () => void;
  onDropFile: (file: File | undefined) => void;
}) {
  const [over, setOver] = useState(false);

  if (previewUrl) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gray-200 dark:border-neutral-700 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={previewUrl} alt={fileName || "preview"} className="w-12 h-12 rounded-lg object-cover bg-gray-100 dark:bg-neutral-800" />
        <span className="flex-1 min-w-0 text-sm text-gray-700 dark:text-neutral-200 truncate">
          {fileName || "Selected"}
        </span>
        <button
          onClick={onClear}
          className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-100 dark:hover:bg-neutral-800"
          aria-label="Remove"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={onPick}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDropFile(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        "w-full flex items-center justify-center gap-2 rounded-xl border border-dashed py-4 text-sm transition-colors",
        over
          ? "border-violet-400 bg-violet-50 dark:bg-violet-950/30 text-violet-600"
          : "border-gray-300 dark:border-neutral-700 text-gray-500 dark:text-neutral-400 hover:border-gray-400 hover:bg-gray-50 dark:hover:bg-neutral-800",
      )}
    >
      <Upload size={15} />
      {label}
    </button>
  );
}
