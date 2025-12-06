import {
  Activity,
  AlertTriangle,
  BaggageClaim,
  Brush,
  Cpu,
  Flame,
  HardDrive,
  LineChart,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Shield,
  Bell,
  Wrench,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useState,
  Dispatch,
  SetStateAction,
  useCallback,
  ReactNode,
} from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { homeDir } from "@tauri-apps/api/path";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api } from "./api";
import { usePolling } from "./hooks/usePolling";
import { formatBytes, timeAgo } from "./lib/format";
import type {
  BigFileInfo,
  BigFileScanConfig,
  DevArtifact,
  HealthReport,
  ResourceSnapshot,
  SecurityPosture,
  SettingsProfile,
  StartupEntry,
  Suggestion,
  TempCandidate,
  TempSummary,
} from "./types";

const PRODUCT_URL = "https://mintflow.dev/products";
const UPDATE_FEED = "https://raw.githubusercontent.com/AstroDevCompany/mint-update-links/refs/heads/main/mintsprint.ini";

type PageKey =
  | "dashboard"
  | "cleanup"
  | "storage"
  | "processes"
  | "security"
  | "startup"
  | "settings";

const navItems: { key: PageKey; label: string; icon: ReactNode }[] = [
  { key: "dashboard", label: "Dashboard", icon: <Activity size={18} /> },
  { key: "cleanup", label: "Cleanup", icon: <Brush size={18} /> },
  { key: "storage", label: "Storage", icon: <HardDrive size={18} /> },
  { key: "processes", label: "Processes", icon: <Cpu size={18} /> },
  { key: "security", label: "Security", icon: <Shield size={18} /> },
  { key: "startup", label: "Startup", icon: <PlugZap size={18} /> },
  { key: "settings", label: "Settings", icon: <Wrench size={18} /> },
];

const severityColor: Record<string, string> = {
  low: "border-slate-800/70",
  medium: "border-amber-400/40 bg-amber-500/5",
  high: "border-red-500/40 bg-red-500/5",
};

