import { idlePose, type Pose } from "../rules/poses";
import type { GaryCondition } from "../rules/reactions";

// Idle changes only the painted surface. Never send the whole sheet through
// React on a timer, and give slower software renderers a longer rest per frame.
export function breathe(
  target: HTMLElement,
  health: GaryCondition,
  large: boolean,
  draw: (pose: Pose) => void,
) {
  let visible = false;
  let request: number | undefined;
  let due = 0;
  let cost = 0;
  let seconds = 0;
  let last = 0;
  // 20 fps on the small canvas divides evenly into 60 and 120 Hz.
  const interval = 1000 / (large ? 15 : 20);
  const dialog = target.closest("dialog");
  const paused = () =>
    !visible || document.hidden || document.querySelector("dialog[open]") !== dialog;

  function stop() {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
  }
  function frame(now: number) {
    // Allow for the display timestamp rounding down by a millisecond.
    if (now + 1 < due) {
      request = requestAnimationFrame(frame);
      return;
    }
    request = undefined;
    if (paused()) return;
    const start = performance.now();
    seconds += Math.min(now - last, 320) / 1000;
    last = now;
    draw(idlePose(health, seconds));
    // Aim to spend at most a tenth of the interval drawing. Smooth out
    // isolated stalls and skip missed frames instead of racing to catch up.
    cost += (Math.min(performance.now() - start, 32) - cost) * 0.2;
    const step = Math.max(interval, cost * 10);
    due = Math.max(due + step, now + step / 2);
    request = requestAnimationFrame(frame);
  }
  function sync() {
    if (paused()) {
      stop();
    } else if (request === undefined) {
      last = performance.now();
      due = last + interval;
      request = requestAnimationFrame(frame);
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    sync();
  });
  observer.observe(target);
  // Drawer portals unmount on close. A queued toggle event on a detached
  // dialog never reaches the document, so also watch the portal boundary.
  const portals = new MutationObserver(sync);
  portals.observe(document.body, { childList: true });
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("toggle", sync, true);
  return () => {
    stop();
    observer.disconnect();
    portals.disconnect();
    document.removeEventListener("visibilitychange", sync);
    document.removeEventListener("toggle", sync, true);
  };
}
