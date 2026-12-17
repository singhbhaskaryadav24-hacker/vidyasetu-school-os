import { UserRole } from "@/types/school";

export interface ShareLoginPayload {
  role: Exclude<UserRole, "super_admin">;
  recipientName: string;
  mobile: string;
  secretLabel: string;
  secretValue: string;
  schoolName: string;
  schoolSlug?: string;
  extraNote?: string;
}

export function getRolePath(role: Exclude<UserRole, "super_admin">): string {
  switch (role) {
    case "school_admin":
      return "/admin";
    case "teacher":
      return "/teacher";
    case "parent":
      return "/parent";
    case "driver":
      return "/driver";
    case "support_staff":
      return "/staff";
  }
}

export function getRoleLabel(role: Exclude<UserRole, "super_admin">): string {
  switch (role) {
    case "school_admin":
      return "School Admin Portal";
    case "teacher":
      return "Teacher Portal";
    case "parent":
      return "Parent Portal";
    case "driver":
      return "Bus Driver Portal";
    case "support_staff":
      return "Support Staff Portal";
  }
}

export function buildLoginShareDetails(payload: ShareLoginPayload): {
  directUrl: string;
  plainText: string;
  whatsappHref: string;
} {
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://vidyasetu-school-os.vercel.app";
  const basePath = getRolePath(payload.role);
  const directUrl = payload.schoolSlug
    ? `${origin}${basePath}?school=${encodeURIComponent(payload.schoolSlug)}`
    : `${origin}${basePath}`;
  const roleLabel = getRoleLabel(payload.role);
  const cleanMobile = payload.mobile.replace(/\D/g, "").slice(-10);

  const lines = [
    `Namaste ${payload.recipientName} ji,`,
    `Welcome to *${payload.schoolName}* (${roleLabel})!`,
    ``,
    `Open Direct Login Link:`,
    directUrl,
    ``,
    `Registered Mobile: ${cleanMobile || payload.mobile}`,
    `${payload.secretLabel}: ${payload.secretValue}`,
  ];

  if (payload.extraNote) {
    lines.push(payload.extraNote);
  }
  lines.push(``, `Tip: Tap "Add to Home Screen" in your phone browser to install as an app.`);

  const plainText = lines.join("\n");
  const waNumber = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;
  const whatsappHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    plainText
  )}`;

  return { directUrl, plainText, whatsappHref };
}
