import React, { useCallback, useEffect, useRef, useState } from 'react';
import RoleBasedNav from '../../components/RoleBasedNav';
import PageHeader from '../../components/PageHeader';
import { DataTablePagination, DataTableToolbar, type TableQuery } from '../../components/DataTable';
import { initials } from '../../components/admin/MemberPicker';
import {
  getActivity,
  getActivitySummary,
  type ActivityEntry,
  type ActivitySeverity,
  type ActivitySummary,
  type ActivityType
} from '../../app/modules/activity/_requests';
import '../../styles/professional-ui.css';
import '../../styles/payment.css';
import './admin.css';
import '../../components/admin/admin-payments.css';
import '../../styles/activity.css';

const REFRESH_MS = 15_000;

/** Friendly names for the pages people open */
const PAGE_NAMES: [RegExp, string][] = [
  [/^\/$/, 'Home (public site)'],
  [/^\/about$/, 'About'],
  [/^\/eligibility$/, 'Eligibility'],
  [/^\/selection-process$/, 'Selection process'],
  [/^\/contact$/, 'Contact'],
  [/^\/(privacy-policy|terms|refund-policy)$/, 'Policies'],
  [/^\/login$/, 'Sign-in page'],
  [/^\/register$/, 'Registration'],
  [/^\/(forgot-password|reset-password)$/, 'Password reset'],
  [/^\/verify-email$/, 'Email verification'],
  [/^\/dashboard$/, 'Dashboard'],
  [/^\/contribute\/success$/, 'Contribution done'],
  [/^\/contribute$/, 'Contribute'],
  [/^\/my-contributions$/, 'My contributions'],
  [/^\/fund$/, 'Fund transparency'],
  [/^\/events$/, 'Events'],
  [/^\/events\/(\d+)$/, 'Event #$1'],
  [/^\/selected-students$/, 'Selected students'],
  [/^\/account\/profile$/, 'Edit profile'],
  [/^\/account\/change-password$/, 'Change password'],
  [/^\/account\/mask-my-info$/, 'Privacy settings'],
  [/^\/admin\/activity$/, 'Admin: Activity log'],
  [/^\/admin\/add-payment$/, 'Admin: Record a payment'],
  [/^\/admin\/users$/, 'Admin: Users'],
  [/^\/admin\/students$/, 'Admin: Students'],
  [/^\/admin\/schools$/, 'Admin: Schools'],
  [/^\/admin\/selection$/, 'Admin: Selection'],
  [/^\/admin\/reviews$/, 'Admin: Annual reviews'],
  [/^\/admin\/scholarship-payments$/, 'Admin: Scholarship payments'],
  [/^\/service-center\/register-student$/, 'Register a student'],
  [/^\/service-center\/my-applications$/, 'My applications'],
  [/^\/verifier\/pending$/, 'Verifications']
];

export function pageName(path?: string | null): string {
  if (!path) return '—';
  if (path.startsWith('/api/')) return path;
  for (const [re, name] of PAGE_NAMES) {
    const m = path.match(re);
    if (m) return name.replace('$1', m[1] ?? '');
  }
  return path;
}

