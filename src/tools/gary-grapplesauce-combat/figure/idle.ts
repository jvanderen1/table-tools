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
  let timer: number | undefined;
  let seconds = 0;
  let last = 0;
  const interval = large ? 66 : 170;
  const dialog = target.closest("dialog");
  const paused = () =>
    !visible || document.hidden || document.querySelector("dialog[open]") !== dialog;

  function stop() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  function frame() {
    timer = undefined;
    if (paused()) return;
    const now = performance.now();
    seconds += Math.min(now - last, 320) / 1000;
    last = now;
    draw(idlePose(health, seconds));
    const cost = performance.now() - now;
    const wait = Math.max(interval - cost, cost * (large ? 9 : 25));
    timer = window.setTimeout(frame, wait);
  }
  function sync() {
    if (paused()) {
      stop();
    } else if (timer === undefined) {
      last = performance.now();
      timer = window.setTimeout(frame, interval);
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
