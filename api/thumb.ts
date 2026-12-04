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

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const id = Number(reqUrl.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return new Response('Invalid flow id', { status: 400 });
  }

  const config = getSupabaseConfig();
  if (!config) {
    return new Response('Storage not configured', { status: 503 });
  }

  // Try direct .jpg path first (fastest, 1 hop), then fall back to the DB row's thumb_url
  let imageUrl = `${config.url}/storage/v1/object/public/flow-thumbs/${id}.jpg`;
  let imgRes = await fetch(imageUrl);

  if (!imgRes.ok) {
    const query = new URLSearchParams({
      select: 'thumb_url',
      id: `eq.${id}`,
      limit: '1',
    });
    const rowRes = await fetch(
      `${config.url}/rest/v1/flows?${query.toString()}`,
      {
        headers: {
          apikey: config.key,
          ...(config.key.startsWith('sb_secret_')
            ? {}
            : { Authorization: `Bearer ${config.key}` }),
        },
      },
    );
    if (rowRes.ok) {
      const rows = (await rowRes.json()) as { thumb_url?: string }[];
      const fallbackUrl = rows[0]?.thumb_url;
      if (fallbackUrl && /^https?:\/\//i.test(fallbackUrl)) {
        imageUrl = fallbackUrl;
        imgRes = await fetch(imageUrl);
      }
    }
  }

  if (!imgRes.ok) {
    return new Response('Not found', { status: 404 });
  }

  const bytes = await imgRes.arrayBuffer();
  const contentType = imgRes.headers.get('content-type') || 'image/jpeg';

  return new Response(request.method === 'HEAD' ? null : bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'CDN-Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export const HEAD = GET;
