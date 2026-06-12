'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { AtlasNode, LayerId } from '@/types/atlas';
import { getNodeColor, getNodeSize } from '@/lib/atlas';

interface GlobeViewProps {
  nodes: AtlasNode[];
  activeLayers: LayerId[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

interface ProjectedPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  z: number;
  visible: boolean;
  color: string;
  radius: number;
}

const DEG_TO_RAD = Math.PI / 180;

function projectOrthographic(
  lat: number,
  lng: number,
  rotationLon: number,
  rotationLat: number,
  radius: number
) {
  const lambda = (lng + rotationLon) * DEG_TO_RAD;
  const phi = lat * DEG_TO_RAD;
  const rotPhi = rotationLat * DEG_TO_RAD;

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosLambda = Math.cos(lambda);
  const sinLambda = Math.sin(lambda);
  const cosRotPhi = Math.cos(rotPhi);
  const sinRotPhi = Math.sin(rotPhi);

  const x = radius * cosPhi * sinLambda;
  const y = radius * (cosRotPhi * sinPhi - sinRotPhi * cosPhi * cosLambda);
  const z = sinRotPhi * sinPhi + cosRotPhi * cosPhi * cosLambda;

  return { x, y: -y, z, visible: z > -0.03 };
}

function buildMeridian(lng: number, rotationLon: number, rotationLat: number, radius: number) {
  const coords: string[] = [];
  for (let lat = -80; lat <= 80; lat += 5) {
    const p = projectOrthographic(lat, lng, rotationLon, rotationLat, radius);
    if (p.visible) coords.push(`${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  }
  return coords.length > 1 ? coords.join(' ') : '';
}

function buildParallel(lat: number, rotationLon: number, rotationLat: number, radius: number) {
  const coords: string[] = [];
  for (let lng = -180; lng <= 180; lng += 5) {
    const p = projectOrthographic(lat, lng, rotationLon, rotationLat, radius);
    if (p.visible) coords.push(`${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  }
  return coords.length > 1 ? coords.join(' ') : '';
}

export default function GlobeView({
  nodes,
  activeLayers,
  selectedId,
  onSelect,
}: GlobeViewProps) {
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const [rotationLon, setRotationLon] = useState(-25);
  const [rotationLat, setRotationLat] = useState(-8);
  const [zoom, setZoom] = useState(1);

  const radius = 255 * zoom;
  const viewBoxSize = 720;
  const center = viewBoxSize / 2;

  const projectedPoints = useMemo<ProjectedPoint[]>(() => {
    return nodes
      .map((node) => {
        const p = projectOrthographic(
          node.coordinates.lat,
          node.coordinates.lng,
          rotationLon,
          rotationLat,
          radius
        );
        return {
          id: node.id,
          label: node.name,
          lat: node.coordinates.lat,
          lng: node.coordinates.lng,
          x: p.x,
          y: p.y,
          z: p.z,
          visible: p.visible,
          color: selectedId === node.id ? '#ffffff' : getNodeColor(node, activeLayers),
          radius: selectedId === node.id ? getNodeSize(true) * 4.8 : getNodeSize(false) * 3.6,
        };
      })
      .sort((a, b) => a.z - b.z);
  }, [nodes, activeLayers, selectedId, rotationLon, rotationLat, radius]);

  const selectedPoint = useMemo(
    () => projectedPoints.find((point) => point.id === selectedId),
    [projectedPoints, selectedId]
  );

  const meridians = useMemo(
    () => [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150, 180]
      .map((lng) => buildMeridian(lng, rotationLon, rotationLat, radius))
      .filter(Boolean),
    [rotationLon, rotationLat, radius]
  );

  const parallels = useMemo(
    () => [-60, -30, 0, 30, 60]
      .map((lat) => buildParallel(lat, rotationLon, rotationLat, radius))
      .filter(Boolean),
    [rotationLon, rotationLat, radius]
  );

  const handlePointerDown = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = { active: true, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    dragRef.current = { active: true, x: event.clientX, y: event.clientY };

    setRotationLon((value) => value + dx * 0.38);
    setRotationLat((value) => Math.max(-55, Math.min(55, value - dy * 0.22)));
  }, []);

  const handlePointerUp = useCallback((event: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current.active = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already have been released.
    }
  }, []);

  const handleWheel = useCallback((event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const nextZoom = Math.max(0.78, Math.min(1.28, zoom - event.deltaY * 0.001));
    setZoom(nextZoom);
  }, [zoom]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#050505',
        overflow: 'hidden',
        touchAction: 'none',
      }}
    >
      <svg
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        width="100%"
        height="100%"
        role="img"
        aria-label="4PLANET ATLAS lightweight globe"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          cursor: dragRef.current.active ? 'grabbing' : 'grab',
          userSelect: 'none',
        }}
      >
        <defs>
          <radialGradient id="planetCore" cx="42%" cy="35%" r="68%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.20)" />
            <stop offset="36%" stopColor="rgba(80,80,86,0.34)" />
            <stop offset="70%" stopColor="rgba(8,8,10,0.92)" />
            <stop offset="100%" stopColor="rgba(0,0,0,1)" />
          </radialGradient>
          <radialGradient id="planetShade" cx="58%" cy="60%" r="62%">
            <stop offset="0%" stopColor="rgba(0,0,0,0)" />
            <stop offset="78%" stopColor="rgba(0,0,0,0.35)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.86)" />
          </radialGradient>
          <filter id="blueHalo" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="24" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="pointGlow" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id="globeClip">
            <circle cx={center} cy={center} r={radius} />
          </clipPath>
        </defs>

        <rect width="100%" height="100%" fill="#050505" />
        <circle
          cx={center}
          cy={center}
          r={radius + 18}
          fill="rgba(46,46,255,0.18)"
          filter="url(#blueHalo)"
        />
        <circle cx={center} cy={center} r={radius} fill="url(#planetCore)" />

        <g transform={`translate(${center} ${center})`} clipPath="url(#globeClip)">
          {meridians.map((line, index) => (
            <polyline
              key={`meridian-${index}`}
              points={line}
              fill="none"
              stroke="rgba(255,255,255,0.045)"
              strokeWidth="0.8"
            />
          ))}
          {parallels.map((line, index) => (
            <polyline
              key={`parallel-${index}`}
              points={line}
              fill="none"
              stroke="rgba(255,255,255,0.04)"
              strokeWidth="0.8"
            />
          ))}

          <path
            d={`M ${-radius * 0.72} ${-radius * 0.08} C ${-radius * 0.48} ${-radius * 0.22}, ${-radius * 0.2} ${-radius * 0.18}, ${radius * 0.04} ${-radius * 0.28} S ${radius * 0.56} ${-radius * 0.18}, ${radius * 0.74} ${-radius * 0.02}`}
            fill="none"
            stroke="rgba(255,255,255,0.035)"
            strokeWidth="18"
            strokeLinecap="round"
          />
          <path
            d={`M ${-radius * 0.62} ${radius * 0.23} C ${-radius * 0.28} ${radius * 0.08}, ${radius * 0.18} ${radius * 0.16}, ${radius * 0.62} ${radius * 0.1}`}
            fill="none"
            stroke="rgba(255,255,255,0.028)"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r={radius} fill="url(#planetShade)" />

          {projectedPoints.map((point) => {
            if (!point.visible) return null;
            const opacity = Math.max(0.35, Math.min(1, 0.46 + point.z * 0.72));
            const isSelected = selectedId === point.id;
            return (
              <g
                key={point.id}
                transform={`translate(${point.x} ${point.y})`}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(point.id);
                }}
                style={{ cursor: 'pointer' }}
              >
                <circle
                  r={point.radius + (isSelected ? 8 : 4)}
                  fill={point.color}
                  opacity={isSelected ? 0.2 : 0.1 * opacity}
                  filter="url(#pointGlow)"
                />
                <circle
                  r={point.radius}
                  fill={point.color}
                  opacity={opacity}
                  stroke={isSelected ? '#ffffff' : 'rgba(255,255,255,0.22)'}
                  strokeWidth={isSelected ? 1.5 : 0.4}
                />
                {isSelected && (
                  <text
                    x={point.radius + 10}
                    y="4"
                    fill="rgba(255,255,255,0.82)"
                    fontSize="10"
                    letterSpacing="0.08em"
                    style={{ pointerEvents: 'none', textTransform: 'uppercase' }}
                  >
                    {point.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(46,46,255,0.24)"
          strokeWidth="1"
        />
        <circle
          cx={center}
          cy={center}
          r={radius + 0.6}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="0.8"
        />
      </svg>

      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '28px',
          transform: 'translateX(-50%)',
          padding: '10px 14px',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '4px',
          background: 'rgba(5,5,5,0.56)',
          color: 'rgba(255,255,255,0.28)',
          fontSize: '10px',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      >
        Drag to rotate · Scroll to zoom · Click to inspect
        {selectedPoint ? ` · ${selectedPoint.label}` : ''}
      </div>
    </div>
  );
}
