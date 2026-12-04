import process from 'node:process';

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

function supabaseHeaders(key: string) {
  return {
    apikey: key,
    ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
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

export async function GET(request: Request): Promise<Response> {
  const config = getSupabaseConfig();
  if (!config) {
    return jsonResponse(
      { error: 'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
      503,
    );
  }

  const { pathname } = new URL(request.url);
  const segment = pathname.split('/').filter(Boolean).pop() ?? '';
  const id = Number(segment);
  if (!Number.isInteger(id) || id <= 0) {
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

  return jsonResponse(rows[0], 200, 'public, max-age=60');
}
