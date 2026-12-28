import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { DiceBox } from "@3d-dice/dice-box-threejs/src/DiceBox.js";
import { cx } from "../lib/cx";
import { diceBoxNotation, type DieFace } from "./diceGeometry";

import { loadDiceBox } from "./diceEngine";

type SettledDie = {
  position: { x: number; y: number; z: number };
  quaternion: { x: number; y: number; z: number; w: number };
};

/** The physics sleep can lag long after a die looks still. Watch the meshes. */
function watchUntilStill(box: { diceList?: SettledDie[] }, onSettle: () => void) {
  let last = "";
  let stableFor = 0;
  let previous = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    try {
      const dice = box.diceList ?? [];
      const dt = now - previous;
      previous = now;
      if (dice.length > 0) {
        const pose = dice
          .map((die) =>
            [
              die.position.x,
              die.position.y,
              die.position.z,
              die.quaternion.x,
              die.quaternion.y,
              die.quaternion.z,
              die.quaternion.w,
            ]
              .map((part) => part.toFixed(0))
              .join(","),
          )
          .join("|");
        if (pose === last) stableFor += dt;
        else {
          stableFor = 0;
          last = pose;
        }
        if (stableFor >= 280) {
          onSettle();
          return;
        }
      }
    } catch {
      // Keep waiting. The fallback reveals the total if a mesh has no pose.
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

export type DiceThrow = {
  id: string;
  label: string;
  total: number;
  result?: string;
  flag?: "crit" | "miss" | "fail";
  faces: DieFace[];
};

/**
 * Physics dice from `@3d-dice/dice-box-threejs`. That build can be told which
 * face to land on. `@3d-dice/dice-box` cannot, so the pictured number would
 * drift from the log. The floor is hidden so the dice cross the sheet.
 * The overlay never takes clicks: they pass through to the sheet. Escape,
 * the hold timer, or the next roll clears them.
 */
export function DiceShow({
  roll,
  holdMs,
  onDismiss,
  onSettled,
}: {
  roll: DiceThrow | null;
  /** Milliseconds to linger. Null stays until dismissed or the next roll. */
  holdMs: number | null;
  onDismiss: () => void;
  /** Fired once the thrown dice have stopped, or the scene cannot show them. */
  onSettled?: (id: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const boxRef = useRef<{
    box: DiceBox;
    ready: Promise<void>;
    resize: ResizeObserver;
  } | null>(null);
  const onSettledRef = useRef(onSettled);
  useEffect(() => {
    onSettledRef.current = onSettled;
  });
  const [settledId, setSettledId] = useState<string | null>(null);
  const rollId = roll?.id ?? null;
  const notation = roll ? diceBoxNotation(roll.faces) : "";
  const settled = rollId != null && settledId === rollId;

  const dismiss = useCallback(() => {
    const box = boxRef.current?.box;
    if (box?.renderer) box.clearDice();
    onDismiss();
  }, [onDismiss]);

  const linger = holdMs != null && Number.isFinite(holdMs) ? holdMs : null;

  useEffect(() => {
    if (!rollId || linger == null || !settled) return;
    const timer = window.setTimeout(dismiss, linger);
    return () => window.clearTimeout(timer);
  }, [rollId, linger, dismiss, settled]);

  useEffect(() => {
    if (!rollId) return;
    function onKey(event: KeyboardEvent) {
      if (
        event.key !== "Escape" ||
        document.querySelector("dialog[open], [data-dice-tray]:not([inert])")
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [rollId, dismiss]);

  useEffect(() => {
    return () => {
      const scene = boxRef.current;
      boxRef.current = null;
      scene?.resize.disconnect();
      const box = scene?.box;
      if (!box?.renderer) return;
      const renderer = box.renderer;
      // DiceBox can still render from a pending initialization or animation frame.
      box.renderer = {
        render() {},
        dispose() {},
        forceContextLoss() {},
        domElement: renderer.domElement,
      };
      box.setDimensions = () => {};
      box.clearDice();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    if (!rollId || !notation) {
      const box = boxRef.current?.box;
      if (box?.renderer) box.clearDice();
      return;
    }
    let done = false;
    let stopWatching = () => {};
    const stop = () => {
      done = true;
      stopWatching();
      window.clearTimeout(fallback);
    };
    const settle = () => {
      if (done) return;
      stop();
      setSettledId(rollId);
      onSettledRef.current?.(rollId);
    };
    // A cold import shouldn't cost as much time as a whole throw.
    const skip = () => {
      if (done) return;
      settle();
      onDismiss();
    };
    let fallback = window.setTimeout(skip, 1000);
    async function show() {
      if (!boxRef.current) {
        const { DiceBox } = await loadDiceBox();
        const host = stage.current;
        if (done || !host) return;
        const box = new DiceBox(`#${host.id}`, {
          sounds: false,
          shadows: true,
          theme_colorset: "white",
          theme_texture: "",
          theme_material: "plastic",
          theme_surface: "green-felt",
        });
        // DiceBox's resizeWorld installs an anonymous window listener that
        // retains the scene forever. Observe just this stage for its lifetime.
        const resize = new ResizeObserver(() => {
          const canvas = box.renderer?.domElement;
          const x = host.clientWidth;
          const y = host.clientHeight;
          if (canvas && x && y && (canvas.width !== x || canvas.height !== y)) {
            box.setDimensions({ x, y });
          }
        });
        box.resizeWorld = () => resize.observe(host);
        boxRef.current = { box, resize, ready: box.initialize() };
      }
      const { box, ready } = boxRef.current;
      await ready;
      if (done) return;
      window.clearTimeout(fallback);
      fallback = window.setTimeout(settle, 4000);
      if (box.desk) box.desk.visible = false;
      const pending = box.roll(notation);
      stopWatching = watchUntilStill(box, settle);
      await pending;
    }
    // A failed import or scene must not hide the logged number.
    void show().then(settle, skip);
    return stop;
  }, [rollId, notation, onDismiss]);

  if (typeof document === "undefined") return null;
  const showing = Boolean(roll && notation);

  return createPortal(
    <div
      data-dice-show={showing ? "" : undefined}
      style={
        settled && linger !== null
          ? {
              animation: `dice-fade 160ms ease-in ${Math.max(0, linger - 160)}ms forwards`,
            }
          : undefined
      }
      className={cx(
        "pointer-events-none fixed inset-0 z-[45]",
        showing ? "" : "invisible",
      )}
    >
      <div
        ref={stage}
        id="dice-box-stage"
        className="pointer-events-none absolute inset-0 [&_canvas]:pointer-events-none [&_canvas]:h-full [&_canvas]:w-full"
      />
    </div>,
    document.body,
  );
}
