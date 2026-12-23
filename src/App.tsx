import { useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppChrome } from './components/AppChrome';
import { SpatialEngineProvider } from './components/SpatialEngineContext';
import { detectLocale } from './i18n/messages';
import { AdminPage } from './pages/AdminPage';
import { SubmitPage } from './pages/SubmitPage';
import type { Locale } from './shared/types';

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    const lang = new URLSearchParams(window.location.search).get('lang');
    return detectLocale(lang, navigator.language || 'zh');
  });

  return (
    <SpatialEngineProvider>
      <AppChrome locale={locale} onLocaleChange={setLocale} />
      <main className="stage-shell">
        <Routes>
          <Route path="/" element={<SubmitPage locale={locale} onLocaleChange={setLocale} />} />
          <Route path="/admin" element={<AdminPage locale={locale} />} />
        </Routes>
      </main>
    </SpatialEngineProvider>
  );
}