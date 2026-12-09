import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCw, Compass, Box, Plus } from 'lucide-react';
import type { Facade, WindowWithCalc } from '../types';
import { profileColor } from '../types';
import { useTheme, type Theme } from '../theme';

/** Scene colours per UI theme. */
const SCENE_PALETTE: Record<Theme, {
  sky: string; ground: string; gridMajor: string; gridMinor: string; wall: string; slab: string; parapet: string;
  ambient: string; fill: string; labelBg: string; labelEdge: string; labelText: string;
  glass: string; glassSel: string; glassEmissive: string; glassEmissiveSel: string; selEmissive: string; outline: string;
}> = {
  light: {
    sky: '#eceae6', ground: '#dedcd6', gridMajor: '#bdbab3', gridMinor: '#d1cec7', wall: '#f1efea', slab: '#c9c6bf',
    parapet: '#b5b2ab', ambient: '#ffffff', fill: '#dbe4f0', labelBg: '#ffffff', labelEdge: '#18181b', labelText: '#18181b',
    glass: '#7fa7cf', glassSel: '#4a86d8', glassEmissive: '#1d3d63', glassEmissiveSel: '#2557d6', selEmissive: '#2557d6', outline: '#2557d6',
  },
  dark: {
    sky: '#0b0b0c', ground: '#121214', gridMajor: '#2c2c31', gridMinor: '#1c1c20', wall: '#3a3a40', slab: '#55555d',
    parapet: '#60606a', ambient: '#e4e4e7', fill: '#6ea0ff', labelBg: '#141416', labelEdge: '#6ea0ff', labelText: '#e4e4e7',
    glass: '#3b82c4', glassSel: '#6ea0ff', glassEmissive: '#0f2b4a', glassEmissiveSel: '#2557d6', selEmissive: '#2557d6', outline: '#8fb5ff',
  },
};

interface Building3DViewerProps {
  floorCount: number;
  windows: WindowWithCalc[];
  selectedWindowId: number | null;
  onSelectWindow: (win: WindowWithCalc) => void;
  onAddWindow?: () => void;
}

type CameraPreset = 'iso' | 'Güney' | 'Kuzey' | 'Doğu' | 'Batı';

interface WindowVisualRefs {
  win: WindowWithCalc;
  frameMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  outline: THREE.LineSegments;
}

