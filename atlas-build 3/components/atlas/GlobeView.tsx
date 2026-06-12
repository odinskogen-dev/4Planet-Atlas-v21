'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasNode, LayerId } from '@/types/atlas';
import { getNodeColor, getNodeSize } from '@/lib/atlas';

const ReactGlobe = dynamic(() => import('react-globe.gl'), {
  ssr: false,
  loading: () => null,
});

interface GlobeViewProps {
  nodes: AtlasNode[];
  activeLayers: LayerId[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

interface GlobePoint {
  lat: number;
  lng: number;
  size: number;
  color: string;
  id: string;
  label: string;
}

const INIT_TIMEOUT_MS = 8000;

export default function GlobeView({
  nodes,
  activeLayers,
  selectedId,
  onSelect,
}: GlobeViewProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<any>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const points: GlobePoint[] = useMemo(() => {
    return nodes.map((node) => ({
      lat: node.coordinates.lat,
      lng: node.coordinates.lng,
      size: selectedId === node.id ? getNodeSize(true) * 1.25 : getNodeSize(false),
      color: selectedId === node.id ? '#ffffff' : getNodeColor(node, activeLayers),
      id: node.id,
      label: node.name,
    }));
  }, [nodes, selectedId, activeLayers]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setDimensions({
        width: Math.max(1, Math.floor(rect.width)),
        height: Math.max(1, Math.floor(rect.height)),
      });
    };

    updateSize();

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateSize)
      : null;

    resizeObserver?.observe(el);
    window.addEventListener('resize', updateSize);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!ready) {
        setError('Globe initialisation timed out. The atlas data remains available, but the 3D view could not start.');
      }
    }, INIT_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [ready]);

  const handleGlobeReady = useCallback(() => {
    try {
      const controls = globeRef.current?.controls?.();
      if (controls) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.35;
        controls.enableZoom = true;
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 160;
        controls.maxDistance = 650;
      }
      setReady(true);
      setError(null);
    } catch (err) {
      console.error('Globe ready handler failed:', err);
      setError('The globe loaded, but controls failed to initialise.');
    }
  }, []);

  const pauseAutoRotate = useCallback(() => {
    try {
      const controls = globeRef.current?.controls?.();
      if (controls) controls.autoRotate = false;
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = setTimeout(() => {
        const nextControls = globeRef.current?.controls?.();
        if (nextControls) nextControls.autoRotate = true;
      }, 3000);
    } catch (err) {
      console.error('Unable to update globe controls:', err);
    }
  }, []);

  useEffect(() => {
    if (!selectedId || !globeRef.current) return;
    const node = nodes.find((n) => n.id === selectedId);
    if (!node) return;

    try {
      globeRef.current.pointOfView(
        { lat: node.coordinates.lat, lng: node.coordinates.lng, altitude: 1.8 },
        900
      );
    } catch (err) {
      console.error('Failed to move globe camera:', err);
    }
  }, [selectedId, nodes]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, []);

  return (
    <div
      ref={wrapperRef}
      style={{
        position: 'absolute',
        inset: 0,
        cursor: 'grab',
        background: '#050505',
      }}
      onPointerDown={pauseAutoRotate}
      onWheel={pauseAutoRotate}
    >
      {dimensions.width > 0 && dimensions.height > 0 && !error && (
        <ReactGlobe
          ref={globeRef}
          width={dimensions.width}
          height={dimensions.height}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="https://unpkg.com/three-globe@2.27/example/img/earth-dark.jpg"
          bumpImageUrl="https://unpkg.com/three-globe@2.27/example/img/earth-topology.png"
          atmosphereColor="#2E2EFF"
          atmosphereAltitude={0.18}
          pointsData={points}
          pointLat="lat"
          pointLng="lng"
          pointColor="color"
          pointAltitude={0.015}
          pointRadius="size"
          pointResolution={16}
          pointLabel={(point: any) => point?.label ?? ''}
          onPointClick={(point: any) => {
            if (point?.id) onSelect(point.id);
          }}
          onPointHover={(point: any) => {
            if (wrapperRef.current) wrapperRef.current.style.cursor = point ? 'pointer' : 'grab';
          }}
          onGlobeReady={handleGlobeReady}
        />
      )}

      {!ready && !error && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            zIndex: 5,
            background: '#050505',
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              border: '2px solid rgba(46,46,255,0.2)',
              borderTop: '2px solid #2E2EFF',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
            }}
          />
          <span
            style={{
              fontSize: '11px',
              letterSpacing: '0.14em',
              color: 'rgba(255,255,255,0.3)',
              textTransform: 'uppercase',
            }}
          >
            Initialising Atlas
          </span>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {error && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(5,5,5,0.95)',
            zIndex: 5,
            padding: '24px',
          }}
        >
          <div style={{ textAlign: 'center', maxWidth: '520px' }}>
            <p
              style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.62)',
                lineHeight: '1.8',
                marginBottom: '12px',
              }}
            >
              {error}
            </p>
            <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.32)', lineHeight: '1.7' }}>
              The rest of ATLAS should remain available. This usually means WebGL, texture loading,
              or the browser graphics context failed. Reload once, then test another browser if needed.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
