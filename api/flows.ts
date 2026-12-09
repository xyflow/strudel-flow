import process from 'node:process';
import { Buffer } from 'node:buffer';
import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

const profanityMatcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

function containsProfanity(text: unknown): boolean {
  return typeof text === 'string' && text.trim().length > 0 && profanityMatcher.hasMatch(text);
}

const MAX_STATE_BYTES = 150_000;
const MAX_THUMB_BYTES = 350_000;
const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 48;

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
  return Number.isFinite(cpm) && cpm > 0;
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
  const idParam = searchParams.get('id');

  // Single flow fetch: GET /api/flows?id=4
  if (idParam !== null) {
    const id = Number(idParam);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ error: 'Invalid flow id.' }, 400);
    }
    const singleQuery = new URLSearchParams({
      select: 'id,created_at,state,summary,thumb_url',
      id: `eq.${id}`,
      limit: '1',
    });
    const singleRes = await fetch(
      `${config.url}/rest/v1/flows?${singleQuery.toString()}`,
      { headers: supabaseHeaders(config.key) },
    );
    if (!singleRes.ok) {
      return jsonResponse({ error: 'Failed to load flow.' }, 502);
    }
    const singleRows = (await singleRes.json()) as {
      id: number;
      created_at: string;
      state: unknown;
      summary: string;
      thumb_url: string;
    }[];
    if (!singleRows[0]) {
      return jsonResponse({ error: `Flow #${id} could not be found.` }, 404);
    }
    return jsonResponse(singleRows[0], 200, 'public, max-age=60');
  }

  const rawLimit = Number(searchParams.get('limit') ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(MAX_LIMIT, Math.floor(rawLimit)))
    : DEFAULT_LIMIT;
  const before = searchParams.get('before');
  const idsParam = searchParams.get('ids');

  const query = new URLSearchParams({
    select: 'id,created_at,summary,thumb_url',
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

  let body: { state?: unknown; summary?: unknown; thumbnail?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  if (!isValidFlowState(body.state)) {
    return jsonResponse({ error: 'Flow must contain at least one valid node.' }, 400);
  }

  if (JSON.stringify(body.state).length > MAX_STATE_BYTES) {
    return jsonResponse({ error: 'Flow is too large to save.' }, 413);
  }

  const summary =
    typeof body.summary === 'string' ? body.summary.trim().slice(0, 200) : '';
  const stateNotes = (body.state as { notes?: unknown }).notes;
  if (containsProfanity(summary) || containsProfanity(stateNotes)) {
    return jsonResponse({ error: 'Keep it PG!' }, 400);
  }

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

  const insertRes = await fetch(`${config.url}/rest/v1/flows`, {
    method: 'POST',
    headers: supabaseHeaders(config.key, {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify({ state: body.state, summary, thumb_url: '' }),
  });

  if (!insertRes.ok) {
    return jsonResponse({ error: 'Failed to save flow.' }, 502);
  }

  const inserted = (await insertRes.json()) as {
    id: number;
    created_at: string;
    summary: string;
    thumb_url: string;
  }[];
  const created = inserted[0];
  if (!created) {
    return jsonResponse({ error: 'Failed to create flow record.' }, 502);
  }

  let thumbUrl = '';

  if (thumbBytes) {
    const objectPath = `${created.id}.${thumbExt}`;
    const uploadRes = await fetch(
      `${config.url}/storage/v1/object/flow-thumbs/${objectPath}`,
      {
        method: 'POST',
        headers: supabaseHeaders(config.key, {
          'Content-Type': thumbMime,
          'cache-control': '31536000',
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
      // Pre-warm the edge thumbnail proxy so WhatsApp/iMessage unfurls hit cache immediately
      try {
        const origin = new URL(request.url).origin;
        await fetch(`${origin}/thumb/${created.id}.jpg`);
      } catch {
        // Non-fatal warm-up
      }
    }
  }

  return jsonResponse(
    {
      id: created.id,
      created_at: created.created_at,
      summary: created.summary,
      thumb_url: thumbUrl,
    },
    201,
  );
}
