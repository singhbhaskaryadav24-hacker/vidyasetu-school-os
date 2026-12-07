"use client";

import React from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { compressStudentPhotoUnder35KB } from "@/lib/geo";

export function PhotoUploadField({
  label = "Upload Photo (Optional)",
  photoBase64,
  onChange,
}: {
  label?: string;
  photoBase64: string;
  onChange: (nextBase64: string) => void;
}) {
  const kb = photoBase64
    ? Math.max(1, Math.round((photoBase64.length * 0.75) / 1024))
    : null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressStudentPhotoUnder35KB(file);
      const sizeKb = Math.max(1, Math.round((compressed.length * 0.75) / 1024));
      onChange(compressed);
      toast.success(`Photo compressed to ${sizeKb} KB (<35 KB)!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to compress photo");
    }
  };

  return (
    <div className="sm:col-span-2 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {photoBase64 ? (
          <img
            src={photoBase64}
            alt="Staff preview"
            className="w-14 h-14 rounded-xl object-cover border-2 border-indigo-300 shadow-sm"
          />
        ) : (
          <div className="w-14 h-14 rounded-xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center text-slate-400">
            <Camera className="w-5 h-5" />
          </div>
        )}
        <div>
          <span className="text-xs font-bold text-slate-800 block">{label}</span>
          <p className="text-[11px] text-slate-500">
            Auto-compressed square thumbnail (&lt;35 KB) for Staff ID Card PDF
          </p>
          {kb != null && (
            <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
              Ready: {kb} KB (&lt;35 KB limit) ✓
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
          {photoBase64 ? "Change Photo" : "Upload Photo"}
          <input
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="hidden"
          />
        </label>
        {photoBase64 && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold cursor-pointer"
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
