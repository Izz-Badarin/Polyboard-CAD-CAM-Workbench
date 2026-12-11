import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { CncSimMove } from "../lib/gcode";
import { placedOutline, type Sheet } from "../lib/nesting";
import { Btn } from "./ui";

export interface CncCut3DCanvasProps {
  sheet: Sheet;
  margin: number;
  moves: CncSimMove[];
  progress: number; // 0..100
  playing: boolean;
  theme: "light" | "dark";
  screwHoles?: { x: number; y: number; diameter: number; depth: number }[];
  activeToolDiameter?: number;
  originCorner?: "bottom-left" | "bottom-right" | "top-left" | "top-right";
}

type CamPreset = "iso" | "top" | "front" | "side";

const MM = 0.001;

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? "");
    return /SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function stockPalette(material: Sheet["material"]) {
  if (material === "mdf") {
    return { base: "#d6cec0", grain: "rgba(155,142,122,0.16)", shallow: "#9c886f", deep: "#695843", side: "#c4baa8" };
  }
  if (material === "back") {
    return { base: "#b49674", grain: "rgba(95,70,45,0.22)", shallow: "#7c5b3b", deep: "#513922", side: "#9e7f5e" };
  }
  return { base: "#d8b98a", grain: "rgba(140,95,48,0.2)", shallow: "#9f7141", deep: "#694524", side: "#be9b68" };
}

function moveStateAtProgress(moves: CncSimMove[], progress: number): {
  moveIndex: number;
  frac: number;
  toolPos: [number, number, number];
  activeMove: CncSimMove | null;
} {
  if (!moves.length) {
    return { moveIndex: -1, frac: 0, toolPos: [0, 0, 15], activeMove: null };
  }
  const clamped = Math.max(0, Math.min(100, progress));
  const weights = moves.map((m) => Math.max(0.25, m.distanceMm));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const target = (totalW * clamped) / 100;
  let acc = 0;
  for (let i = 0; i < moves.length; i++) {
    const w = weights[i];
    if (target <= acc + w || i === moves.length - 1) {
      const f = w > 0 ? Math.max(0, Math.min(1, (target - acc) / w)) : 1;
      const m = moves[i];
      const pos: [number, number, number] = [
        m.from[0] + (m.to[0] - m.from[0]) * f,
        m.from[1] + (m.to[1] - m.from[1]) * f,
        m.from[2] + (m.to[2] - m.from[2]) * f,
      ];
      return { moveIndex: i, frac: f, toolPos: pos, activeMove: m };
    }
    acc += w;
  }
  const last = moves[moves.length - 1];
  return { moveIndex: moves.length - 1, frac: 1, toolPos: [...last.to], activeMove: last };
}

