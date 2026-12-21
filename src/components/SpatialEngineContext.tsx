import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
  type TelemetrySnapshot,
} from '../spatial/createSpatialEngine';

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

const DEFAULT_TELEMETRY: TelemetrySnapshot = {
  fps: '60',
  verts: '0',
  yaw: '0°',
  pitch: '0°',
  scene: 'CORE',
};

const ControlsContext = createContext<SpatialEngineControls | null>(null);

let telemetrySnapshot = DEFAULT_TELEMETRY;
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
  const [scene, setSceneState] = useState<SpatialScene>('terrain');
  const [renderMode, setRenderModeState] = useState<SpatialRenderMode>('hybrid');
  const [ready, setReady] = useState(false);

  const view = location.pathname.startsWith('/admin') ? 'admin' : 'submit';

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

  useEffect(() => {
    if (!ready || !canvasRef.current) return;
    const tels = telemetryRef.current;
    if (!tels.fps || !tels.verts || !tels.yaw || !tels.pitch || !tels.scene) return;
    const labels = labelRefs.current.filter(Boolean) as HTMLElement[];
    if (labels.length < 3) return;

    const engine = createSpatialEngine({
      canvas: canvasRef.current,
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
    engine.setScene(scene);
    engine.setRenderMode(renderMode);
    engine.setView(view);
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- engine boots once DOM refs exist
  }, [ready]);

  const setScene = useCallback((next: SpatialScene) => {
    setSceneState(next);
    engineRef.current?.setScene(next);
  }, []);

  const setRenderMode = useCallback((next: SpatialRenderMode) => {
    setRenderModeState(next);
    engineRef.current?.setRenderMode(next);
  }, []);

  const setProduct = useCallback((productId: string) => {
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
                if (labelRefs.current.every(Boolean) && canvasRef.current) setReady(true);
              }}
            >
              {i === 0 ? 'SPATIAL CORE' : i === 1 ? 'MEMORY GRAPH' : 'TELEMETRY'}
            </div>
          ))}
        </div>
        <div className="engine-telemetry-sink" aria-hidden="true">
          <span
            ref={(el) => {
              telemetryRef.current.fps = el;
              if (
                canvasRef.current &&
                labelRefs.current.every(Boolean) &&
                Object.values(telemetryRef.current).every(Boolean)
              ) {
                setReady(true);
              }
            }}
          />
          <span ref={(el) => { telemetryRef.current.verts = el; }} />
          <span ref={(el) => { telemetryRef.current.yaw = el; }} />
          <span ref={(el) => { telemetryRef.current.pitch = el; }} />
          <span ref={(el) => { telemetryRef.current.scene = el; }} />
        </div>
      {children}
    </ControlsContext.Provider>
  );
}