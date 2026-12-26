"use client";

import React, { useId, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ImageOff,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const ALLOWED_MIME_TYPES = ["image/webp", "image/png", "image/jpeg"] as const;
const DEFAULT_MAX_SIZE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface MediaUploadMeta {
  url: string;
  filename: string;
  sizeBytes: number;
  contentType: string;
}

export interface MediaUploadProps {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  hint?: string;
  placeholder?: string;
  previewAlt?: string;
  required?: boolean;
  showUrlInput?: boolean;
  showPreview?: boolean;
  compact?: boolean;
  maxSizeBytes?: number;
  disabled?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  onUploaded?: (meta: MediaUploadMeta) => void;
  onError?: (message: string) => void;
}

export function MediaUpload({
  value,
  onChange,
  label = "Image",
  hint = "WebP, PNG, or JPEG · max 5 MB",
  placeholder = "Paste an approved URL or /images/ path",
  previewAlt = "Uploaded media preview",
  required = false,
  showUrlInput = true,
  showPreview = true,
  compact = false,
  maxSizeBytes = DEFAULT_MAX_SIZE_BYTES,
  disabled = false,
  onUploadingChange,
  onUploaded,
  onError,
}: MediaUploadProps) {
  const inputId = useId();
  const urlInputId = useId();
  const hintId = useId();
  const errorId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const sessionUploadedUrlsRef = useRef<Set<string>>(new Set());

  const cleanupSessionUpload = (url: string) => {
    const clean = url.trim();
    if (!clean || !sessionUploadedUrlsRef.current.has(clean)) return;
    sessionUploadedUrlsRef.current.delete(clean);
    void apiFetch("/admin/upload-image", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: clean }),
    }).catch(() => {
      // Backend also cleans up unreferenced objects on save/replace
    });
  };

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeFileName, setActiveFileName] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [lastPreviewUrl, setLastPreviewUrl] = useState(value);

  // Reset broken-preview state whenever URL changes
  if (value !== lastPreviewUrl) {
    setLastPreviewUrl(value);
    if (previewBroken) setPreviewBroken(false);
  }

  const reportError = (msg: string) => {
    setLocalError(msg);
    setNotice(null);
    onError?.(msg);
  };

  const setBusy = (busy: boolean) => {
    setUploading(busy);
    onUploadingChange?.(busy);
  };

  const openPicker = () => {
    if (disabled || uploading) return;
    fileInputRef.current?.click();
  };

  const uploadFile = async (file: File) => {
    if (disabled || uploading) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
      reportError("Only WebP, PNG, and JPEG images are supported.");
      return;
    }
    if (file.size === 0) {
      reportError("Selected image file is empty.");
      return;
    }
    if (file.size > maxSizeBytes) {
      reportError(`Image must be under ${formatBytes(maxSizeBytes)}.`);
      return;
    }

    setLocalError(null);
    setNotice(null);
    setActiveFileName(file.name);
    setBusy(true);

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(file);
      });

      const data = await apiFetch<{ url: string }>("/admin/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          base64,
        }),
      });

      const previousUrl = value.trim();
      sessionUploadedUrlsRef.current.add(data.url);
      if (previousUrl && previousUrl !== data.url) {
        cleanupSessionUpload(previousUrl);
      }

      setPreviewBroken(false);
      onChange(data.url);
      setNotice(`Uploaded ${file.name} (${formatBytes(file.size)})`);
      onUploaded?.({
        url: data.url,
        filename: file.name,
        sizeBytes: file.size,
        contentType: file.type,
      });
    } catch (err) {
      reportError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setBusy(false);
      setActiveFileName("");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (file) void uploadFile(file);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || uploading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !uploading) {
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (disabled || uploading) return;

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length === 0) return;
    if (files.length > 1) {
      setNotice("Only one image can be attached here — uploading the first file.");
    }
    void uploadFile(files[0]);
  };

  const handleClear = () => {
    cleanupSessionUpload(value);
    onChange("");
    setLocalError(null);
    setNotice(null);
    setPreviewBroken(false);
  };

  const hasValue = Boolean(value.trim());

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="block text-xs font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-brand">*</span>}
        </label>
        <span id={hintId} className="text-[11px] text-muted">
          {hint}
        </span>
      </div>

      {/* Hidden native file input shared by button & dropzone */}
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept={ALLOWED_MIME_TYPES.join(",")}
        disabled={disabled || uploading}
        onChange={handleFileChange}
        aria-describedby={[hintId, localError ? errorId : undefined].filter(Boolean).join(" ")}
        className="sr-only"
      />

      {/* Drag-and-drop Zone */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-busy={uploading || undefined}
        className={`relative rounded-xl border border-dashed transition-colors ${
          compact ? "px-3 py-2.5" : "px-4 py-4"
        } ${
          isDragging
            ? "border-brand bg-brand-soft/45"
            : localError
              ? "border-error/60 bg-[#FCECED]/40"
              : "border-border bg-subtle/40 hover:border-brand/50"
        } ${disabled ? "opacity-60" : ""}`}
      >
        <div
          className={`flex items-center ${
            compact ? "flex-row justify-between gap-3" : "flex-col justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className={`flex shrink-0 items-center justify-center rounded-lg ${
                compact ? "h-8 w-8" : "h-10 w-10"
              } ${
                isDragging ? "bg-brand text-white" : "bg-card text-brand shadow-xs"
              }`}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className={compact ? "h-4 w-4" : "h-5 w-5"} />
              )}
            </span>

            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">
                {uploading
                  ? `Uploading ${activeFileName || "image"}…`
                  : isDragging
                    ? "Drop image to upload"
                    : hasValue
                      ? "Drop a new image to replace"
                      : "Drag & drop an image here"}
              </p>
              {!compact && (
                <p className="mt-0.5 text-[11px] text-muted">
                  Uploads securely to MFC Supabase Storage
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={openPicker}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-ink transition hover:border-brand/50 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? "Uploading…" : hasValue ? "Replace" : "Browse"}
            </button>
            {hasValue && (
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={handleClear}
                aria-label={`Remove ${label.toLowerCase()}`}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted transition hover:border-error/40 hover:bg-[#FCECED] hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Preview */}
      {showPreview && hasValue && (
        <div className="relative overflow-hidden rounded-xl border border-border bg-subtle/60">
          {previewBroken ? (
            <div className="flex h-28 items-center justify-center gap-2 text-xs text-muted">
              <ImageOff className="h-4 w-4" aria-hidden="true" />
              <span>Preview unavailable for this URL</span>
            </div>
          ) : (
            <img
              src={value.trim()}
              alt={previewAlt}
              onError={() => setPreviewBroken(true)}
              className="h-36 w-full object-cover"
            />
          )}
        </div>
      )}

      {/* Optional URL Input */}
      {showUrlInput && (
        <div>
          <label htmlFor={urlInputId} className="sr-only">
            {label} URL
          </label>
          <input
            id={urlInputId}
            type="text"
            required={required}
            disabled={disabled || uploading}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={placeholder}
            className="h-10 w-full rounded-xl border border-border bg-card px-3 text-xs text-ink outline-none transition placeholder:text-muted/80 focus:border-brand disabled:opacity-60"
          />
        </div>
      )}

      {/* Accessible status & error feedback */}
      {localError && (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-error"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{localError}</span>
        </p>
      )}
      {!localError && notice && (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-1.5 text-xs font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}
    </div>
  );
}