export const Building3DViewer: React.FC<Building3DViewerProps> = ({
  floorCount,
  windows,
  selectedWindowId,
  onSelectWindow,
  onAddWindow,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const autoRotateRef = useRef(false);
  const onSelectRef = useRef(onSelectWindow);
  const { theme } = useTheme();
  const pal = SCENE_PALETTE[theme];
  const visualRefs = useRef<WindowVisualRefs[]>([]);
  const savedCameraRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null>(null);

  const [autoRotate, setAutoRotate] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('iso');

  onSelectRef.current = onSelectWindow;

  const floors = Math.max(1, floorCount);
  const floorHeight = 3.0; // meters
  const maxAxis = Math.max(4, ...windows.map((w) => w.axis_index));
  const bayWidth = 2.8; // meters per axis
  const buildingW = maxAxis * bayWidth;
  const buildingD = Math.max(8.4, Math.min(buildingW, 11.2));
  const buildingH = floors * floorHeight;

  // Base framing was tuned for wide (desktop) viewers. On narrow viewers the horizontal
  // field of view shrinks, so pull the camera back in proportion to keep the whole building in frame.
  const cameraDistance = (aspect: number) => {
    const base = Math.max(buildingW, buildingH, buildingD) * 1.3;
    const wideAspect = 1.5;
    const safeAspect = aspect > 0 && Number.isFinite(aspect) ? aspect : wideAspect;
    return base * Math.min(2.2, Math.max(1, wideAspect / safeAspect));
  };

  const moveCameraTo = (preset: CameraPreset) => {
    setActivePreset(preset);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const midY = buildingH / 2;
    const dist = cameraDistance(cam.aspect);
    ctrl.target.set(0, midY, 0);

    switch (preset) {
      case 'Güney':
        cam.position.set(0, midY + 1.5, dist);
        break;
      case 'Kuzey':
        cam.position.set(0, midY + 1.5, -dist);
        break;
      case 'Doğu':
        cam.position.set(dist, midY + 1.5, 0);
        break;
      case 'Batı':
        cam.position.set(-dist, midY + 1.5, 0);
        break;
      case 'iso':
      default:
        cam.position.set(dist * 0.85, midY + dist * 0.45, dist * 0.85);
        break;
    }
    ctrl.update();
    savedCameraRef.current = {
      pos: cam.position.clone(),
      target: ctrl.target.clone(),
    };
  };

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Update selection highlight in-place WITHOUT rebuilding scene or resetting camera
  useEffect(() => {
    for (const ref of visualRefs.current) {
      const isSelected = ref.win.id === selectedWindowId;
      ref.frameMat.color.set(profileColor(ref.win.color).hex);
      ref.frameMat.emissive.set(isSelected ? pal.selEmissive : '#000000');
      ref.frameMat.emissiveIntensity = isSelected ? 0.25 : 0;

      ref.glassMat.color.set(isSelected ? pal.glassSel : pal.glass);
      ref.glassMat.emissive.set(isSelected ? pal.glassEmissiveSel : pal.glassEmissive);
      ref.glassMat.emissiveIntensity = isSelected ? 0.48 : 0.18;
      ref.glassMat.opacity = isSelected ? 0.88 : 0.72;

      ref.outline.visible = isSelected;
    }
  }, [selectedWindowId, pal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(pal.sky);

    // Camera (restore saved camera position if available!)
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    const midY = buildingH / 2;
    const dist = cameraDistance(width / height);
    // Start fog behind the building so a pulled-back (mobile) camera does not wash it out.
    const fogNear = Math.max(35, dist * 1.25);
    scene.fog = new THREE.Fog(pal.sky, fogNear, fogNear + 60);
    if (savedCameraRef.current) {
      camera.position.copy(savedCameraRef.current.pos);
    } else {
      camera.position.set(dist * 0.85, midY + dist * 0.45, dist * 0.85);
    }
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    if (savedCameraRef.current) {
      controls.target.copy(savedCameraRef.current.target);
    } else {
      controls.target.set(0, midY, 0);
    }
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 3;
    controls.maxDistance = 65;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 3.2;
    controls.update();
    controlsRef.current = controls;

    // Persist camera angle whenever user orbits/zooms
    const onControlChange = () => {
      savedCameraRef.current = {
        pos: camera.position.clone(),
        target: controls.target.clone(),
      };
    };
    controls.addEventListener('change', onControlChange);

    // Lighting
    const ambient = new THREE.AmbientLight(pal.ambient, theme === 'light' ? 1.0 : 0.75);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight('#ffffff', 1.45);
    sun.position.set(18, 28, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const fillLight = new THREE.DirectionalLight(pal.fill, theme === 'light' ? 0.35 : 0.55);
    fillLight.position.set(-18, 12, -16);
    scene.add(fillLight);

    // Ground & Architectural Grid
    const gridSize = Math.max(buildingW, buildingD) + 18;
    const grid = new THREE.GridHelper(gridSize, Math.round(gridSize), pal.gridMajor, pal.gridMinor);
    grid.position.y = 0.01;
    scene.add(grid);

    const groundGeo = new THREE.PlaneGeometry(gridSize + 20, gridSize + 20);
    const groundMat = new THREE.MeshStandardMaterial({
      color: pal.ground,
      roughness: 0.95,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Compass direction badges on ground
    const addCompassLabel = (text: string, x: number, z: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = pal.labelBg;
      ctx.strokeStyle = pal.labelEdge;
      ctx.lineWidth = 3;
      ctx.fillRect(6, 6, 244, 52);
      ctx.strokeRect(6, 6, 244, 52);
      ctx.fillStyle = pal.labelText;
      ctx.font = 'bold 28px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 34);

      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, 0.04, z);
      scene.add(plane);
    };

    const labelOffsetZ = buildingD / 2 + 2.2;
    const labelOffsetX = buildingW / 2 + 2.2;
    addCompassLabel('GÜNEY (+Z)', 0, labelOffsetZ);
    addCompassLabel('KUZEY (-Z)', 0, -labelOffsetZ);
    addCompassLabel('DOĞU (+X)', labelOffsetX, 0);
    addCompassLabel('BATI (-X)', -labelOffsetX, 0);

    // Building Core
    const wallMat = new THREE.MeshStandardMaterial({
      color: pal.wall,
      roughness: 0.85,
      metalness: 0.08,
    });
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(buildingW, buildingH, buildingD),
      wallMat
    );
    core.position.y = buildingH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    scene.add(core);

    // Floor Slab Ledges
    const slabMat = new THREE.MeshStandardMaterial({
      color: pal.slab,
      roughness: 0.7,
      metalness: 0.15,
    });
    for (let f = 0; f <= floors; f++) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(buildingW + 0.24, 0.18, buildingD + 0.24),
        slabMat
      );
      slab.position.y = f * floorHeight;
      slab.castShadow = true;
      slab.receiveShadow = true;
      scene.add(slab);
    }

    // Roof Parapet Walls
    const parapetH = 0.55;
    const parapetT = 0.22;
    const parapetMat = new THREE.MeshStandardMaterial({ color: pal.parapet, roughness: 0.75 });
    const frontBackGeo = new THREE.BoxGeometry(buildingW + 0.24, parapetH, parapetT);
    const leftRightGeo = new THREE.BoxGeometry(parapetT, parapetH, buildingD + 0.24);

    const pFront = new THREE.Mesh(frontBackGeo, parapetMat);
    pFront.position.set(0, buildingH + parapetH / 2, buildingD / 2 + 0.02);
    const pBack = new THREE.Mesh(frontBackGeo, parapetMat);
    pBack.position.set(0, buildingH + parapetH / 2, -buildingD / 2 - 0.02);
    const pRight = new THREE.Mesh(leftRightGeo, parapetMat);
    pRight.position.set(buildingW / 2 + 0.02, buildingH + parapetH / 2, 0);
    const pLeft = new THREE.Mesh(leftRightGeo, parapetMat);
    pLeft.position.set(-buildingW / 2 - 0.02, buildingH + parapetH / 2, 0);
    scene.add(pFront, pBack, pRight, pLeft);

    // Build Interactive Window Meshes
    const clickableMeshes: THREE.Object3D[] = [];
    const windowMap = new Map<THREE.Object3D, WindowWithCalc>();
    const newVisualRefs: WindowVisualRefs[] = [];

    const build3DWindow = (win: WindowWithCalc) => {
      const group = new THREE.Group();
      const wM = Math.min(Math.max(win.opening_width_mm / 1000, 0.5), bayWidth - 0.35);
      const hM = Math.min(Math.max(win.opening_height_mm / 1000, 0.5), floorHeight - 0.55);
      const isSelected = win.id === selectedWindowId;

      const isAlu = win.profile?.material === 'Alüminyum';
      const frameMat = new THREE.MeshStandardMaterial({
        color: profileColor(win.color).hex,
        // Powder coat / foil finishes are mostly matte; only anodised (eloksal) reads as metal.
        roughness: isAlu ? 0.3 : 0.4,
        metalness: win.color === 'eloksal' ? 0.7 : isAlu ? 0.3 : 0.1,
        emissive: new THREE.Color(isSelected ? pal.selEmissive : '#000000'),
        emissiveIntensity: isSelected ? 0.25 : 0,
      });

      const frameThick = 0.075;
      const frameDepth = 0.12;

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(wM, frameThick, frameDepth), frameMat);
      topBar.position.set(0, hM / 2 - frameThick / 2, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(wM, frameThick, frameDepth), frameMat);
      botBar.position.set(0, -hM / 2 + frameThick / 2, 0);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, hM, frameDepth), frameMat);
      leftBar.position.set(-wM / 2 + frameThick / 2, 0, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameThick, hM, frameDepth), frameMat);
      rightBar.position.set(wM / 2 - frameThick / 2, 0, 0);
      group.add(topBar, botBar, leftBar, rightBar);

      // Horizontal transom for French balconies
      const lowerRatio =
        win.calculation.frame_inner_h_mm > 0 && win.calculation.lower_bay_height_mm > 0
          ? win.calculation.lower_bay_height_mm / win.calculation.frame_inner_h_mm
          : 0.36;
      const transomY = -hM / 2 + hM * lowerRatio;
      if (win.calculation.has_transom) {
        const transom = new THREE.Mesh(
          new THREE.BoxGeometry(wM - frameThick * 2, 0.075, frameDepth * 0.92),
          frameMat
        );
        transom.position.set(0, transomY, 0);
        group.add(transom);
      }

      // 1 or 2 vertical mullions
      const mCount = win.calculation.mullion_count || (win.calculation.has_mullion ? 1 : 0);
      if (mCount > 0) {
        const upperTop = hM / 2 - frameThick;
        const upperBot = win.calculation.has_transom ? transomY : -hM / 2 + frameThick;
        const mullionH = upperTop - upperBot;
        const mullionCenterY = (upperTop + upperBot) / 2;
        const innerSpan = wM - frameThick * 2;
        for (let m = 1; m <= mCount; m++) {
          const xPos = -innerSpan / 2 + (innerSpan * m) / (mCount + 1);
          const mullion = new THREE.Mesh(
            new THREE.BoxGeometry(0.075, mullionH, frameDepth * 0.9),
            frameMat
          );
          mullion.position.set(xPos, mullionCenterY, 0);
          group.add(mullion);
        }
      }

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: isSelected ? pal.glassSel : pal.glass,
        emissive: new THREE.Color(isSelected ? pal.glassEmissiveSel : pal.glassEmissive),
        emissiveIntensity: isSelected ? 0.48 : 0.18,
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: isSelected ? 0.88 : 0.72,
        reflectivity: 0.9,
      });

      const innerW = wM - frameThick * 2;
      const innerH = hM - frameThick * 2;
      const glassMesh = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, innerH, 0.03),
        glassMat
      );
      glassMesh.position.z = -0.01;
      group.add(glassMesh);

      const edges = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(wM + 0.06, hM + 0.06, frameDepth + 0.04)
      );
      const outline = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: pal.outline })
      );
      outline.visible = isSelected;
      group.add(outline);

      newVisualRefs.push({ win, frameMat, glassMat, outline });

      const clampedFloor = Math.min(Math.max(win.floor, 0), floors - 1);
      const yPos = clampedFloor * floorHeight + floorHeight / 2 + 0.12;
      const facadeSpan = win.facade === 'Güney' || win.facade === 'Kuzey' ? buildingW : buildingD;
      const axisStep = facadeSpan / maxAxis;
      const localOffset = -facadeSpan / 2 + (win.axis_index - 0.5) * axisStep;
      const protrude = 0.04;

      switch (win.facade as Facade) {
        case 'Güney':
          group.position.set(localOffset, yPos, buildingD / 2 + protrude);
          break;
        case 'Kuzey':
          group.position.set(-localOffset, yPos, -buildingD / 2 - protrude);
          group.rotation.y = Math.PI;
          break;
        case 'Doğu':
          group.position.set(buildingW / 2 + protrude, yPos, -localOffset);
          group.rotation.y = Math.PI / 2;
          break;
        case 'Batı':
          group.position.set(-buildingW / 2 - protrude, yPos, localOffset);
          group.rotation.y = -Math.PI / 2;
          break;
      }

      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          clickableMeshes.push(obj);
          windowMap.set(obj, win);
        }
      });

      scene.add(group);
    };

    windows.forEach(build3DWindow);
    visualRefs.current = newVisualRefs;

    // Raycaster for clicking 3D windows
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitWin = windowMap.get(hits[0].object);
        if (hitWin) {
          onSelectRef.current(hitWin);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Resize Observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObs.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, [buildingW, buildingH, buildingD, floors, maxAxis, windows, pal, theme]);

  const selectedWindow = windows.find((w) => w.id === selectedWindowId) || null;

  return (
    <div className="bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col w-full">
      {/* 3D Controls Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-3 bg-surface">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent inline-flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-fg tracking-tight">
              3D İnteraktif İnşaat Önizleme
            </h2>
            <p className="text-xs text-fg-muted mt-0.5">
              Sürükleyip 360° çevirin · Tekerlek ile yakınlaştırın · Detay için cama tıklayın
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
          <div className="grid grid-cols-5 sm:flex items-center gap-1 bg-inset p-1 rounded-xl border border-line w-full sm:w-auto">
            {(['iso', 'Güney', 'Kuzey', 'Doğu', 'Batı'] as CameraPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => moveCameraTo(preset)}
                className={`px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer text-center truncate ${
                  activePreset === preset
                    ? 'bg-primary text-primary-fg shadow-xs'
                    : 'text-fg-muted hover:text-fg hover:bg-hover'
                }`}
              >
                {preset === 'iso' ? (
                  <>
                    <span className="sm:hidden">3D</span>
                    <span className="hidden sm:inline">İzometrik</span>
                  </>
                ) : (
                  preset
                )}
              </button>
            ))}
          </div>

          <div className={`grid ${onAddWindow ? 'grid-cols-2' : 'grid-cols-1'} sm:flex items-center gap-2 w-full sm:w-auto`}>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`px-3 py-2 sm:py-1.5 rounded-xl text-xs sm:text-[11px] font-semibold border flex items-center justify-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                autoRotate
                  ? 'bg-accent-soft border-accent/40 text-accent'
                  : 'bg-inset border-line text-fg-muted hover:text-fg hover:bg-hover'
              }`}
            >
              <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
              <span>Döndür</span>
            </button>

            {onAddWindow && (
              <button
                type="button"
                onClick={onAddWindow}
                className="px-3.5 py-2 sm:py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-xs transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pencere Ekle</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Wide WebGL Canvas Container */}
      <div className="relative w-full h-[380px] sm:h-[520px] bg-[var(--draw-bg)]">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Selected Window Mini HUD */}
        {selectedWindow && (
          <div className="absolute bottom-3.5 left-3.5 bg-surface/90 backdrop-blur-md border border-line rounded-xl shadow-md px-3.5 py-2.5 text-xs pointer-events-none">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-primary text-primary-fg font-bold text-[10px]">
                {selectedWindow.label}
              </span>
              <span className="text-fg font-semibold">
                {selectedWindow.floor === 0 ? 'Zemin' : `${selectedWindow.floor}. Kat`} · {selectedWindow.facade}
              </span>
            </div>
            <div className="text-accent font-mono text-[11px] font-medium mt-1">
              Net Cam:{' '}
              {selectedWindow.calculation.panes
                .map((p) => `${p.width_mm}×${p.height_mm} mm`)
                .join(' + ')}
            </div>
          </div>
        )}

        {/* Compass Legend */}
        <div className="absolute top-3.5 right-3.5 bg-surface/85 backdrop-blur-md border border-line rounded-xl px-3 py-1.5 text-[11px] font-medium text-fg-muted flex items-center gap-1.5 pointer-events-none shadow-xs">
          <Compass className="w-3.5 h-3.5 text-accent" />
          <span>{floors} Kat · {windows.length} Pencere · {new Set(windows.map((w) => w.label)).size} Poz</span>
        </div>
      </div>
    </div>
  );
};
