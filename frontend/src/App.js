import React, { useEffect, useRef, useState } from "react";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:3001";
const AUTH_STORAGE_KEY = "stock-manager-auth-token";

const styles = `
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  :root{
    --bg:#0b1117;--surface:#121a23;--surface-2:#18222d;--border:#263445;
    --accent:#36d399;--accent2:#60a5fa;--warn:#f59e0b;--danger:#f87171;
    --text:#edf3f8;--muted:#89a0b6;--mono:'IBM Plex Mono',monospace;--sans:'IBM Plex Sans',sans-serif;
  }
  body{
    background:radial-gradient(circle at top right, rgba(96,165,250,.15), transparent 26%),radial-gradient(circle at top left, rgba(54,211,153,.1), transparent 22%),var(--bg);
    color:var(--text);font-family:var(--sans);min-height:100vh;
  }
  .shell{min-height:100vh;display:flex;flex-direction:column}
  .header{border-bottom:1px solid var(--border);padding:22px 32px;display:flex;align-items:center;gap:14px;background:rgba(18,26,35,.94);position:sticky;top:0;z-index:10}
  .header-icon{width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,var(--accent),var(--accent2));display:flex;align-items:center;justify-content:center;color:#081018;flex-shrink:0}
  .header-title{font-family:var(--mono);font-size:1.15rem;font-weight:600}
  .header-sub{font-size:.8rem;color:var(--muted);margin-top:2px}
  .header-badge{margin-left:auto;font-family:var(--mono);font-size:.72rem;color:var(--accent);background:rgba(54,211,153,.1);border:1px solid rgba(54,211,153,.25);padding:5px 11px;border-radius:999px}
  .main{flex:1;padding:30px 32px 36px;max-width:1400px;margin:0 auto;width:100%}
  .hero-panel{display:grid;grid-template-columns:1.35fr .95fr;gap:18px;margin-bottom:22px}
  .hero-card,.mini-overview,.panel,.table-panel,.stat-card,.howto-card,.upload-zone{background:rgba(18,26,35,.92);border:1px solid var(--border);border-radius:18px}
  .hero-card,.mini-overview{padding:22px}
  .hero-kicker,.section-label,.field-label,.stat-label,.panel-title,.howto-step{font-family:var(--mono);font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
  .hero-title{font-size:clamp(1.8rem,4vw,2.7rem);line-height:1.05;max-width:10ch;margin-top:10px}
  .hero-body{margin-top:10px;color:var(--muted);line-height:1.65;max-width:62ch;font-size:.95rem}
  .hero-strip{margin-top:18px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .hero-chip,.overview-item,.empty-state{background:rgba(11,17,23,.46);border:1px solid rgba(137,160,182,.15);border-radius:14px}
  .hero-chip{padding:12px 14px}
  .hero-chip-value,.overview-item strong,.stat-value{font-family:var(--mono)}
  .hero-chip-value{font-size:1.2rem}
  .hero-chip-label,.overview-item span,.panel-sub,.howto-desc,.stat-hint,.status-body{color:var(--muted)}
  .hero-chip-label,.panel-sub,.howto-desc,.stat-hint{font-size:.78rem}
  .mini-overview{display:flex;flex-direction:column;gap:14px}
  .overview-item{display:flex;align-items:center;justify-content:space-between;padding:13px 14px}
  .section-label{margin-bottom:14px;display:flex;align-items:center;gap:10px}
  .section-label::after{content:"";flex:1;height:1px;background:var(--border)}
  .upload-grid,.stats-row,.howto-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .upload-grid{margin-bottom:22px}
  .upload-zone{padding:28px 20px;text-align:center;cursor:pointer;transition:border-color .2s,background .2s,transform .2s;position:relative;overflow:hidden;border-style:dashed}
  .upload-zone:hover{border-color:var(--accent);background:rgba(54,211,153,.04);transform:translateY(-1px)}
  .upload-zone.filled{border-style:solid;border-color:rgba(54,211,153,.65);background:rgba(54,211,153,.06)}
  .upload-zone.drag-over{border-color:var(--accent2);background:rgba(96,165,250,.08)}
  .upload-zone input[type="file"]{position:absolute;inset:0;opacity:0;cursor:pointer}
  .zone-icon{width:42px;height:42px;margin:0 auto 12px;border-radius:12px;background:rgba(38,52,69,.7);display:flex;align-items:center;justify-content:center}
  .zone-label{font-family:var(--mono);font-size:.8rem;font-weight:600}
  .zone-hint{margin-top:5px;font-size:.74rem;color:var(--muted)}
  .zone-filename{margin-top:12px;font-family:var(--mono);font-size:.72rem;color:var(--accent);background:rgba(54,211,153,.08);border-radius:999px;padding:6px 10px;display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .dashboard-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:18px}
  .stat-card{padding:18px 16px;min-height:120px}
  .stat-value{margin-top:14px;font-size:2rem;line-height:1}
  .stat-tone-danger{border-color:rgba(248,113,113,.24)} .stat-tone-warn{border-color:rgba(245,158,11,.24)} .stat-tone-accent{border-color:rgba(54,211,153,.24)} .stat-tone-info{border-color:rgba(96,165,250,.24)}
  .panel-grid{display:grid;grid-template-columns:1.15fr 1.15fr 1fr;gap:16px;margin-bottom:18px}
  .panel,.table-panel{padding:18px}
  .panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
  .pill{padding:5px 9px;border-radius:999px;font-family:var(--mono);font-size:.68rem;border:1px solid rgba(137,160,182,.2);color:var(--muted)}
  .action-row,.search-row{display:flex;align-items:flex-end;gap:16px;margin-bottom:22px}
  .field{display:flex;flex-direction:column;gap:8px;flex:1}
  .field input[type="date"],.search-input{background:rgba(18,26,35,.92);border:1px solid var(--border);border-radius:12px;padding:12px 14px;color:var(--text);font-family:var(--mono);font-size:.88rem;outline:none;width:100%}
  .field input[type="date"]{color-scheme:dark}
  .field input[type="date"]:focus,.search-input:focus{border-color:var(--accent)}
  .btn-process{background:linear-gradient(135deg,var(--accent),#7ef3c4);color:#081018;border:none;border-radius:12px;padding:13px 24px;font-family:var(--mono);font-size:.88rem;font-weight:700;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:8px}
  .btn-process:hover:not(:disabled){opacity:.92;transform:translateY(-1px)} .btn-process:disabled{opacity:.45;cursor:not-allowed} .btn-process.loading{animation:pulse 1.4s infinite}
  .status-box{border-radius:16px;padding:16px 18px;border:1px solid;margin-bottom:18px;animation:fadeIn .25s ease}
  .status-box.error{background:rgba(248,113,113,.08);border-color:rgba(248,113,113,.28);color:#ffb1b1}
  .status-box.success{background:rgba(54,211,153,.07);border-color:rgba(54,211,153,.26);color:#9ff0ce}
  .status-box.warning{background:rgba(245,158,11,.08);border-color:rgba(245,158,11,.26);color:#f8d08b}
  .status-title{font-family:var(--mono);font-size:.8rem;font-weight:600;letter-spacing:.05em;margin-bottom:6px;display:flex;align-items:center;gap:8px}
  .warning-list{list-style:none;margin-top:8px}
  .warning-list li{font-family:var(--mono);font-size:.75rem;padding:4px 0}
  .warning-list li::before{content:"• "}
  .table-wrap{overflow:auto;border:1px solid rgba(137,160,182,.14);border-radius:14px;background:rgba(11,17,23,.42)}
  .change-table{width:100%;border-collapse:collapse;font-family:var(--mono);font-size:.75rem}
  .change-table th,.change-table td{text-align:left;padding:10px 12px;border-bottom:1px solid rgba(137,160,182,.12);white-space:nowrap}
  .change-table th{color:var(--muted);font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;background:rgba(18,26,35,.94);position:sticky;top:0}
  .row-danger td{background:rgba(248,113,113,.08)}
  .table-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;flex-wrap:wrap}
  .table-meta{font-family:var(--mono);font-size:.72rem;color:var(--muted)}
  .pager{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .pager-btn{background:rgba(18,26,35,.92);border:1px solid var(--border);border-radius:10px;padding:8px 12px;color:var(--text);font-family:var(--mono);font-size:.72rem;cursor:pointer}
  .pager-btn:disabled{opacity:.45;cursor:not-allowed}
  .pager-status{font-family:var(--mono);font-size:.72rem;color:var(--muted)}
  .qty-danger{color:var(--danger)} .qty-warn{color:var(--warn)} .qty-ok{color:var(--accent)}
  .search-input-wrap{position:relative;flex:1}
  .search-icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted);pointer-events:none}
  .search-input{padding-left:36px}
  .howto-card{padding:16px}
  .howto-title{font-size:.86rem;font-weight:600;margin-bottom:6px}
  .howto-desc{line-height:1.55}
  .empty-state{padding:16px;text-align:center;font-size:.82rem;color:var(--muted)}
  .history-grid{display:grid;grid-template-columns:.95fr 1.25fr;gap:16px;margin-bottom:18px}
  .footer{border-top:1px solid var(--border);padding:16px 32px;text-align:center;font-family:var(--mono);font-size:.72rem;color:var(--muted)}
  .auth-shell{min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at top right, rgba(96,165,250,.18), transparent 28%),radial-gradient(circle at bottom left, rgba(54,211,153,.14), transparent 26%),var(--bg)}
  .auth-card{width:min(100%,440px);padding:28px;background:rgba(18,26,35,.96);border:1px solid var(--border);border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.3)}
  .auth-kicker{font-family:var(--mono);font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
  .auth-title{font-size:2rem;line-height:1.05;margin-top:12px}
  .auth-body{margin-top:10px;color:var(--muted);line-height:1.6}
  .auth-form{display:grid;gap:14px;margin-top:22px}
  .auth-input{background:rgba(11,17,23,.65);border:1px solid var(--border);border-radius:14px;padding:14px 15px;color:var(--text);font-family:var(--mono);font-size:.9rem;outline:none;width:100%}
  .auth-input:focus{border-color:var(--accent)}
  .auth-submit{width:100%;justify-content:center}
  .auth-note{margin-top:14px;font-size:.74rem;color:var(--muted);line-height:1.5}
  .header-actions{margin-left:auto;display:flex;align-items:center;gap:10px}
  .logout-btn{background:transparent;border:1px solid rgba(137,160,182,.28);border-radius:999px;color:var(--text);font-family:var(--mono);font-size:.72rem;padding:8px 12px;cursor:pointer}
  .logout-btn:hover{border-color:var(--accent);color:var(--accent)}
  @keyframes pulse{0%,100%{opacity:.95}50%{opacity:.58}} @keyframes spin{to{transform:rotate(360deg)}} @keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
  .spinner{width:14px;height:14px;border:2px solid rgba(8,16,24,.25);border-top-color:#081018;border-radius:50%;animation:spin .7s linear infinite;flex-shrink:0}
  @media (max-width:1200px){.dashboard-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.panel-grid,.history-grid{grid-template-columns:1fr}}
  @media (max-width:900px){.hero-panel{grid-template-columns:1fr}.stats-row,.howto-grid,.upload-grid{grid-template-columns:1fr 1fr}}
  @media (max-width:700px){.main,.header,.footer{padding-left:18px;padding-right:18px}.dashboard-grid,.stats-row,.howto-grid,.upload-grid,.hero-strip{grid-template-columns:1fr}.action-row,.search-row{flex-direction:column;align-items:stretch}}
`;

