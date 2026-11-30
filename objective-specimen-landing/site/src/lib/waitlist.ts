export const WAITLIST_URL = 'https://rluiyojdvkahfjuugqzt.supabase.co/rest/v1/rpc/os_join_waitlist';
const KEY = 'sb_publishable_NJWZ-zPaMkhomhYT5ZCWFA_j09PJ0bC';

export type JoinResult = { ok: true; specimen_no: number; existing?: boolean } | { ok: false; error: string };

async function post(body: string, withBearer: boolean) {
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
  if (withBearer) headers.Authorization = `Bearer ${KEY}`;
  return fetch(WAITLIST_URL, { method: 'POST', headers, body, mode: 'cors', credentials: 'omit' });
}

/** Joins the waitlist. If the bearer header is rejected (auth error, nothing written), retries with apikey only. */
export async function joinWaitlist(email: string, hp: string): Promise<JoinResult> {
  const body = JSON.stringify({ p_email: email, p_source: 'landing', p_hp: hp });
  let res: Response;
  try {
    res = await post(body, true);
    if (res.status === 401 || res.status === 403) res = await post(body, false);
  } catch {
    return { ok: false, error: 'network' };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* empty */
  }
  if (!res.ok) {
    const msg = (data as { message?: string } | null)?.message ?? `http_${res.status}`;
    return { ok: false, error: msg };
  }
  const d = data as { ok?: boolean; specimen_no?: number; existing?: boolean; error?: string };
  if (d && d.ok && typeof d.specimen_no === 'number') return { ok: true, specimen_no: d.specimen_no, existing: d.existing };
  return { ok: false, error: d?.error ?? 'unknown' };
}

export function friendlyError(code: string) {
  const c = code.toLowerCase();
  if (c === 'network') return 'No connection. Check your signal and try again.';
  if (c.includes('email') || c.includes('invalid')) return 'That email doesn’t look right. Check it and try again.';
  if (c.includes('rate') || c.includes('too many') || c.includes('429')) return 'Easy. Too many tries. Give it a minute.';
  if (c.includes('closed')) return 'The list is closed for now. Follow @objectivespecimen for the next window.';
  return 'Something went wrong on our side. Try again in a moment.';
}

export const pad3 = (n: number) => String(n).padStart(3, '0');