function App() {
  const [activePage, setActivePage] = useState<PageKey>("dashboard");
  const [homePath, setHomePath] = useState<string>("");
  const [tempSummary, setTempSummary] = useState<TempSummary | null>(null);
  const [selectedTemp, setSelectedTemp] = useState<string[]>([]);
  const [tempStatus, setTempStatus] = useState<string>("");
  const [bigFiles, setBigFiles] = useState<BigFileInfo[]>([]);
  const [scanCfg, setScanCfg] = useState<BigFileScanConfig>({
    roots: [],
    min_size: 300 * 1024 * 1024,
    min_age_days: 30,
  });
  const [devArtifacts, setDevArtifacts] = useState<DevArtifact[]>([]);
  const [devSelected, setDevSelected] = useState<string[]>([]);
  const [startupItems, setStartupItems] = useState<StartupEntry[]>([]);
  const [security, setSecurity] = useState<SecurityPosture | null>(null);
  const [settings, setSettings] = useState<SettingsProfile | null>(null);
  const [report, setReport] = useState<HealthReport | null>(null);
  const [reportStatus, setReportStatus] = useState<string>("");
  const [scanLoading, setScanLoading] = useState<boolean>(false);
  const [securityStatus, setSecurityStatus] = useState<string>("");
  const [updateAvailable, setUpdateAvailable] = useState<{
    available: boolean;
    remote?: string;
    current?: string;
    message?: string;
  } | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const currentYear = new Date().getFullYear();

  const snapshotFetcher = useCallback(() => api.snapshot(), []);
  const suggestionsFetcher = useCallback(() => api.optimizations(), []);
  const { data: snapshot } = usePolling<ResourceSnapshot>(snapshotFetcher, 5000, true);
  const { data: suggestions } = usePolling<Suggestion[]>(suggestionsFetcher, 15000, true);

  const checkForUpdates = useCallback(async () => {
    try {
      setUpdateChecking(true);
      const [current, remoteRaw] = await Promise.all([
        getVersion(),
        fetch(UPDATE_FEED).then((res) => res.text()),
      ]);
      const remote = remoteRaw.trim();
      const newer = compareVersions(remote, current) > 0;
      setUpdateAvailable({
        available: newer,
        remote,
        current,
        message: newer ? "A newer MintSprint build is ready." : "You are on the latest version.",
      });
    } catch (err) {
      setUpdateAvailable({
        available: false,
        message: (err as Error).message,
      });
    } finally {
      setUpdateChecking(false);
    }
  }, []);

  useEffect(() => {
    homeDir()
      .then((dir) => {
        setHomePath(dir);
        setScanCfg((prev) => ({ ...prev, roots: [dir] }));
      })
      .catch(() => setHomePath("~"));
  }, []);

  useEffect(() => {
    api.listTemp().then(setTempSummary).catch(console.error);
    api.devArtifacts().then(setDevArtifacts).catch(console.error);
    api.startupItems().then(setStartupItems).catch(console.error);
    api.securityPosture().then(setSecurity).catch(console.error);
    api.currentSettings().then(setSettings).catch(console.error);
  }, []);

  useEffect(() => {
    if (settings?.check_updates_on_launch) {
      checkForUpdates();
    }
  }, [settings?.check_updates_on_launch, checkForUpdates]);

  const historyData = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.history.map((point) => ({
      time: new Date(point.timestamp * 1000).toLocaleTimeString([], { hour12: false, minute: "2-digit" }),
      cpu: Number(point.cpu.toFixed(1)),
      mem: Number((point.memory / 1024 / 1024 / 1024).toFixed(2)),
    }));
  }, [snapshot]);

  const toggleTemp = (path: string) => {
    setSelectedTemp((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  };

  const selectAllTempItems = () => {
    if (!tempSummary) return;
    const allPaths = tempSummary.items.map((i) => i.path);
    setSelectedTemp((prev) => (prev.length === allPaths.length ? [] : allPaths));
  };

  const selectTempCategory = (paths: string[], enable: boolean) => {
    setSelectedTemp((prev) => {
      const next = new Set(prev);
      if (enable) {
        paths.forEach((p) => next.add(p));
      } else {
        paths.forEach((p) => next.delete(p));
      }
      return Array.from(next);
    });
  };

  const toggleDev = (path: string) => {
    setDevSelected((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  };

  const cleanSelectedTemp = async () => {
    if (!selectedTemp.length) return;
    setTempStatus("Cleaning…");
    try {
      const res = await api.cleanTemp(selectedTemp);
      setTempStatus(`Freed ${formatBytes(res.freed_bytes)} from ${res.removed.length} items`);
      setSelectedTemp([]);
      const refreshed = await api.listTemp();
      setTempSummary(refreshed);
    } catch (err) {
      setTempStatus((err as Error).message);
    }
  };

  const runBigScan = async () => {
    setScanLoading(true);
    try {
      const results = await api.scanBigFiles(scanCfg);
      setBigFiles(results);
    } finally {
      setScanLoading(false);
    }
  };

  const cleanDevFolders = async () => {
    if (!devSelected.length) return;
    const res = await api.cleanDev(devSelected);
    setDevSelected([]);
    setTempStatus(`Removed ${res.removed.length} dev artifacts, freed ${formatBytes(res.freed_bytes)}`);
    const refreshed = await api.devArtifacts();
    setDevArtifacts(refreshed);
  };

  const refreshSecurity = async () => {
    setSecurityStatus("Scanning…");
    try {
      const sec = await api.securityPosture();
      setSecurity(sec);
      setSecurityStatus("Security scan updated");
    } catch (err) {
      setSecurityStatus((err as Error).message);
    }
  };

  const toggleStartup = async (entry: StartupEntry, enable: boolean) => {
    await api.toggleStartup({ name: entry.name, path: entry.path, enable });
    const refreshed = await api.startupItems();
    setStartupItems(refreshed);
  };

  const toggleBackgroundScans = async (enable: boolean) => {
    try {
      const updated = await api.setBackgroundScans(enable);
      setSettings(updated);
      setSecurityStatus(enable ? "Background defender enabled" : "Background defender paused");
    } catch (err) {
      setSecurityStatus((err as Error).message);
    }
  };

  const runHealthReport = async () => {
    setReportStatus("Generating…");
    try {
      const data = await api.healthReport();
      setReport(data);
      setReportStatus("Report ready");
    } catch (err) {
      setReportStatus((err as Error).message);
    }
  };

  const applySettings = async () => {
    if (!settings) return;
    const updated = await api.updateSettings(settings);
    setSettings(updated);
  };

  const exportProfile = async () => {
    const path = await api.exportSettings();
    setReportStatus(`Profile exported to ${path}`);
  };

  const importProfile = async (path: string) => {
    if (!path) return;
    const profile = await api.importSettings(path);
    setSettings(profile);
  };

  const totalTempSelected = useMemo(() => {
    if (!tempSummary) return 0;
    const map = new Map(tempSummary.items.map((i) => [i.path, i.size]));
    return selectedTemp.reduce((acc, path) => acc + (map.get(path) ?? 0), 0);
  }, [selectedTemp, tempSummary]);

  return (
    <div className="flex min-h-screen text-slate-100">
      <aside className="w-64 border-r border-white/5 bg-black/30 backdrop-blur-xl hidden lg:flex flex-col p-4 gap-4">
        <div className="flex items-center gap-3 px-3">
          <div className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 shadow-glow flex items-center justify-center overflow-hidden">
            <img
              src="/mintsprint-logo.png"
              alt="MintSprint logo"
              className="h-10 w-10 object-cover"
            />
          </div>
          <div>
            <p className="text-sm text-slate-400">MintFlow Technologies</p>
            <p className="text-lg font-semibold text-white">MintSprint</p>
          </div>
        </div>
        <nav className="flex flex-col gap-2">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setActivePage(item.key)}
              className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-all border border-transparent ${activePage === item.key
                ? "bg-mint-500/15 text-white border-mint-400/50 shadow-glow"
                : "hover:bg-white/5 text-slate-300"
                }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="mt-auto text-xs text-slate-500 px-3">
          {currentYear} MintFlow Technologies
        </div>
      </aside>

      <main className="flex-1 p-4 lg:p-7 space-y-6 overflow-y-auto scroll-thin">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">System Health & Optimization</p>
            <h1 className="text-3xl font-semibold text-white">MintSprint Control</h1>
          </div>
          <div className="flex gap-2 text-xs text-slate-400">
            <span className="px-3 py-1 rounded-full bg-mint-500/10 border border-mint-400/30 text-mint-200">
              Light Security Checks
            </span>
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10">
              No admin privileges requested
            </span>
          </div>
        </header>

        {activePage === "dashboard" && (
          <Dashboard
            snapshot={snapshot}
            suggestions={suggestions || []}
            tempSummary={tempSummary}
            security={security}
            onHealthReport={runHealthReport}
            report={report}
            reportStatus={reportStatus}
          />
        )}
        {activePage === "cleanup" && (
          <Cleanup
            tempSummary={tempSummary}
            selected={selectedTemp}
            onToggle={toggleTemp}
            onSelectAll={selectAllTempItems}
            onSelectCategory={selectTempCategory}
            onClean={cleanSelectedTemp}
            status={tempStatus}
            totalSelected={totalTempSelected}
            devArtifacts={devArtifacts}
            devSelected={devSelected}
            onToggleDev={toggleDev}
            onCleanDev={cleanDevFolders}
          />
        )}
        {activePage === "storage" && (
          <Storage
            config={scanCfg}
            onConfigChange={setScanCfg}
            onScan={runBigScan}
            bigFiles={bigFiles}
            loading={scanLoading}
            defaultRoot={homePath}
          />
        )}
        {activePage === "processes" && <Processes snapshot={snapshot} history={historyData} />}
        {activePage === "security" && (
          <SecurityCenter
            security={security}
            onScan={refreshSecurity}
            status={securityStatus}
            backgroundEnabled={settings?.background_scans ?? false}
            onToggleBackground={toggleBackgroundScans}
            lastStartupFlags={security?.startup_flags ?? []}
          />
        )}
        {activePage === "startup" && (
          <StartupSecurity
            startupItems={startupItems}
            onToggle={toggleStartup}
            security={security}
            onRefreshSecurity={refreshSecurity}
          />
        )}
        {activePage === "settings" && (
          <SettingsPanel
            settings={settings}
            setSettings={setSettings}
            onApply={applySettings}
            onExport={exportProfile}
            onImport={importProfile}
            onCheckUpdates={checkForUpdates}
            updateAvailable={updateAvailable}
            updateChecking={updateChecking}
          />
        )}
      </main>
      {updateAvailable?.available && (
        <UpdatePopup
          info={updateAvailable}
          onDismiss={() => setUpdateAvailable(null)}
          onOpen={() => openUrl(PRODUCT_URL)}
        />
      )}
    </div>
  );
}

type DashboardProps = {
  snapshot: ResourceSnapshot | null;
  suggestions: Suggestion[];
  tempSummary: TempSummary | null;
  security: SecurityPosture | null;
  onHealthReport: () => void;
  report: HealthReport | null;
  reportStatus: string;
};

const Dashboard = ({
  snapshot,
  suggestions,
  tempSummary,
  security,
  onHealthReport,
  report,
  reportStatus,
}: DashboardProps) => {
  const cpuUsage = snapshot?.overall_cpu ?? 0;
  const memoryUsage = snapshot?.overall_memory ?? 0;
  const memoryTotal = snapshot?.total_memory ?? 1;
  const hog = snapshot?.last_hog;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid-card p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-full bg-mint-500/20 flex items-center justify-center text-mint-200">
                <Cpu size={18} />
              </div>
              <div>
                <p className="text-sm text-slate-400">CPU usage</p>
                <p className="text-2xl font-semibold">{cpuUsage.toFixed(0)}%</p>
              </div>
            </div>
            <div
              className="h-20 w-20 rounded-full bg-midnight-800 relative mint-border"
              style={{
                background: `conic-gradient(#35c8ad ${cpuUsage * 3.6}deg, rgba(255,255,255,0.05) ${cpuUsage * 3.6}deg)`,
              }}
            >
              <div className="absolute inset-1 rounded-full bg-midnight-900 flex items-center justify-center text-sm text-slate-300">
                {cpuUsage.toFixed(0)}%
              </div>
            </div>
          </div>
          {hog && (
            <div className="mt-3 rounded-xl border border-white/5 p-3 bg-white/5">
              <p className="text-xs text-slate-400">Recent resource hog</p>
              <p className="text-sm font-semibold text-white">{hog.name}</p>
              <p className="text-xs text-slate-400">
                {hog.cpu.toFixed(0)}% CPU • {formatBytes(hog.memory)}
              </p>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid-card p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-slate-400">Memory</p>
              <p className="text-xl font-semibold">
                {formatBytes(memoryUsage)} / {formatBytes(memoryTotal || memoryUsage)}
              </p>
            </div>
            <Flame className="text-mint-200" />
          </div>
          <div className="h-28">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={(snapshot?.history ?? []).slice(-20).map((p) => ({
                  time: new Date(p.timestamp * 1000).toLocaleTimeString([], { minute: "2-digit" }),
                  mem: p.memory / 1024 / 1024 / 1024,
                }))}
              >
                <defs>
                  <linearGradient id="memGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#35c8ad" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0b1120" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="time" stroke="#334155" />
                <Tooltip
                  contentStyle={{ background: "#0b1120", border: "1px solid #1f2a3f" }}
                  formatter={(v: number) => [`${v.toFixed(2)} GB`, "Memory"]}
                />
                <Area dataKey="mem" stroke="#35c8ad" fill="url(#memGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid-card p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400">Security posture</p>
              <p className="text-2xl font-semibold">{security?.score ?? "—"}/100</p>
            </div>
            <ShieldCheck className="text-mint-200" />
          </div>
          <div className="space-y-2">
            <StatusPill ok={security?.firewall_enabled !== false} label="Firewall" />
            <StatusPill ok={security?.defender_enabled !== false} label="Realtime protection" />
            <StatusPill ok={!security?.suspicious?.length} label="Suspicious items" />
          </div>
          <button
            onClick={onHealthReport}
            className="w-full px-3 py-2 rounded-xl bg-mint-500/15 border border-mint-400/40 text-mint-100 text-sm hover:shadow-glow transition"
          >
            Generate Health Report
          </button>
          {reportStatus && <p className="text-xs text-slate-400">{reportStatus}</p>}
          {report && (
            <div className="text-xs text-slate-400">
              Spikes: {report.spikes.length} • Big files tracked: {report.big_files.length}
            </div>
          )}
        </motion.div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid-card p-5 xl:col-span-2"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm text-slate-400">Optimization suggestions</p>
              <p className="text-lg font-semibold text-white">Action hub</p>
            </div>
            <Sparkles className="text-mint-200" />
          </div>
          <div className="space-y-3">
            {suggestions.length === 0 && (
              <p className="text-slate-500 text-sm">No suggestions at the moment.</p>
            )}
            {suggestions.map((sugg) => (
              <motion.div
                key={sugg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-xl border p-4 flex items-center justify-between ${severityColor[sugg.severity]}`}
              >
                <div>
                  <p className="text-sm font-semibold">{sugg.title}</p>
                  <p className="text-xs text-slate-400">{sugg.detail}</p>
                </div>
                <div className="text-right text-xs text-slate-400">
                  Target: {sugg.target}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid-card p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Brush className="text-mint-200" size={18} />
            <div>
              <p className="text-sm text-slate-400">Temp & cache</p>
              <p className="text-lg font-semibold">
                {formatBytes(tempSummary?.total_size ?? 0)}
              </p>
            </div>
          </div>
          <div className="space-y-2 text-xs text-slate-400">
            {(tempSummary?.items ?? []).slice(0, 3).map((item) => (
              <div key={item.path} className="flex items-center justify-between">
                <span className="truncate max-w-[65%]">{item.path.split("/").pop()}</span>
                <span>{formatBytes(item.size)}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">Safe-only cleanup with whitelisted paths.</p>
        </motion.div>
      </div>
    </div>
  );
};

type CleanupProps = {
  tempSummary: TempSummary | null;
  selected: string[];
  onToggle: (path: string) => void;
  onSelectAll: () => void;
  onSelectCategory: (paths: string[], enable: boolean) => void;
  onClean: () => void;
  status: string;
  totalSelected: number;
  devArtifacts: DevArtifact[];
  devSelected: string[];
  onToggleDev: (path: string) => void;
  onCleanDev: () => void;
};

const Cleanup = ({
  tempSummary,
  selected,
  onToggle,
  onSelectAll,
  onSelectCategory,
  onClean,
  status,
  totalSelected,
  devArtifacts,
  devSelected,
  onToggleDev,
  onCleanDev,
}: CleanupProps) => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
      <div className="xl:col-span-2 grid-card p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm text-slate-400">Temp & cache cleaner</p>
            <p className="text-lg font-semibold text-white">
              {formatBytes(tempSummary?.total_size ?? 0)} detected
            </p>
          </div>
          <button
            onClick={onClean}
            disabled={!selected.length}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-mint-400 to-emerald-500 text-midnight-900 font-semibold disabled:opacity-50"
          >
            Clean Selected
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mb-3 text-xs">
          <button
            onClick={onSelectAll}
            className="px-3 py-1 rounded-full bg-white/5 border border-white/10 hover:border-mint-400/40"
          >
            {tempSummary && selected.length === tempSummary.items.length ? "Clear all" : "Select all"}
          </button>
          {groupTempCategories(tempSummary?.items ?? []).map((group) => {
            const allSelected = group.items.every((i) => selected.includes(i.path));
            const groupSize = group.items.reduce((acc, i) => acc + i.size, 0);
            return (
              <button
                key={group.key}
                onClick={() => onSelectCategory(group.items.map((i) => i.path), !allSelected)}
                className={`px-3 py-1 rounded-full border text-xs transition ${allSelected
                  ? "bg-mint-500/20 border-mint-400/50 text-mint-100"
                  : "bg-white/5 border-white/10 text-slate-200"
                  }`}
              >
                {group.label} • {formatBytes(groupSize)}
              </button>
            );
          })}
        </div>
        <div className="space-y-2 max-h-[360px] overflow-y-auto scroll-thin">
          {(tempSummary?.items ?? []).map((item) => (
            <label
              key={item.path}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2"
            >
              <div>
                <p className="text-sm font-semibold truncate max-w-[300px]">
                  {item.path.split("/").pop()}
                </p>
                <p className="text-xs text-slate-400">
                  {formatBytes(item.size)} • {timeAgo(item.last_modified)}
                </p>
              </div>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-600 bg-midnight-800"
                checked={selected.includes(item.path)}
                onChange={() => onToggle(item.path)}
              />
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400 mt-3">
          <span>{selected.length} selected</span>
          <span>{formatBytes(totalSelected)} to be freed</span>
        </div>
        {status && <p className="text-xs text-mint-200 mt-2">{status}</p>}
      </div>

      <div className="grid-card p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <BaggageClaim className="text-mint-200" size={18} />
          <div>
            <p className="text-sm text-slate-400">Dev-aware cleaner</p>
            <p className="text-lg font-semibold text-white">Build debris</p>
          </div>
        </div>
        <div className="space-y-2 max-h-[320px] overflow-y-auto scroll-thin">
          {devArtifacts.map((artifact) => (
            <label
              key={artifact.path}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2"
            >
              <div>
                <p className="text-sm font-semibold truncate max-w-[220px]">
                  {artifact.path.split("/").pop()}
                </p>
                <p className="text-xs text-slate-400">
                  {formatBytes(artifact.size)} • {artifact.project_root}
                </p>
              </div>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-600 bg-midnight-800"
                checked={devSelected.includes(artifact.path)}
                onChange={() => onToggleDev(artifact.path)}
              />
            </label>
          ))}
        </div>
        <button
          onClick={onCleanDev}
          disabled={!devSelected.length}
          className="px-4 py-2 rounded-xl bg-white/10 border border-white/10 hover:border-mint-400/40 hover:text-mint-100 transition disabled:opacity-50"
        >
          Clean dev artifacts
        </button>
      </div>
    </div>
  </div>
);

type StorageProps = {
  config: BigFileScanConfig;
  onConfigChange: (cfg: BigFileScanConfig) => void;
  onScan: () => void;
  bigFiles: BigFileInfo[];
  loading: boolean;
  defaultRoot: string;
};

const Storage = ({
  config,
  onConfigChange,
  onScan,
  bigFiles,
  loading,
  defaultRoot,
}: StorageProps) => (
  <div className="space-y-4">
    <div className="grid-card p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">Big unused file scanner</p>
          <p className="text-lg font-semibold text-white">Parallel scan, home-safe</p>
        </div>
        <button
          onClick={onScan}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-mint-400 to-emerald-500 text-midnight-900 font-semibold disabled:opacity-50"
          disabled={loading}
        >
          {loading ? "Scanning…" : "Run scan"}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400 text-xs">Roots</span>
          <input
            className="rounded-lg bg-midnight-800 border border-white/10 px-3 py-2"
            value={config.roots.join(",") || defaultRoot}
            onChange={(e) =>
              onConfigChange({ ...config, roots: e.target.value.split(",").map((s) => s.trim()) })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-400 text-xs">Min size (MB)</span>
          <input
            type="number"
            className="rounded-lg bg-midnight-800 border border-white/10 px-3 py-2"
            value={config.min_size / 1024 / 1024}
            onChange={(e) =>
              onConfigChange({ ...config, min_size: Number(e.target.value) * 1024 * 1024 })
            }
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-400 text-xs">Older than (days)</span>
          <input
            type="number"
            className="rounded-lg bg-midnight-800 border border-white/10 px-3 py-2"
            value={config.min_age_days ?? 0}
            onChange={(e) =>
              onConfigChange({ ...config, min_age_days: Number(e.target.value) || undefined })
            }
          />
        </label>
      </div>
    </div>
    <div className="grid-card p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-sm text-slate-400">Results</p>
          <p className="text-lg font-semibold text-white">{bigFiles.length} matches</p>
        </div>
        <LineChart className="text-mint-200" />
      </div>
      <div className="space-y-2 max-h-[420px] overflow-y-auto scroll-thin">
        {bigFiles.map((file) => (
          <motion.div
            key={file.path}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate max-w-[320px]">
                {file.path.split("/").pop()}
              </p>
              <p className="text-xs text-slate-400">{file.path}</p>
            </div>
            <div className="text-right text-xs text-slate-400">
              <p className="text-sm font-semibold text-white">{formatBytes(file.size)}</p>
              <p>Last touched {timeAgo(file.last_accessed || file.last_modified)}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  </div>
);

type ProcessesProps = {
  snapshot: ResourceSnapshot | null;
  history: { time: string; cpu: number; mem: number }[];
};

const Processes = ({ snapshot, history }: ProcessesProps) => (
  <div className="space-y-4">
    <div className="grid-card p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-sm text-slate-400">Resource monitoring</p>
          <p className="text-lg font-semibold text-white">Last 60 minutes</p>
        </div>
        <PlugZap className="text-mint-200" />
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={history}>
            <defs>
              <linearGradient id="cpuGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#35c8ad" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#0b1120" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
            <XAxis dataKey="time" stroke="#334155" />
            <Tooltip
              contentStyle={{ background: "#0b1120", border: "1px solid #1f2a3f" }}
              formatter={(v: number, name: string) =>
                name === "cpu" ? [`${v}%`, "CPU"] : [`${v} GB`, "Memory"]
              }
            />
            <Area dataKey="cpu" stroke="#35c8ad" fill="url(#cpuGradient)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>

    <div className="grid-card p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="text-lg font-semibold">Top processes</p>
        <Activity className="text-mint-200" />
      </div>
      <div className="space-y-2">
        {(snapshot?.processes ?? []).map((proc) => (
          <div
            key={`${proc.pid}-${proc.timestamp}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2"
          >
            <div>
              <p className="text-sm font-semibold">{proc.name}</p>
              <p className="text-xs text-slate-400">PID {proc.pid}</p>
            </div>
            <div className="text-right text-xs text-slate-400">
              <p className="text-sm font-semibold text-white">{proc.cpu.toFixed(0)}% CPU</p>
              <p>{formatBytes(proc.memory)}</p>
            </div>
          </div>
        ))}
      </div>
      {snapshot?.thermal?.hot && (
        <div className="mt-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-100 flex items-center gap-2">
          <AlertTriangle size={16} /> {snapshot.thermal.reason}
        </div>
      )}
    </div>
  </div>
);

type StartupProps = {
  startupItems: StartupEntry[];
  onToggle: (entry: StartupEntry, enable: boolean) => void;
  security: SecurityPosture | null;
  onRefreshSecurity: () => void;
};

type SecurityCenterProps = {
  security: SecurityPosture | null;
  onScan: () => void;
  status: string;
  backgroundEnabled: boolean;
  onToggleBackground: (enable: boolean) => void;
  lastStartupFlags: StartupEntry[];
};

const SecurityCenter = ({
  security,
  onScan,
  status,
  backgroundEnabled,
  onToggleBackground,
  lastStartupFlags,
}: SecurityCenterProps) => (
  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
    <div className="grid-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">Defensive posture</p>
          <p className="text-2xl font-semibold">{security?.score ?? "—"}/100</p>
          <p className="text-xs text-slate-500">
            Last check {security?.checked_at ? timeAgo(security.checked_at) : "—"}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={onScan}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-mint-400 to-emerald-500 text-midnight-900 font-semibold"
          >
            Run deep scan
          </button>
          <button
            onClick={() => onToggleBackground(!backgroundEnabled)}
            className={`px-3 py-2 rounded-xl border text-sm ${backgroundEnabled
              ? "bg-mint-500/15 border-mint-400/40 text-mint-100"
              : "bg-white/5 border-white/10 text-slate-200"
              }`}
          >
            {backgroundEnabled ? "Background protection on" : "Enable background protection"}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <StatusPill ok={security?.firewall_enabled !== false} label="Firewall" />
        <StatusPill ok={security?.defender_enabled !== false} label="Realtime protection" />
        <StatusPill ok={security?.gatekeeper_enabled !== false} label="Gatekeeper" />
      </div>
      {status && <p className="text-xs text-slate-400">{status}</p>}
      <div className="rounded-xl border border-white/5 bg-white/5 p-3 text-sm text-slate-300">
        <div className="flex items-center gap-2 mb-2">
          <Bell size={16} className="text-mint-200" />
          <p className="font-semibold">Background monitoring</p>
        </div>
        <p className="text-xs text-slate-400">
          Lightweight checks run periodically when enabled. Close to tray keeps MintSprint active without
          consuming significant CPU.
        </p>
      </div>
    </div>

    <div className="grid-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">Alerts</p>
          <p className="text-lg font-semibold">Suspicious patterns</p>
        </div>
        <ShieldCheck className="text-mint-200" />
      </div>
      <div className="space-y-2 max-h-[460px] overflow-y-auto scroll-thin">
        {(security?.suspicious ?? []).map((finding, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100"
          >
            {finding.message}
            {finding.path && <p className="text-xs text-amber-200/80 truncate">{finding.path}</p>}
          </div>
        ))}
        {security && security.suspicious.length === 0 && (
          <p className="text-sm text-slate-400">No suspicious items spotted.</p>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs text-slate-400">Startup anomalies</p>
        {lastStartupFlags.map((item) => (
          <div
            key={item.path + item.name}
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-100"
          >
            {item.name} — {item.path}
          </div>
        ))}
        {lastStartupFlags.length === 0 && (
          <p className="text-xs text-slate-500">No suspicious startup entries flagged.</p>
        )}
      </div>
    </div>
  </div>
);

const StartupSecurity = ({ startupItems, onToggle, security, onRefreshSecurity }: StartupProps) => (
  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
    <div className="grid-card p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-sm text-slate-400">Startup & background</p>
          <p className="text-lg font-semibold">Login items & Run keys</p>
        </div>
        <ShieldCheck className="text-mint-200" />
      </div>
      <div className="space-y-2 max-h-[520px] overflow-y-auto scroll-thin">
        {startupItems.map((item) => (
          <div
            key={item.path + item.name}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2"
          >
            <div>
              <p className="text-sm font-semibold">{item.name}</p>
              <p className="text-xs text-slate-400">
                {item.kind} • {item.path}
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-600 bg-midnight-800"
                checked={item.enabled}
                onChange={(e) => onToggle(item, e.target.checked)}
              />
              {item.enabled ? "Enabled" : "Disabled"}
            </label>
          </div>
        ))}
      </div>
    </div>

    <div className="grid-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">Security posture</p>
          <p className="text-lg font-semibold">{security?.score ?? "—"}/100</p>
        </div>
        <button
          onClick={onRefreshSecurity}
          className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
        >
          Refresh
        </button>
      </div>
      <div className="space-y-2">
        <StatusPill ok={security?.firewall_enabled !== false} label="Firewall" />
        <StatusPill ok={security?.defender_enabled !== false} label="Realtime protection" />
        <StatusPill ok={security?.gatekeeper_enabled !== false} label="Gatekeeper" />
      </div>
      <div className="space-y-2">
        {(security?.suspicious ?? []).map((finding, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm text-amber-100"
          >
            {finding.message}
            {finding.path && (
              <p className="text-xs text-amber-200/80 truncate">{finding.path}</p>
            )}
          </div>
        ))}
        {security && security.suspicious.length === 0 && (
          <p className="text-sm text-slate-400">No suspicious items spotted.</p>
        )}
      </div>
    </div>
  </div>
);

type SettingsProps = {
  settings: SettingsProfile | null;
  setSettings: Dispatch<SetStateAction<SettingsProfile | null>>;
  onApply: () => void;
  onExport: () => void;
  onImport: (path: string) => void;
  onCheckUpdates: () => void;
  updateAvailable: { available: boolean; remote?: string; current?: string; message?: string } | null;
  updateChecking: boolean;
};

const SettingsPanel = ({
  settings,
  setSettings,
  onApply,
  onExport,
  onImport,
  onCheckUpdates,
  updateAvailable,
  updateChecking,
}: SettingsProps) => {
  const [importPath, setImportPath] = useState("");
  if (!settings) {
    return <p className="text-slate-400">Loading settings…</p>;
  }
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <div className="grid-card p-5 space-y-3">
        <p className="text-lg font-semibold">Thresholds</p>
        <div className="space-y-3 text-sm">
          <NumberField
            label="Temp alert (GB)"
            value={settings.temp_max_gb}
            onChange={(v) => setSettings({ ...settings, temp_max_gb: v })}
          />
          <NumberField
            label="Big file min (MB)"
            value={settings.big_file_min_size_mb}
            onChange={(v) => setSettings({ ...settings, big_file_min_size_mb: v })}
          />
          <NumberField
            label="Big file age (days)"
            value={settings.big_file_min_age_days}
            onChange={(v) => setSettings({ ...settings, big_file_min_age_days: v })}
          />
          <NumberField
            label="Monitor interval (sec)"
            value={settings.monitor_interval_secs}
            onChange={(v) => setSettings({ ...settings, monitor_interval_secs: v })}
          />
          <NumberField
            label="Spike CPU (%)"
            value={settings.spike_cpu_percent}
            onChange={(v) => setSettings({ ...settings, spike_cpu_percent: v })}
          />
          <NumberField
            label="Spike memory (GB)"
            value={settings.spike_memory_gb}
            onChange={(v) => setSettings({ ...settings, spike_memory_gb: v })}
          />
          <ToggleRow
            label="Background scans"
            description="Keep resource + security monitors running from the tray."
            checked={settings.background_scans}
            onChange={(checked) => setSettings({ ...settings, background_scans: checked })}
          />
          <ToggleRow
            label="Keep tray icon"
            description="Stay accessible in the tray when window is closed."
            checked={settings.tray_enabled}
            onChange={(checked) => setSettings({ ...settings, tray_enabled: checked })}
          />
          <ToggleRow
            label="Check for updates on launch"
            description="Fetch latest MintSprint version and alert if newer."
            checked={settings.check_updates_on_launch}
            onChange={(checked) => setSettings({ ...settings, check_updates_on_launch: checked })}
          />
        </div>
        <button
          onClick={onApply}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-mint-400 to-emerald-500 text-midnight-900 font-semibold"
        >
          Save profile
        </button>
      </div>
      <div className="grid-card p-5 space-y-3">
        <p className="text-lg font-semibold">Profile export / import</p>
        <button
          onClick={onExport}
          className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
        >
          Export JSON to config dir
        </button>
        <div className="flex gap-2 items-center">
          <input
            className="flex-1 rounded-lg bg-midnight-800 border border-white/10 px-3 py-2 text-sm"
            placeholder="Import from path"
            value={importPath}
            onChange={(e) => setImportPath(e.target.value)}
          />
          <button
            onClick={() => onImport(importPath)}
            className="px-3 py-2 rounded-xl bg-mint-500/20 border border-mint-400/40 text-sm"
          >
            Import
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Profiles are validated and stored in your user config directory.
        </p>
        <div className="border-t border-white/5 pt-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Updates</p>
            <button
              onClick={onCheckUpdates}
              className="px-3 py-2 rounded-xl bg-mint-500/20 border border-mint-400/40 text-sm"
            >
              {updateChecking ? "Checking…" : "Check now"}
            </button>
          </div>
          {updateAvailable && (
            <p className="text-xs text-slate-400 mt-1">
              {updateAvailable.message}
              {updateAvailable.remote && updateAvailable.current
                ? ` (local ${updateAvailable.current} → remote ${updateAvailable.remote})`
                : ""}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

const StatusPill = ({ ok, label }: { ok: boolean | undefined; label: string }) => (
  <div
    className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs ${ok ? "border-mint-400/30 text-mint-100 bg-mint-500/10" : "border-amber-400/40 text-amber-100 bg-amber-500/10"
      }`}
  >
    <span className="h-2 w-2 rounded-full bg-current" /> {label}
  </div>
);

const NumberField = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) => (
  <label className="flex flex-col gap-1">
    <span className="text-xs text-slate-400">{label}</span>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-lg bg-midnight-800 border border-white/10 px-3 py-2"
    />
  </label>
);

const ToggleRow = ({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2">
    <div>
      <p className="text-sm font-semibold">{label}</p>
      {description && <p className="text-xs text-slate-400">{description}</p>}
    </div>
    <input
      type="checkbox"
      className="h-4 w-4 mt-1 rounded border-slate-600 bg-midnight-800"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
);

const UpdatePopup = ({
  info,
  onDismiss,
  onOpen,
}: {
  info: { available: boolean; remote?: string; current?: string; message?: string };
  onDismiss: () => void;
  onOpen: () => void;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="fixed bottom-4 right-4 z-50 w-96 glass border border-mint-400/40 shadow-glow rounded-2xl p-4"
  >
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-white">Update available</p>
        <p className="text-xs text-slate-300">
          {info.message || "A newer version is ready."}
          {info.current && info.remote ? ` (${info.current} → ${info.remote})` : ""}
        </p>
        <div className="flex gap-2 mt-3">
          <button
            onClick={onOpen}
            className="px-3 py-2 rounded-xl bg-gradient-to-r from-mint-400 to-emerald-500 text-midnight-900 text-sm font-semibold"
          >
            Open downloads
          </button>
          <button
            onClick={onDismiss}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  </motion.div>
);

const compareVersions = (a: string, b: string) => {
  const pa = a.split(".").map((n) => parseInt(n, 10));
  const pb = b.split(".").map((n) => parseInt(n, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
};

export default App;

type TempCategory = {
  key: string;
  label: string;
  items: TempCandidate[];
};

const groupTempCategories = (items: TempCandidate[]): TempCategory[] => {
  const buckets = new Map<string, TempCategory>();
  items.forEach((item) => {
    const key = classifyTemp(item.path);
    const label = bucketLabel(key);
    if (!buckets.has(key)) {
      buckets.set(key, { key, label, items: [] });
    }
    buckets.get(key)?.items.push(item);
  });
  return Array.from(buckets.values());
};

const classifyTemp = (path: string) => {
  const lower = path.toLowerCase();
  if (lower.includes("cache")) return "cache";
  if (lower.includes("temp") || lower.includes("/tmp") || lower.includes("\\tmp")) return "temp";
  if (lower.includes("log")) return "logs";
  return "other";
};

const bucketLabel = (key: string) => {
  switch (key) {
    case "cache":
      return "Caches";
    case "temp":
      return "Temp";
    case "logs":
      return "Logs";
    default:
      return "Other";
  }
};
