/**
 * Courtesy lock for a private client preview. Not security: the code ships in the bundle.
 * Change the landing code here only.
 */
export const LANDING_PASSCODE = '0014';
const LANDING_KEY = 'os-landing-unlocked';

/**
 * The members' demo app (iframe at /demo/objective-specimen-b9f04eec/) runs its own lock.
 * Its source (os-demo/app/src/lib/passcode.ts) stores sessionStorage['os-demo-unlocked'] = '0014'.
 * Same origin, same tab, so writing that key here lets the iframe skip its own passcode.
 */
export const DEMO_UNLOCK_KEY = 'os-demo-unlocked';
export const DEMO_UNLOCK_VALUE = '0014';

function safeGet(k: string) {
  try {
    return window.sessionStorage.getItem(k);
  } catch {
    return null;
  }
}
function safeSet(k: string, v: string) {
  try {
    window.sessionStorage.setItem(k, v);
  } catch {
    /* storage unavailable: user re-enters the code next visit */
  }
}

export function isUnlocked() {
  return safeGet(LANDING_KEY) === LANDING_PASSCODE;
}

export function rememberUnlock() {
  safeSet(LANDING_KEY, LANDING_PASSCODE);
  unlockDemoIframe();
}

export function unlockDemoIframe() {
  safeSet(DEMO_UNLOCK_KEY, DEMO_UNLOCK_VALUE);
}
