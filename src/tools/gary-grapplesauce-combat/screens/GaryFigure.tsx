import { useId, useLayoutEffect, useRef } from "react";
import { poseAt, timing, type Pose } from "../rules/poses";
import type { Reaction, Stance } from "../rules/reactions";
import { stage } from "../figure/stage";

function Spark({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${r / 20})`}
      d="M0 -24 Q3 -3 20 0 Q3 3 0 24 Q-3 3 -20 0 Q-3 -3 0 -24"
      fill="#ffdf92"
      stroke="#714323"
      strokeWidth="1.6"
    />
  );
}

export function GaryFigure({
  source,
  texture,
  stance,
  from,
  otherHand,
  action,
  progress,
  portrait,
  large,
  still,
}: {
  source: string;
  texture: ImageData | null;
  stance: Stance;
  from?: Pose;
  otherHand?: boolean;
  action: Reaction | null;
  progress: number;
  portrait: boolean;
  large: boolean;
  still: boolean;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const host = useRef<HTMLDivElement>(null);
  const painter = useRef<ReturnType<typeof stage>>(undefined);
  useLayoutEffect(() => {
    if (!texture || !host.current) return;
    const instance = stage(host.current, texture, portrait, large, still);
    painter.current = instance;
    return () => {
      instance?.dispose();
      painter.current = undefined;
    };
  }, [texture, portrait, large, still]);
  useLayoutEffect(() => {
    painter.current?.render(poseAt(stance, action, progress, from, otherHand));
  }, [stance, from, otherHand, action, progress, texture, portrait, large, still]);

  const view = portrait ? "288 -7 328 328" : "0 0 896 1200";
  const wave = action ? Math.sin(progress * Math.PI) : 0;
  const impact =
    action === "punch" ? Math.max(0, 1 - Math.abs(progress - timing.punch.peak) * 11) : 0;
  const aura =
    action === "hurt" ? "#cf5144" : action === "recover" ? "#87d69b" : "#e2b969";
  return (
    <div className="relative size-full overflow-hidden" aria-hidden="true">
      <svg
        viewBox={view}
        className="absolute inset-0 block size-full"
        data-stance={stance}
        data-reaction={action ?? "idle"}
      >
        <defs>
          <radialGradient id={id + "-light"} cx=".44" cy=".3" r=".71">
            <stop stopColor="#785137" />
            <stop offset=".66" stopColor="#32221d" />
            <stop offset="1" stopColor="#171311" />
          </radialGradient>
          <radialGradient id={id + "-floor"}>
            <stop stopColor="#0f0806" stopOpacity=".94" />
            <stop offset=".7" stopColor="#0f0806" stopOpacity=".72" />
            <stop offset="1" stopColor="#0f0806" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id + "-shine"}>
            <stop stopColor={aura} stopOpacity=".9" />
            <stop offset="1" stopColor={aura} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="-10" width="896" height="1220" fill={`url(#${id}-light)`} />
        {!portrait && (
          <>
            <g fill="none" stroke="#b48750" opacity=".55">
              <circle cx="448" cy="456" r="369" strokeWidth="2" />
              <circle cx="448" cy="456" r="381" />
              {large &&
                [0, 90, 180, 270].map((angle) => (
                  <g key={angle} transform={`rotate(${angle} 448 456)`}>
                    <path d="M424 81l24 -15 24 15 -24 15Z" strokeWidth="2" />
                    <path d="M436 81l12 -7 12 7 -12 7Z" fill="#d8a96c" />
                    <path d="M375 86l-4 -15 M521 86l4 -15" strokeWidth="3" />
                  </g>
                ))}
              <ellipse cx="448" cy="1135" rx="365" ry="50" strokeWidth="2" />
            </g>
            <ellipse cx="448" cy="1149" rx="393" ry="49" fill={`url(#${id}-floor)`} />
          </>
        )}
        {action && (
          <circle
            cx="451"
            cy={portrait ? 155 : 455}
            r={portrait ? 230 : 541}
            opacity={wave * 0.43 + impact * 0.13}
            fill={`url(#${id}-shine)`}
          />
        )}
        <image className="gary-loading" href={source} width="896" height="1200" />
      </svg>
      <div
        ref={host}
        className="absolute inset-0"
        style={{
          opacity: stance === "hidden" ? 0.38 : 1,
          filter:
            stance === "stone"
              ? "grayscale(1)"
              : stance === "down"
                ? "saturate(.48)"
                : stance === "bloodied"
                  ? "sepia(.15) saturate(1.18)"
                  : undefined,
        }}
      />
      <svg viewBox={view} className="absolute inset-0 block size-full">
        {(stance === "dazed" || action === "stagger") && (
          <g transform={`rotate(${wave * 9} 450 64)`}>
            <Spark x={355} y={87} r={21} />
            <Spark x={464} y={33} r={15} />
            <Spark x={571} y={58} r={24} />
          </g>
        )}
        {stance === "sick" && (
          <g fill="#bfd87c" stroke="#415c27" strokeWidth="2">
            <circle cx="347" cy="94" r="12" />
            <circle cx="355" cy="59" r="7" />
            <circle cx="544" cy="89" r="9" />
          </g>
        )}
        {stance === "charmed" && (
          <path fill="#f59391" d="M545 76C502 52 533 30 545 49C561 31 584 54 545 76Z" />
        )}
        {action === "recover" && (
          <g opacity={wave} fill="#b8fac6" transform={`translate(0 ${-55 * progress})`}>
            <path d="M549 107h14v16h16v14h-16v16h-14v-16h-16v-14h16Z" />
            <Spark x={360} y={153} r={17} />
            <Spark x={605} y={310} r={27} />
          </g>
        )}
        {impact > 0 && (
          <g
            opacity={impact}
            transform={
              (otherHand ? "translate(902 0) scale(-1 1) " : "") +
              (portrait ? "translate(365 160) scale(.52)" : "translate(401 188)")
            }
            fill="#ffe8a3"
          >
            {[-63, -38, -11, 18, 46, 68].map((angle, i) => (
              <path
                key={angle}
                transform={`rotate(${angle}) translate(${-107 - 58 * (1 - impact)} 0)`}
                d={`M0 -5 Q-9 0 0 5 L${-(i % 2 ? 46 : 91) * impact} 0Z`}
              />
            ))}
            <Spark x={-134} y={-86} r={16} />
            <Spark x={-105} y={98} r={10} />
          </g>
        )}
      </svg>
    </div>
  );
}
