import axios from 'axios';
import { API_URL } from '../../Constants';
import { setupAxios } from '../auth/core/setupAxios';

const activityAxios = axios.create();
setupAxios(activityAxios);

export type ActivityType = 'LOGIN' | 'LOGIN_FAILED' | 'LOGOUT' | 'PAGE_VIEW' | 'VISIT' | 'ACTION' | 'ACCESS_DENIED' | 'ERROR' | 'SECURITY';
export type ActivitySeverity = 'INFO' | 'NOTICE' | 'WARNING' | 'CRITICAL';

export interface ActivityEntry {
  id: number;
  at: string;
  type: ActivityType;
  severity: ActivitySeverity;
  userLogin?: string | null;
  userName?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  method?: string | null;
  path?: string | null;
  status?: number | null;
  detail?: string | null;
}

export interface OnlinePerson {
  signedIn: boolean;
  name: string;
  login?: string | null;
  path?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  since: string;
  lastSeen: string;
}

export interface ActivitySummary {
  online: OnlinePerson[];
  visitorsOnline: number;
  membersOnline: number;
  today: { visitors: number; members: number; signIns: number; failedSignIns: number; actions: number; warnings: number; critical: number };
  generatedAt: string;
}

export interface ActivityFilters {
  search?: string;
  /** VIEWS, SIGN_IN, ACTION, ACCESS_DENIED, ERROR, SECURITY, LOGIN_FAILED */
  type?: string;
  /** ATTENTION (warning + critical), CRITICAL, WARNING, NOTICE, INFO */
  severity?: string;
  user?: string;
  from?: string;
  to?: string;
}

// ---- reported by every page (failures are ignored: tracking must never get in the way)

export function reportView(path: string) {
  activityAxios.post(`${API_URL}/activity/view`, { path }).catch(() => {});
}

export function reportPing(path: string) {
  activityAxios.post(`${API_URL}/activity/ping`, { path }).catch(() => {});
}

/** Call before the token is removed, so the server knows who signed out */
export function reportLogout() {
  return activityAxios.post(`${API_URL}/activity/logout`).catch(() => {});
}

// ---- admin

export function getActivity(page = 0, size = 25, filters: ActivityFilters = {}) {
  const params: Record<string, string | number> = { page, size };
  Object.entries(filters).forEach(([k, v]) => {
    if (v != null && String(v).trim() !== '') params[k] = String(v).trim();
  });
  return activityAxios
    .get<{ content: ActivityEntry[]; totalElements: number; totalPages: number }>(`${API_URL}/admin/activity`, { params })
    .then((r) => r.data);
}

export function getActivitySummary() {
  return activityAxios.get<ActivitySummary>(`${API_URL}/admin/activity/summary`).then((r) => r.data);
}
