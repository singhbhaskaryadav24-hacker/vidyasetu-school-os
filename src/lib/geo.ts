/**
 * Haversine formula to calculate great-circle distance in meters between
 * two latitude/longitude coordinates.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getCurrentHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function computeGrade(percentage: number): string {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C";
  if (percentage >= 33) return "D";
  return "E";
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

async function compressImageWithCanvas(
  file: File,
  options: { maxDim: number; maxBase64Chars: number; squareCrop?: boolean }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not available"));
          return;
        }

        const drawSource = (targetW: number, targetH: number) => {
          canvas.width = targetW;
          canvas.height = targetH;
          if (options.squareCrop) {
            const side = Math.min(img.width, img.height);
            const sx = Math.floor((img.width - side) / 2);
            const sy = Math.floor((img.height - side) / 2);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, targetW, targetH);
          } else {
            ctx.drawImage(img, 0, 0, targetW, targetH);
          }
        };

        let width = options.squareCrop ? options.maxDim : img.width;
        let height = options.squareCrop ? options.maxDim : img.height;
        if (!options.squareCrop && (width > options.maxDim || height > options.maxDim)) {
          if (width > height) {
            height = Math.round((height * options.maxDim) / width);
            width = options.maxDim;
          } else {
            width = Math.round((width * options.maxDim) / height);
            height = options.maxDim;
          }
        }
        drawSource(width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > options.maxBase64Chars && quality > 0.2) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        while (dataUrl.length > options.maxBase64Chars && width > 96) {
          width = Math.round(width * 0.72);
          height = Math.round(height * 0.72);
          drawSource(width, height);
          dataUrl = canvas.toDataURL("image/jpeg", 0.52);
        }
        resolve(dataUrl);
      };
      img.src = String(e.target?.result || "");
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Client-side image compression using HTML5 Canvas to ensure homework
 * attachments stay strictly below 80 KB before saving to DB.
 */
export async function compressImageUnder80KB(file: File): Promise<string> {
  // Base64 size ~ 0.75 * length; target <= 78KB raw bytes (~104KB base64 chars)
  return compressImageWithCanvas(file, {
    maxDim: 960,
    maxBase64Chars: 104000,
    squareCrop: false,
  });
}

/**
 * Client-side square thumbnail compression using HTML5 Canvas to ensure
 * student ID photos stay strictly below 35 KB (~46,500 base64 chars).
 */
export async function compressStudentPhotoUnder35KB(file: File): Promise<string> {
  return compressImageWithCanvas(file, {
    maxDim: 240,
    maxBase64Chars: 46000,
    squareCrop: true,
  });
}

export function extractYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = trimmed.match(p);
    if (m?.[1]) {
      return `https://www.youtube.com/embed/${m[1]}?rel=0`;
    }
  }
  return null;
}

export function addDaysISO(baseISO: string, days: number): string {
  const d = new Date(`${baseISO}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonthsISO(baseISO: string, months: number): string {
  const d = new Date(`${baseISO}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function getPlanStatusInfo(settings: {
  plan_tier: string;
  plan_billing_cycle: string;
  plan_expiry_date: string;
}): {
  tierLabel: string;
  status: "Trial" | "Complimentary" | "Active" | "Expiring Soon" | "Expired";
  daysRemaining: number;
  isExpired: boolean;
  tone: "emerald" | "amber" | "rose" | "indigo" | "slate";
} {
  const todayStr = getTodayISO();
  const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
  const expStr = settings.plan_expiry_date || addDaysISO(todayStr, 30);
  const expMs = new Date(`${expStr}T00:00:00`).getTime();
  const daysRemaining = Math.ceil((expMs - todayMs) / 86400000);
  const isExpired = daysRemaining < 0;

  const tierLabel =
    settings.plan_tier === "complimentary"
      ? "Complimentary Free Access (₹0)"
      : settings.plan_tier === "starter"
      ? "Starter Plan"
      : settings.plan_tier === "growth"
      ? "Growth Plan"
      : settings.plan_tier === "enterprise"
      ? "Enterprise Plan"
      : "Free Trial";

  if (isExpired) {
    return {
      tierLabel,
      status: "Expired",
      daysRemaining,
      isExpired: true,
      tone: "rose",
    };
  }
  if (settings.plan_tier === "complimentary") {
    return {
      tierLabel,
      status: "Complimentary",
      daysRemaining,
      isExpired: false,
      tone: "indigo",
    };
  }
  if (settings.plan_tier === "free_trial") {
    return {
      tierLabel,
      status: daysRemaining <= 5 ? "Expiring Soon" : "Trial",
      daysRemaining,
      isExpired: false,
      tone: daysRemaining <= 5 ? "amber" : "indigo",
    };
  }
  if (daysRemaining <= 7) {
    return {
      tierLabel,
      status: "Expiring Soon",
      daysRemaining,
      isExpired: false,
      tone: "amber",
    };
  }
  return {
    tierLabel,
    status: "Active",
    daysRemaining,
    isExpired: false,
    tone: "emerald",
  };
}
