import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  createSpatialEngine,
  type SpatialEngine,
  type SpatialRenderMode,
  type SpatialScene,
  type SpatialView,
  type TelemetrySnapshot,
} from '../spatial/createSpatialEngine';
import { getSpatialEngineScene } from '../shared/spatialConfig';
import { resolveQueryProduct } from '../shared/submitQuery';

export type { SpatialRenderMode, SpatialScene };

export interface SpatialEngineControls {
  engine: SpatialEngine | null;
  scene: SpatialScene;
  renderMode: SpatialRenderMode;
  setScene: (scene: SpatialScene) => void;
  setRenderMode: (mode: SpatialRenderMode) => void;
  setProduct: (productId: string) => void;
  triggerPulse: () => void;
  triggerBurst: () => void;
}

export interface SpatialEngineContextValue extends SpatialEngineControls {
  telemetry: TelemetrySnapshot;
}

function readInitialProductId(): string {
  if (typeof window === 'undefined') return 'qingsys';
  return resolveQueryProduct(new URLSearchParams(window.location.search).get('product')).productId || 'qingsys';
}

function readInitialScene(): SpatialScene {
  return getSpatialEngineScene(readInitialProductId());
}

function telemetryForScene(scene: SpatialScene): TelemetrySnapshot {
  return {
    fps: '60',
    verts: '0',
    yaw: '0°',
    pitch: scene === 'terrain' ? '45°' : '0°',
    scene: scene === 'terrain' ? 'TERRAIN' : 'CORE',
  };
}

const ControlsContext = createContext<SpatialEngineControls | null>(null);

let telemetrySnapshot = telemetryForScene('terrain');
const telemetryListeners = new Set<() => void>();

function publishTelemetry(patch: TelemetrySnapshot) {
  telemetrySnapshot = patch;
  telemetryListeners.forEach((l) => l());
}

function subscribeTelemetry(onStoreChange: () => void) {
  telemetryListeners.add(onStoreChange);
  return () => telemetryListeners.delete(onStoreChange);
}

function getTelemetrySnapshot() {
  return telemetrySnapshot;
}

export function useSpatialEngineControls(): SpatialEngineControls {
  const ctx = useContext(ControlsContext);
  if (!ctx) throw new Error('useSpatialEngineControls must be used within SpatialEngineProvider');
  return ctx;
}

export function useSpatialTelemetry(): TelemetrySnapshot {
  return useSyncExternalStore(subscribeTelemetry, getTelemetrySnapshot, getTelemetrySnapshot);
}

/** @deprecated Prefer useSpatialEngineControls + useSpatialTelemetry to avoid form re-renders. */
export function useSpatialEngine(): SpatialEngineContextValue {
  return { ...useSpatialEngineControls(), telemetry: useSpatialTelemetry() };
}

export function SpatialEngineProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRefs = useRef<(HTMLDivElement | null)[]>([null, null, null]);
  const telemetryRef = useRef({
    fps: null as HTMLElement | null,
    verts: null as HTMLElement | null,
    yaw: null as HTMLElement | null,
    pitch: null as HTMLElement | null,
    scene: null as HTMLElement | null,
  });

  const engineRef = useRef<SpatialEngine | null>(null);
  const [scene, setSceneState] = useState<SpatialScene>(() => readInitialScene());
  const [renderMode, setRenderModeState] = useState<SpatialRenderMode>('hybrid');
  const sceneRef = useRef(scene);
  const renderModeRef = useRef(renderMode);
  const productRef = useRef(readInitialProductId());
  sceneRef.current = scene;
  renderModeRef.current = renderMode;

  const view: SpatialView = location.pathname.startsWith('/admin') ? 'admin' : 'submit';
  const viewRef = useRef<SpatialView>(view);
  viewRef.current = view;

  useEffect(() => {
    document.body.dataset.view = view;
    engineRef.current?.setView(view);
  }, [view]);

  useEffect(() => {
    engineRef.current?.setScene(scene);
  }, [scene]);

  useEffect(() => {
    engineRef.current?.setRenderMode(renderMode);
  }, [renderMode]);

  useLayoutEffect(() => {
    publishTelemetry(telemetryForScene(sceneRef.current));

    let cancelled = false;
    let retryRaf = 0;

    const boot = () => {
      if (cancelled || engineRef.current) return;
      const canvas = canvasRef.current;
      const labels = labelRefs.current.filter(Boolean) as HTMLElement[];
      const tels = telemetryRef.current;
      if (!canvas || labels.length < 3 || !tels.fps || !tels.verts || !tels.yaw || !tels.pitch || !tels.scene) {
        retryRaf = requestAnimationFrame(boot);
        return;
      }

      const engine = createSpatialEngine({
        canvas,
        labelEls: labels,
        telemetry: {
          fps: tels.fps,
          verts: tels.verts,
          yaw: tels.yaw,
          pitch: tels.pitch,
          scene: tels.scene,
        },
        onTelemetry: publishTelemetry,
      });
      engine.setScene(sceneRef.current);
      engine.setRenderMode(renderModeRef.current);
      engine.setView(viewRef.current);
      engine.setProduct(productRef.current);
      engineRef.current = engine;
      document.body.dataset.product = productRef.current;
    };

    boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(retryRaf);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const setScene = useCallback((next: SpatialScene) => {
    sceneRef.current = next;
    setSceneState(next);
    engineRef.current?.setScene(next);
  }, []);

  const setRenderMode = useCallback((next: SpatialRenderMode) => {
    renderModeRef.current = next;
    setRenderModeState(next);
    engineRef.current?.setRenderMode(next);
  }, []);

  const setProduct = useCallback((productId: string) => {
    productRef.current = productId;
    document.body.dataset.product = productId;
    engineRef.current?.setProduct(productId);
  }, []);

  const triggerPulse = useCallback(() => engineRef.current?.triggerPulse(), []);
  const triggerBurst = useCallback(() => engineRef.current?.triggerBurst(), []);

  const controlsValue = useMemo<SpatialEngineControls>(
    () => ({
      engine: engineRef.current,
      scene,
      renderMode,
      setScene,
      setRenderMode,
      setProduct,
      triggerPulse,
      triggerBurst,
    }),
    [scene, renderMode, setScene, setRenderMode, setProduct, triggerPulse, triggerBurst],
  );

  return (
    <ControlsContext.Provider value={controlsValue}>
      <div className="cosmos-backdrop" aria-hidden="true" />
      <div className="cosmos-grid" aria-hidden="true" />
      <canvas
        ref={canvasRef}
        id="spatialCanvas"
        aria-label="Interactive 3D Spatial Intelligence Stage"
      />
      <div id="spatialLabels" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="scene-callout"
            id={`label-${i}`}
            ref={(el) => {
              labelRefs.current[i] = el;
            }}
          >
            {i === 0 ? 'SPATIAL CORE' : i === 1 ? 'MEMORY GRAPH' : 'TELEMETRY'}
          </div>
        ))}
      </div>
      <div className="engine-telemetry-sink" aria-hidden="true">
        <span ref={(el) => { telemetryRef.current.fps = el; }} />
        <span ref={(el) => { telemetryRef.current.verts = el; }} />
        <span ref={(el) => { telemetryRef.current.yaw = el; }} />
        <span ref={(el) => { telemetryRef.current.pitch = el; }} />
        <span ref={(el) => { telemetryRef.current.scene = el; }} />
      </div>
      {children}
    </ControlsContext.Provider>
  );
}
