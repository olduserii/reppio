export type AppTab = 'mini' | 'login' | 'panel' | 'install' | 'arch';
export type ThemeMode = 'dark' | 'light';

export interface CatalogApp {
  id: string;
  name: string;
  alias: string;
  category: string;
  version: string;
  size: number;
  ios: string;
  date: string;
  icon: string;
  source: 'store' | 'local';
  bundle: string;
}

export interface CatalogSnapshot {
  release: string;
  apps: Record<string, CatalogApp>;
}

export interface OrderRecord {
  id: number;
  uid: number;
  tg_id: number;
  handle: string;
  appId: string;
  title: string;
  bundle: string;
  version: string;
  icon: string;
  price: number;
  created: number;
  expires: number;
  completedAt: number | null;
  refunded: number | null;
  installToken: string;
}

export interface LedgerRecord {
  id: number;
  uid: number;
  tg_id: number;
  delta: number;
  kind: 'topup' | 'purchase' | 'refund' | 'admin';
  note: string;
  stamp: number;
}

export interface MemberRecord {
  uid: number;
  tg_id: number;
  handle: string;
  display: string;
  balance: number;
  devices: number;
  purchases: number;
  downloads: number;
  active: boolean;
  seen: number;
}

export interface SessionPolicy {
  n: number;
  unit: 'months' | 'days';
}

export interface BotSettings {
  name: string;
  support: string;
  defaultPrice: number;
  live: boolean;
  sales: boolean;
}

export interface RepoEntry {
  path: string;
  name: string;
  type: 'file' | 'dir';
  size?: number;
  lines?: number;
  ext?: string;
}

export interface RepoTreeResponse {
  root: string;
  fileCount: number;
  goFiles: number;
  webFiles: number;
  totalBytes: number;
  entries: RepoEntry[];
}

export interface RepoFileResponse {
  path: string;
  size: number;
  lines?: number;
  binary: boolean;
  content: string;
}

export interface AuditResponse {
  clean: boolean;
  scannedFiles: number;
  totalFiles: number;
  findingsCount: number;
  findings: Array<{path: string; line: number; rule: string}>;
  targetPort: number;
  singleBinary: boolean;
  pythonRemoved: boolean;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} ГБ`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} МБ`;
  return `${Math.round(bytes / 1024)} КБ`;
}

export function formatDate(unixSeconds: number): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(unixSeconds * 1000));
}

export function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
