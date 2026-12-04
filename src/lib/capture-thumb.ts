import { toCanvas } from 'html-to-image';
import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';

const THUMB_WIDTH = 800;
const THUMB_HEIGHT = 500;

export async function captureFlowThumbnail(nodes: AppNode[]): Promise<string> {
  if (nodes.length === 0) return '';
  const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
  if (!viewportEl) return '';

  try {
    const bounds = getNodesBounds(nodes);
    const viewport = getViewportForBounds(
      bounds,
      THUMB_WIDTH,
      THUMB_HEIGHT,
      0.15,
      1.5,
      0.14,
    );

    const flowCanvas = await toCanvas(viewportEl, {
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      pixelRatio: 1,
      style: {
        width: `${THUMB_WIDTH}px`,
        height: `${THUMB_HEIGHT}px`,
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
      },
    });

    const out = document.createElement('canvas');
    out.width = THUMB_WIDTH;
    out.height = THUMB_HEIGHT;
    const ctx = out.getContext('2d');
    if (!ctx) return '';

    const bg = getComputedStyle(document.body).backgroundColor || '#111111';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);

    // Composite Hydra background underneath when active
    const hydraCanvas = document.querySelector<HTMLCanvasElement>(
      '.reactflow-wrapper[data-hydra-active="true"] > canvas',
    );
    if (hydraCanvas && hydraCanvas.width > 0 && hydraCanvas.height > 0) {
      const opacity = Number(getComputedStyle(hydraCanvas).opacity || '1');
      ctx.save();
      ctx.globalAlpha = Number.isFinite(opacity) ? opacity : 1;
      const scale = Math.max(
        THUMB_WIDTH / hydraCanvas.width,
        THUMB_HEIGHT / hydraCanvas.height,
      );
      const dw = hydraCanvas.width * scale;
      const dh = hydraCanvas.height * scale;
      ctx.drawImage(
        hydraCanvas,
        (THUMB_WIDTH - dw) / 2,
        (THUMB_HEIGHT - dh) / 2,
        dw,
        dh,
      );
      ctx.restore();
    }

    ctx.drawImage(flowCanvas, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);

    const webp = out.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp')) return webp;
    return out.toDataURL('image/jpeg', 0.84);
  } catch {
    return '';
  }
}
