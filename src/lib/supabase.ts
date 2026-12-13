import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
  user: SupabaseUser;
}

export interface SupabaseUser {
  id: string;
  email?: string;
}

const STORAGE_KEY = "iatw-supabase-session";

export const supabaseConfig = {
  url: (import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, ""),
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? "",
};

export const isSupabaseConfigured = Boolean(
  supabaseConfig.url && supabaseConfig.anonKey,
);

let cachedSession: SupabaseSession | null = null;

const loadSession = (): SupabaseSession | null => {
  if (cachedSession) return cachedSession;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cachedSession = raw ? JSON.parse(raw) : null;
    return cachedSession;
  } catch {
    return null;
  }
};

const saveSession = (session: SupabaseSession | null) => {
  cachedSession = session;
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures; auth still works for the current session.
  }
};

const headers = (accessToken?: string, extra?: Record<string, string>) => ({
  apikey: supabaseConfig.anonKey,
  Authorization: `Bearer ${accessToken ?? supabaseConfig.anonKey}`,
  ...extra,
});

const parseError = async (response: Response) => {
  try {
    const body = await response.json();
    return (
      body.message ||
      body.error_description ||
      body.error ||
      `Request failed (${response.status})`
    );
  } catch {
    return `Request failed (${response.status})`;
  }
};

