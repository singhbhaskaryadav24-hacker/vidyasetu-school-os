import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  "";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(supabaseUrl) &&
    Boolean(supabaseAnonKey) &&
    !supabaseUrl.includes("your-project-ref") &&
    !supabaseAnonKey.includes("your-supabase-anon-key") &&
    supabaseUrl.startsWith("http")
  );
}

let cachedClient: SupabaseClient | null = null;
let cachedAdminClient: SupabaseClient | null = null;
const tenantClientCache = new Map<string, SupabaseClient>();

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false },
    });
  }
  return cachedClient;
}

export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const key =
    supabaseServiceRoleKey && !supabaseServiceRoleKey.includes("your-supabase")
      ? supabaseServiceRoleKey
      : supabaseAnonKey;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(supabaseUrl, key, {
      auth: { persistSession: false },
    });
  }
  return cachedAdminClient;
}

/**
 * Returns a Supabase client scoped with the x-school-id header so PostgreSQL
 * RLS policies (`current_school_id()`) enforce strict tenant isolation.
 */
export function getSupabaseTenantServerClient(
  schoolId?: string
): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!schoolId) return getSupabaseServerClient();
  const cached = tenantClientCache.get(schoolId);
  if (cached) return cached;

  const key =
    supabaseServiceRoleKey && !supabaseServiceRoleKey.includes("your-supabase")
      ? supabaseServiceRoleKey
      : supabaseAnonKey;
  const client = createClient(supabaseUrl, key, {
    auth: { persistSession: false },
    global: {
      headers: {
        "x-school-id": schoolId,
      },
    },
  });
  tenantClientCache.set(schoolId, client);
  return client;
}
