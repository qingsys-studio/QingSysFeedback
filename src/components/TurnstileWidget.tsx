import { useCallback, useEffect, useRef, useState } from 'react';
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

export function TurnstileWidget({ locale, siteKey, onToken, onClear }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [nonce, setNonce] = useState(0);

  const msg = (key: MessageKey) => t(locale, key);

  const mountWidget = useCallback(() => {
    if (!window.turnstile || !containerRef.current || !siteKey) {
      return;
    }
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
      action: 'feedback_submit',
      theme: 'dark',
      callback: (token) => {
        setLoadError(false);
        onToken(token);
      },
      'error-callback': () => {
        setLoadError(true);
        onClear();
      },
      'expired-callback': () => {
        onClear();
      },
    });
  }, [onClear, onToken, siteKey]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    const onReady = () => {
      if (!cancelled) mountWidget();
    };
    if (existing) {
      if (window.turnstile) onReady();
      else existing.addEventListener('load', onReady);
      return () => {
        cancelled = true;
        existing.removeEventListener('load', onReady);
      };
    }
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = onReady;
    script.onerror = () => {
      if (!cancelled) setLoadError(true);
    };
    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, [mountWidget, nonce, siteKey]);

  useEffect(() => {
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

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
              onClear();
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
}