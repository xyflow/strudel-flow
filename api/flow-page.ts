import fs from 'node:fs';
import path from 'node:path';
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

let cachedHtml: string | null = null;

async function loadIndexHtml(request: Request, origin: string): Promise<string | null> {
  if (cachedHtml) return cachedHtml;
  const distPath = path.join(process.cwd(), 'dist', 'index.html');
  try {
    const content = fs.readFileSync(distPath, 'utf8');
    if (content.includes('id="root"') && !content.includes('/src/main.tsx')) {
      cachedHtml = content;
      return content;
    }
  } catch {
    // Fall back to fetching from origin (e.g. local dev)
  }
  try {
    const cookie = request.headers.get('cookie');
    const res = await fetch(new URL('/index.html', origin), {
      headers: cookie ? { cookie } : undefined,
    });
    if (res.ok) {
      const content = await res.text();
      if (content.includes('id="root"')) {
        return content;
      }
    }
  } catch {
    // Fall through
  }
  return null;
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const origin = reqUrl.origin;
  const idParam = reqUrl.searchParams.get('id');
  const id = Number(idParam);

  let html = await loadIndexHtml(request, origin);
  if (!html) {
    return Response.redirect(new URL('/', origin), 302);
  }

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

  const isProd = process.env.VERCEL_ENV === 'production';
  const baseUrl = isProd ? 'https://xyflow.com/strudel-flow' : origin;
  const pageUrl = `${baseUrl}/${id}`;
  const label = `Strudel Flow No. ${id.toLocaleString()}`;
  const summary = flow?.summary?.trim() || '';
  const title = summary ? `${label} — ${summary}` : label;
  const description = summary
    ? `${summary} — Play and remix ${label}.`
    : `Play and remix ${label}.`;
  const hasThumb = Boolean(flow?.thumb_url && /^https?:\/\//i.test(flow.thumb_url));
  const image = hasThumb
    ? `${baseUrl}/thumb/${id}.jpg`
    : 'https://flow-machine-xyflow.vercel.app/strudel-flow-og.png';
  const mime = hasThumb ? imageMimeType(flow!.thumb_url) : 'image/png';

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
  html = replaceMeta(html, 'property', 'og:image:secure_url', image);
  html = replaceMeta(html, 'property', 'og:image:type', mime);
  html = replaceMeta(html, 'property', 'og:image:alt', title);
  html = replaceMeta(html, 'name', 'twitter:url', pageUrl);
  html = replaceMeta(html, 'name', 'twitter:title', title);
  html = replaceMeta(html, 'name', 'twitter:description', description);
  html = replaceMeta(html, 'name', 'twitter:image', image);
  html = replaceMeta(html, 'name', 'twitter:image:alt', title);

  return new Response(request.method === 'HEAD' ? null : html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
      'CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400',
    },
  });
}

export const HEAD = GET;
