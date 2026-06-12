'use client';

import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { AtlasNode, LayerId } from '@/types/atlas';
import { getNodeColor, getNodeSize } from '@/lib/atlas';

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

const INIT_TIMEOUT_MS = 6000;

export default function GlobeView({
  nodes,
  activeLayers,
  selectedId,
  onSelect,
}: GlobeViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<any>(null);
  const animationFrameRef = useRef<number | null>(null);
  const autoRotateRef = useRef(true);
  const interactingRef = useRef(false);
  const autoRotateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Memoize points so they only change when data actually changes
  const points: GlobePoint[] = useMemo(() => {
    return nodes.map((node) => ({
      lat: node.coordinates.lat,
      lng: node.coordinates.lng,
      size: selectedId === node.id ? getNodeSize(true) : getNodeSize(false),
      color: selectedId === node.id ? '#ffffff' : getNodeColor(node, activeLayers),
      id: node.id,
      label: node.name,
    }));
  }, [nodes, selectedId, activeLayers]);

  // Initialize globe once on mount
  useEffect(() => {
    if (!containerRef.current) return;

    let mounted = true;
    let initTimeout: NodeJS.Timeout | null = null;

    // Set timeout for initialization
    initTimeout = setTimeout(() => {
      if (!ready && mounted) {
        setError('Globe initialization timed out. Check browser console.');
      }
    }, INIT_TIMEOUT_MS);

    async function initGlobe() {
      try {
        // Import globe.gl dynamically
        const Globe: any = (await import('globe.gl')).default;

        if (!mounted || !containerRef.current) return;

        // Create globe instance
        const globe = Globe({ animateIn: false })(containerRef.current);
        globeRef.current = globe;

        // Configure globe
        globe
          .width(containerRef.current.clientWidth)
          .height(containerRef.current.clientHeight)
          .backgroundColor('rgba(0,0,0,0)')
          .globeImageUrl(
            'https://unpkg.com/three-globe@2.27/example/img/earth-dark.jpg'
          )
          .bumpImageUrl(
            'https://unpkg.com/three-globe@2.27/example/img/earth-topology.png'
          )
          .atmosphereColor('#2E2EFF')
          .atmosphereAltitude(0.18)
          .pointsData([])
          .pointLat('lat')
          .pointLng('lng')
          .pointColor('color')
          .pointSize('size')
          .pointResolution(12)
          .onPointClick((point: any) => {
            if (point?.id) onSelect(point.id);
          })
          .onPointHover((point: any) => {
            if (containerRef.current) {
              containerRef.current.style.cursor = point ? 'pointer' : 'grab';
            }
          });

        // Configure controls
        const controls = globe.controls();
        if (controls) {
          controls.autoRotate = true;
          controls.autoRotateSpeed = 0.4;
          controls.enableZoom = true;
          controls.minDistance = 200;
          controls.maxDistance = 600;
          controls.enableDamping = true;
          controls.dampingFactor = 0.08;

          // Interaction handlers
          const onInteractionStart = () => {
            interactingRef.current = true;
            autoRotateRef.current = false;
            controls.autoRotate = false;
          };

          const onInteractionEnd = () => {
            // Clear existing timeout
            if (autoRotateTimeoutRef.current) {
              clearTimeout(autoRotateTimeoutRef.current);
            }
            // Resume after 3 seconds
            autoRotateTimeoutRef.current = setTimeout(() => {
              autoRotateRef.current = true;
              interactingRef.current = false;
              if (globeRef.current?.controls()) {
                globeRef.current.controls().autoRotate = true;
              }
            }, 3000);
          };

          controls.addEventListener('start', onInteractionStart);
          controls.addEventListener('end', onInteractionEnd);
        }

        // Animation loop
        function animate() {
          animationFrameRef.current = requestAnimationFrame(animate);
          if (autoRotateRef.current && globeRef.current?.controls()) {
            globeRef.current.controls().autoRotate = true;
          }
        }
        animate();

        // Handle window resize
        const handleResize = () => {
          if (!containerRef.current || !globeRef.current) return;
          globeRef.current
            .width(containerRef.current.clientWidth)
            .height(containerRef.current.clientHeight);
        };

        window.addEventListener('resize', handleResize);

        if (initTimeout) clearTimeout(initTimeout);
        if (mounted) {
          setReady(true);
          setError(null);
        }

        // Return cleanup function
        return () => {
          window.removeEventListener('resize', handleResize);
          if (animationFrameRef.current !== null) {
            cancelAnimationFrame(animationFrameRef.current);
          }
          if (autoRotateTimeoutRef.current) {
            clearTimeout(autoRotateTimeoutRef.current);
          }
          // Clear globe instance
          if (globeRef.current) {
            try {
              globeRef.current = null;
            } catch (e) {
              // Silently fail
            }
          }
        };
      } catch (err) {
        console.error('Globe initialization error:', err);
        if (mounted) {
          setError('Failed to load 3D globe. Check browser console for details.');
        }
      }
    }

    const cleanup = initGlobe();

    return () => {
      mounted = false;
      if (initTimeout) clearTimeout(initTimeout);
      if (autoRotateTimeoutRef.current) {
        clearTimeout(autoRotateTimeoutRef.current);
      }
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      // Call the cleanup from initGlobe
      cleanup?.then((cleanupFn) => {
        if (cleanupFn) cleanupFn();
      });
    };
  }, []); // Empty dependency array - init only once

  // Update points data in separate effect
  useEffect(() => {
    if (!globeRef.current) return;
    try {
      globeRef.current.pointsData(points);
    } catch (err) {
      console.error('Error updating globe points:', err);
    }
  }, [points]);

  // Fly to selected node in separate effect
  useEffect(() => {
    if (!selectedId || !globeRef.current) return;
    const node = nodes.find((n) => n.id === selectedId);
    if (!node) return;

    try {
      globeRef.current.pointOfView(
        { lat: node.coordinates.lat, lng: node.coordinates.lng, altitude: 1.8 },
        800
      );
    } catch (err) {
      console.error('Error flying to node:', err);
    }
  }, [selectedId, nodes]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        cursor: 'grab',
        background: '#050505',
      }}
    >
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
          }}
        >
          <div style={{ textAlign: 'center', maxWidth: '400px' }}>
            <p
              style={{
                fontSize: '12px',
                color: 'rgba(255,255,255,0.6)',
                lineHeight: '1.8',
                marginBottom: '16px',
              }}
            >
              {error}
            </p>
            <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.3)' }}>
              WebGL must be enabled. Try reloading the page or using a different browser.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
