// A single resume can emit pageshow, visibilitychange and focus, in any order.
// Use one leading notification so saved values refresh before the next input.
const observers = new Set<() => void>();
let lastResume = -Infinity;

function resume() {
  const now = performance.now();
  if (document.hidden || now - lastResume < 250) return;
  lastResume = now;
  for (const notify of observers) notify();
}

function visibility() {
  if (document.hidden) lastResume = -Infinity;
  else resume();
}

export function onForeground(notify: () => void) {
  observers.add(notify);
  if (observers.size === 1) {
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
  }
  return () => {
    observers.delete(notify);
    if (observers.size) return;
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", resume);
    lastResume = -Infinity;
  };
}
