import React, { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

type TransformMode = 'IDLE' | 'G' | 'R' | 'S';
type Axis = null | 'X' | 'Y' | 'Z';

interface BlenderViewportProps {
  model?: 'cube' | 'sphere' | 'torus';
  allowShortcuts?: string[];
  showGizmo?: boolean;
}

interface TransformState {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

const INITIAL_TRANSFORM: TransformState = {
  position: [0, 0.5, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

function SceneMesh({
  model,
  transform,
  activeAxis,
  showGizmo,
}: {
  model: 'cube' | 'sphere' | 'torus';
  transform: TransformState;
  activeAxis: Axis;
  showGizmo: boolean;
}) {
  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[6, 10, 6]} intensity={1.1} />
      <directionalLight position={[-5, 4, -5]} intensity={0.4} />

      <Grid
        args={[20, 20]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#3a3a3a"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#555555"
        fadeDistance={24}
        position={[0, 0, 0]}
      />

      {showGizmo && (
        <group position={[0, 0.01, 0]}>
          {/* X axis (Red) */}
          <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[activeAxis === 'X' ? 0.035 : 0.015, activeAxis === 'X' ? 0.035 : 0.015, 16, 8]} />
            <meshBasicMaterial color={activeAxis === 'X' ? '#ff4d4d' : '#a83232'} />
          </mesh>
          {/* Z axis in Three.js displayed as Y in Blender-style floor plane (Green) */}
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[activeAxis === 'Y' ? 0.035 : 0.015, activeAxis === 'Y' ? 0.035 : 0.015, 16, 8]} />
            <meshBasicMaterial color={activeAxis === 'Y' ? '#6be048' : '#3d8a2a'} />
          </mesh>
          {/* Up axis displayed as Z in Blender (Blue) */}
          {activeAxis === 'Z' && (
            <mesh position={[transform.position[0], 0, transform.position[2]]}>
              <cylinderGeometry args={[0.035, 0.035, 16, 8]} />
              <meshBasicMaterial color="#4da6ff" />
            </mesh>
          )}
        </group>
      )}

      <mesh
        position={transform.position}
        rotation={transform.rotation}
        scale={transform.scale}
      >
        {model === 'cube' && <boxGeometry args={[1, 1, 1]} />}
        {model === 'sphere' && <sphereGeometry args={[0.65, 24, 16]} />}
        {model === 'torus' && <torusGeometry args={[0.55, 0.22, 16, 32]} />}
        <meshStandardMaterial color="#b8b8b8" roughness={0.55} metalness={0.1} />
      </mesh>

      <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
    </>
  );
}

export default function BlenderViewport({
  model = 'cube',
  allowShortcuts = ['G', 'R', 'S', 'X', 'Y', 'Z'],
  showGizmo = true,
}: BlenderViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [mode, setMode] = useState<TransformMode>('IDLE');
  const [axis, setAxis] = useState<Axis>(null);
  const [transform, setTransform] = useState<TransformState>(INITIAL_TRANSFORM);

  const snapshotRef = useRef<TransformState>(INITIAL_TRANSFORM);
  const startPointerRef = useRef<{ x: number; y: number } | null>(null);

  const allowed = new Set(allowShortcuts.map((k) => k.toUpperCase()));

  useEffect(() => {
    if (!focused) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();

      if (key === 'ESCAPE') {
        if (mode !== 'IDLE') {
          e.preventDefault();
          setTransform(snapshotRef.current);
          setMode('IDLE');
          setAxis(null);
          startPointerRef.current = null;
        }
        return;
      }

      if (key === 'ENTER') {
        if (mode !== 'IDLE') {
          e.preventDefault();
          setMode('IDLE');
          setAxis(null);
          startPointerRef.current = null;
        }
        return;
      }

      if ((key === 'G' || key === 'R' || key === 'S') && allowed.has(key)) {
        e.preventDefault();
        snapshotRef.current = transform;
        startPointerRef.current = null;
        setMode(key);
        setAxis(null);
        return;
      }

      if ((key === 'X' || key === 'Y' || key === 'Z') && mode !== 'IDLE' && allowed.has(key)) {
        e.preventDefault();
        setAxis((prev) => (prev === key ? null : key));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focused, mode, transform, allowed]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'IDLE') return;
    if (!startPointerRef.current) {
      startPointerRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    const dx = (e.clientX - startPointerRef.current.x) * 0.015;
    const dy = -(e.clientY - startPointerRef.current.y) * 0.015;
    const base = snapshotRef.current;

    if (mode === 'G') {
      const next: [number, number, number] = [...base.position];
      if (axis === 'X') next[0] = base.position[0] + dx;
      else if (axis === 'Y') next[2] = base.position[2] - dx;
      else if (axis === 'Z') next[1] = base.position[1] + dy;
      else {
        next[0] = base.position[0] + dx;
        next[1] = base.position[1] + dy;
      }
      setTransform({ ...base, position: next });
    } else if (mode === 'R') {
      const next: [number, number, number] = [...base.rotation];
      const angle = dx * 1.6;
      if (axis === 'X') next[0] = base.rotation[0] + angle;
      else if (axis === 'Y') next[2] = base.rotation[2] + angle;
      else if (axis === 'Z') next[1] = base.rotation[1] + angle;
      else next[1] = base.rotation[1] + angle;
      setTransform({ ...base, rotation: next });
    } else if (mode === 'S') {
      const factor = Math.max(0.15, 1 + dx * 0.8);
      const next: [number, number, number] = [...base.scale];
      if (axis === 'X') next[0] = base.scale[0] * factor;
      else if (axis === 'Y') next[2] = base.scale[2] * factor;
      else if (axis === 'Z') next[1] = base.scale[1] * factor;
      else {
        next[0] = base.scale[0] * factor;
        next[1] = base.scale[1] * factor;
        next[2] = base.scale[2] * factor;
      }
      setTransform({ ...base, scale: next });
    }
  };

  const handleConfirmOrCancel = (e: React.MouseEvent<HTMLDivElement>) => {
    if (mode === 'IDLE') return;
    if (e.button === 0) {
      setMode('IDLE');
      setAxis(null);
      startPointerRef.current = null;
    } else if (e.button === 2) {
      e.preventDefault();
      setTransform(snapshotRef.current);
      setMode('IDLE');
      setAxis(null);
      startPointerRef.current = null;
    }
  };

  const handleReset = () => {
    setTransform(INITIAL_TRANSFORM);
    setMode('IDLE');
    setAxis(null);
    startPointerRef.current = null;
  };

  // Convert Three.js Y-up coordinates into Blender-style Z-up display
  const blenderPos = {
    x: transform.position[0].toFixed(2),
    y: (-transform.position[2]).toFixed(2),
    z: (transform.position[1] - 0.5).toFixed(2),
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPointerMove={handlePointerMove}
      onMouseDown={handleConfirmOrCancel}
      onContextMenu={(e) => {
        if (mode !== 'IDLE') e.preventDefault();
      }}
      className={`relative my-6 overflow-hidden rounded-lg border bg-[#1d1d1d] outline-none transition-colors ${
        focused ? 'border-[#ea7600] ring-1 ring-[#ea7600]' : 'border-[#3d3d3d]'
      }`}
    >
      {/* Top Blender-like header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3d3d3d] bg-[#2b2b2b] px-3 py-2 text-xs text-neutral-200">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#3d3d3d] px-2 py-0.5 font-mono font-semibold text-[#ea7600]">
            3D Viewport
          </span>
          <span className="text-neutral-400">
            {focused
              ? 'フォーカス中: G(移動) / R(回転) / S(拡大縮小) + X/Y/Z'
              : 'クリックしてキー操作を有効化'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {mode !== 'IDLE' && (
            <span className="rounded bg-[#ea7600] px-2 py-0.5 font-mono font-bold text-black">
              {mode}
              {axis ? ` (${axis}軸固定)` : ''}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleReset();
            }}
            className="rounded bg-[#3d3d3d] px-2 py-0.5 text-neutral-200 hover:bg-[#4f4f4f]"
          >
            リセット
          </button>
        </div>
      </div>

      {/* 3D Canvas */}
      <div className="relative h-[340px] w-full select-none">
        <Canvas camera={{ position: [4, 3.2, 4], fov: 45 }}>
          <color attach="background" args={['#262626']} />
          <SceneMesh
            model={model}
            transform={transform}
            activeAxis={axis}
            showGizmo={showGizmo}
          />
        </Canvas>

        {/* Coordinate HUD (Blender Z-up convention) */}
        <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/65 px-2.5 py-2 font-mono text-[11px] text-neutral-200 backdrop-blur-sm">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-neutral-400">
            Location (Blender座標)
          </div>
          <div className="flex gap-3">
            <span className="text-red-400">X: {blenderPos.x}</span>
            <span className="text-green-400">Y: {blenderPos.y}</span>
            <span className="text-blue-400">Z: {blenderPos.z}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
