export function getBasePath(): string {
  if (typeof window === 'undefined') return '';
  const { pathname, hostname } = window.location;
  if (
    pathname === '/strudel-flow' ||
    pathname.startsWith('/strudel-flow/') ||
    hostname === 'xyflow.com' ||
    hostname.endsWith('.xyflow.com')
  ) {
    return '/strudel-flow';
  }
  return '';
}

export function appPath(subpath: string): string {
  const base = getBasePath();
  const clean = subpath.startsWith('/') ? subpath : `/${subpath}`;
  if (clean === '/') return base || '/';
  return `${base}${clean}`;
}

export function stripBasePath(pathname: string): string {
  const base = getBasePath();
  let stripped = pathname;
  if (base && (stripped === base || stripped.startsWith(`${base}/`))) {
    stripped = stripped.slice(base.length) || '/';
  }
  return stripped.replace(/\/+$/, '') || '/';
}

export function appUrl(subpath: string): string {
  return `${window.location.origin}${appPath(subpath)}`;
}
