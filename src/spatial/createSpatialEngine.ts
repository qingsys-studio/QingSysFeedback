// @ts-nocheck
/* Ported from reference-prototype.html — Canvas 2D spatial engine */

export interface TelemetrySnapshot {
  fps: string;
  verts: string;
  yaw: string;
  pitch: string;
  scene: string;
}

export type SpatialView = 'submit' | 'admin';
export type SpatialScene = 'core' | 'terrain';
export type SpatialRenderMode = 'wireframe' | 'points' | 'hybrid';

export interface SpatialTelemetryEls {
  fps: HTMLElement;
  verts: HTMLElement;
  yaw: HTMLElement;
  pitch: HTMLElement;
  scene: HTMLElement;
}

export interface CreateSpatialEngineOptions {
  canvas: HTMLCanvasElement;
  labelEls: HTMLElement[];
  telemetry: SpatialTelemetryEls;
  onTelemetry?: (snapshot: TelemetrySnapshot) => void;
}

export interface SpatialEngine {
  destroy: () => void;
  setProduct: (productId: string) => void;
  setView: (view: SpatialView) => void;
  setScene: (scene: SpatialScene) => void;
  setRenderMode: (mode: SpatialRenderMode) => void;
  triggerPulse: () => void;
  triggerBurst: () => void;
}

