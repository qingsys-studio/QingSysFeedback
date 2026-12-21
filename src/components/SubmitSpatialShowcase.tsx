import { useSpatialEngineControls, useSpatialTelemetry } from './SpatialEngineContext';
import { t, type MessageKey } from '../i18n/messages';
import type { Locale } from '../shared/types';

function heroKeysForProduct(productId: string): { title: MessageKey; desc: MessageKey } {
  if (productId === 'qingsys') return { title: 'heroQingsysTitle', desc: 'heroQingsysDesc' };
  if (productId === 'agentcue') return { title: 'heroAgentcueTitle', desc: 'heroAgentcueDesc' };
  return { title: 'heroMyledgerTitle', desc: 'heroMyledgerDesc' };
}

interface Props {
  locale: Locale;
  productId: string;
}

/** Left 3D stage + HUD; subscribes to high-frequency telemetry without re-rendering the form column. */
export function SubmitSpatialShowcase({ locale, productId }: Props) {
  const telemetry = useSpatialTelemetry();
  const { scene, renderMode, setScene, setRenderMode } = useSpatialEngineControls();
  const msg = (key: MessageKey) => t(locale, key);

  const { title: heroTitleKey, desc: heroDescKey } = heroKeysForProduct(productId);
  const heroLines = msg(heroTitleKey).split('\n');

  return (
    <div className="spatial-showcase">
      <div className="hero-top">
        <div className="ai-badge">
          <span className="live-dot" />
          <span>{msg('aiBadge')}</span>
        </div>
        <h1 className="hero-headline">
          {heroLines.map((line, idx) => (
            <span key={idx}>
              {idx > 0 && <br />}
              {line}
            </span>
          ))}
        </h1>
        <p className="hero-desc">{msg(heroDescKey)}</p>
        <div className="capability-chips">
          <span className="cap-chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
            </svg>
            <span>{msg('cap1')}</span>
          </span>
          <span className="cap-chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M3.6 9h16.8M3.6 15h16.8" />
            </svg>
            <span>{msg('cap2')}</span>
          </span>
          <span className="cap-chip">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>{msg('cap3')}</span>
          </span>
        </div>
      </div>

      <div className="hud-stack">
        <div className="hud-controls-row">
          <div className="hud-pill-group" role="group" aria-label="3D Scene selector">
            <button
              type="button"
              className={`hud-btn${scene === 'core' ? ' is-active' : ''}`}
              onClick={() => setScene('core')}
            >
              {msg('sceneCoreBtn')}
            </button>
            <button
              type="button"
              className={`hud-btn${scene === 'terrain' ? ' is-active' : ''}`}
              onClick={() => setScene('terrain')}
            >
              {msg('sceneTerrainBtn')}
            </button>
          </div>
          <div className="hud-pill-group" role="group" aria-label="Render mode selector">
            <button
              type="button"
              className={`hud-btn${renderMode === 'wireframe' ? ' is-active' : ''}`}
              onClick={() => setRenderMode('wireframe')}
            >
              {msg('modeWire')}
            </button>
            <button
              type="button"
              className={`hud-btn${renderMode === 'points' ? ' is-active' : ''}`}
              onClick={() => setRenderMode('points')}
            >
              {msg('modePoints')}
            </button>
            <button
              type="button"
              className={`hud-btn${renderMode === 'hybrid' ? ' is-active' : ''}`}
              onClick={() => setRenderMode('hybrid')}
            >
              {msg('modeHybrid')}
            </button>
          </div>
        </div>
        <div className="telemetry-bar">
          <span>
            FPS <strong>{telemetry.fps}</strong>
          </span>
          <span>
            VERT <strong>{telemetry.verts}</strong>
          </span>
          <span>
            YAW <strong>{telemetry.yaw}</strong>
          </span>
          <span>
            PITCH <strong>{telemetry.pitch}</strong>
          </span>
          <span>
            SCENE <strong>{telemetry.scene}</strong>
          </span>
        </div>
        <div className="hud-hint">{msg('hudHint')}</div>
      </div>
    </div>
  );
}