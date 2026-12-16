import { useCallback, useEffect, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import Editor from '@/components/editor/editor';
import { FlowsGallery } from '@/components/gallery/flows-gallery';
import { ChristmasOverlay } from '@/components/seasonal/christmas-overlay';
import { themeStyles } from '@/data/css/themes';
import { appPath, stripBasePath } from '@/lib/routes';
import { useAppStore } from '@/store/app-store';

type Route =
  | { view: 'editor'; flowId: number | null }
  | { view: 'gallery'; mode: 'all' | 'yours' };

function parseRoute(pathname: string): Route {
  const clean = stripBasePath(pathname);
  if (clean === '/all') return { view: 'gallery', mode: 'all' };
  if (clean === '/yours') return { view: 'gallery', mode: 'yours' };
  const match = /^\/(\d+)$/.exec(clean);
  if (match) return { view: 'editor', flowId: Number(match[1]) };
  return { view: 'editor', flowId: null };
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const theme = useAppStore((state) => state.theme);

  useEffect(() => {
    if (window.location.hash.startsWith('#patch=')) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    }
    try {
      const saved = window.localStorage.getItem('strudel-flow:color-mode');
      if (saved === 'light' || saved === 'dark') {
        document.documentElement.dataset.theme = saved;
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'theme-css';
    style.textContent = themeStyles[theme] ?? themeStyles.caffeine;
    document.head.appendChild(style);
    return () => style.remove();
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      if (useAppStore.getState().isPlaying) {
        useAppStore.setState({ isPlaying: false });
      }
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const fullPath = appPath(nextPath);
    if (fullPath !== window.location.pathname) {
      if (useAppStore.getState().isPlaying) {
        useAppStore.setState({ isPlaying: false });
      }
      window.history.pushState(null, '', fullPath);
    }
    setPathname(fullPath);
  }, []);

  const route = parseRoute(pathname);

  if (route.view === 'gallery') {
    return (
      <>
        <ChristmasOverlay />
        <FlowsGallery mode={route.mode} onNavigate={navigate} />
      </>
    );
  }

  return (
    <ReactFlowProvider>
      <ChristmasOverlay />
      <div className="relative h-screen w-full overflow-hidden">
        <main className="h-full w-full">
          <Editor flowId={route.flowId} onNavigate={navigate} />
        </main>
      </div>
    </ReactFlowProvider>
  );
}