/** "iPhone · Safari" from a browser's user agent */
export function deviceName(ua?: string | null): string {
  if (!ua) return 'Unknown device';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR\//.test(ua) ? 'Opera'
    : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari'
    : /curl|python|bot|spider|crawl/i.test(ua) ? 'Script / bot' : 'Browser';
  return `${os} · ${browser}`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

const exactTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const TYPE_LABEL: Record<ActivityType, string> = {
  LOGIN: 'Signed in',
  LOGIN_FAILED: 'Sign-in failed',
  LOGOUT: 'Signed out',
  PAGE_VIEW: 'Viewed',
  VISIT: 'Visited',
  ACTION: 'Action',
  ACCESS_DENIED: 'Blocked',
  ERROR: 'Error',
  SECURITY: 'Security'
};

const SEVERITY_LABEL: Record<ActivitySeverity, string> = { INFO: 'Normal', NOTICE: 'Important', WARNING: 'Check', CRITICAL: 'Alert' };

const TYPES = [
  { value: '', label: 'Everything' },
  { value: 'VIEWS', label: 'Page views' },
  { value: 'SIGN_IN', label: 'Sign-ins & sign-outs' },
  { value: 'LOGIN_FAILED', label: 'Failed sign-ins' },
  { value: 'ACTION', label: 'Actions (changes)' },
  { value: 'ACCESS_DENIED', label: 'Blocked access' },
  { value: 'SECURITY', label: 'Security (admin rights)' },
  { value: 'ERROR', label: 'Server errors' }
];

const SEVERITIES = [
  { value: '', label: 'Any' },
  { value: 'ATTENTION', label: 'Needs attention' },
  { value: 'CRITICAL', label: 'Alert (red)' },
  { value: 'WARNING', label: 'Check (amber)' },
  { value: 'NOTICE', label: 'Important (blue)' },
  { value: 'INFO', label: 'Normal' }
];

type Query = TableQuery & { type: string; severity: string; user: string };
const DEFAULT_QUERY: Query = { page: 0, size: 25, search: '', from: '', to: '', sortBy: 'date', sortDir: 'desc', type: '', severity: '', user: '' };

/** Admin only: who is online, what people open and change, and anything odd, coloured by importance */
const AdminActivity: React.FC = () => {
  const [query, setQuery] = useState<Query>(DEFAULT_QUERY);
  const [rows, setRows] = useState<ActivityEntry[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<ActivitySummary | null>(null);
  const [live, setLive] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(Date.now());
  const requestId = useRef(0);

  const update = (patch: Partial<Query>) => setQuery((q) => ({ ...q, ...patch }));

  const load = useCallback((quiet = false) => {
    const q = query;
    if (q.from && q.to && q.from > q.to) return;
    const id = ++requestId.current;
    if (!quiet) setLoading(true);
    Promise.all([
      getActivity(q.page, q.size, { search: q.search, type: q.type, severity: q.severity, user: q.user, from: q.from, to: q.to }),
      getActivitySummary()
    ])
      .then(([page, sum]) => {
        if (id !== requestId.current) return;
        setRows(page.content);
        setTotalElements(page.totalElements);
        setTotalPages(page.totalPages);
        setSummary(sum);
        setUpdatedAt(new Date());
        setNow(Date.now());
        setError('');
      })
      .catch((e) => id === requestId.current && setError(e?.response?.data?.message || 'Could not load the activity log.'))
      .finally(() => id === requestId.current && setLoading(false));
  }, [query]);

  useEffect(() => load(), [load]);

  // Live: refresh every 15 seconds while the page is visible
  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(true), REFRESH_MS);
    return () => window.clearInterval(t);
  }, [live, load]);

  const today = summary?.today;
  const attention = (today?.warnings ?? 0) + (today?.critical ?? 0);
  const filtered = !!(query.search || query.from || query.to || query.type || query.severity || query.user);

  return (
    <div className="admin-container">
      <RoleBasedNav />
      <main className="admin-main">
        <PageHeader
          title="Activity log"
          subtitle="Who is online, which pages people open, what they change, and anything unusual. Only admins can see this page; entries are kept for 90 days."
        />

        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        <div className="act-stats">
          <div className="act-stat online">
            <span className="act-stat-label"><span className="act-live-dot" aria-hidden /> Online now</span>
            <strong>{summary ? summary.membersOnline : '—'}</strong>
            <small>{summary ? `members · ${summary.visitorsOnline} visitor${summary.visitorsOnline === 1 ? '' : 's'}` : ''}</small>
          </div>
          <div className="act-stat">
            <span className="act-stat-label">Visitors today</span>
            <strong>{today?.visitors ?? '—'}</strong>
            <small>{today ? `${today.members} member${today.members === 1 ? '' : 's'} active` : ''}</small>
          </div>
          <div className="act-stat">
            <span className="act-stat-label">Sign-ins today</span>
            <strong>{today?.signIns ?? '—'}</strong>
            <small>{today ? `${today.actions} change${today.actions === 1 ? '' : 's'} made` : ''}</small>
          </div>
          <button type="button" className={`act-stat clickable ${(today?.failedSignIns ?? 0) > 0 ? 'warn' : ''}`}
            onClick={() => update({ type: 'LOGIN_FAILED', severity: '', page: 0 })}>
            <span className="act-stat-label">Failed sign-ins</span>
            <strong>{today?.failedSignIns ?? '—'}</strong>
            <small>today · show →</small>
          </button>
          <button type="button" className={`act-stat clickable ${(today?.critical ?? 0) > 0 ? 'alert' : attention > 0 ? 'warn' : 'ok'}`}
            onClick={() => update({ severity: 'ATTENTION', type: '', page: 0 })}>
            <span className="act-stat-label">Needs attention</span>
            <strong>{today ? attention : '—'}</strong>
            <small>{today ? `${today.critical} alert${today.critical === 1 ? '' : 's'} · ${today.warnings} to check` : ''}</small>
          </button>
        </div>

        <section className="admin-card act-online" aria-labelledby="act-online-title">
          <div className="act-head">
            <h2 id="act-online-title">Online now</h2>
            <span className="act-sub">Seen in the last 5 minutes</span>
          </div>
          {summary && summary.online.length === 0 && <p className="act-empty">Nobody else is on the site right now.</p>}
          <ul className="act-online-list">
            {summary?.online.map((p, i) => (
              <li key={(p.login ?? p.ip ?? '') + i}>
                <span className={`act-avatar ${p.signedIn ? '' : 'visitor'}`} aria-hidden>{p.signedIn ? initials(p.name || p.login || '?') : '👤'}</span>
                <div className="act-online-text">
                  <strong>
                    {p.signedIn && p.login ? (
                      <button type="button" className="act-link" title="Show only this person's activity" onClick={() => update({ user: p.login!, page: 0 })}>{p.name}</button>
                    ) : p.name}
                  </strong>
                  <small>{p.path ? <>On <b>{pageName(p.path)}</b></> : <>Using the site</>} · {deviceName(p.userAgent)}{p.ip ? ` · ${p.ip}` : ''}</small>
                </div>
                <span className="act-online-time">
                  {timeAgo(p.lastSeen, now)}
                  <small>here {timeAgo(p.since, now).replace(' ago', '')}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="admin-card" aria-labelledby="act-log-title">
          <div className="act-head">
            <h2 id="act-log-title">Log</h2>
            <label className="act-live">
              <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
              <span>Live{updatedAt ? ` · updated ${updatedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}</span>
            </label>
          </div>
          <DataTableToolbar
            query={query}
            onChange={update}
            searchPlaceholder="Name, email, page, IP or text"
            hasExtraFilters={!!(query.type || query.severity || query.user)}
            onClear={() => setQuery((q) => ({ ...DEFAULT_QUERY, size: q.size }))}
          >
            <div className="dt-field">
              <label className="dt-label" htmlFor="act-type">Show</label>
              <select id="act-type" className="dt-input custom-select" value={query.type} onChange={(e) => update({ type: e.target.value, page: 0 })}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="dt-field">
              <label className="dt-label" htmlFor="act-sev">Importance</label>
              <select id="act-sev" className="dt-input custom-select" value={query.severity} onChange={(e) => update({ severity: e.target.value, page: 0 })}>
                {SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </DataTableToolbar>
          {query.user && (
            <p className="act-user-filter">
              Showing only <b>{query.user}</b> <button type="button" className="act-link" onClick={() => update({ user: '', page: 0 })}>show everyone</button>
            </p>
          )}
          <div className="act-legend" aria-label="Colours">
            <span className="sev-badge sev-info">Normal</span>
            <span className="sev-badge sev-notice">Important · money or admin change</span>
            <span className="sev-badge sev-warning">Check · failed sign-in, blocked, error</span>
            <span className="sev-badge sev-critical">Alert · repeated failures, possible attack</span>
          </div>

          <div className={`table-scroll-wrap dt-table-wrap ${loading ? 'loading' : ''}`}>
            <table data-card-keys="What,Level" className="payment-history-table act-table">
              <thead>
                <tr>
                  <th>Who</th>
                  <th>What</th>
                  <th>Page</th>
                  <th>When</th>
                  <th>Device</th>
                  <th>Level</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={6} className="dt-empty">{loading ? 'Loading…' : filtered ? 'Nothing matches these filters.' : 'No activity yet.'}</td></tr>
                ) : rows.map((r) => {
                  const who = r.userName || r.userLogin;
                  return (
                    <tr key={r.id} className={`act-row sev-${r.severity.toLowerCase()}`}>
                      <td>
                        <div className="contributor-cell">
                          <span className={`act-avatar small ${who ? '' : 'visitor'}`} aria-hidden>{who ? initials(who) : '👤'}</span>
                          <div className="contributor-text">
                            {r.userLogin && r.type !== 'LOGIN_FAILED' ? (
                              <button type="button" className="act-link contributor-name" title="Show only this person's activity"
                                onClick={() => update({ user: r.userLogin!, page: 0 })}>{who}</button>
                            ) : (
                              <span className="contributor-name">{r.type === 'LOGIN_FAILED' && r.userLogin ? `Tried: ${r.userLogin}` : who || 'Visitor'}</span>
                            )}
                            {r.userName && r.userLogin && <small className="contributor-email">{r.userLogin}</small>}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`act-type t-${r.type.toLowerCase()}`}>{TYPE_LABEL[r.type]}</span>
                        <span className="act-detail">
                          {r.type === 'PAGE_VIEW' || r.type === 'VISIT' ? pageName(r.path) : r.detail}
                        </span>
                      </td>
                      <td className="act-page">
                        {r.type === 'PAGE_VIEW' || r.type === 'VISIT' ? <code>{r.path}</code> : <code>{r.method ? `${r.method} ` : ''}{r.path}</code>}
                        {r.status != null && r.status >= 400 && <small className="act-status">status {r.status}</small>}
                      </td>
                      <td className="act-when" title={exactTime(r.at)}>
                        {timeAgo(r.at, now)}
                        <small>{exactTime(r.at)}</small>
                      </td>
                      <td className="act-device">
                        {deviceName(r.userAgent)}
                        {r.ip && <small>{r.ip}</small>}
                      </td>
                      <td><span className={`sev-badge sev-${r.severity.toLowerCase()}`}>{SEVERITY_LABEL[r.severity]}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <DataTablePagination query={query} totalElements={totalElements} totalPages={totalPages} loading={loading} onChange={update} />
        </section>
      </main>
    </div>
  );
};

export default AdminActivity;
