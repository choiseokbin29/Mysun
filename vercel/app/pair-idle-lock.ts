import {safeLocal} from './safe-storage';

export const lockOptions = [0, 1, 3, 5, 10, 30] as const;
export const lockMinutesKey = 'pair-lock-minutes';
export const lockChangeEvent = 'pair-lock-time-changed';

export function readLockMinutes() {
  const value = Number(safeLocal.getItem(lockMinutesKey));
  return lockOptions.find(minutes => minutes === value) ?? 0;
}

export function watchIdleLock(onLock: () => void) {
  let lastActivity = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;

  function check() {
    clearTimeout(timer);
    if (expired) return;
    const minutes = readLockMinutes();
    if (!minutes) return;
    const remaining = minutes * 60_000 - (Date.now() - lastActivity);
    if (remaining <= 0) {
      expired = true;
      onLock();
      return;
    }
    timer = setTimeout(check, remaining);
  }

  function activity() {
    const minutes = readLockMinutes();
    if (minutes && Date.now() - lastActivity >= minutes * 60_000) {
      check();
      return;
    }
    lastActivity = Date.now();
    check();
  }

  function settingsChanged() {
    lastActivity = Date.now();
    check();
  }

  function syncSettings(event: StorageEvent) {
    if (event.key === lockMinutesKey) settingsChanged();
  }

  const events = ['pointerdown', 'keydown', 'input', 'touchstart', 'scroll'];
  const options = {passive: true, capture: true};
  for (const event of events) window.addEventListener(event, activity, options);
  window.addEventListener(lockChangeEvent, settingsChanged);
  window.addEventListener('storage', syncSettings);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  check();

  return () => {
    clearTimeout(timer);
    for (const event of events) window.removeEventListener(event, activity, true);
    window.removeEventListener(lockChangeEvent, settingsChanged);
    window.removeEventListener('storage', syncSettings);
    window.removeEventListener('pageshow', check);
    document.removeEventListener('visibilitychange', check);
  };
}
