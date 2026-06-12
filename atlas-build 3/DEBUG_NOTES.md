# 4PLANET ATLAS v2.1 React Globe Hotfix

## Problem
The v2.1 deployment no longer crashed the entire Next app, but the globe failed inside the ErrorBoundary with:

`Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.`

This indicates a DOM lifecycle conflict. The previous fix still used imperative `globe.gl`, which manually appends/removes DOM nodes inside a React-rendered container. React and the globe library can then both try to own/remove the same canvas node.

## Fix
`components/atlas/GlobeView.tsx` now uses `react-globe.gl` as a React component via `next/dynamic` with `ssr:false`.

Key changes:
- Removed imperative `Globe()(container)` construction.
- No manual canvas/container cleanup.
- Globe rendering is controlled by React.
- Dimensions are measured with `ResizeObserver`.
- Points are memoized.
- Camera fly-to is handled in a separate effect.
- Auto-rotation is controlled through the globe ref.
- Error state remains controlled; no full-app crash.

## Next checks
- Deploy to Cloudflare Pages.
- Open in incognito.
- Confirm no full application error.
- Confirm no ErrorBoundary globe failure.
- Confirm globe rotates, layer controls work, and node click opens the panel.

If it still fails, next step is to remove remote texture URLs and use local `/public/textures/` assets or render a minimal material-only globe.
