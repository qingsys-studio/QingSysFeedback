import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSpatialEngine } from '../components/SpatialEngineContext';
import { TurnstileWidget } from '../components/TurnstileWidget';
import {
  categoryLabel,
  contentRemaining,
  t,
  type MessageKey,
} from '../i18n/messages';
import { isValidContactEmail } from '../shared/email';
import { DEFAULT_CATEGORIES, getEnabledProducts, getProductById } from '../shared/products';
import { getSpatialEngineScene, getSpatialTheme } from '../shared/spatialConfig';
import type { FeedbackCategory, Locale } from '../shared/types';
import { sanitizeContextField } from '../shared/utils';

function heroKeysForProduct(productId: string): { title: MessageKey; desc: MessageKey } {
  if (productId === 'qingsys') return { title: 'heroQingsysTitle', desc: 'heroQingsysDesc' };
  if (productId === 'agentcue') return { title: 'heroAgentcueTitle', desc: 'heroAgentcueDesc' };
  return { title: 'heroMyledgerTitle', desc: 'heroMyledgerDesc' };
}

function useQuery() {
  return useMemo(() => new URLSearchParams(window.location.search), []);
}

interface Props {
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
}

export function SubmitPage({ locale, onLocaleChange }: Props) {
  const query = useQuery();
  const formRef = useRef<HTMLFormElement | null>(null);
  const formStartedAt = useRef(Math.round(performance.now()));
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { telemetry, scene, renderMode, setScene, setRenderMode, setProduct, triggerPulse, triggerBurst } =
    useSpatialEngine();

  const enabledProducts = getEnabledProducts();
  const queryProduct = query.get('product')?.trim() ?? '';
  const queryProductValid = queryProduct && getProductById(queryProduct)?.enabled;
  const queryLang = query.get('lang');

  const [productId, setProductId] = useState(() => (queryProductValid ? queryProduct : enabledProducts[0]?.id ?? ''));
  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [contactError, setContactError] = useState('');
  const [website, setWebsite] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [dupError, setDupError] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [diagOpen, setDiagOpen] = useState(false);

  const productVersion = sanitizeContextField(query.get('ver'), 40);
  const platform = sanitizeContextField(query.get('os'), 40);
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
  const fallbackEmail = import.meta.env.VITE_FALLBACK_EMAIL?.trim();
  const useProductSelect = enabledProducts.length > 4;

  const selectedProduct = getProductById(productId);
  const categories = selectedProduct?.allowedCategories ?? DEFAULT_CATEGORIES;

  const msg = (key: MessageKey) => t(locale, key);

  useEffect(() => {
    if (queryLang === 'zh' || queryLang === 'en') onLocaleChange(queryLang);
  }, [queryLang, onLocaleChange]);

  useEffect(() => {
    if (!productId) return;
    setProduct(productId);
    setScene(getSpatialEngineScene(productId));
  }, [productId, setProduct, setScene]);

  useEffect(() => {
    if (!categories.includes(category)) setCategory(categories[0] ?? 'bug');
  }, [categories, category]);

  useEffect(() => {
    if (ticketCode) triggerBurst();
  }, [ticketCode, triggerBurst]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ticketCode) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ticketCode]);

  function schedulePulse() {
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(() => triggerPulse(), 120);
  }

  function resetForm() {
    setTicketCode('');
    setTitle('');
    setContent('');
    setContact('');
    setContactError('');
    setError('');
    setDupError(false);
    setTurnstileToken('');
    formStartedAt.current = Math.round(performance.now());
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setDupError(false);
    setContactError('');

    if (contact.trim() && !isValidContactEmail(contact)) {
      setContactError(msg('errorInvalidEmail'));
      return;
    }

    if (!turnstileToken && siteKey) {
      setError(msg('turnstileLoadFail'));
      return;
    }

    setSubmitting(true);
    const formDurationMs = Math.round(performance.now()) - formStartedAt.current;
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: productId,
          category,
          title,
          content,
          contact,
          product_version: productVersion,
          platform,
          locale,
          turnstileToken,
          formDurationMs,
          website,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; ticketCode?: string; error?: string };
      if (!res.ok || !data.ok) {
        const code = data.error;
        if (code === 'rate_limited') setError(msg('errorRateLimit'));
        else if (code === 'duplicate_submission') {
          setDupError(true);
          setError(msg('dupBanner'));
        } else if (code === 'form_too_fast') setError(msg('errorTooFast'));
        else if (code === 'validation_failed') setError(msg('errorValidation'));
        else setError(msg('errorGeneric'));
        return;
      }
      setTicketCode(data.ticketCode ?? '');
    } catch {
      setError(msg('errorGeneric'));
    } finally {
      setSubmitting(false);
    }
  }

  async function copyTicket() {
    if (!ticketCode) return;
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  const { title: heroTitleKey, desc: heroDescKey } = heroKeysForProduct(productId);
  const heroLines = msg(heroTitleKey).split('\n');

  const diagSummary = [productVersion && `ver=${productVersion}`, platform && `os=${platform}`]
    .filter(Boolean)
    .join(' · ');
  const showDiagContext = Boolean(productVersion || platform);

  return (
    <section className="submit-layout">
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

      <div className="glass-panel console-card">
        <div className="console-header">
          <div>
            <h2 className="console-title">{msg('consoleTitle')}</h2>
            <p className="console-sub">{msg('consoleSub')}</p>
          </div>
          <span className="status-chip">
            <span className="live-dot" style={{ width: 5, height: 5 }} />
            <span>{msg('consoleOnline')}</span>
          </span>
        </div>

        {queryProduct && !queryProductValid && (
          <div className="amber-alert" role="alert">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span>{msg('unknownBanner')}</span>
          </div>
        )}

        {!ticketCode ? (
          <form ref={formRef} className="form-stack" onSubmit={onSubmit} noValidate>
            <div className="field">
              <div className="field-top">
                <span className="field-label">{msg('product')}</span>
              </div>
              {useProductSelect ? (
                <select
                  className="field-select"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  required
                >
                  {enabledProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name[locale]}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="product-grid">
                  {enabledProducts.map((p) => {
                    const theme = getSpatialTheme(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`prod-card${productId === p.id ? ' is-active' : ''}`}
                        data-product={p.id}
                        onClick={() => setProductId(p.id)}
                      >
                        <div className="prod-icon">
                          <ProductIcon productId={p.id} />
                        </div>
                        <div className="prod-copy">
                          <div className="prod-title">{p.name[locale]}</div>
                          <div className="prod-sub">{msg(theme.productLineSubKey)}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="field">
              <span className="field-label">{msg('category')}</span>
              <div className="cat-grid">
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`cat-tile${category === c ? ' is-active' : ''}`}
                    data-cat={c}
                    onClick={() => setCategory(c)}
                  >
                    <CategorySvg category={c} />
                    <span>{categoryLabel(locale, c)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <div className="field-top">
                <label className="field-label" htmlFor="input-title">
                  {msg('title')}
                </label>
                <span className="counter-mono">
                  {title.length} / 120
                </span>
              </div>
              <input
                id="input-title"
                type="text"
                maxLength={120}
                className="field-input"
                placeholder={msg('phTitle')}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  schedulePulse();
                }}
                required
              />
            </div>

            <div className="field">
              <div className="field-top">
                <label className="field-label" htmlFor="input-content">
                  {msg('content')}
                </label>
                <span className="counter-mono">{contentRemaining(locale, 4000 - content.length)}</span>
              </div>
              <textarea
                id="input-content"
                maxLength={4000}
                className="field-textarea"
                placeholder={msg('phContent')}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  schedulePulse();
                }}
                required
              />
              <div className="char-meter">
                <div className="char-meter-fill" style={{ width: `${Math.min(100, (content.length / 4000) * 100)}%` }} />
              </div>
            </div>

            <div className="field">
              <div className="field-top">
                <label className="field-label" htmlFor="input-email">
                  <span>{msg('contactEmail')}</span>
                  <span className="opt-tag">{msg('optTag')}</span>
                </label>
              </div>
              <input
                id="input-email"
                type="email"
                maxLength={120}
                autoComplete="email"
                inputMode="email"
                className="field-input"
                placeholder={msg('contactPlaceholder')}
                value={contact}
                onChange={(e) => {
                  setContact(e.target.value);
                  setContactError('');
                }}
              />
              <p className="helper-text">{msg('contactHint')}</p>
              {contactError && <p className="error-text">{contactError}</p>}
            </div>

            {showDiagContext && (
              <div className="diag-box">
                <button type="button" className="diag-head" onClick={() => setDiagOpen((o) => !o)}>
                  <span>{diagSummary}</span>
                  <span>{diagOpen ? msg('diagCollapse') : msg('diagExpand')}</span>
                </button>
                <div className={`diag-detail${diagOpen ? '' : ' hidden'}`}>
                  <span>{msg('diagNote')}</span>
                </div>
              </div>
            )}

            <div className="hp" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input
                id="website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="field">
              <TurnstileWidget
                locale={locale}
                siteKey={siteKey}
                onToken={setTurnstileToken}
                onClear={() => setTurnstileToken('')}
              />
            </div>

            {dupError && (
              <div className="dup-banner" role="alert">
                <span className="mono" style={{ fontWeight: 700, color: '#FB7185' }}>
                  409
                </span>
                <span>{msg('dupBanner')}</span>
              </div>
            )}

            {error && !dupError && <p className="error-text">{error}</p>}

            <div className="submit-row">
              <button type="submit" className="btn-spectral" disabled={submitting || (!!siteKey && !turnstileToken)}>
                <span>{submitting ? msg('submitting') : msg('submit')}</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
              <div className="shortcut-caption">{msg('shortcut')}</div>
            </div>
          </form>
        ) : (
          <div className="receipt-view">
            <div className="receipt-halo">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <div>
              <h3 className="console-title" style={{ fontSize: 20 }}>
                {msg('rcpTitle')}
              </h3>
              <p className="console-sub">{msg('rcpSub')}</p>
            </div>
            <div className="receipt-code-box">
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-muted)', letterSpacing: '0.12em' }}>
                TICKET CODE
              </span>
              <span className="receipt-code">{ticketCode}</span>
              <button type="button" className="btn-glass" onClick={() => void copyTicket()}>
                <span>{copied ? msg('copied') : msg('copyCode')}</span>
              </button>
            </div>
            <div className="receipt-actions">
              <button type="button" className="btn-glass" onClick={resetForm}>
                {msg('submitAnother')}
              </button>
              <Link to="/admin" className="btn-spectral" style={{ width: 'auto', height: 38, padding: '0 18px', fontSize: 13 }}>
                {msg('gotoAdmin')}
              </Link>
            </div>
          </div>
        )}

        <footer className="console-footer">
          <span>{msg('privacyFooter')}</span>
          {fallbackEmail && (
            <span className="fallback-email">
              {msg('fallbackLine')}
              <a href={`mailto:${fallbackEmail}`}>{fallbackEmail}</a>
            </span>
          )}
        </footer>
      </div>
    </section>
  );
}

function ProductIcon({ productId }: { productId: string }) {
  if (productId === 'qingsys') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M2 17l5-5 4 4 5-7 6 8" />
        <path d="M2 20h20" />
      </svg>
    );
  }
  if (productId === 'agentcue') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <circle cx="6" cy="6" r="2" />
        <circle cx="18" cy="6" r="2" />
        <circle cx="12" cy="18" r="2" />
        <path d="M8 7l4 9M16 7l-4 9" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
      <polyline points="3 7 12 12 21 7" />
      <line x1="12" y1="12" x2="12" y2="22" />
    </svg>
  );
}

function CategorySvg({ category }: { category: FeedbackCategory }) {
  if (category === 'bug') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    );
  }
  if (category === 'feature') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4" />
      </svg>
    );
  }
  if (category === 'question') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
      <circle cx="5" cy="12" r="1" />
    </svg>
  );
}
