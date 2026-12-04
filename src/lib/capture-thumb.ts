import { toCanvas } from 'html-to-image';
import { getViewportForBounds } from '@xyflow/react';
import type { AppNode } from '@/components/nodes/types';
import { getNodeDimensions } from './graph-utils';

const THUMB_WIDTH = 800;
const THUMB_HEIGHT = 500;

const SVG_STYLE_PROPS = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'visibility',
] as const;

function computeNodesBounds(nodes: AppNode[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const { width, height } = getNodeDimensions(node);
    minX = Math.min(minX, node.position.x);
    minY = Math.min(minY, node.position.y);
    maxX = Math.max(maxX, node.position.x + width);
    maxY = Math.max(maxY, node.position.y + height);
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * html-to-image clones <svg> with cloneNode(true) and skips inlining computed
 * CSS styles on SVG descendants, causing edges, knobs, waveforms, and icons to
 * lose Tailwind/React Flow classes and fall back to solid black SVG fills.
 * Temporarily inline computed styles on SVG elements during capture, then restore.
 */
function inlineSvgStyles(root: HTMLElement): () => void {
  const originals: { el: SVGElement; prevStyle: string | null }[] = [];
  const svgElements = root.querySelectorAll<SVGElement>('svg, svg *');

  for (const el of svgElements) {
    const prevStyle = el.getAttribute('style');
    const computed = getComputedStyle(el);
    originals.push({ el, prevStyle });
    for (const prop of SVG_STYLE_PROPS) {
      const value = computed.getPropertyValue(prop);
      if (value) el.style.setProperty(prop, value);
    }
    if (el.tagName.toLowerCase() === 'svg') {
      el.style.overflow = computed.overflow;
    }
  }

  return () => {
    for (const { el, prevStyle } of originals) {
      if (prevStyle === null) el.removeAttribute('style');
      else el.setAttribute('style', prevStyle);
    }
  };
}

export async function captureFlowThumbnail(nodes: AppNode[]): Promise<string> {
  if (nodes.length === 0) return '';
  const viewportEl = document.querySelector<HTMLElement>('.react-flow__viewport');
  const reactFlowEl = document.querySelector<HTMLElement>('.react-flow');
  if (!viewportEl) return '';

  const restoreSvgStyles = inlineSvgStyles(viewportEl);
  try {
    const bounds = computeNodesBounds(nodes);
    const viewport = getViewportForBounds(
      bounds,
      THUMB_WIDTH,
      THUMB_HEIGHT,
      0.15,
      1.25,
      0.16,
    );

    const flowCanvas = await toCanvas(viewportEl, {
      width: THUMB_WIDTH,
      height: THUMB_HEIGHT,
      pixelRatio: 2,
      style: {
        width: `${THUMB_WIDTH}px`,
        height: `${THUMB_HEIGHT}px`,
        transformOrigin: '0 0',
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
      },
    });

    const out = document.createElement('canvas');
    out.width = THUMB_WIDTH;
    out.height = THUMB_HEIGHT;
    const ctx = out.getContext('2d');
    if (!ctx) return '';

    const rfBg = reactFlowEl ? getComputedStyle(reactFlowEl).backgroundColor : '';
    const isTransparent = !rfBg || rfBg === 'rgba(0, 0, 0, 0)' || rfBg === 'transparent';
    const bg = !isTransparent
      ? rfBg
      : getComputedStyle(document.body).backgroundColor || '#111111';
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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(flowCanvas, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);

    const webp = out.toDataURL('image/webp', 0.85);
    if (webp.startsWith('data:image/webp')) return webp;
    return out.toDataURL('image/jpeg', 0.86);
  } catch {
    return '';
  } finally {
    restoreSvgStyles();
  }
}
