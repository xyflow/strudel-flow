import process from 'node:process';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

const MAX_STATE_BYTES = 150_000;
const MAX_THUMB_BYTES = 350_000;
const MAX_NAME_LENGTH = 48;
const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 48;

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

function parseTotal(contentRange: string | null, fallback: number): number {
  if (!contentRange) return fallback;
  const slash = contentRange.lastIndexOf('/');
  if (slash === -1) return fallback;
  const parsed = Number(contentRange.slice(slash + 1));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isValidFlowState(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const state = value as Record<string, unknown>;
  if (!Array.isArray(state.nodes) || state.nodes.length === 0) return false;
  if (!Array.isArray(state.edges)) return false;
  if (typeof state.theme !== 'string') return false;
  const cpm = Number(state.cpm);
  if (!Number.isFinite(cpm) || cpm <= 0) return false;
  return true;
}

export async function GET(request: Request): Promise<Response> {
  const config = getSupabaseConfig();
  if (!config) {
    return jsonResponse(
      { error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
      503,
    );
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get('limit') ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(MAX_LIMIT, Math.floor(rawLimit)))
    : DEFAULT_LIMIT;
  const before = searchParams.get('before');
  const idsParam = searchParams.get('ids');

  const query = new URLSearchParams({
    select: 'id,created_at,name,summary,thumb_url',
    order: 'id.desc',
    limit: String(limit + 1),
  });

  if (idsParam !== null) {
    const ids = idsParam
      .split(',')
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 100);
    if (ids.length === 0) {
      return jsonResponse({ items: [], total: 0, nextBefore: null });
    }
    query.set('id', `in.(${ids.join(',')})`);
  } else if (before) {
    const beforeId = Number(before);
    if (Number.isInteger(beforeId) && beforeId > 0) {
      query.set('id', `lt.${beforeId}`);
    }
  }

  const res = await fetch(`${config.url}/rest/v1/flows?${query.toString()}`, {
    headers: supabaseHeaders(config.key, { Prefer: 'count=exact' }),
  });

  if (!res.ok) {
    return jsonResponse({ error: 'Failed to load flows.' }, 502);
  }

  const rows = (await res.json()) as {
    id: number;
    created_at: string;
    name: string;
    summary: string;
    thumb_url: string;
  }[];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextBefore =
    hasMore && items.length > 0 ? items[items.length - 1].id : null;
  const total = parseTotal(res.headers.get('content-range'), items.length);

  return jsonResponse({ items, total, nextBefore });
}

export async function POST(request: Request): Promise<Response> {
  const config = getSupabaseConfig();
  if (!config) {
    return jsonResponse(
      { error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
      503,
    );
  }

  let body: {
    name?: unknown;
    state?: unknown;
    summary?: unknown;
    thumbnail?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const parsedName = sanitizeName(body.name);
  if (parsedName.error) {
    return jsonResponse({ error: parsedName.error }, 400);
  }

  if (!isValidFlowState(body.state)) {
    return jsonResponse({ error: 'Flow must contain at least one valid node.' }, 400);
  }

  const serializedState = JSON.stringify(body.state);
  if (serializedState.length > MAX_STATE_BYTES) {
    return jsonResponse({ error: 'Flow is too large to save.' }, 413);
  }

  const summary =
    typeof body.summary === 'string' ? body.summary.trim().slice(0, 200) : '';

  let thumbBytes: Buffer | null = null;
  let thumbMime = 'image/webp';
  let thumbExt = 'webp';

  if (typeof body.thumbnail === 'string' && body.thumbnail.length > 0) {
    const match = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(
      body.thumbnail,
    );
    if (!match) {
      return jsonResponse({ error: 'Unsupported thumbnail image format.' }, 400);
    }
    thumbMime = match[1];
    thumbExt =
      thumbMime === 'image/png'
        ? 'png'
        : thumbMime === 'image/jpeg'
          ? 'jpg'
          : 'webp';
    thumbBytes = Buffer.from(match[2], 'base64');
    if (thumbBytes.byteLength > MAX_THUMB_BYTES) {
      return jsonResponse({ error: 'Thumbnail image is too large.' }, 413);
    }
  }

  const editToken = randomUUID();

  // 1. Insert the flow row to obtain its sequential ID
  const insertRes = await fetch(`${config.url}/rest/v1/flows`, {
    method: 'POST',
    headers: supabaseHeaders(config.key, {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify({
      name: parsedName.value,
      edit_token: editToken,
      state: body.state,
      summary,
      thumb_url: '',
    }),
  });

  if (!insertRes.ok) {
    return jsonResponse({ error: 'Failed to save flow.' }, 502);
  }

  const inserted = (await insertRes.json()) as {
    id: number;
    created_at: string;
    name: string;
    summary: string;
    thumb_url: string;
  }[];
  const created = inserted[0];
  if (!created) {
    return jsonResponse({ error: 'Failed to create flow record.' }, 502);
  }

  let thumbUrl = '';

  // 2. Upload the canvas snapshot thumbnail to Supabase Storage
  if (thumbBytes) {
    const objectPath = `${created.id}.${thumbExt}`;
    const uploadRes = await fetch(
      `${config.url}/storage/v1/object/flow-thumbs/${objectPath}`,
      {
        method: 'POST',
        headers: supabaseHeaders(config.key, {
          'Content-Type': thumbMime,
          'x-upsert': 'true',
        }),
        body: new Uint8Array(thumbBytes),
      },
    );

    if (uploadRes.ok) {
      thumbUrl = `${config.url}/storage/v1/object/public/flow-thumbs/${objectPath}`;
      await fetch(`${config.url}/rest/v1/flows?id=eq.${created.id}`, {
        method: 'PATCH',
        headers: supabaseHeaders(config.key, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ thumb_url: thumbUrl }),
      });
    }
  }

  return jsonResponse(
    {
      id: created.id,
      created_at: created.created_at,
      name: created.name,
      summary: created.summary,
      thumb_url: thumbUrl,
      edit_token: editToken,
    },
    201,
  );
}
