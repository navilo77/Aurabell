import { createClient, type SupabaseClient, type RealtimeChannel } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let _supabase: SupabaseClient | null = null;
let _initAttempted = false;
let _initError: Error | null = null;

function initializeSupabase(): SupabaseClient | null {
  if (_initAttempted) return _supabase;
  _initAttempted = true;

  if (!supabaseUrl || !supabaseAnonKey) {
    _initError = new Error(
      "[Supabase] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Realtime features unavailable."
    );
    console.warn(_initError.message);
    return null;
  }

  try {
    _supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch (e) {
    _initError = e instanceof Error ? e : new Error(String(e));
    console.error("[Supabase] Initialization failed:", _initError);
    _supabase = null;
  }

  return _supabase;
}

function getClient(): SupabaseClient | null {
  if (!_initAttempted) initializeSupabase();
  return _supabase;
}

function assertClient(): SupabaseClient {
  const client = getClient();
  if (!client) {
    throw _initError ?? new Error(
      "[Supabase] Client not initialized. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
  return client;
}

const channelCache = new Map<string, RealtimeChannel>();

function createChannel(name: string, options?: Parameters<SupabaseClient["channel"]>[1]) {
  return assertClient().channel(name, options);
}

function removeChannel(channel: RealtimeChannel) {
  const client = getClient();
  if (client) {
    channelCache.forEach((cached, key) => {
      if (cached === channel) channelCache.delete(key);
    });
    client.removeChannel(channel);
  }
}

function from(table: string) {
  return assertClient().from(table);
}

function auth() {
  return assertClient().auth;
}

function storage() {
  return assertClient().storage;
}

function functions() {
  return assertClient().functions;
}

function rpc<T>(fn: string, params?: object) {
  return assertClient().rpc(fn, params);
}

// Export a function that returns the client (or null if not configured)
// Call sites should use: const supabase = getSupabase(); if (!supabase) return;
export function getSupabase(): SupabaseClient | null {
  return getClient();
}

// Also export a supabase object for backward compatibility with method calls
// This object throws descriptive errors when methods are accessed without config
const supabaseMethods = {
  channel: (name: string, options?: Parameters<SupabaseClient["channel"]>[1]) => createChannel(name, options),
  removeChannel: (channel: RealtimeChannel) => removeChannel(channel),
  from: (table: string) => from(table),
  auth: () => auth(),
  storage: () => storage(),
  functions: () => functions(),
  rpc: <T>(fn: string, params?: object) => rpc<T>(fn, params),
} as const;

export const supabase = supabaseMethods;
export type { SupabaseClient };