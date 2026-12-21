import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { t, type MessageKey } from '../i18n/messages';
import type { Locale } from '../shared/types';

interface Props {
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
}

export function AppChrome({ locale, onLocaleChange }: Props) {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');
  const msg = (key: MessageKey) => t(locale, key);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  }, [locale]);

  return (
    <div className="top-nav-wrap">
      <header className="top-nav">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" style={{ color: 'var(--accent)' }}>
              <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
              <polyline points="3 7 12 12 21 7" />
              <line x1="12" y1="12" x2="12" y2="22" />
            </svg>
          </div>
          <span className="brand-name">QingSys</span>
          <span className="brand-sep">/</span>
          <span className="brand-hub">{isAdmin ? msg('adminNavTitle') : 'FEEDBACK HUB'}</span>
          <span className="live-dot" title="Online" />
        </div>

        <div className="nav-right" style={{ marginLeft: 'auto' }}>
          {isAdmin && (
            <Link to="/" className="ghost-pill">
              <span>{msg('navBackSubmit')}</span>
            </Link>
          )}
          <div className="seg-group" role="group" aria-label="Language toggle">
            <button
              type="button"
              className={`seg-btn${locale === 'zh' ? ' is-active' : ''}`}
              style={{ padding: '4px 9px', fontSize: '11.5px' }}
              onClick={() => onLocaleChange('zh')}
            >
              中
            </button>
            <button
              type="button"
              className={`seg-btn${locale === 'en' ? ' is-active' : ''}`}
              style={{ padding: '4px 9px', fontSize: '11.5px' }}
              onClick={() => onLocaleChange('en')}
            >
              EN
            </button>
          </div>
        </div>
      </header>
    </div>
  );
}