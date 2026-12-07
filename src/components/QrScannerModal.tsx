"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, QrCode } from "lucide-react";
import { GlassModal } from "./GlassUI";

export function QrScannerModal({
  open,
  onClose,
  expectedToken,
  onScanned,
}: {
  open: boolean;
  onClose: () => void;
  expectedToken: string;
  onScanned: (token: string) => void;
}) {
  const [cameraError, setCameraError] = useState<string>("");
  const [manualCode, setManualCode] = useState("");
  const scannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCameraError("");

    const startScanner = async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (!active) return;
        const containerId = "vidyasetu-qr-reader";
        const el = document.getElementById(containerId);
        if (!el) return;

        const qr = new Html5Qrcode(containerId);
        scannerRef.current = qr;
        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            qr.stop().catch(() => undefined);
            onScanned(decodedText);
            onClose();
          },
          () => undefined
        );
      } catch (err) {
        if (active) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "Camera unavailable on this device. Use manual Gate Token entry below."
          );
        }
      }
    };

    const timer = setTimeout(startScanner, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => undefined);
        scannerRef.current = null;
      }
    };
  }, [open, onClose, onScanned]);

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Scan School Gate QR Code"
      subtitle="Point camera at the printed Gate Attendance QR Poster"
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div
          id="vidyasetu-qr-reader"
          className="w-full min-h-[240px] rounded-2xl overflow-hidden bg-slate-900/90 flex items-center justify-center text-white text-xs"
        >
          {!cameraError && (
            <span className="flex items-center gap-2 text-slate-300">
              <Camera className="w-4 h-4 animate-pulse" />
              Initializing camera scanner...
            </span>
          )}
        </div>

        {cameraError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <strong>Camera Note:</strong> {cameraError}
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 space-y-2">
          <label className="text-xs font-bold text-slate-600 block">
            Manual Gate QR Token / Demo Verification
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={expectedToken}
              className="glass-input flex-1 px-3 py-2 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => {
                onScanned(manualCode.trim() || expectedToken);
                onClose();
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              Verify
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Active Gate Token: <code className="font-mono">{expectedToken}</code> (still enforces 50m GPS geofence!)
          </p>
        </div>
      </div>
    </GlassModal>
  );
}
