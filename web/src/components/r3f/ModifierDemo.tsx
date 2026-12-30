import React, { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

type ModifierTab = 'bevel' | 'mirror' | 'subsurf';

interface ModifierDemoProps {
  initialTab?: ModifierTab;
}

function createRoundedBoxGeometry(size: number, radius: number, segments: number): THREE.BufferGeometry {
  const r = Math.min(radius, size * 0.45);
  if (r <= 0.005) {
    return new THREE.BoxGeometry(size, size, size);
  }

  const shape = new THREE.Shape();
  const eps = 0.00001;
  const half = size / 2 - r;
  shape.absarc(-half, -half, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(half, -half, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(half, half, r, 0, Math.PI * 0.5, false);
  shape.absarc(-half, half, r, Math.PI * 0.5, Math.PI, false);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: Math.max(eps, size - r * 2),
    bevelEnabled: true,
    bevelSegments: Math.max(1, segments),
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: Math.max(1, segments),
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.center();
  return geo;
}

function createSubsurfPreviewGeometry(level: number): THREE.BufferGeometry {
  // Approximate Subdivision Surface visual progression from level 0 (cube) to level 3 (smooth sphere-like)
  const divisions = Math.pow(2, level);
  const geo = new THREE.BoxGeometry(1.2, 1.2, 1.2, divisions, divisions, divisions);
  if (level === 0) return geo;

  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const blend = level === 1 ? 0.55 : level === 2 ? 0.82 : 0.94;
  const targetRadius = 0.72;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const spherePos = v.clone().normalize().multiplyScalar(targetRadius);
    v.lerp(spherePos, blend);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function DemoScene({
  tab,
  wireframe,
  bevelWidth,
  bevelSegments,
  mirrorEnabled,
  mirrorOffset,
  subsurfLevel,
  onStats,
}: {
  tab: ModifierTab;
  wireframe: boolean;
  bevelWidth: number;
  bevelSegments: number;
  mirrorEnabled: boolean;
  mirrorOffset: number;
  subsurfLevel: number;
  onStats: (tris: number) => void;
}) {
  const bevelGeo = useMemo(
    () => createRoundedBoxGeometry(1.2, bevelWidth, bevelSegments),
    [bevelWidth, bevelSegments]
  );

  const subsurfGeo = useMemo(
    () => createSubsurfPreviewGeometry(subsurfLevel),
    [subsurfLevel]
  );

  const mirrorGeo = useMemo(() => new THREE.ConeGeometry(0.45, 1.1, 6), []);

  useMemo(() => {
    const activeGeo = tab === 'bevel' ? bevelGeo : tab === 'subsurf' ? subsurfGeo : mirrorGeo;
    const count = activeGeo.index ? activeGeo.index.count / 3 : activeGeo.attributes.position.count / 3;
    const mult = tab === 'mirror' && mirrorEnabled ? 2 : 1;
    onStats(Math.round(count * mult));
  }, [tab, bevelGeo, subsurfGeo, mirrorGeo, mirrorEnabled, onStats]);

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[5, 8, 5]} intensity={1.15} />
      <directionalLight position={[-5, 3, -4]} intensity={0.45} />

      <Grid
        args={[16, 16]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#3a3a3a"
        sectionSize={4}
        sectionThickness={1}
        sectionColor="#555555"
        fadeDistance={20}
      />

      {tab === 'bevel' && (
        <mesh geometry={bevelGeo} position={[0, 0.7, 0]}>
          <meshStandardMaterial
            color="#c2c2c2"
            roughness={0.35}
            metalness={0.15}
            wireframe={wireframe}
          />
        </mesh>
      )}

      {tab === 'mirror' && (
        <group position={[0, 0.65, 0]}>
          {/* Center mirror plane indicator */}
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[2.2, 1.6]} />
            <meshBasicMaterial color="#ea7600" transparent opacity={0.14} side={THREE.DoubleSide} />
          </mesh>
          {/* Original half */}
          <mesh geometry={mirrorGeo} position={[mirrorOffset, 0, 0]} rotation={[0, 0, -0.35]}>
            <meshStandardMaterial color="#c2c2c2" roughness={0.45} wireframe={wireframe} />
          </mesh>
          {/* Mirrored half */}
          {mirrorEnabled && (
            <mesh geometry={mirrorGeo} position={[-mirrorOffset, 0, 0]} rotation={[0, 0, 0.35]}>
              <meshStandardMaterial color="#7aa7e0" roughness={0.45} wireframe={wireframe} />
            </mesh>
          )}
        </group>
      )}

      {tab === 'subsurf' && (
        <mesh geometry={subsurfGeo} position={[0, 0.72, 0]}>
          <meshStandardMaterial
            color="#c2c2c2"
            roughness={0.4}
            metalness={0.1}
            wireframe={wireframe}
          />
        </mesh>
      )}

      <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
    </>
  );
}

export default function ModifierDemo({ initialTab = 'bevel' }: ModifierDemoProps) {
  const [tab, setTab] = useState<ModifierTab>(initialTab);
  const [wireframe, setWireframe] = useState(false);
  const [bevelWidth, setBevelWidth] = useState(0.14);
  const [bevelSegments, setBevelSegments] = useState(2);
  const [mirrorEnabled, setMirrorEnabled] = useState(true);
  const [mirrorOffset, setMirrorOffset] = useState(0.55);
  const [subsurfLevel, setSubsurfLevel] = useState(2);
  const [tris, setTris] = useState(0);

  return (
    <div className="my-6 overflow-hidden rounded-lg border border-[#3d3d3d] bg-[#1d1d1d]">
      {/* Modifier Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3d3d3d] bg-[#2b2b2b] px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          {(
            [
              ['bevel', 'ベベル (Bevel)'],
              ['mirror', 'ミラー (Mirror)'],
              ['subsurf', '細分化 (Subsurf)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                tab === id
                  ? 'bg-[#ea7600] text-black font-semibold'
                  : 'bg-[#383838] text-neutral-200 hover:bg-[#4a4a4a]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-neutral-200">
          <input
            type="checkbox"
            checked={wireframe}
            onChange={(e) => setWireframe(e.target.checked)}
            className="accent-[#ea7600]"
          />
          ワイヤーフレーム表示
        </label>
      </div>

      {/* 3D Canvas */}
      <div className="relative h-[300px] w-full">
        <Canvas camera={{ position: [3.2, 2.4, 3.2], fov: 42 }}>
          <color attach="background" args={['#262626']} />
          <DemoScene
            tab={tab}
            wireframe={wireframe}
            bevelWidth={bevelWidth}
            bevelSegments={bevelSegments}
            mirrorEnabled={mirrorEnabled}
            mirrorOffset={mirrorOffset}
            subsurfLevel={subsurfLevel}
            onStats={setTris}
          />
        </Canvas>
        <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/65 px-2.5 py-1.5 font-mono text-[11px] text-neutral-200">
          三角形ポリゴン数: <span className="text-[#ea7600]">{tris.toLocaleString()}</span>
        </div>
      </div>

      {/* Parameter Sliders */}
      <div className="border-t border-[#3d3d3d] bg-[#252525] px-4 py-3 text-xs text-neutral-200">
        {tab === 'bevel' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <div className="mb-1 flex justify-between">
                <span>幅（Amount）</span>
                <span className="font-mono text-[#ea7600]">{bevelWidth.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.3"
                step="0.01"
                value={bevelWidth}
                onChange={(e) => setBevelWidth(Number(e.target.value))}
                className="w-full accent-[#ea7600]"
              />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between">
                <span>セグメント数（Segments）</span>
                <span className="font-mono text-[#ea7600]">{bevelSegments}</span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="1"
                value={bevelSegments}
                onChange={(e) => setBevelSegments(Number(e.target.value))}
                className="w-full accent-[#ea7600]"
              />
            </label>
          </div>
        )}

        {tab === 'mirror' && (
          <div className="grid gap-3 sm:grid-cols-2 items-center">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={mirrorEnabled}
                onChange={(e) => setMirrorEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#ea7600]"
              />
              <span>X軸ミラーを有効化（青側が自動生成）</span>
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between">
                <span>中心軸からの距離</span>
                <span className="font-mono text-[#ea7600]">{mirrorOffset.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="1.2"
                step="0.05"
                value={mirrorOffset}
                onChange={(e) => setMirrorOffset(Number(e.target.value))}
                className="w-full accent-[#ea7600]"
              />
            </label>
          </div>
        )}

        {tab === 'subsurf' && (
          <label className="block max-w-md">
            <div className="mb-1 flex justify-between">
              <span>ビューポート細分化レベル（Levels Viewport）</span>
              <span className="font-mono text-[#ea7600]">Level {subsurfLevel}</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="1"
              value={subsurfLevel}
              onChange={(e) => setSubsurfLevel(Number(e.target.value))}
              className="w-full accent-[#ea7600]"
            />
          </label>
        )}
      </div>
    </div>
  );
}
