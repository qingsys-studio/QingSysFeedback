import { memo, useEffect, useRef, useState } from 'react';
import { t, type MessageKey } from '../i18n/messages';
import type { Locale } from '../shared/types';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const SCRIPT_ID = 'cf-turnstile-script';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TURNSTILE_ACTION = 'feedback_submit';
const TURNSTILE_THEME = 'dark' as const;

function isLoopbackHost(): boolean {
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

interface Props {
  locale: Locale;
  siteKey: string;
  onToken: (token: string) => void;
  onClear: () => void;
}

export const TurnstileWidget = memo(function TurnstileWidget({ locale, siteKey, onToken, onClear }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onClearRef = useRef(onClear);
  const [loadError, setLoadError] = useState(false);
  const [nonce, setNonce] = useState(0);

  const msg = (key: MessageKey) => t(locale, key);

  useEffect(() => {
    onTokenRef.current = onToken;
    onClearRef.current = onClear;
  });

  useEffect(() => {
    if (!siteKey) return;

    let cancelled = false;

    function mountWidget() {
      if (cancelled || !window.turnstile || !containerRef.current) return;
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* ignore */
        }
        widgetIdRef.current = null;
      }
      containerRef.current.innerHTML = '';
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action: TURNSTILE_ACTION,
        theme: TURNSTILE_THEME,
        callback: (token) => {
          setLoadError(false);
          onTokenRef.current(token);
        },
        'error-callback': () => {
          setLoadError(true);
          onClearRef.current();
        },
        'expired-callback': () => {
          onClearRef.current();
        },
      });
    }

    function ensureScript(): Promise<void> {
      return new Promise((resolve, reject) => {
        if (window.turnstile) {
          resolve();
          return;
        }
        const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
        if (existing) {
          if (window.turnstile) resolve();
          else {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(), { once: true });
          }
          return;
        }
        const script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject();
        document.head.appendChild(script);
      });
    }

    void ensureScript()
      .then(() => {
        if (!cancelled) mountWidget();
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* ignore */
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, nonce]);

  if (!siteKey) {
    if (isLoopbackHost()) return null;
    return (
      <div className="turnstile-strip" role="alert">
        <span className="error-text">{msg('turnstileLoadFail')}</span>
      </div>
    );
  }

  return (
    <div className="turnstile-strip">
      <div ref={containerRef} className="turnstile-mount" />
      {loadError && (
        <div className="ts-meta">
          <span className="error-text">{msg('turnstileLoadFail')}</span>
          <button
            type="button"
            className="mini-btn"
            onClick={() => {
              onClearRef.current();
              setLoadError(false);
              setNonce((n) => n + 1);
            }}
          >
            {msg('turnstileRetry')}
          </button>
        </div>
      )}
    </div>
  );
});