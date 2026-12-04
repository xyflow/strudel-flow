import process from 'node:process';
import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

const MAX_NAME_LENGTH = 48;

const profanityMatcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

function sanitizeName(raw: unknown): { value: string; error?: string } {
  if (typeof raw !== 'string') return { value: '' };
  const cleaned = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH);
  if (!cleaned) return { value: '' };
  if (/https?:\/\/|www\./i.test(cleaned) || profanityMatcher.hasMatch(cleaned)) {
    return { value: '', error: 'Please choose a different name.' };
  }
  return { value: cleaned };
}

function getSupabaseConfig() {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    ''
  ).replace(/\/+$/, '');
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SECRET_KEY ??
    '';
  if (!url || !key) return null;
  return { url, key };
}

function supabaseHeaders(key: string, extra: Record<string, string> = {}) {
  return {
    apikey: key,
    ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
    ...extra,
  };
}

function jsonResponse(body: unknown, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cache,
    },
  });
}

function parseFlowId(request: Request): number | null {
  const { pathname } = new URL(request.url);
  const segment = pathname.split('/').filter(Boolean).pop() ?? '';
  const id = Number(segment);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(request: Request): Promise<Response> {
  const config = getSupabaseConfig();
  if (!config) {
    return jsonResponse(
      { error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
      503,
    );
  }

  const id = parseFlowId(request);
  if (!id) {
    return jsonResponse({ error: 'Invalid flow id.' }, 400);
  }

  const query = new URLSearchParams({
    select: 'id,created_at,name,state,summary,thumb_url',
    id: `eq.${id}`,
    limit: '1',
  });

  const res = await fetch(`${config.url}/rest/v1/flows?${query.toString()}`, {
    headers: supabaseHeaders(config.key),
  });

  if (!res.ok) {
    return jsonResponse({ error: 'Failed to load flow.' }, 502);
  }

  const rows = (await res.json()) as {
    id: number;
    created_at: string;
    name: string;
    state: unknown;
    summary: string;
    thumb_url: string;
  }[];
  if (!rows[0]) {
    return jsonResponse({ error: 'Flow not found.' }, 404);
  }

  return jsonResponse(rows[0], 200, 'no-store');
}

export async function PATCH(request: Request): Promise<Response> {
  const config = getSupabaseConfig();
  if (!config) {
    return jsonResponse(
      { error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
      503,
    );
  }

  const id = parseFlowId(request);
  if (!id) {
    return jsonResponse({ error: 'Invalid flow id.' }, 400);
  }

  let body: { name?: unknown; editToken?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const editToken = typeof body.editToken === 'string' ? body.editToken.trim() : '';
  if (!editToken) {
    return jsonResponse({ error: 'Only the creator can rename this flow.' }, 403);
  }

  const parsedName = sanitizeName(body.name);
  if (parsedName.error) {
    return jsonResponse({ error: parsedName.error }, 400);
  }

  const checkRes = await fetch(
    `${config.url}/rest/v1/flows?select=id,edit_token&id=eq.${id}&limit=1`,
    { headers: supabaseHeaders(config.key) },
  );
  if (!checkRes.ok) {
    return jsonResponse({ error: 'Failed to verify flow.' }, 502);
  }
  const existing = (await checkRes.json()) as { id: number; edit_token: string }[];
  if (!existing[0]) {
    return jsonResponse({ error: 'Flow not found.' }, 404);
  }
  if (!existing[0].edit_token || existing[0].edit_token !== editToken) {
    return jsonResponse({ error: 'Only the creator can rename this flow.' }, 403);
  }

  const updateRes = await fetch(`${config.url}/rest/v1/flows?id=eq.${id}`, {
    method: 'PATCH',
    headers: supabaseHeaders(config.key, {
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify({ name: parsedName.value }),
  });

  if (!updateRes.ok) {
    return jsonResponse({ error: 'Failed to rename flow.' }, 502);
  }

  return jsonResponse({ id, name: parsedName.value });
}