const formatNumber = (value) => new Intl.NumberFormat().format(Number(value || 0));
const stockToneClass = (value) => value <= 0 ? "qty-danger" : value <= 5 ? "qty-warn" : "qty-ok";

const IconBox = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>;
const IconUpload = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 16 12 12 8 16" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" /></svg>;
const IconCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>;
const IconFile = ({ filled }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={filled ? "var(--accent)" : "var(--muted)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><polyline points="13 2 13 9 20 9" /></svg>;
const IconSearch = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>;

function LoginScreen({ form, onChange, onSubmit, loading, error }) {
  return (
    <>
      <style>{styles}</style>
      <div className="auth-shell">
        <section className="auth-card">
          <div className="auth-kicker">Secure access</div>
          <h1 className="auth-title">Sign in to stock_manager</h1>
          <div className="auth-body">Authentication is required before anyone can upload files, process orders, or view inventory history.</div>
          <form className="auth-form" onSubmit={onSubmit}>
            <div className="field">
              <label className="field-label">Username</label>
              <input className="auth-input" type="text" name="username" value={form.username} onChange={onChange} autoComplete="username" />
            </div>
            <div className="field">
              <label className="field-label">Password</label>
              <input className="auth-input" type="password" name="password" value={form.password} onChange={onChange} autoComplete="current-password" />
            </div>
            {error && <div className="status-box error"><div className="status-title">Sign-in error</div><div className="status-body">{error}</div></div>}
            <button className={`btn-process auth-submit${loading ? " loading" : ""}`} type="submit" disabled={loading || !form.username || !form.password}>
              {loading ? <><div className="spinner" /> Signing in...</> : "Sign in"}
            </button>
          </form>
          <div className="auth-note">Set `AUTH_USERNAME`, `AUTH_PASSWORD`, and `AUTH_TOKEN_SECRET` in the backend environment before deploying.</div>
        </section>
      </div>
    </>
  );
}

function UploadZone({ label, file, onFile, accept = ".xlsx,.xls" }) {
  const [drag, setDrag] = useState(false);
  const inputRef = useRef();
  return (
    <div
      className={`upload-zone${file ? " filled" : ""}${drag ? " drag-over" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const nextFile = e.dataTransfer.files[0]; if (nextFile) onFile(nextFile); }}
      onClick={() => inputRef.current?.click()}
    >
      <input ref={inputRef} type="file" accept={accept} onChange={(e) => { if (e.target.files[0]) onFile(e.target.files[0]); }} onClick={(e) => e.stopPropagation()} />
      <div className="zone-icon"><IconFile filled={!!file} /></div>
      <div className="zone-label">{label}</div>
      <div className="zone-hint">{file ? "Click to replace" : "Click or drag and drop"}</div>
      {file && <div className="zone-filename" title={file.name}>{file.name}</div>}
    </div>
  );
}

function ProductTable({ rows, columns, emptyText, pageSize = 10, rowClassName }) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [rows, pageSize]);

  if (!rows.length) return <div className="empty-state">{emptyText}</div>;

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const visibleRows = rows.slice(startIndex, startIndex + pageSize);

  return (
    <>
      <div className="table-wrap">
        <table className="change-table">
          <thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
          <tbody>
            {visibleRows.map((row, index) => (
              <tr key={`${row.sku || "row"}-${startIndex + index}`} className={rowClassName ? rowClassName(row) : ""}>
                {columns.map((column) => <td key={column.key}>{column.render ? column.render(row[column.key], row) : row[column.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <div className="table-meta">
          Showing {startIndex + 1}-{Math.min(startIndex + pageSize, rows.length)} of {rows.length}
        </div>
        <div className="pager">
          <button className="pager-btn" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={safePage === 1}>
            Prev
          </button>
          <div className="pager-status">Page {safePage} / {totalPages}</div>
          <button className="pager-btn" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={safePage === totalPages}>
            Next
          </button>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const [authToken, setAuthToken] = useState(() => localStorage.getItem(AUTH_STORAGE_KEY) || "");
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [stockFile, setStockFile] = useState(null);
  const [ordersFile, setOrdersFile] = useState(null);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState(null);
  const [historySkuQuery, setHistorySkuQuery] = useState("");
  const [historyDateQuery, setHistoryDateQuery] = useState("");
  const [productQuery, setProductQuery] = useState("");

  const logout = (message = null) => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuthToken("");
    setAuthUser(null);
    setAuthError(message);
    setHistory(null);
    setDashboard(null);
    setResult(null);
  };

  const apiRequest = async (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
    const response = await fetch(`${API_URL}${path}`, { ...options, headers });

    if (response.status === 401) {
      logout("Your session expired. Sign in again.");
      throw new Error("Your session expired. Sign in again.");
    }

    return response;
  };

  useEffect(() => {
    if (!authToken) {
      setAuthReady(true);
      return;
    }

    (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || `Server error ${response.status}`);
        setAuthUser(data.user);
        setAuthError(null);
      } catch (err) {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        setAuthToken("");
        setAuthUser(null);
        setAuthError(err.message);
      } finally {
        setAuthReady(true);
      }
    })();
  }, [authToken]);

  const loadHistory = async () => {
    if (!authToken) return;
    try {
      const params = new URLSearchParams();
      if (historySkuQuery.trim()) params.set("sku", historySkuQuery.trim());
      if (historyDateQuery) params.set("date", historyDateQuery);
      const url = params.toString() ? `${API_URL}/history?${params.toString()}` : `${API_URL}/history`;
      const response = await apiRequest(url.replace(API_URL, ""));
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `Server error ${response.status}`);
      setHistory(data);
      setHistoryError(null);
    } catch (err) {
      setHistoryError(err.message);
    }
  };

  useEffect(() => {
    if (!authToken) return;
    loadHistory();
  }, [authToken, historySkuQuery, historyDateQuery]);

  useEffect(() => {
    if (!authToken || !stockFile) {
      setDashboard(null);
      setDashboardError(null);
      setDashboardLoading(false);
      return;
    }
    const controller = new AbortController();
    const formData = new FormData();
    formData.append("stockFile", stockFile);
    (async () => {
      setDashboardLoading(true);
      setDashboardError(null);
      try {
        const response = await apiRequest("/stock-dashboard", { method: "POST", body: formData, signal: controller.signal });
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.error || `Server error ${response.status}`);
        setDashboard(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setDashboard(null);
          setDashboardError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setDashboardLoading(false);
      }
    })();
    return () => controller.abort();
  }, [stockFile]);

  const canProcess = stockFile && ordersFile && date && !loading;

  const handleLoginChange = (event) => {
    const { name, value } = event.target;
    setLoginForm((current) => ({ ...current, [name]: value }));
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `Server error ${response.status}`);

      localStorage.setItem(AUTH_STORAGE_KEY, data.token);
      setAuthToken(data.token);
      setAuthUser(data.user);
      setLoginForm((current) => ({ ...current, password: "" }));
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleProcess = async () => {
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("stockFile", stockFile);
      formData.append("ordersFile", ordersFile);
      formData.append("date", date);
      const response = await apiRequest("/process", { method: "POST", body: formData });
      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: "Unknown server error." }));
        throw new Error(data.error || `Server error ${response.status}`);
      }
      let warnings = [];
      let stockChanges = [];
      try { warnings = JSON.parse(decodeURIComponent(response.headers.get("X-Warnings") || "[]")); } catch {}
      try { stockChanges = JSON.parse(decodeURIComponent(response.headers.get("X-Stock-Changes") || "[]")); } catch {}
      const changesTruncated = response.headers.get("X-Stock-Changes-Truncated") === "1";
      const ordersProcessed = parseInt(response.headers.get("X-Orders-Processed") || "0", 10);
      const skusUpdated = parseInt(response.headers.get("X-SKUs-Updated") || "0", 10);
      const contentDisposition = response.headers.get("Content-Disposition") || "";
      const utf8NameMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plainNameMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
      const downloadName = utf8NameMatch?.[1] ? decodeURIComponent(utf8NameMatch[1]) : (plainNameMatch?.[1] || "updated_stock.xlsx");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setResult({ ordersProcessed, skusUpdated, warnings, stockChanges, changesTruncated });
      loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const metrics = dashboard?.metrics;
  const filteredProducts = (dashboard?.lists?.products || []).filter((item) => String(item.sku).toLowerCase().includes(productQuery.trim().toLowerCase()));

  if (!authReady) {
    return (
      <>
        <style>{styles}</style>
        <div className="auth-shell"><div className="auth-card"><div className="status-box success"><div className="status-title"><div className="spinner" /> Checking session</div><div className="status-body">Verifying your saved login with the API.</div></div></div></div>
      </>
    );
  }

  if (!authToken || !authUser) {
    return <LoginScreen form={loginForm} onChange={handleLoginChange} onSubmit={handleLogin} loading={authLoading} error={authError} />;
  }

  return (
    <>
      <style>{styles}</style>
      <div className="shell">
        <header className="header">
          <div className="header-icon"><IconBox /></div>
          <div>
            <div className="header-title">stock_manager</div>
            <div className="header-sub">Inventory processing and live stock visibility</div>
          </div>
          <div className="header-actions">
            <div className="header-badge">{authUser.username}</div>
            <button className="logout-btn" type="button" onClick={() => logout()}>Log out</button>
          </div>
        </header>
        <main className="main">
          <div className="hero-panel">
            <section className="hero-card">
              <div className="hero-kicker">Inventory cockpit</div>
              <h1 className="hero-title">See stock risk before you process orders.</h1>
              <div className="hero-body">Upload your stock workbook once and the app builds an instant dashboard with product totals, out-of-stock counts, low-stock alerts, and a searchable product list.</div>
              <div className="hero-strip">
                <div className="hero-chip"><div className="hero-chip-value">{metrics ? formatNumber(metrics.totalProducts) : "--"}</div><div className="hero-chip-label">Tracked products</div></div>
                <div className="hero-chip"><div className="hero-chip-value">{metrics ? formatNumber(metrics.outOfStock) : "--"}</div><div className="hero-chip-label">Out of stock</div></div>
                <div className="hero-chip"><div className="hero-chip-value">{result ? formatNumber(result.skusUpdated) : "--"}</div><div className="hero-chip-label">Updated last run</div></div>
              </div>
            </section>
            <aside className="mini-overview">
              <div className="overview-item"><span>Stock file</span><strong>{stockFile ? "Loaded" : "Waiting"}</strong></div>
              <div className="overview-item"><span>Orders file</span><strong>{ordersFile ? "Loaded" : "Waiting"}</strong></div>
              <div className="overview-item"><span>Dashboard state</span><strong>{dashboardLoading ? "Scanning" : dashboard ? "Ready" : "Idle"}</strong></div>
              <div className="overview-item"><span>Selected date</span><strong>{date || "--"}</strong></div>
            </aside>
          </div>

          <div className="section-label">01 / Upload files</div>
          <div className="upload-grid">
            <UploadZone label="Stock File" file={stockFile} onFile={(file) => { setStockFile(file); setResult(null); setError(null); setDashboardError(null); }} />
            <UploadZone label="Orders File" file={ordersFile} onFile={(file) => { setOrdersFile(file); setResult(null); setError(null); }} />
          </div>
          <div className="action-row">
            <div className="field">
              <label className="field-label">Order Date</label>
              <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setResult(null); setError(null); }} />
            </div>
          </div>
          <div className="section-label">02 / Process orders</div>
          <div className="action-row">
            <button className={`btn-process${loading ? " loading" : ""}`} onClick={handleProcess} disabled={!canProcess}>
              {loading ? <><div className="spinner" /> Processing...</> : <><IconUpload /> Process Orders</>}
            </button>
          </div>

          {error && <div className="status-box error"><div className="status-title">Processing error</div><div className="status-body">{error}</div></div>}

          {result && (
            <>
              <div className="status-box success"><div className="status-title"><IconCheck /> Processing complete</div><div className="status-body">Your updated stock workbook was downloaded, and the summary below shows what changed in this run.</div></div>
              <div className="stats-row">
                <div className="stat-card stat-tone-accent"><div className="stat-label">Orders processed</div><div className="stat-value">{formatNumber(result.ordersProcessed)}</div><div className="stat-hint">Orders matched to the selected processing date.</div></div>
                <div className="stat-card stat-tone-info"><div className="stat-label">SKUs updated</div><div className="stat-value">{formatNumber(result.skusUpdated)}</div><div className="stat-hint">Distinct products affected during this run.</div></div>
                <div className="stat-card stat-tone-warn"><div className="stat-label">Warnings</div><div className="stat-value">{formatNumber(result.warnings.length)}</div><div className="stat-hint">Rows skipped or data quality issues detected.</div></div>
              </div>
              {result.stockChanges.length > 0 && <div className="status-box warning"><div className="status-title">Stock changes preview</div><div className="status-body">Showing {result.stockChanges.length} updated SKUs{result.changesTruncated ? " (preview only)." : "."} Products that were already out of stock, or would go negative, are highlighted in red and kept at zero.</div><ProductTable rows={result.stockChanges} emptyText="No stock changes to show." rowClassName={(row) => row.blocked ? "row-danger" : ""} columns={[{ key: "sku", label: "SKU" }, { key: "previousStock", label: "Old stock", render: (value) => formatNumber(value) }, { key: "orderedQty", label: "Ordered", render: (value) => formatNumber(value) }, { key: "updatedStock", label: "New stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }]} /></div>}
              {result.warnings.length > 0 && <div className="status-box warning"><div className="status-title">Warnings</div><ul className="warning-list">{result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
            </>
          )}

          {dashboardError && <div className="status-box error"><div className="status-title">Dashboard error</div><div className="status-body">{dashboardError}</div></div>}
          {dashboardLoading && <div className="status-box success"><div className="status-title"><div className="spinner" /> Loading stock dashboard</div><div className="status-body">The app is reading your stock workbook and calculating inventory metrics.</div></div>}

          {dashboard && metrics && (
            <>
              <div className="section-label">03 / Inventory dashboard</div>
              <div className="dashboard-grid">
                <div className="stat-card stat-tone-accent"><div className="stat-label">Total products</div><div className="stat-value">{formatNumber(metrics.totalProducts)}</div><div className="stat-hint">Unique SKU rows detected in the uploaded stock file.</div></div>
                <div className="stat-card stat-tone-info"><div className="stat-label">Total units</div><div className="stat-value">{formatNumber(metrics.totalUnits)}</div><div className="stat-hint">Current summed quantity across all products.</div></div>
                <div className="stat-card stat-tone-accent"><div className="stat-label">In stock</div><div className="stat-value">{formatNumber(metrics.inStock)}</div><div className="stat-hint">Products with stock greater than zero.</div></div>
                <div className="stat-card stat-tone-warn"><div className="stat-label">Low stock</div><div className="stat-value">{formatNumber(metrics.lowStock)}</div><div className="stat-hint">Products with 1 to 5 units remaining.</div></div>
                <div className="stat-card stat-tone-danger"><div className="stat-label">Out of stock</div><div className="stat-value">{formatNumber(metrics.outOfStock)}</div><div className="stat-hint">Products at zero or below and needing attention.</div></div>
                <div className="stat-card stat-tone-danger"><div className="stat-label">Negative stock</div><div className="stat-value">{formatNumber(metrics.negativeStock)}</div><div className="stat-hint">Products already below zero in the source file.</div></div>
              </div>

              {dashboard.warnings?.length > 0 && <div className="status-box warning"><div className="status-title">Stock file warnings</div><ul className="warning-list">{dashboard.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}

              <div className="panel-grid">
                <section className="panel">
                  <div className="panel-head"><div><div className="panel-title">Out of stock list</div><div className="panel-sub">Products with zero or negative quantity.</div></div><div className="pill">{formatNumber(metrics.outOfStock)} items</div></div>
                  <ProductTable rows={dashboard.lists.outOfStock} emptyText="No out-of-stock products found." columns={[{ key: "sku", label: "SKU" }, { key: "stock", label: "Stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }]} />
                </section>
                <section className="panel">
                  <div className="panel-head"><div><div className="panel-title">Low stock list</div><div className="panel-sub">Products that are close to running out.</div></div><div className="pill">{formatNumber(metrics.lowStock)} items</div></div>
                  <ProductTable rows={dashboard.lists.lowStock} emptyText="No low-stock products found." columns={[{ key: "sku", label: "SKU" }, { key: "stock", label: "Stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }]} />
                </section>
                <section className="panel">
                  <div className="panel-head"><div><div className="panel-title">Top inventory</div><div className="panel-sub">Highest available quantities.</div></div><div className="pill">Top 50</div></div>
                  <ProductTable rows={dashboard.lists.topStock} emptyText="No products available." columns={[{ key: "sku", label: "SKU" }, { key: "stock", label: "Stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }]} />
                </section>
              </div>

              <section className="table-panel">
                <div className="panel-head"><div><div className="panel-title">Product list</div><div className="panel-sub">Search across the first 200 products sorted by stock level.</div></div><div className="pill">{formatNumber(filteredProducts.length)} shown</div></div>
                <div className="search-row">
                  <div className="search-input-wrap">
                    <div className="search-icon"><IconSearch /></div>
                    <input className="search-input" type="text" placeholder="Search by SKU" value={productQuery} onChange={(e) => setProductQuery(e.target.value)} />
                  </div>
                </div>
                <ProductTable rows={filteredProducts} emptyText="No products match your search." columns={[{ key: "sku", label: "SKU" }, { key: "stock", label: "Stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }, { key: "rowNumber", label: "Sheet row" }]} />
              </section>
            </>
          )}

          <div className="section-label">04 / Local history</div>
          {historyError && <div className="status-box error"><div className="status-title">History error</div><div className="status-body">{historyError}</div></div>}
          {history && (
            <div className="history-grid">
              <section className="panel">
                <div className="panel-head"><div><div className="panel-title">Saved summary</div><div className="panel-sub">Data stored locally in the backend SQLite file.</div></div><div className="pill">{formatNumber(history.summary.totalRuns)} runs</div></div>
                <div className="search-row">
                  <div className="search-input-wrap">
                    <div className="search-icon"><IconSearch /></div>
                    <input className="search-input" type="text" placeholder="Filter history by SKU" value={historySkuQuery} onChange={(e) => setHistorySkuQuery(e.target.value)} />
                  </div>
                  <div className="field" style={{ flex: "0 0 190px" }}>
                    <input type="date" value={historyDateQuery} onChange={(e) => setHistoryDateQuery(e.target.value)} />
                  </div>
                </div>
                <div className="stats-row">
                  <div className="stat-card stat-tone-info"><div className="stat-label">Tracked products</div><div className="stat-value">{formatNumber(history.summary.trackedProducts)}</div><div className="stat-hint">Current products known by the local database.</div></div>
                  <div className="stat-card stat-tone-accent"><div className="stat-label">Total movements</div><div className="stat-value">{formatNumber(history.summary.totalMovements)}</div><div className="stat-hint">Saved stock updates across all processing runs.</div></div>
                  <div className="stat-card stat-tone-warn"><div className="stat-label">Low stock now</div><div className="stat-value">{formatNumber(history.summary.lowStock)}</div><div className="stat-hint">Current database snapshot at 1 to 5 units.</div></div>
                </div>
                <ProductTable rows={history.runs} emptyText="No saved runs yet. Process orders once to create local history." columns={[{ key: "processed_at", label: "Processed at", render: (value) => new Date(value).toLocaleString() }, { key: "order_date", label: "Order date" }, { key: "skus_updated", label: "SKUs", render: (value) => formatNumber(value) }]} />
              </section>
              <section className="panel">
                <div className="panel-head"><div><div className="panel-title">Recent stock updates</div><div className="panel-sub">Latest saved item-level changes from local storage.</div></div><div className="pill">{formatNumber(history.recentMovements.length)} rows</div></div>
                <ProductTable rows={history.recentMovements} emptyText="No saved stock updates yet." columns={[{ key: "changed_at", label: "When", render: (value) => new Date(value).toLocaleString() }, { key: "sku", label: "SKU" }, { key: "ordered_qty", label: "Ordered", render: (value) => formatNumber(value) }, { key: "updated_stock", label: "New stock", render: (value) => <span className={stockToneClass(value)}>{formatNumber(value)}</span> }]} />
              </section>
            </div>
          )}

          <div className="section-label" style={{ marginTop: 8 }}>How it works</div>
          <div className="howto-grid">
            {[
              { step: "Step 1", title: "Upload stock", desc: "The app scans your stock workbook and builds a live inventory dashboard." },
              { step: "Step 2", title: "Check risks", desc: "Review out-of-stock items, low-stock alerts, and the searchable product list." },
              { step: "Step 3", title: "Upload orders", desc: "Add the orders workbook and select the exact order date to process." },
              { step: "Step 4", title: "Download result", desc: "The updated stock workbook is exported and a change preview stays on screen." },
            ].map((item) => <div className="howto-card" key={item.step}><div className="howto-step">{item.step}</div><div className="howto-title">{item.title}</div><div className="howto-desc">{item.desc}</div></div>)}
          </div>
        </main>
        <footer className="footer">stock_manager • Excel inventory control</footer>
      </div>
    </>
  );
}
