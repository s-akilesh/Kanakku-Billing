import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Activity, AuthStatus, BackupFile, PrintTemplate, SearchHit, User,
  Attachment, Bill, BookResult, CashCount, DueItem, Entry, Load, LoadDetail, Loan, LoanDetail, Party, PartyDetail, Purchase, Rate,
  RateBoardRow, ReportResult, Settings, Summary,
} from '@kanakku/shared';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: false } },
});

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  // Session ended (signed out elsewhere, PIN changed, restore): go back to the sign-in screen.
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('kanakku:signed-out'));
  if (!res.ok) throw new Error((data as { error?: string }).error || res.statusText);
  return data as T;
}

/** Send a file's raw bytes (backup restore, logo). */
export async function uploadRaw<T = unknown>(path: string, file: File): Promise<T> {
  const res = await fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || res.statusText);
  return data as T;
}

export const useAuthStatus = () => useQuery({ queryKey: ['auth'], queryFn: () => api<AuthStatus>('/auth/status'), staleTime: Infinity });
export const useUsers = () => useQuery({ queryKey: ['users'], queryFn: () => api<User[]>('/users') });
export const useActivity = (f: { user?: string; from?: string; to?: string }) =>
  useQuery({ queryKey: ['activity', f], queryFn: () => api<Activity[]>('/activity' + qs(f)) });
export const useBackups = () => useQuery({ queryKey: ['backups'], queryFn: () => api<BackupFile[]>('/backups') });
export const useSearch = (q: string) =>
  useQuery({ queryKey: ['search', q], queryFn: () => api<SearchHit[]>('/search' + qs({ q })), enabled: q.trim().length >= 2, staleTime: 5000 });

const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? '?' + s : '';
};

export const useSummary = () => useQuery({ queryKey: ['summary'], queryFn: () => api<Summary>('/summary') });
export const useParties = () => useQuery({ queryKey: ['parties'], queryFn: () => api<Party[]>('/parties') });
export const useParty = (id?: string) => useQuery({ queryKey: ['party', id], queryFn: () => api<PartyDetail>('/parties/' + id), enabled: !!id });
export const useEntries = (f: { type?: string; q?: string; from?: string; to?: string; party?: string }) =>
  useQuery({ queryKey: ['entries', f], queryFn: () => api<Entry[]>('/entries' + qs(f)) });
export const useEntry = (id?: string) => useQuery({ queryKey: ['entry', id], queryFn: () => api<Entry>('/entries/' + id), enabled: !!id });
export const useDues = (f: { party?: number | null; late?: boolean }) =>
  useQuery({ queryKey: ['dues', f], queryFn: () => api<DueItem[]>('/dues' + qs({ party: f.party, late: f.late ? 1 : undefined })), enabled: f.party !== null });
export const useLoads = (active?: boolean) => useQuery({ queryKey: ['loads', !!active], queryFn: () => api<Load[]>('/loads' + qs({ active: active ? 1 : undefined })) });
export const useLoad = (id?: string) => useQuery({ queryKey: ['load', id], queryFn: () => api<LoadDetail>('/loads/' + id), enabled: !!id });
export const useBills = (q?: string) => useQuery({ queryKey: ['bills', q || ''], queryFn: () => api<Bill[]>('/bills' + qs({ q })) });
export const useBill = (id?: string) => useQuery({ queryKey: ['bill', id], queryFn: () => api<Bill>('/bills/' + id), enabled: !!id });
export const usePurchases = (q?: string) => useQuery({ queryKey: ['purchases', q || ''], queryFn: () => api<Purchase[]>('/purchases' + qs({ q })) });
export const usePurchase = (id?: string) => useQuery({ queryKey: ['purchase', id], queryFn: () => api<Purchase>('/purchases/' + id), enabled: !!id });
export const usePayables = (f: { party?: number | null; late?: boolean }) =>
  useQuery({ queryKey: ['payables', f], queryFn: () => api<DueItem[]>('/payables' + qs({ party: f.party, late: f.late ? 1 : undefined })), enabled: f.party !== null });
export const useAdvances = (party: number | null) =>
  useQuery({ queryKey: ['advances', party], queryFn: () => api<DueItem[]>('/advances' + qs({ party })), enabled: !!party });
export const useLoans = (open?: boolean) => useQuery({ queryKey: ['loans', !!open], queryFn: () => api<Loan[]>('/loans' + qs({ status: open ? 'open' : undefined })) });
export const useLoan = (id?: string) => useQuery({ queryKey: ['loan', id], queryFn: () => api<LoanDetail>('/loans/' + id), enabled: !!id });
export const useBook = (book: string, from: string, to: string) =>
  useQuery({ queryKey: ['book', book, from, to], queryFn: () => api<BookResult>('/book' + qs({ book, from, to })) });
export const useCashCounts = () => useQuery({ queryKey: ['cash-counts'], queryFn: () => api<CashCount[]>('/cash-counts') });
export const useReport = (from: string, to: string) => useQuery({ queryKey: ['reports', from, to], queryFn: () => api<ReportResult>('/reports' + qs({ from, to })) });
export const useRateBoard = () => useQuery({ queryKey: ['rate-board'], queryFn: () => api<RateBoardRow[]>('/rates/board') });
export const useRates = (item?: string) => useQuery({ queryKey: ['rates', item || ''], queryFn: () => api<Rate[]>('/rates' + qs({ item })) });
export const useTemplates = (docType?: string) =>
  useQuery({ queryKey: ['templates', docType || ''], queryFn: () => api<PrintTemplate[]>('/templates' + qs({ doc_type: docType })) });
export const useTemplate = (id?: string) => useQuery({ queryKey: ['template', id], queryFn: () => api<PrintTemplate>('/templates/' + id), enabled: !!id });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
export const useAttachments = (ownerType: string, ownerId?: number | null) =>
  useQuery({ queryKey: ['attachments', ownerType, ownerId], queryFn: () => api<Attachment[]>(`/attachments${qs({ owner_type: ownerType, owner_id: ownerId })}`), enabled: !!ownerId });

/** Any write: call the API, then refresh everything (data set is small). */
export function useSave<TBody = unknown, TRes = { id: number }>() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method = 'POST', body }: { path: string; method?: string; body?: TBody }) => api<TRes>(path, { method, body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export async function uploadFile(ownerType: string, ownerId: number, file: File) {
  const res = await fetch(`/api/attachments${qs({ owner_type: ownerType, owner_id: ownerId, name: file.name })}`, {
    method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file,
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || 'Upload failed');
}
