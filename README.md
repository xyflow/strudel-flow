# Strudel Flow

A visual music and visuals playground built with [Strudel](https://strudel.cc), [Hydra](https://hydra.ojack.xyz), and [React Flow](https://reactflow.dev). Connect pads, chords, sounds, effects, and live visuals on a canvas and tweak them while they play.

## Run locally

```sh
pnpm install
pnpm dev
```

## Highlights

- **Modular audio & visuals** — wire up Pad grids, Chords, Sounds, Audio Effects, and Hydra visual nodes from the `+` button or by right-clicking the canvas.
- **Paste & copy code** — paste Strudel or Hydra code onto the canvas to turn it into nodes, or copy selected nodes back out as code.
- **Share & browse** — hit **Share** to save a snapshot and copy a link, or browse saved flows in the gallery.

## Self-hosting sharing (optional)

The editor runs fully in the browser. To enable **Share** and the gallery on Vercel + Supabase:

1. Run [`supabase/schema.sql`](supabase/schema.sql) in Supabase.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel.

## Adding a node

Nodes are registered in [`src/components/nodes/nodes.ts`](src/components/nodes/nodes.ts). For a quick effect node, add a `callNode` entry:

```ts
callNode('delay-node', { delay: 0.3, delaytime: 0.25 }, { title: 'Delay', icon: 'Waves' });
```

For custom controls, use `customNode` in the same file.

## Built with

[Strudel](https://strudel.cc) · [Hydra](https://hydra.ojack.xyz) · [React Flow](https://reactflow.dev) · [shadcn/ui](https://ui.shadcn.com)

Questions or ideas? Reach us via [xyflow.com/contact](https://xyflow.com/contact), [info@xyflow.com](mailto:info@xyflow.com), or [Discord](https://discord.com/invite/RVmnytFmGW).
