import { useEffect, useMemo, useRef, useState } from 'react';
import { categoryLabel, statusLabel, t, type MessageKey } from '../i18n/messages';
import { DEFAULT_CATEGORIES, getEnabledProducts } from '../shared/products';
import { FEEDBACK_STATUSES, type AdminListResponse, type FeedbackRow, type FeedbackStatus } from '../shared/types';
import { escapeCsvCell, formatLocalDateTime } from '../shared/utils';

type KpiFilter = 'all' | FeedbackStatus;

interface Props {
  locale: import('../shared/types').Locale;
}

function isAbortError(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return err instanceof DOMException
    ? err.name === 'AbortError'
    : err instanceof Error && err.name === 'AbortError';
}

/** Full navigation retriggers Cloudflare Access when API fetch fails (CORS redirect) or returns 401. */
function reloadAdminForAccessLogin(): void {
  window.location.assign('/admin');
}

export function AdminPage({ locale }: Props) {
  const msg = (key: MessageKey, vars?: Record<string, string | number>) => t(locale, key, vars);

  const products = getEnabledProducts();
  const [kpiFilter, setKpiFilter] = useState<KpiFilter>('all');
  const [productId, setProductId] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [qInput, setQInput] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [data, setData] = useState<AdminListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<FeedbackRow | null>(null);
  const [note, setNote] = useState('');
  const [editStatus, setEditStatus] = useState<FeedbackStatus>('new');
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setQDebounced(qInput.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [qInput]);

  useEffect(() => {
    if (kpiFilter === 'all') return;
    setStatus(kpiFilter);
    setPage(1);
  }, [kpiFilter]);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (productId) p.set('product_id', productId);
    if (status) p.set('status', status);
    if (category) p.set('category', category);
    if (qDebounced) p.set('q', qDebounced);
    p.set('page', String(page));
    p.set('pageSize', String(pageSize));
    return p.toString();
  }, [category, page, pageSize, productId, qDebounced, status]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestSeqRef.current;

    async function run() {
      setLoading(true);
      try {
        const res = await fetch(`/api/admin/feedback?${queryString}`, { signal: controller.signal });
        if (requestId !== requestSeqRef.current) return;

        if (!res.ok) {
          if (res.status === 401) {
            reloadAdminForAccessLogin();
            return;
          }
          if (res.status === 403) {
            setLoadError(msg('adminLoadErrorAuth'));
          } else if (res.status >= 500) {
            setLoadError(msg('adminLoadErrorServer', { status: res.status }));
          } else {
            setLoadError(msg('adminLoadErrorNetwork', { status: res.status }));
          }
          return;
        }

        const json = (await res.json()) as AdminListResponse & { ok: boolean };
        if (requestId !== requestSeqRef.current) return;
        setLoadError('');
        setData(json);
      } catch (err) {
        if (requestId !== requestSeqRef.current) return;
        if (isAbortError(err, controller.signal)) return;
        reloadAdminForAccessLogin();
        return;
      } finally {
        if (requestId === requestSeqRef.current) setLoading(false);
      }
    }

    void run();
    return () => controller.abort();
  }, [locale, queryString, refreshKey]);

  useEffect(() => {
    if (!data?.items?.length) {
      setSelected(null);
      return;
    }
    setSelected((prev) => (prev && data.items.some((i) => i.id === prev.id) ? prev : data.items[0] ?? null));
  }, [data]);

  useEffect(() => {
    if (selected) {
      setNote(selected.internal_note ?? '');
      setEditStatus(selected.status);
    }
  }, [selected]);

  function refreshList() {
    setRefreshKey((k) => k + 1);
  }

  async function saveDetail() {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/feedback/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: editStatus, internal_note: note }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { item?: FeedbackRow };
      if (json.item) setSelected(json.item);
      refreshList();
    } finally {
      setSaving(false);
    }
  }

  function exportJson() {
    const items = data?.items ?? [];
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `feedback-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    const items = data?.items ?? [];
    const headers = [
      'id',
      'ticket_code',
      'product_id',
      'category',
      'status',
      'title',
      'content',
      'contact',
      'product_version',
      'platform',
      'created_at',
    ];
    const lines = [headers.join(',')];
    for (const row of items) {
      const vals = [
        String(row.id),
        row.ticket_code,
        row.product_id,
        row.category,
        row.status,
        row.title,
        row.content,
        row.contact ?? '',
        row.product_version ?? '',
        row.platform ?? '',
        row.created_at,
      ].map(escapeCsvCell);
      lines.push(vals.join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `feedback-export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const statusCounts = data?.statusCounts;
  const items = data?.items ?? [];
  const totalAll =
    statusCounts != null
      ? FEEDBACK_STATUSES.reduce((sum, s) => sum + (statusCounts[s] ?? 0), 0)
      : (data?.total ?? 0);
  const showEmptyList = data !== null && !loading && items.length === 0;

  return (
    <section className="admin-shell">
      <div className="kpi-grid">
        <button
          type="button"
          className={`kpi-card${kpiFilter === 'all' ? ' is-active' : ''}`}
          onClick={() => {
            setKpiFilter('all');
            setStatus('');
          }}
        >
          <div className="kpi-top">
            <span>{msg('kpiAll')}</span>
            <span className="mono">ALL</span>
          </div>
          <div className="kpi-val">{data ? totalAll : '—'}</div>
        </button>
        <button
          type="button"
          className={`kpi-card${kpiFilter === 'new' ? ' is-active' : ''}`}
          onClick={() => setKpiFilter('new')}
        >
          <div className="kpi-top">
            <span>{msg('kpiNew')}</span>
            <span className="live-dot" style={{ background: '#22D3EE', boxShadow: '0 0 8px #22D3EE' }} />
          </div>
          <div className="kpi-val">{statusCounts?.new ?? (data ? 0 : '—')}</div>
        </button>
        <button
          type="button"
          className={`kpi-card${kpiFilter === 'triaged' ? ' is-active' : ''}`}
          onClick={() => setKpiFilter('triaged')}
        >
          <div className="kpi-top">
            <span>{msg('kpiTriaged')}</span>
            <span className="mono" style={{ color: '#F59E0B' }}>
              TRIAGED
            </span>
          </div>
          <div className="kpi-val">{statusCounts?.triaged ?? (data ? 0 : '—')}</div>
        </button>
        <button
          type="button"
          className={`kpi-card${kpiFilter === 'done' ? ' is-active' : ''}`}
          onClick={() => setKpiFilter('done')}
        >
          <div className="kpi-top">
            <span>{msg('kpiDone')}</span>
            <span className="mono" style={{ color: '#10B981' }}>
              DONE
            </span>
          </div>
          <div className="kpi-val">{statusCounts?.done ?? (data ? 0 : '—')}</div>
        </button>
      </div>

      <div className="filter-bar">
        <div className="filter-controls">
          <select
            className="field-select"
            aria-label={msg('adminFilterProduct')}
            value={productId}
            onChange={(e) => {
              setPage(1);
              setProductId(e.target.value);
            }}
          >
            <option value="">{msg('filterAllProducts')}</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name[locale]}
              </option>
            ))}
          </select>
          <select
            className="field-select"
            aria-label={msg('adminFilterStatus')}
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
              setKpiFilter('all');
            }}
          >
            <option value="">{msg('filterAllStatuses')}</option>
            {FEEDBACK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(locale, s)}
              </option>
            ))}
          </select>
          <select
            className="field-select"
            aria-label={msg('adminFilterCategory')}
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
          >
            <option value="">{msg('filterAllCategories')}</option>
            {DEFAULT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(locale, c)}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="field-input"
            placeholder={msg('adminSearch')}
            value={qInput}
            onChange={(e) => {
              setPage(1);
              setQInput(e.target.value);
            }}
          />
        </div>
        <div className="filter-actions">
          <button type="button" className="btn-glass" onClick={refreshList} disabled={loading}>
            {msg('adminRefresh')}
          </button>
          <button type="button" className="btn-glass" onClick={exportCsv} disabled={!items.length}>
            {msg('adminExportCsv')}
          </button>
          <button type="button" className="btn-glass" onClick={exportJson} disabled={!items.length}>
            {msg('adminExportJson')}
          </button>
        </div>
      </div>

      {loadError && <p className="error-text">{loadError}</p>}

      <div className="workbench">
        <div className="glass-panel list-panel">
          <div className="list-head">
            <span>
              {items.length} {msg('listRecordsLabel').toUpperCase()}
            </span>
            <span>{msg('plainTextSafe')}</span>
          </div>
          <div className="ticket-scroll">
            {showEmptyList ? (
              <div className="empty-box">{msg('emptyList')}</div>
            ) : items.length === 0 && loading && data === null ? (
              <div className="empty-box">{msg('adminRefresh')}…</div>
            ) : (
              items.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className={`ticket-row${selected?.id === row.id ? ' is-selected' : ''}`}
                  onClick={() => setSelected(row)}
                >
                  <div className="row-top">
                    <span className="row-id-wrap">
                      <span className={`prod-dot ${row.product_id}`} />
                      <span className="row-code">{row.ticket_code}</span>
                    </span>
                    <span className="row-time" title={row.created_at}>
                      {formatLocalDateTime(row.created_at, locale)}
                    </span>
                  </div>
                  <div className="row-title">{row.title}</div>
                  <div className="row-bottom">
                    <span className={`pill-mini st-${row.status}`}>{row.status}</span>
                    <span className="pill-mini">{categoryLabel(locale, row.category)}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {data && data.total > pageSize && (
            <div className="insp-actions" style={{ borderTop: '1px solid rgba(165,200,255,0.1)', padding: '10px 12px' }}>
              <button
                type="button"
                className="btn-glass"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {msg('prevPage')}
              </button>
              <span className="mono" style={{ fontSize: 11 }}>
                {msg('pageInfo', { page, total: data.total })}
              </span>
              <button
                type="button"
                className="btn-glass"
                disabled={page * pageSize >= data.total || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                {msg('nextPage')}
              </button>
            </div>
          )}
        </div>

        <div className="glass-panel inspector-panel">
          {!selected ? (
            <div className="empty-box">{showEmptyList ? msg('emptyList') : '—'}</div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className={`prod-dot ${selected.product_id}`} />
                <span className="pill-mini mono" style={{ color: '#F8FAFC' }}>
                  {selected.ticket_code}
                </span>
                <span className={`pill-mini st-${selected.status}`}>{selected.status}</span>
              </div>
              <h3 className="insp-title">{selected.title}</h3>
              <div className="meta-grid">
                <MetaCell label="PRODUCT" value={selected.product_id} />
                <MetaCell label="VERSION" value={selected.product_version || '—'} />
                <MetaCell label="PLATFORM" value={selected.platform || '—'} />
                <MetaCell label="EMAIL" value={selected.contact || msg('notProvided')} />
                <MetaCell label="CREATED" value={formatLocalDateTime(selected.created_at, locale)} title={selected.created_at} />
                <MetaCell label="USER_AGENT" value={selected.user_agent || '—'} title={selected.user_agent || undefined} />
              </div>
              <pre className="plain-body">{selected.content}</pre>
              <div className="insp-controls">
                <div className="field">
                  <label className="field-label">{msg('lblStatus')}</label>
                  <select className="field-select" value={editStatus} onChange={(e) => setEditStatus(e.target.value as FeedbackStatus)}>
                    {FEEDBACK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">{msg('lblNote')}</label>
                  <textarea
                    className="field-textarea"
                    style={{ minHeight: 76 }}
                    placeholder={msg('phNote')}
                    value={note}
                    maxLength={1000}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>
              <div className="insp-actions">
                <button
                  type="button"
                  className="btn-spectral"
                  style={{ width: 'auto', height: 38, padding: '0 18px', fontSize: 13 }}
                  onClick={() => void saveDetail()}
                  disabled={saving}
                >
                  {saving ? msg('adminSaving') : msg('btnSaveChanges')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function MetaCell({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="meta-cell">
      <div className="meta-k">{label}</div>
      <div className="meta-v" title={title}>
        {value}
      </div>
    </div>
  );
}