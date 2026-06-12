# DEBUG_NOTES — 4PLANET ATLAS v2.2 Lite

## Why this version exists

The previous WebGL globe finally loaded, but it was too heavy in browser and could cause severe lag on some machines.

The issue was not Cloudflare. It was runtime performance from the Three.js/WebGL globe stack.

## What changed

v2.2 replaces the WebGL globe with a lightweight SVG orthographic globe.

Removed from runtime:
- Three.js globe rendering
- WebGL canvas
- remote globe textures
- globe.gl
- react-globe.gl
- three

Added instead:
- pure React + SVG globe
- simple orthographic projection
- drag-to-rotate
- wheel zoom
- clickable node markers
- selected-node highlighting
- same layer filtering and Intelligence Panel

## Why this is safer

SVG is much lighter than WebGL for the current prototype because the atlas only has a small curated set of nodes.

This version prioritises:
- stable browser runtime
- no GPU overload
- no WebGL memory problems
- no texture downloads
- no canvas cleanup conflicts
- better laptop performance

## Known limitation

This is not a full photorealistic Google Earth-style globe. It is a lightweight spatial intelligence interface.

For v3, 4PLANET can choose between:
1. Keep lightweight SVG globe for pitch/demo stability.
2. Add a separate optional high-performance WebGL globe only for powerful devices.
3. Use a 2D/3D map stack such as MapLibre/deck.gl later when real geospatial layers are needed.

## Recommended direction

Keep this Lite globe as the default prototype interface until the product architecture, data model, mission cards, sources, claims and impact logic are stronger.

Do not prioritise heavy globe visuals before the intelligence system is useful.
