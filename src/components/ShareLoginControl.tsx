"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { toast } from "sonner";
import { GlassModal } from "@/components/GlassUI";
import {
  buildLoginShareDetails,
  getRoleLabel,
  ShareLoginPayload,
} from "@/lib/shareLogin";

export function ShareLoginButtons({
  payload,
  compact = false,
}: {
  payload: ShareLoginPayload;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const { directUrl, plainText, whatsappHref } = buildLoginShareDetails(payload);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast.success(`Copied ${getRoleLabel(payload.role)} link & credentials!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Direct link: ${directUrl}`);
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopy}
        className={`${
          compact ? "h-9 px-2.5 text-[11px]" : "min-h-[44px] px-3.5 text-xs"
        } rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors`}
        title={`Copy ${directUrl} & login credentials`}
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        ) : (
          <Copy className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{copied ? "Copied" : "Share Login Link"}</span>
      </button>
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`${
          compact ? "h-9 px-2.5 text-[11px]" : "min-h-[44px] px-3.5 text-xs"
        } rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0`}
        title="Send direct login link via WhatsApp"
      >
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        <span>WhatsApp</span>
      </a>
    </div>
  );
}

export function ShareLoginModal({
  payload,
  onClose,
}: {
  payload: ShareLoginPayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!payload) return null;

  const { directUrl, plainText, whatsappHref } = buildLoginShareDetails(payload);
  const roleLabel = getRoleLabel(payload.role);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      toast.success("Copied login link and credentials!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Please copy manually from the box below.");
    }
  };

  return (
    <GlassModal
      open={Boolean(payload)}
      onClose={onClose}
      title="Login Link Ready to Share"
      subtitle={`${payload.recipientName} • ${roleLabel}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
            Direct Role URL
          </p>
          <p className="text-xs font-mono font-bold text-slate-900 break-all">
            {directUrl}
          </p>
          <div className="pt-1.5 border-t border-indigo-200/70 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
            <span>
              Mobile: <strong className="font-mono">{payload.mobile}</strong>
            </span>
            <span>
              {payload.secretLabel}:{" "}
              <strong className="font-mono">{payload.secretValue}</strong>
            </span>
          </div>
        </div>

        <pre className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
          {plainText}
        </pre>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyAll}
            className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copied ? "Copied!" : "Copy Link & Details"}
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            Send via WhatsApp
          </a>
        </div>
      </div>
    </GlassModal>
  );
}