export async function signIn(
  email: string,
  password: string,
): Promise<SupabaseSession> {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured yet.");

  const response = await fetch(
    `${supabaseConfig.url}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: headers(undefined, { "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    },
  );

  if (!response.ok) throw new Error(await parseError(response));
  const data = await response.json();
  const session: SupabaseSession = {
    ...data,
    expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in ?? 3600),
  };
  saveSession(session);
  return session;
}

export async function refreshSession(): Promise<SupabaseSession | null> {
  const session = loadSession();
  if (!session?.refresh_token || !isSupabaseConfigured) return null;

  const response = await fetch(
    `${supabaseConfig.url}/auth/v1/token?grant_type=refresh_token`,
    {
      method: "POST",
      headers: headers(undefined, { "Content-Type": "application/json" }),
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    },
  );

  if (!response.ok) {
    saveSession(null);
    return null;
  }

  const data = await response.json();
  const refreshed: SupabaseSession = {
    ...data,
    expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in ?? 3600),
  };
  saveSession(refreshed);
  return refreshed;
}

export async function getSession(): Promise<SupabaseSession | null> {
  const session = loadSession();
  if (!session) return null;
  const expiresAt = session.expires_at ?? 0;
  if (expiresAt && expiresAt - Math.floor(Date.now() / 1000) < 60) {
    return refreshSession();
  }
  return session;
}

export async function signOut() {
  const session = loadSession();
  if (session && isSupabaseConfigured) {
    await fetch(`${supabaseConfig.url}/auth/v1/logout`, {
      method: "POST",
      headers: headers(session.access_token),
    }).catch(() => undefined);
  }
  saveSession(null);
}

async function supabaseRequest(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<Response> {
  if (!isSupabaseConfigured)
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and add your project values.",
    );

  const session = await getSession();
  const response = await fetch(`${supabaseConfig.url}${path}`, {
    ...options,
    headers: {
      ...headers(session?.access_token),
      ...(options.headers ?? {}),
    },
  });

  if (response.status === 401 && retry && session?.refresh_token) {
    const refreshed = await refreshSession();
    if (refreshed) return supabaseRequest(path, options, false);
  }

  if (!response.ok) throw new Error(await parseError(response));
  return response;
}

export async function supabaseFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const response = await supabaseRequest(path, options, retry);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const parseTotalCount = (contentRange: string | null): number => {
  if (!contentRange) return 0;
  const slashIndex = contentRange.lastIndexOf("/");
  if (slashIndex === -1) return 0;
  const total = Number(contentRange.slice(slashIndex + 1));
  return Number.isFinite(total) ? total : 0;
};

export async function supabaseFetchWithCount<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; count: number }> {
  const response = await supabaseRequest(path, {
    ...options,
    headers: {
      Prefer: "count=exact",
      ...(options.headers ?? {}),
    },
  });
  const count = parseTotalCount(response.headers.get("content-range"));
  if (response.status === 204) return { data: undefined as T, count };
  const data = (await response.json()) as T;
  return { data, count };
}

export async function uploadBlogImage(file: File): Promise<string> {
  const session = await getSession();
  if (!session) throw new Error("Please sign in first.");

  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const response = await fetch(
    `${supabaseConfig.url}/storage/v1/object/blog-images/${path}`,
    {
      method: "POST",
      headers: headers(session.access_token, {
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": "false",
      }),
      body: file,
    },
  );

  if (!response.ok) throw new Error(await parseError(response));
  return `${supabaseConfig.url}/storage/v1/object/public/blog-images/${path}`;
}

export async function uploadSongAudio(
  file: File,
): Promise<{ publicUrl: string; storagePath: string }> {
  const session = await getSession();
  if (!session) throw new Error("Please sign in first.");

  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  const path = `${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const response = await fetch(
    `${supabaseConfig.url}/storage/v1/object/song-audio/${path}`,
    {
      method: "POST",
      headers: headers(session.access_token, {
        "Content-Type": file.type || "audio/mpeg",
        "x-upsert": "false",
      }),
      body: file,
    },
  );

  if (!response.ok) throw new Error(await parseError(response));
  return {
    publicUrl: `${supabaseConfig.url}/storage/v1/object/public/song-audio/${path}`,
    storagePath: path,
  };
}

export type StorageBucket = "blog-images" | "song-audio";

export function extractStoragePath(
  pathOrUrl: string | null | undefined,
  bucket: StorageBucket,
): string | null {
  const trimmed = pathOrUrl?.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    const match = trimmed.match(
      new RegExp(
        `\\/storage\\/v1\\/object\\/(?:(?:public|authenticated|sign)\\/)?${bucket}\\/([^?#]+)`,
        "i",
      ),
    );
    const rawPath = match?.[1];
    if (!rawPath) return null;
    try {
      return decodeURIComponent(rawPath);
    } catch {
      return rawPath;
    }
  }

  return trimmed.replace(/^\/+/, "");
}

export function extractBucketUrlsFromText(
  bucket: StorageBucket,
  inputs: Array<string | null | undefined>,
): string[] {
  const regex = new RegExp(
    `https?:\\/\\/[^\\s"'<>()]+\\/storage\\/v1\\/object\\/public\\/${bucket}\\/[^\\s"'<>()]+`,
    "gi",
  );
  const found = new Set<string>();

  for (const input of inputs) {
    if (!input) continue;
    const matches = input.match(regex);
    if (matches) {
      for (const m of matches) found.add(m);
    }
  }

  return Array.from(found);
}

export async function deleteStorageFiles(
  bucket: StorageBucket,
  pathsOrUrls: Array<string | null | undefined>,
): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }

  const uniquePaths = Array.from(
    new Set(
      pathsOrUrls
        .map((item) => extractStoragePath(item, bucket))
        .filter((path): path is string => Boolean(path)),
    ),
  );

  if (!uniquePaths.length) return;

  const session = await getSession();

  if (!session) {
    throw new Error("Please sign in to delete storage files.");
  }

  // Delete in batches of 100.
  for (let i = 0; i < uniquePaths.length; i += 100) {
    const batch = uniquePaths.slice(i, i + 100);

    await supabaseRequest(`/storage/v1/object/${bucket}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prefixes: batch,
      }),
    });
  }
}

export async function deleteBlogImage(
  pathOrUrl: string | null | undefined,
): Promise<void> {
  await deleteStorageFiles("blog-images", [pathOrUrl]);
}

export async function deleteBlogImages(
  pathsOrUrls: Array<string | null | undefined>,
): Promise<void> {
  await deleteStorageFiles("blog-images", pathsOrUrls);
}

export async function deleteSongAudio(
  storagePath: string | null | undefined,
): Promise<void> {
  await deleteStorageFiles("song-audio", [storagePath]);
}

export async function deleteSongAudios(
  pathsOrUrls: Array<string | null | undefined>,
): Promise<void> {
  await deleteStorageFiles("song-audio", pathsOrUrls);
}