export function CncCut3DCanvas({
  sheet,
  margin,
  moves,
  progress,
  playing,
  theme,
  screwHoles = [],
  activeToolDiameter = 6,
  originCorner = "bottom-left",
}: CncCut3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [presetTick, setPresetTick] = useState<{ preset: CamPreset; tick: number }>({ preset: "iso", tick: 0 });
  const latestPropsRef = useRef({ sheet, margin, moves, progress, playing, theme, screwHoles, activeToolDiameter, originCorner });
  latestPropsRef.current = { sheet, margin, moves, progress, playing, theme, screwHoles, activeToolDiameter, originCorner };

  const requestSceneRedrawRef = useRef<(() => void) | null>(null);
  const applyPresetRef = useRef<((preset: CamPreset) => void) | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let raf = 0;
    let resizeTimer: number | undefined;
    let afterDrawTimer: number | undefined;
    let renderDirty = true;
    let renderBusy = false;
    let lastW = 0;
    let lastH = 0;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const isSoftwareGl = detectSoftwareGl(renderer.getContext());
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = theme === "light" ? 0.52 : 0.45;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.01, 60);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 0.25;
    controls.maxDistance = 12;

    const ambLight = new THREE.AmbientLight(0xffffff, theme === "light" ? 0.55 : 0.45);
    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x2a241e, theme === "light" ? 0.55 : 0.42);
    const keyLight = new THREE.DirectionalLight(0xfffaf0, theme === "light" ? 1.3 : 1.45);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.01;
    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.4);
    scene.add(ambLight, hemiLight, keyLight, keyLight.target, fillLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Dynamic state caches for progressive carving
    const texW = 1024;
    const texH = Math.max(256, Math.round((1024 * sheet.sheetH) / Math.max(1, sheet.sheetW)));
    const albedoCanvas = document.createElement("canvas");
    albedoCanvas.width = texW;
    albedoCanvas.height = texH;
    const albedoCtx = albedoCanvas.getContext("2d")!;

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = texW;
    bumpCanvas.height = texH;
    const bumpCtx = bumpCanvas.getContext("2d")!;

    const albedoTex = new THREE.CanvasTexture(albedoCanvas);
    albedoTex.colorSpace = THREE.SRGBColorSpace;
    albedoTex.anisotropy = 4;

    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    bumpTex.anisotropy = 4;

    // Reusable static-for-sheet scene objects
    const sheetW_m = sheet.sheetW * MM;
    const sheetH_m = sheet.sheetH * MM;
    const thk_m = sheet.thickness * MM;
    const spoilColor = theme === "light" ? "#2f2924" : "#1c1815";
    const pal = stockPalette(sheet.material);

    const toWorld = (sx: number, sy: number, zTopRel: number): [number, number, number] => [
      (sx - sheet.sheetW / 2) * MM,
      thk_m + zTopRel * MM,
      -(sy - sheet.sheetH / 2) * MM,
    ];

    // 1. Spoilboard base
    const spoilPad = 0.08;
    const spoilGeo = new THREE.BoxGeometry(sheetW_m + spoilPad * 2, 0.028, sheetH_m + spoilPad * 2);
    const spoilMat = new THREE.MeshStandardMaterial({ color: spoilColor, roughness: 0.92, metalness: 0.02 });
    const spoilMesh = new THREE.Mesh(spoilGeo, spoilMat);
    spoilMesh.position.set(0, -0.014, 0);
    spoilMesh.receiveShadow = true;
    rootGroup.add(spoilMesh);

    const gridPts: number[] = [];
    const stepMm = 100;
    for (let x = 0; x <= sheet.sheetW; x += stepMm) {
      const wx = (x - sheet.sheetW / 2) * MM;
      gridPts.push(wx, 0.0005, sheetH_m / 2 + spoilPad * 0.6, wx, 0.0005, -sheetH_m / 2 - spoilPad * 0.6);
    }
    for (let y = 0; y <= sheet.sheetH; y += stepMm) {
      const wz = -(y - sheet.sheetH / 2) * MM;
      gridPts.push(-sheetW_m / 2 - spoilPad * 0.6, 0.0005, wz, sheetW_m / 2 + spoilPad * 0.6, 0.0005, wz);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
    const gridMat = new THREE.LineBasicMaterial({ color: theme === "light" ? 0x64748b : 0x334155, transparent: true, opacity: 0.4 });
    rootGroup.add(new THREE.LineSegments(gridGeo, gridMat));

    // 2. Stock Sheet Slab (side material + dynamic carved top material)
    const sideMat = new THREE.MeshStandardMaterial({ color: pal.side, roughness: 0.78, metalness: 0.02 });
    const topMat = new THREE.MeshStandardMaterial({
      map: albedoTex,
      bumpMap: bumpTex,
      bumpScale: Math.min(0.018, thk_m * 0.85),
      roughness: 0.72,
      metalness: 0.02,
    });
    // BoxGeometry material order: +x, -x, +y (top), -y (bottom), +z, -z
    const slabGeo = new THREE.BoxGeometry(sheetW_m, thk_m, sheetH_m);
    const slabMesh = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    slabMesh.position.set(0, thk_m / 2, 0);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    rootGroup.add(slabMesh);

    // 3. Nested part outlines on top surface
    const outlineVerts: number[] = [];
    for (const placed of sheet.placed) {
      const poly = placedOutline(placed).map(([px, py]) => [px + placed.x + margin, py + placed.y + margin] as [number, number]);
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const wa = toWorld(a[0], a[1], 0.35);
        const wb = toWorld(b[0], b[1], 0.35);
        outlineVerts.push(wa[0], wa[1], wa[2], wb[0], wb[1], wb[2]);
      }
    }
    if (outlineVerts.length) {
      const outGeo = new THREE.BufferGeometry();
      outGeo.setAttribute("position", new THREE.Float32BufferAttribute(outlineVerts, 3));
      const outMat = new THREE.LineBasicMaterial({ color: theme === "light" ? 0x0f172a : 0xe2e8f0, transparent: true, opacity: 0.55 });
      rootGroup.add(new THREE.LineSegments(outGeo, outMat));
    }

    // 4. Work origin marker on sheet corner
    const oxMm = originCorner.includes("right") ? sheet.sheetW : 0;
    const oyMm = originCorner.includes("top") ? sheet.sheetH : 0;
    const [oxW, oyW, ozW] = toWorld(oxMm, oyMm, 0.8);
    const originSignX = originCorner.includes("right") ? -1 : 1;
    const originSignZ = originCorner.includes("top") ? 1 : -1;
    const originGeo = new THREE.BufferGeometry();
    originGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([
        oxW, oyW, ozW, oxW + originSignX * 0.08, oyW, ozW,
        oxW, oyW, ozW, oxW, oyW, ozW - originSignZ * 0.08,
        oxW, oyW, ozW, oxW, oyW + 0.05, ozW,
      ], 3),
    );
    rootGroup.add(new THREE.LineSegments(originGeo, new THREE.LineBasicMaterial({ color: 0xef4444 })));

    // 5. Instanced clamp screw heads
    let clampInstances: THREE.InstancedMesh | null = null;
    if (screwHoles.length) {
      const screwGeo = new THREE.CylinderGeometry(0.0045, 0.0025, 0.004, 14);
      const screwMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.82 });
      clampInstances = new THREE.InstancedMesh(screwGeo, screwMat, screwHoles.length);
      const dummy = new THREE.Object3D();
      screwHoles.forEach((hole, i) => {
        const [wx, wy, wz] = toWorld(hole.x, hole.y, 0.8);
        dummy.position.set(wx, wy, wz);
        dummy.updateMatrix();
        clampInstances!.setMatrixAt(i, dummy.matrix);
      });
      clampInstances.instanceMatrix.needsUpdate = true;
      rootGroup.add(clampInstances);
    }

    // 6. Toolpath 3D trace buffers (rapid vs cut)
    const maxMoves = Math.max(1, moves.length);
    const rapidPosArr = new Float32Array(maxMoves * 6);
    const cutPosArr = new Float32Array(maxMoves * 6);
    const cutColArr = new Float32Array(maxMoves * 6);

    const rapidGeo = new THREE.BufferGeometry();
    rapidGeo.setAttribute("position", new THREE.BufferAttribute(rapidPosArr, 3));
    rapidGeo.setDrawRange(0, 0);
    const rapidMat = new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 });
    const rapidLines = new THREE.LineSegments(rapidGeo, rapidMat);
    rootGroup.add(rapidLines);

    const cutGeo = new THREE.BufferGeometry();
    cutGeo.setAttribute("position", new THREE.BufferAttribute(cutPosArr, 3));
    cutGeo.setAttribute("color", new THREE.BufferAttribute(cutColArr, 3));
    cutGeo.setDrawRange(0, 0);
    const cutMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 });
    const cutLines = new THREE.LineSegments(cutGeo, cutMat);
    rootGroup.add(cutLines);

    // 7. Animated CNC Spindle + Cutter Bit
    const spindleGroup = new THREE.Group();
    const bitRadiusM = Math.max(0.0015, (activeToolDiameter * MM) / 2);
    const bitLenM = Math.max(0.028, thk_m * 1.8);
    const bitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(bitRadiusM, bitRadiusM * 0.92, bitLenM, 16),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.9 }),
    );
    bitMesh.position.y = bitLenM / 2;
    bitMesh.castShadow = true;

    const colletMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(0.012, bitRadiusM * 2.4), Math.max(0.009, bitRadiusM * 1.9), 0.024, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 }),
    );
    colletMesh.position.y = bitLenM + 0.012;

    const noseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.02, 0.055, 20),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 }),
    );
    noseMesh.position.y = bitLenM + 0.051;

    const contactRing = new THREE.Mesh(
      new THREE.RingGeometry(bitRadiusM * 1.25, bitRadiusM * 1.95, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
    );
    contactRing.rotation.x = -Math.PI / 2;
    contactRing.position.y = 0.0008;

    spindleGroup.add(bitMesh, colletMesh, noseMesh, contactRing);
    rootGroup.add(spindleGroup);

    // Paint base wood/MDF texture on stock canvas
    const paintFreshStock = () => {
      albedoCtx.fillStyle = pal.base;
      albedoCtx.fillRect(0, 0, texW, texH);
      albedoCtx.strokeStyle = pal.grain;
      albedoCtx.lineWidth = 1.4;
      for (let i = 0; i < 90; i++) {
        const y = (i / 90) * texH;
        albedoCtx.beginPath();
        albedoCtx.moveTo(0, y);
        for (let x = 0; x <= texW; x += 64) {
          albedoCtx.lineTo(x, y + Math.sin(x * 0.012 + i * 0.7) * 2.5);
        }
        albedoCtx.stroke();
      }
      bumpCtx.fillStyle = "#ffffff";
      bumpCtx.fillRect(0, 0, texW, texH);
    };

    const drawMoveOnCanvas = (m: CncSimMove, frac = 1) => {
      if (m.kind === "rapid" || m.kind === "retract") return;
      const sx = texW / Math.max(1, sheet.sheetW);
      const sy = texH / Math.max(1, sheet.sheetH);
      const x1 = m.from[0] * sx;
      // BoxGeometry +y face UVs map Z-front to V=0 and Z-back to V=1; canvas y=0 maps to top (-Z = sheetH)
      const y1 = (sheet.sheetH - m.from[1]) * sy;
      const tx = m.from[0] + (m.to[0] - m.from[0]) * frac;
      const ty = m.from[1] + (m.to[1] - m.from[1]) * frac;
      const tz = m.from[2] + (m.to[2] - m.from[2]) * frac;
      const x2 = tx * sx;
      const y2 = (sheet.sheetH - ty) * sy;

      const avgDepth = Math.max(0, -(m.from[2] + tz) / 2);
      if (avgDepth <= 0.01) return;
      const depthRatio = Math.min(1, avgDepth / Math.max(1, sheet.thickness));
      const strokeW = Math.max(2, m.toolDiameter * Math.min(sx, sy));

      albedoCtx.lineCap = "round";
      albedoCtx.lineJoin = "round";
      albedoCtx.lineWidth = strokeW;
      if (depthRatio >= 0.97) {
        albedoCtx.strokeStyle = spoilColor;
      } else if (depthRatio >= 0.55) {
        albedoCtx.strokeStyle = pal.deep;
      } else {
        albedoCtx.strokeStyle = pal.shallow;
      }
      albedoCtx.beginPath();
      albedoCtx.moveTo(x1, y1);
      albedoCtx.lineTo(x2, y2);
      albedoCtx.stroke();

      const gray = Math.max(0, Math.min(255, Math.round(255 * (1 - depthRatio))));
      bumpCtx.lineCap = "round";
      bumpCtx.lineJoin = "round";
      bumpCtx.lineWidth = strokeW;
      bumpCtx.strokeStyle = `rgb(${gray},${gray},${gray})`;
      bumpCtx.beginPath();
      bumpCtx.moveTo(x1, y1);
      bumpCtx.lineTo(x2, y2);
      bumpCtx.stroke();
    };

    paintFreshStock();
    albedoTex.needsUpdate = true;
    bumpTex.needsUpdate = true;

    let drawnFullIndex = -1;
    let lastProgress = -1;

    const syncSimulationVisuals = () => {
      const { moves: curMoves, progress: curProg, activeToolDiameter: curToolDia } = latestPropsRef.current;
      const state = moveStateAtProgress(curMoves, curProg);

      // Update carved stock texture incrementally when advancing forward, or full reset if scrubbed backward
      if (state.moveIndex < drawnFullIndex || Math.abs(curProg - lastProgress) > 4 || curProg === 0) {
        paintFreshStock();
        for (let i = 0; i < state.moveIndex; i++) {
          drawMoveOnCanvas(curMoves[i], 1);
        }
        if (state.moveIndex >= 0 && curMoves[state.moveIndex]) {
          drawMoveOnCanvas(curMoves[state.moveIndex], state.frac);
        }
        drawnFullIndex = state.moveIndex - 1;
        albedoTex.needsUpdate = true;
        bumpTex.needsUpdate = true;
      } else if (state.moveIndex >= 0) {
        for (let i = Math.max(0, drawnFullIndex + 1); i < state.moveIndex; i++) {
          drawMoveOnCanvas(curMoves[i], 1);
        }
        if (curMoves[state.moveIndex]) {
          drawMoveOnCanvas(curMoves[state.moveIndex], state.frac);
        }
        drawnFullIndex = state.moveIndex - 1;
        albedoTex.needsUpdate = true;
        bumpTex.needsUpdate = true;
      }
      lastProgress = curProg;

      // Update 3D toolpath line buffers up to active move
      let rCount = 0;
      let cCount = 0;
      const limit = state.moveIndex;
      for (let i = 0; i <= limit && i < curMoves.length; i++) {
        const m = curMoves[i];
        const f = i === limit ? state.frac : 1;
        const p1 = toWorld(m.from[0], m.from[1], m.from[2]);
        const p2 = toWorld(
          m.from[0] + (m.to[0] - m.from[0]) * f,
          m.from[1] + (m.to[1] - m.from[1]) * f,
          m.from[2] + (m.to[2] - m.from[2]) * f,
        );
        if (m.kind === "rapid" || m.kind === "retract") {
          const base = rCount * 3;
          rapidPosArr[base] = p1[0];
          rapidPosArr[base + 1] = p1[1];
          rapidPosArr[base + 2] = p1[2];
          rapidPosArr[base + 3] = p2[0];
          rapidPosArr[base + 4] = p2[1];
          rapidPosArr[base + 5] = p2[2];
          rCount += 2;
        } else {
          const base = cCount * 3;
          cutPosArr[base] = p1[0];
          cutPosArr[base + 1] = p1[1];
          cutPosArr[base + 2] = p1[2];
          cutPosArr[base + 3] = p2[0];
          cutPosArr[base + 4] = p2[1];
          cutPosArr[base + 5] = p2[2];

          const hex =
            m.kind === "ramp"
              ? 0x38bdf8
              : m.operationKind === "profile"
                ? 0xfb923c
                : m.operationKind === "cutout"
                  ? 0xc084fc
                  : 0xef4444;
          const col = new THREE.Color(hex);
          cutColArr[base] = col.r;
          cutColArr[base + 1] = col.g;
          cutColArr[base + 2] = col.b;
          cutColArr[base + 3] = col.r;
          cutColArr[base + 4] = col.g;
          cutColArr[base + 5] = col.b;
          cCount += 2;
        }
      }
      (rapidGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      rapidGeo.setDrawRange(0, rCount);
      (cutGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (cutGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      cutGeo.setDrawRange(0, cCount);

      // Update spindle cutter position & bit diameter scale
      const [tx, ty, tz] = toWorld(state.toolPos[0], state.toolPos[1], state.toolPos[2]);
      spindleGroup.position.set(tx, ty, tz);
      const effDia = state.activeMove?.toolDiameter ?? curToolDia;
      const scaleXZ = Math.max(0.4, effDia / Math.max(1, activeToolDiameter));
      bitMesh.scale.set(scaleXZ, 1, scaleXZ);
      contactRing.visible = state.toolPos[2] <= 0.5;
    };

    const maxSpan = Math.max(sheetW_m, sheetH_m, 0.8);
    keyLight.position.set(maxSpan * 0.75, maxSpan * 1.15, maxSpan * 0.8);
    keyLight.target.position.set(0, 0, 0);
    keyLight.shadow.camera.left = -maxSpan * 0.8;
    keyLight.shadow.camera.right = maxSpan * 0.8;
    keyLight.shadow.camera.top = maxSpan * 0.8;
    keyLight.shadow.camera.bottom = -maxSpan * 0.8;
    keyLight.shadow.camera.near = 0.1;
    keyLight.shadow.camera.far = maxSpan * 4;
    keyLight.shadow.camera.updateProjectionMatrix();
    fillLight.position.set(-maxSpan * 0.8, maxSpan * 0.7, -maxSpan * 0.6);

    const setCameraPreset = (preset: CamPreset) => {
      const dist = maxSpan * 1.28;
      if (preset === "top") {
        camera.position.set(0, maxSpan * 1.38, 0.001);
      } else if (preset === "front") {
        camera.position.set(0, maxSpan * 0.48, dist);
      } else if (preset === "side") {
        camera.position.set(dist, maxSpan * 0.45, 0);
      } else {
        camera.position.set(maxSpan * 0.78, maxSpan * 0.86, maxSpan * 0.92);
      }
      controls.target.set(0, 0, 0);
      controls.update();
      renderDirty = true;
      requestRender();
    };
    applyPresetRef.current = setCameraPreset;

    const doResize = () => {
      if (disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w < 1 || h < 1 || (w === lastW && h === lastH)) return;
      lastW = w;
      lastH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderDirty = true;
      requestRender();
    };

    const requestRender = () => {
      if (disposed || renderBusy || raf) return;
      renderDirty = true;
      raf = requestAnimationFrame(tick);
    };
    requestSceneRedrawRef.current = () => {
      renderDirty = true;
      requestRender();
    };

    const tick = () => {
      raf = 0;
      if (disposed) return;
      renderBusy = true;
      const ctrlMoved = controls.update();
      syncSimulationVisuals();
      if (latestPropsRef.current.playing) {
        bitMesh.rotation.y += 0.35;
      }
      scene.background = new THREE.Color(latestPropsRef.current.theme === "light" ? "#f1f5f9" : "#060a10");
      renderer.render(scene, camera);

      const finish = () => {
        renderBusy = false;
        if (!disposed && (ctrlMoved || renderDirty || latestPropsRef.current.playing)) {
          renderDirty = false;
          requestRender();
        }
      };
      renderDirty = false;
      if (isSoftwareGl) {
        afterDrawTimer = window.setTimeout(finish, 48);
      } else {
        finish();
      }
    };

    controls.addEventListener("change", () => requestRender());
    const ro = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(doResize, 30);
    });
    ro.observe(container);
    doResize();
    setCameraPreset("iso");

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      clearTimeout(afterDrawTimer);
      ro.disconnect();
      controls.dispose();
      envTex.dispose();
      albedoTex.dispose();
      bumpTex.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      requestSceneRedrawRef.current = null;
      applyPresetRef.current = null;
    };
  }, [sheet.index, sheet.sheetW, sheet.sheetH, sheet.thickness, sheet.material, sheet.placed, margin, moves.length, originCorner, activeToolDiameter, theme]);

  useEffect(() => {
    requestSceneRedrawRef.current?.();
  }, [progress, playing, moves, theme]);

  useEffect(() => {
    if (presetTick.tick > 0) applyPresetRef.current?.(presetTick.preset);
  }, [presetTick]);

  return (
    <div className="relative h-full w-full min-h-[300px] overflow-hidden rounded-[4px] border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#060a10]">
      <div ref={hostRef} className="h-full w-full" aria-label={`3D CNC cut preview for sheet ${sheet.index + 1}`} />
      {!moves.length && (
        <div className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 text-center text-xs text-ink-500" role="status">
          No visible toolpath moves. Check the operation and tool filters.
        </div>
      )}
      <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-[4px] border border-slate-300 dark:border-white/[0.12] bg-white/95 dark:bg-[#09101a]/95 p-1 shadow-sm">
        {(["iso", "top", "front", "side"] as const).map((preset) => (
          <Btn
            key={preset}
            size="sm"
            variant="ghost"
            className="!px-2 !py-0.5 text-[10px] uppercase"
            onClick={() => setPresetTick((cur) => ({ preset, tick: cur.tick + 1 }))}
          >
            {preset}
          </Btn>
        ))}
      </div>
      <div className="pointer-events-none absolute left-2.5 bottom-2.5 z-10 flex flex-wrap items-center gap-2 rounded-[4px] border border-slate-300/80 dark:border-white/[0.1] bg-white/90 dark:bg-[#09101a]/90 px-2 py-1 font-mono text-[9.5px] text-ink-300">
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#fb923c]" />Profile</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#38bdf8]" />Ramp</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#ef4444]" />Drill/Groove</span>
        <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-[#22c55e]" />Rapid</span>
        <span className="text-ink-400">Drag orbit · Scroll zoom</span>
      </div>
    </div>
  );
}
