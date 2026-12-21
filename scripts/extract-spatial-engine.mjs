import fs from 'node:fs';

const path = new URL('../reference-prototype.html', import.meta.url);
const lines = fs.readFileSync(path, 'utf8').split(/\r?\n/);
let body = lines.slice(2319, 2914).join('\n');

body = body.replace(/const canvas = \$\('spatialCanvas'\);/, 'const canvas = options.canvas;');
body = body.replace(
  /const labelEls = \[\$\('label-0'\), \$\('label-1'\), \$\('label-2'\)\];/,
  'const labelEls = options.labelEls;',
);
body = body.replace(
  /const ctx = canvas\.getContext\('2d'\);/,
  "const ctx = canvas.getContext('2d');\n      if (!ctx) throw new Error('2d context unavailable');",
);
body = body.replace(/\$\('tel-fps'\)/g, 'telemetry.fps');
body = body.replace(/\$\('tel-verts'\)/g, 'telemetry.verts');
body = body.replace(/\$\('tel-yaw'\)/g, 'telemetry.yaw');
body = body.replace(/\$\('tel-pitch'\)/g, 'telemetry.pitch');
body = body.replace(/\$\('tel-scene'\)/g, 'telemetry.scene');
body = body.replace(/state\.view/g, 'engineState.view');
body = body.replace(/state\.scene/g, 'engineState.scene');
body = body.replace(/state\.renderMode/g, 'engineState.renderMode');

body = body.replace(
  /        requestAnimationFrame\(drawFrame\);\n      }/,
  `        if (!paused) {
          rafId = requestAnimationFrame(drawFrame);
        }
      }`,
);

const header = `/* Ported from reference-prototype.html — Canvas 2D spatial engine */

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
  const engineState = {
    view: 'submit' as SpatialView,
    scene: 'core' as SpatialScene,
    renderMode: 'hybrid' as SpatialRenderMode,
    product: 'myledger',
  };
  let paused = document.hidden;
  let rafId = 0;

`;

const footer = `
  function onVisibility() {
    paused = document.hidden;
    if (!paused) {
      lastTime = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(drawFrame);
    } else {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
  document.addEventListener('visibilitychange', onVisibility);
  syncSpectralTarget(engineState.product);
  rafId = requestAnimationFrame(drawFrame);

  return {
    destroy() {
      paused = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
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
    },
    setRenderMode(mode: SpatialRenderMode) {
      engineState.renderMode = mode;
    },
    triggerPulse: spawnTypingPulse,
    triggerBurst: triggerShockwaveBurst,
  };
}
`;

const out = new URL('../src/spatial/createSpatialEngine.ts', import.meta.url);
fs.mkdirSync(new URL('../src/spatial/', import.meta.url), { recursive: true });
fs.writeFileSync(out, header + body + footer);
console.log('ok', fs.statSync(out).size);