export function createSpatialEngine(options: CreateSpatialEngineOptions): SpatialEngine {
  const telemetry = options.telemetry;
  const onTelemetry = options.onTelemetry;
  const telemetrySnapshot: TelemetrySnapshot = {
    fps: '60',
    verts: '0',
    yaw: '0°',
    pitch: '0°',
    scene: 'CORE',
  };
  function publishTelemetry(patch: Partial<TelemetrySnapshot>) {
    Object.assign(telemetrySnapshot, patch);
    if (telemetry.fps) telemetry.fps.textContent = telemetrySnapshot.fps;
    if (telemetry.verts) telemetry.verts.textContent = telemetrySnapshot.verts;
    if (telemetry.yaw) telemetry.yaw.textContent = telemetrySnapshot.yaw;
    if (telemetry.pitch) telemetry.pitch.textContent = telemetrySnapshot.pitch;
    if (telemetry.scene) telemetry.scene.textContent = telemetrySnapshot.scene;
    onTelemetry?.({ ...telemetrySnapshot });
  }
  const engineState = {
    view: 'submit' as SpatialView,
    scene: 'core' as SpatialScene,
    renderMode: 'hybrid' as SpatialRenderMode,
    product: 'qingsys',
  };
  let paused = document.hidden;
  let rafId = 0;
  let disposed = false;
  let contextLost = false;
  let lastFrameAt = performance.now();
  let watchdogId = 0;

      const canvas = options.canvas;
      let ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2d context unavailable');
      const labelEls = options.labelEls;
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let width = window.innerWidth;
      let height = window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);

      function ensureContext() {
        if (ctx) return ctx;
        ctx = canvas.getContext('2d');
        return ctx;
      }

      function resizeCanvas() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        const activeCtx = ensureContext();
        if (activeCtx) activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      window.addEventListener('resize', resizeCanvas);
      resizeCanvas();

      const CORE_PITCH = 0.34;
      const TERRAIN_PITCH_DEFAULT = 0.78; // ~45° top-down overview
      const CORE_PITCH_MIN = -0.55;
      const CORE_PITCH_MAX = 1.05;
      const TERRAIN_PITCH_MIN = (12 * Math.PI) / 180;
      const TERRAIN_PITCH_MAX = (75 * Math.PI) / 180;
      const TERRAIN_AMPLITUDE = 2.05;

      function clampPitch(pitch: number) {
        if (engineState.scene === 'terrain') {
          return Math.max(TERRAIN_PITCH_MIN, Math.min(TERRAIN_PITCH_MAX, pitch));
        }
        return Math.max(CORE_PITCH_MIN, Math.min(CORE_PITCH_MAX, pitch));
      }

      function applySceneCamera(scene: SpatialScene) {
        if (scene === 'terrain') {
          cam.targetPitch = TERRAIN_PITCH_DEFAULT;
          cam.pitch = TERRAIN_PITCH_DEFAULT;
          cam.targetDist = Math.max(cam.targetDist, 7.1);
        } else {
          cam.targetPitch = CORE_PITCH;
          cam.pitch = CORE_PITCH;
        }
      }

      // Camera & Pointer Orbit State
      const cam = {
        yaw: 0.45,
        pitch: CORE_PITCH,
        targetYaw: 0.45,
        targetPitch: CORE_PITCH,
        velYaw: 0,
        velPitch: 0,
        dist: 6.8,
        targetDist: 6.8,
        dragging: false,
        lastX: 0,
        lastY: 0,
        parallaxX: 0,
        parallaxY: 0
      };

      // Spectral color interpolation
      const colorState = {
        r1: 34, g1: 211, b1: 238,
        r2: 56, g2: 189, b2: 248,
        tr1: 34, tg1: 211, tb1: 238,
        tr2: 56, tg2: 189, tb2: 248
      };

      function syncSpectralTarget(prod) {
        if (prod === 'qingsys') {
          colorState.tr1 = 99; colorState.tg1 = 102; colorState.tb1 = 241;
          colorState.tr2 = 16; colorState.tg2 = 185; colorState.tb2 = 129;
        } else if (prod === 'agentcue') {
          colorState.tr1 = 167; colorState.tg1 = 139; colorState.tb1 = 250;
          colorState.tr2 = 129; colorState.tg2 = 140; colorState.tb2 = 248;
        } else {
          colorState.tr1 = 34; colorState.tg1 = 211; colorState.tb1 = 238;
          colorState.tr2 = 56; colorState.tg2 = 189; colorState.tb2 = 248;
        }
      }

      // Pointer drag & wheel zoom
      canvas.addEventListener('pointerdown', (e) => {
        cam.dragging = true;
        cam.lastX = e.clientX;
        cam.lastY = e.clientY;
        cam.velYaw = 0;
        cam.velPitch = 0;
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      window.addEventListener('pointermove', (e) => {
        const nx = (e.clientX / Math.max(width, 1)) - 0.5;
        const ny = (e.clientY / Math.max(height, 1)) - 0.5;
        cam.parallaxX = nx * 0.14;
        cam.parallaxY = ny * 0.08;

        if (!cam.dragging) return;
        const dx = e.clientX - cam.lastX;
        const dy = e.clientY - cam.lastY;
        cam.lastX = e.clientX;
        cam.lastY = e.clientY;
        cam.velYaw = dx * 0.0055;
        cam.velPitch = dy * 0.0045;
        cam.targetYaw += cam.velYaw;
        cam.targetPitch = clampPitch(cam.targetPitch + cam.velPitch);
      });

      window.addEventListener('pointerup', () => {
        cam.dragging = false;
      });

      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        cam.targetDist = Math.max(4.4, Math.min(11.5, cam.targetDist + e.deltaY * 0.0042));
      }, { passive: false });

      // Projection helper
      function getStageCenter() {
        if (engineState.view === 'admin') {
          return { cx: width * 0.5, cy: height * 0.52 };
        }
        if (engineState.scene === 'terrain') {
          if (width >= 980) {
            return { cx: width * 0.28, cy: height * 0.57 };
          }
          return { cx: width * 0.5, cy: height * 0.39 };
        }
        if (width >= 980) {
          return { cx: width * 0.28, cy: height * 0.52 };
        }
        return { cx: width * 0.5, cy: height * 0.34 };
      }

      function project3D(x, y, z, sinY, cosY, sinP, cosP, fov, dist, cx, cy) {
        // Yaw around Y
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        // Pitch around X
        const y2 = y * cosP - z1 * sinP;
        const z2 = y * sinP + z1 * cosP + dist;
        if (z2 < 0.35) return null;
        const scale = fov / z2;
        return {
          sx: cx + x1 * scale,
          sy: cy - y2 * scale,
          z: z2,
          scale
        };
      }

      // ---- Scene A: AI Spatial Terrain & Low-Altitude Flight Corridor ----
      const GRID_N = 26;
      const TERRAIN_SPAN = 5.4;
      const TERRAIN_CLEARANCE = 0.72;

      function terrainHeightAt(x, z) {
        const r = Math.hypot(x, z);
        return (
          Math.sin(x * 1.15) * Math.cos(z * 1.05) * (0.52 * TERRAIN_AMPLITUDE) +
          Math.sin((x + z) * 0.9) * (0.26 * TERRAIN_AMPLITUDE) +
          Math.cos(r * 1.8) * (0.16 * TERRAIN_AMPLITUDE) +
          Math.sin(x * 2.35 + z * 1.7) * 0.24 +
          Math.cos(x * 0.62 - z * 1.4) * 0.2 +
          Math.sin(r * 2.6) * 0.14 -
          0.55 * 0.92
        );
      }

      const terrainHeights = [];
      let terrainMinY = Infinity;
      let terrainMaxY = -Infinity;
      for (let iz = 0; iz < GRID_N; iz++) {
        const row = [];
        const z = (iz / (GRID_N - 1) - 0.5) * TERRAIN_SPAN;
        for (let ix = 0; ix < GRID_N; ix++) {
          const x = (ix / (GRID_N - 1) - 0.5) * TERRAIN_SPAN;
          const y = terrainHeightAt(x, z);
          terrainMinY = Math.min(terrainMinY, y);
          terrainMaxY = Math.max(terrainMaxY, y);
          row.push({ x, y, z });
        }
        terrainHeights.push(row);
      }

      const corridorRoute = [
        { x: -2.2, z: -1.5 },
        { x: -0.9, z: -0.4 },
        { x: 0.3, z: 0.2 },
        { x: 1.5, z: -0.6 },
        { x: 2.25, z: 1.35 },
      ];
      const corridorWaypoints = corridorRoute.map((pt) => ({
        x: pt.x,
        z: pt.z,
        y: terrainHeightAt(pt.x, pt.z) + TERRAIN_CLEARANCE,
      }));

      function sampleSpline(t) {
        const seg = corridorWaypoints.length - 1;
        const scaled = t * seg;
        const i = Math.min(Math.floor(scaled), seg - 1);
        const f = scaled - i;
        const a = corridorWaypoints[i];
        const b = corridorWaypoints[i + 1];
        return {
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f + Math.sin(t * Math.PI * 2) * 0.12,
          z: a.z + (b.z - a.z) * f
        };
      }

      // ---- Scene B: Spatial Knowledge Core & Geodesic Neural Graph ----
      const phi = (1 + Math.sqrt(5)) / 2;
      const rawIco = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
      ].map(([x, y, z]) => {
        const len = Math.hypot(x, y, z);
        return { x: (x / len) * 1.48, y: (y / len) * 1.48, z: (z / len) * 1.48 };
      });

      const icoEdges = [];
      for (let i = 0; i < rawIco.length; i++) {
        for (let j = i + 1; j < rawIco.length; j++) {
          const d = Math.hypot(
            rawIco[i].x - rawIco[j].x,
            rawIco[i].y - rawIco[j].y,
            rawIco[i].z - rawIco[j].z
          );
          if (d < 1.65) icoEdges.push([i, j]);
        }
      }

      // ~28 Orbiting Satellite Data Nodes
      const satNodes = [];
      for (let i = 0; i < 28; i++) {
        const angle = (i / 28) * Math.PI * 2;
        const elev = ((i % 7) - 3) * 0.34;
        const radius = 2.05 + (i % 4) * 0.24;
        satNodes.push({
          angle,
          speed: (0.14 + (i % 5) * 0.04) * (i % 2 === 0 ? 1 : -1),
          elev,
          radius,
          size: 2.1 + (i % 3) * 0.7
        });
      }

      // Kinetic Data Pulses & Submission Shockwaves
      const kineticPulses = [];
      const shockwaves = [];

      function spawnTypingPulse() {
        if (kineticPulses.length > 26) return;
        const idx = Math.floor(Math.random() * satNodes.length);
        kineticPulses.push({
          nodeIdx: idx,
          progress: 0,
          speed: 0.022 + Math.random() * 0.018
        });
      }

      function triggerShockwaveBurst() {
        shockwaves.push({ r: 0.2, alpha: 0.95, speed: 0.085 });
        for (let i = 0; i < 16; i++) {
          kineticPulses.push({
            nodeIdx: i % satNodes.length,
            progress: 0,
            speed: 0.032 + Math.random() * 0.025
          });
        }
      }

      // FPS tracker
      let lastTime = performance.now();
      let frameCount = 0;
      let fpsTime = lastTime;
      let currentFps = 60;
      let elapsed = 0;

      function updateLabelEl(el, proj, text, visible) {
        if (!el) return;
        if (!visible || !proj || engineState.view === 'admin') {
          el.style.opacity = '0';
          return;
        }
        el.textContent = text;
        el.style.opacity = Math.max(0.18, Math.min(0.95, 1.35 - proj.z * 0.1)).toFixed(2);
        el.style.transform = `translate(${proj.sx.toFixed(1)}px, ${proj.sy.toFixed(1)}px) translate(-50%, -140%)`;
      }

      function drawFrame(now) {
        if (disposed) return;
        rafId = 0;
        lastFrameAt = now;
        if (contextLost || !ensureContext()) {
          return;
        }
        try {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        elapsed += dt;

        // Smooth FPS update
        frameCount++;
        if (now - fpsTime > 480) {
          currentFps = Math.round((frameCount * 1000) / (now - fpsTime));
          frameCount = 0;
          fpsTime = now;
          publishTelemetry({ fps: String(currentFps) });
        }

        // Smooth spectral color interpolation
        colorState.r1 += (colorState.tr1 - colorState.r1) * 0.06;
        colorState.g1 += (colorState.tg1 - colorState.g1) * 0.06;
        colorState.b1 += (colorState.tb1 - colorState.b1) * 0.06;
        colorState.r2 += (colorState.tr2 - colorState.r2) * 0.06;
        colorState.g2 += (colorState.tg2 - colorState.g2) * 0.06;
        colorState.b2 += (colorState.tb2 - colorState.b2) * 0.06;

        const c1 = `${Math.round(colorState.r1)}, ${Math.round(colorState.g1)}, ${Math.round(colorState.b1)}`;
        const c2 = `${Math.round(colorState.r2)}, ${Math.round(colorState.g2)}, ${Math.round(colorState.b2)}`;

        // Camera orbital drift & inertia
        if (!cam.dragging) {
          if (!prefersReduced) {
            const driftSpeed = engineState.view === 'admin' ? 0.04 : 0.12;
            cam.targetYaw += dt * driftSpeed;
          }
          cam.targetYaw += cam.velYaw;
          cam.targetPitch = clampPitch(cam.targetPitch + cam.velPitch);
          cam.velYaw *= 0.92;
          cam.velPitch *= 0.92;
        }

        const viewDist = engineState.view === 'admin' ? cam.targetDist + 1.8 : cam.targetDist;
        cam.yaw += (cam.targetYaw - cam.yaw) * 0.09;
        cam.pitch += (cam.targetPitch - cam.pitch) * 0.09;
        cam.dist += (viewDist - cam.dist) * 0.07;

        const activeYaw = cam.yaw + (cam.dragging ? 0 : cam.parallaxX);
        const activePitch = cam.pitch + (cam.dragging ? 0 : cam.parallaxY);
        const sinY = Math.sin(activeYaw), cosY = Math.cos(activeYaw);
        const sinP = Math.sin(activePitch), cosP = Math.cos(activePitch);
        const { cx, cy } = getStageCenter();
        const terrainFovScale =
          engineState.scene === 'terrain' ? (width >= 980 ? 0.8 : 0.86) : width >= 980 ? 0.86 : 0.92;
        const fov = Math.min(width, height) * terrainFovScale;

        ctx.clearRect(0, 0, width, height);

        const drawWire = engineState.renderMode === 'wireframe' || engineState.renderMode === 'hybrid';
        const drawPts = engineState.renderMode === 'points' || engineState.renderMode === 'hybrid';
        let vertCount = 0;

        if (engineState.scene === 'terrain') {
          // ---------- SCENE A: AI Spatial Terrain & Flight Corridor ----------
          const scanPos = Math.sin(elapsed * 0.72) * (TERRAIN_SPAN * 0.52);
          const projGrid = [];

          for (let iz = 0; iz < GRID_N; iz++) {
            const pRow = [];
            for (let ix = 0; ix < GRID_N; ix++) {
              const v = terrainHeights[iz][ix];
              const p = project3D(v.x, v.y, v.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
              pRow.push(p ? { ...p, worldY: v.y, worldX: v.x, worldZ: v.z } : null);
              if (p) vertCount++;
            }
            projGrid.push(pRow);
          }

          // Concentric radar rings on terrain ground plane
          for (let r = 1.2; r <= 3.6; r += 1.2) {
            ctx.beginPath();
            for (let s = 0; s <= 48; s++) {
              const a = (s / 48) * Math.PI * 2;
              const p = project3D(Math.cos(a) * r, terrainMinY - 0.22, Math.sin(a) * r, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
              if (!p) continue;
              if (s === 0) ctx.moveTo(p.sx, p.sy); else ctx.lineTo(p.sx, p.sy);
            }
            ctx.strokeStyle = `rgba(${c2}, 0.14)`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          // Terrain Wireframe Contours with LiDAR Scan Highlight
          if (drawWire) {
            ctx.lineWidth = 1;
            for (let iz = 0; iz < GRID_N; iz++) {
              for (let ix = 0; ix < GRID_N; ix++) {
                const a = projGrid[iz][ix];
                if (!a) continue;
                const distScan = Math.abs(a.worldX - scanPos);
                const scanBoost = distScan < 0.48 ? (1 - distScan / 0.48) : 0;
                const elevT = (a.worldY - terrainMinY) / Math.max(terrainMaxY - terrainMinY, 1e-4);
                const baseAlpha = Math.max(0.06, Math.min(0.58, 0.1 + elevT * 0.44 - a.z * 0.04));
                const ridge = elevT > 0.52;

                if (ix + 1 < GRID_N && projGrid[iz][ix + 1]) {
                  const b = projGrid[iz][ix + 1];
                  ctx.beginPath();
                  ctx.moveTo(a.sx, a.sy);
                  ctx.lineTo(b.sx, b.sy);
                  ctx.strokeStyle = scanBoost > 0.15
                    ? `rgba(${c2}, ${(baseAlpha + scanBoost * 0.65).toFixed(2)})`
                    : ridge
                      ? `rgba(${c2}, ${(baseAlpha * 1.08).toFixed(2)})`
                      : `rgba(${c1}, ${(baseAlpha * (0.55 + elevT * 0.35)).toFixed(2)})`;
                  ctx.stroke();
                }
                if (iz + 1 < GRID_N && projGrid[iz + 1][ix]) {
                  const b = projGrid[iz + 1][ix];
                  ctx.beginPath();
                  ctx.moveTo(a.sx, a.sy);
                  ctx.lineTo(b.sx, b.sy);
                  ctx.strokeStyle = scanBoost > 0.15
                    ? `rgba(${c2}, ${(baseAlpha + scanBoost * 0.6).toFixed(2)})`
                    : ridge
                      ? `rgba(${c2}, ${(baseAlpha).toFixed(2)})`
                      : `rgba(${c1}, ${(baseAlpha * 0.75).toFixed(2)})`;
                  ctx.stroke();
                }
              }
            }
          }

          // Terrain Point Cloud
          if (drawPts) {
            for (let iz = 0; iz < GRID_N; iz++) {
              for (let ix = 0; ix < GRID_N; ix++) {
                const p = projGrid[iz][ix];
                if (!p) continue;
                const distScan = Math.abs(p.worldX - scanPos);
                const scanBoost = distScan < 0.46 ? (1 - distScan / 0.46) : 0;
                const elevT = (p.worldY - terrainMinY) / Math.max(terrainMaxY - terrainMinY, 1e-4);
                const rad = (1.1 + scanBoost * 1.9 + elevT * 0.65) * (p.scale / 115);
                ctx.fillStyle = scanBoost > 0.2
                  ? `rgba(${c2}, ${(0.45 + scanBoost * 0.55).toFixed(2)})`
                  : elevT > 0.55
                    ? `rgba(${c2}, ${(0.42 + elevT * 0.48).toFixed(2)})`
                    : `rgba(${c1}, ${(0.35 + elevT * 0.28).toFixed(2)})`;
                ctx.fillRect(p.sx - rad * 0.5, p.sy - rad * 0.5, rad, rad);
              }
            }
          }

          // Elevated Flight Corridor Spline & Drop-Lines
          ctx.beginPath();
          for (let i = 0; i <= 40; i++) {
            const sp = sampleSpline(i / 40);
            const p = project3D(sp.x, sp.y, sp.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
            if (!p) continue;
            if (i === 0) ctx.moveTo(p.sx, p.sy); else ctx.lineTo(p.sx, p.sy);
          }
          ctx.strokeStyle = `rgba(${c2}, 0.88)`;
          ctx.lineWidth = 2;
          ctx.stroke();

          corridorWaypoints.forEach((wp) => {
            const pTop = project3D(wp.x, wp.y, wp.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
            const groundY = terrainHeightAt(wp.x, wp.z);
            const pBot = project3D(wp.x, groundY, wp.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
            if (pTop && pBot) {
              ctx.beginPath();
              ctx.setLineDash([3, 4]);
              ctx.moveTo(pTop.sx, pTop.sy);
              ctx.lineTo(pBot.sx, pBot.sy);
              ctx.strokeStyle = `rgba(${c2}, 0.35)`;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.beginPath();
              ctx.arc(pTop.sx, pTop.sy, 4.5, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(${c2}, 0.9)`;
              ctx.stroke();
            }
          });

          // Animated Beacon Drones along Corridor
          for (let d = 0; d < 2; d++) {
            const t = (elapsed * 0.16 + d * 0.5) % 1;
            const pos = sampleSpline(t);
            const pDrone = project3D(pos.x, pos.y, pos.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
            if (pDrone) {
              ctx.beginPath();
              ctx.arc(pDrone.sx, pDrone.sy, 10, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${c2}, 0.2)`;
              ctx.fill();
              ctx.beginPath();
              ctx.arc(pDrone.sx, pDrone.sy, 3.6, 0, Math.PI * 2);
              ctx.fillStyle = '#FFFFFF';
              ctx.fill();
            }
          }

          // Projected Callout Labels
          updateLabelEl(labelEls[0], project3D(-1.6, 0.25, -1.2, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy), 'LOW-ALTITUDE MESH', true);
          updateLabelEl(labelEls[1], project3D(scanPos, 0.1, 0.8, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy), 'LIDAR PASS', true);
          const nodeLabelWp = corridorWaypoints[2];
          updateLabelEl(
            labelEls[2],
            project3D(nodeLabelWp.x, nodeLabelWp.y + 0.1, nodeLabelWp.z - 0.25, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy),
            'AI NODE-04',
            true,
          );

          publishTelemetry({ scene: 'TERRAIN' });
        } else {
          // ---------- SCENE B: Spatial Knowledge Core & Neural Graph ----------
          vertCount = rawIco.length + satNodes.length;

          // Inner Pulsing Core Glow
          const coreP = project3D(0, 0, 0, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
          if (coreP) {
            const pulse = 1 + Math.sin(elapsed * 2.2) * 0.12;
            const g = ctx.createRadialGradient(coreP.sx, coreP.sy, 2, coreP.sx, coreP.sy, 72 * pulse);
            g.addColorStop(0, `rgba(${c1}, 0.55)`);
            g.addColorStop(0.45, `rgba(${c2}, 0.18)`);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(coreP.sx, coreP.sy, 72 * pulse, 0, Math.PI * 2);
            ctx.fill();
          }

          // Counter-rotating Equatorial Orbital Rings
          [1.82, 2.38].forEach((radius, idx) => {
            const tilt = idx === 0 ? 0.35 : -0.45;
            ctx.beginPath();
            for (let s = 0; s <= 64; s++) {
              const a = (s / 64) * Math.PI * 2 + elapsed * (idx === 0 ? 0.22 : -0.15);
              const rx = Math.cos(a) * radius;
              const ry = Math.sin(a) * radius * Math.sin(tilt);
              const rz = Math.sin(a) * radius * Math.cos(tilt);
              const p = project3D(rx, ry, rz, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
              if (!p) continue;
              if (s === 0) ctx.moveTo(p.sx, p.sy); else ctx.lineTo(p.sx, p.sy);
            }
            ctx.strokeStyle = `rgba(${idx === 0 ? c1 : c2}, 0.24)`;
            ctx.lineWidth = 1;
            ctx.stroke();
          });

          // Geodesic Icosahedron Core
          const projIco = rawIco.map((v) => project3D(v.x, v.y, v.z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy));
          if (drawWire) {
            icoEdges.forEach(([i, j]) => {
              const a = projIco[i], b = projIco[j];
              if (!a || !b) return;
              ctx.beginPath();
              ctx.moveTo(a.sx, a.sy);
              ctx.lineTo(b.sx, b.sy);
              ctx.strokeStyle = `rgba(${c1}, 0.48)`;
              ctx.lineWidth = 1.15;
              ctx.stroke();
            });
          }
          if (drawPts) {
            projIco.forEach((p) => {
              if (!p) return;
              ctx.beginPath();
              ctx.arc(p.sx, p.sy, 2.8, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${c1}, 0.92)`;
              ctx.fill();
            });
          }

          // Orbiting Satellite Data Nodes
          const projSats = satNodes.map((n) => {
            const a = n.angle + elapsed * n.speed;
            const x = Math.cos(a) * n.radius;
            const y = Math.sin(a * 1.3 + n.elev) * 1.1 + n.elev;
            const z = Math.sin(a) * n.radius;
            const p = project3D(x, y, z, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
            return p ? { ...p, size: n.size } : null;
          });

          // Dynamic Proximity Edges
          if (drawWire) {
            for (let i = 0; i < projSats.length; i++) {
              const a = projSats[i];
              if (!a) continue;
              for (let j = i + 1; j < projSats.length; j++) {
                const b = projSats[j];
                if (!b) continue;
                const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
                if (d < 84) {
                  ctx.beginPath();
                  ctx.moveTo(a.sx, a.sy);
                  ctx.lineTo(b.sx, b.sy);
                  ctx.strokeStyle = `rgba(${c2}, ${(0.22 * (1 - d / 84)).toFixed(2)})`;
                  ctx.lineWidth = 0.85;
                  ctx.stroke();
                }
              }
            }
          }

          if (drawPts) {
            projSats.forEach((p) => {
              if (!p) return;
              ctx.beginPath();
              ctx.arc(p.sx, p.sy, p.size, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${c2}, 0.85)`;
              ctx.fill();
            });
          }

          // Animated Kinetic Pulses Firing into Core
          for (let i = kineticPulses.length - 1; i >= 0; i--) {
            const kp = kineticPulses[i];
            kp.progress += kp.speed;
            if (kp.progress >= 1) {
              kineticPulses.splice(i, 1);
              continue;
            }
            const sat = projSats[kp.nodeIdx];
            if (!sat || !coreP) continue;
            const px = sat.sx + (coreP.sx - sat.sx) * kp.progress;
            const py = sat.sy + (coreP.sy - sat.sy) * kp.progress;
            ctx.beginPath();
            ctx.moveTo(sat.sx, sat.sy);
            ctx.lineTo(px, py);
            ctx.strokeStyle = `rgba(${c1}, ${(1 - kp.progress) * 0.5})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
          }

          // Labels
          updateLabelEl(labelEls[0], coreP, 'SPATIAL CORE', true);
          updateLabelEl(labelEls[1], projSats[3], 'MEMORY GRAPH', true);
          updateLabelEl(labelEls[2], projSats[14], 'TELEMETRY', true);

          publishTelemetry({ scene: 'CORE' });
        }

        // Render Expanding Shockwave Rings (Submission Burst)
        if (shockwaves.length > 0) {
          const coreP = project3D(0, 0, 0, sinY, cosY, sinP, cosP, fov, cam.dist, cx, cy);
          for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.r += sw.speed;
            sw.alpha -= 0.018;
            if (sw.alpha <= 0) {
              shockwaves.splice(i, 1);
              continue;
            }
            if (!coreP) continue;
            ctx.beginPath();
            ctx.arc(coreP.sx, coreP.sy, sw.r * (fov * 0.24), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${c1}, ${sw.alpha.toFixed(2)})`;
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
        }

        // Update Telemetry Readouts
        publishTelemetry({
          verts: String(vertCount),
          yaw: `${Math.round(((activeYaw * 180) / Math.PI) % 360)}°`,
          pitch: `${Math.round((activePitch * 180) / Math.PI)}°`,
        });

        } catch (err) {
          console.error('spatial_draw_failed', err);
        } finally {
          scheduleFrame();
        }
      }

      function scheduleFrame() {
        if (disposed || paused || rafId) return;
        rafId = requestAnimationFrame(drawFrame);
      }

      function stopLoop() {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      }

      function resumeLoop() {
        if (disposed) return;
        paused = document.hidden;
        if (paused) {
          stopLoop();
          return;
        }
        contextLost = false;
        ensureContext();
        lastTime = performance.now();
        lastFrameAt = lastTime;
        scheduleFrame();
      }

      function onVisibility() {
        if (document.hidden) {
          paused = true;
          stopLoop();
          return;
        }
        resumeLoop();
      }

      function onPageShow() {
        resumeLoop();
      }

      function onContextLost(event: Event) {
        event.preventDefault();
        contextLost = true;
        ctx = null;
        stopLoop();
      }

      function onContextRestored() {
        contextLost = false;
        ctx = canvas.getContext('2d');
        resizeCanvas();
        resumeLoop();
      }

      function onWatchdog() {
        if (disposed || document.hidden) return;
        if (performance.now() - lastFrameAt > 480) resumeLoop();
      }

      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
      canvas.addEventListener('contextlost', onContextLost);
      canvas.addEventListener('contextrestored', onContextRestored);
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pageshow', onPageShow);
      window.addEventListener('focus', onPageShow);
      watchdogId = window.setInterval(onWatchdog, 400);
      syncSpectralTarget(engineState.product);
      if (paused) {
        lastFrameAt = performance.now();
      } else {
        scheduleFrame();
      }

  return {
    destroy() {
      disposed = true;
      paused = true;
      stopLoop();
      window.clearInterval(watchdogId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      canvas.removeEventListener('contextlost', onContextLost);
      canvas.removeEventListener('contextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onPageShow);
      window.removeEventListener('resize', resizeCanvas);
    },
    setProduct(productId: string) {
      engineState.product = productId;
      syncSpectralTarget(productId);
    },
    setView(view: SpatialView) {
      engineState.view = view;
    },
    setScene(scene: SpatialScene) {
      engineState.scene = scene;
      applySceneCamera(scene);
    },
    setRenderMode(mode: SpatialRenderMode) {
      engineState.renderMode = mode;
    },
    triggerPulse: spawnTypingPulse,
    triggerBurst: triggerShockwaveBurst,
  };
}
