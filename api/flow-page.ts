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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replaceMeta(
  html: string,
  attr: 'name' | 'property',
  key: string,
  content: string,
): string {
  const escaped = escapeHtml(content);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${attr}=["']${key}["'][^>]*content=["'])[^"']*(["'][^>]*>)`,
    'i',
  );
  if (pattern.test(html)) {
    return html.replace(pattern, `$1${escaped}$2`);
  }
  return html.replace(
    '</head>',
    `  <meta ${attr}="${key}" content="${escaped}" />\n  </head>`,
  );
}

function imageMimeType(url: string): string {
  const lower = url.toLowerCase().split('?')[0];
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const origin = reqUrl.origin;
  const idParam = reqUrl.searchParams.get('id');
  const id = Number(idParam);

  const indexRes = await fetch(new URL('/index.html', origin));
  if (!indexRes.ok) {
    return new Response('Not found', { status: 404 });
  }
  let html = await indexRes.text();

  if (!Number.isInteger(id) || id <= 0) {
    return new Response(html, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const config = getSupabaseConfig();
  let flow: { id: number; summary: string; thumb_url: string } | null = null;

  if (config) {
    try {
      const query = new URLSearchParams({
        select: 'id,summary,thumb_url',
        id: `eq.${id}`,
        limit: '1',
      });
      const res = await fetch(`${config.url}/rest/v1/flows?${query.toString()}`, {
        headers: {
          apikey: config.key,
          ...(config.key.startsWith('sb_secret_')
            ? {}
            : { Authorization: `Bearer ${config.key}` }),
        },
      });
      if (res.ok) {
        const rows = (await res.json()) as {
          id: number;
          summary: string;
          thumb_url: string;
        }[];
        flow = rows[0] ?? null;
      }
    } catch {
      // Fall back to default metadata if Supabase is unreachable
    }
  }

  const pageUrl = `${origin}/${id}`;
  const summary = flow?.summary?.trim() || '';
  const title = summary
    ? `${summary} — Strudel Flow`
    : `Flow No. ${id.toLocaleString()} — Strudel Flow`;
  const description = summary
    ? `Play and remix "${summary}" in Strudel Flow.`
    : `Play and remix Flow No. ${id.toLocaleString()} in Strudel Flow.`;
  const image =
    flow?.thumb_url && /^https?:\/\//i.test(flow.thumb_url)
      ? flow.thumb_url
      : `${origin}/strudel-flow-og.png`;

  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(
    /(<link\s+[^>]*rel=["']canonical["'][^>]*href=["'])[^"']*(["'][^>]*>)/i,
    `$1${escapeHtml(pageUrl)}$2`,
  );

  html = replaceMeta(html, 'name', 'description', description);
  html = replaceMeta(html, 'property', 'og:url', pageUrl);
  html = replaceMeta(html, 'property', 'og:title', title);
  html = replaceMeta(html, 'property', 'og:description', description);
  html = replaceMeta(html, 'property', 'og:image', image);
  html = replaceMeta(html, 'property', 'og:image:type', imageMimeType(image));
  html = replaceMeta(html, 'property', 'og:image:alt', title);
  html = replaceMeta(html, 'name', 'twitter:url', pageUrl);
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = replaceMeta(html, 'name', 'twitter:image', image);
  html = replaceMeta(html, 'name', 'twitter:image:alt', title);

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400',
    },
  });
}
