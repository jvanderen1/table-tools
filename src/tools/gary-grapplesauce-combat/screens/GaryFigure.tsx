import { useId } from "react";
import { poseAt } from "../rules/poses";
import type { Reaction, Stance } from "../rules/reactions";

// Silhouettes and joint centres follow the 896 × 1200 front drawing. The same
// texture is shared by every joint. Overlap at the elbow keeps the wrap attached.
const masks = {
  legs: "M274 596Q427 626 632 579L633 645Q666 734 661 822L665 898L653 945Q678 992 647 1016L669 1063L675 1087Q706 1132 699 1158Q648 1183 613 1169L545 1126L545 1078L525 1010Q499 990 503 960L495 919L455 819L411 919L405 964Q411 989 386 1004L378 1065L372 1133L301 1173Q258 1175 221 1157Q214 1120 259 1086L273 1044L268 1007Q237 984 253 953L241 897L246 795L259 711L276 648Z",
  chest:
    "M386 197L520 201Q539 221 558 214Q583 239 610 242L649 264L677 266L655 269L673 278L639 274L651 284L616 284L577 338Q633 387 619 470L627 520L629 579L635 591L638 642Q627 690 490 701L446 704L430 694Q302 688 269 648L272 584L279 578Q267 551 288 490L273 437L258 374L295 293L261 285L249 295L247 280L207 311L220 293L203 296L231 280L266 255L309 238L343 213L361 215L373 197Z",
  head: "M387 214L383 189Q367 170 370 148Q372 129 385 144C376 59 437 38 478 56Q527 72 521 141Q536 125 536 150Q536 174 522 190L519 213Q502 256 455 255Q411 255 387 214Z",
  left: "M200 358Q207 301 265 281Q338 297 311 386Q292 399 281 451L257 489C231 549 154 566 134 521Q124 500 156 450L164 413L194 371Z",
  right:
    "M586 347Q596 288 643 277Q704 299 711 368L733 398L747 449Q774 490 761 511C750 545 716 550 687 527Q668 511 650 482Q637 449 628 399Z",
  forearm:
    "M114 531C125 487 148 456 183 456C229 456 246 493 235 525L222 570L203 615L208 635L193 683L209 751Q213 782 189 776Q179 798 152 797L130 800L110 789L99 768L90 770L96 699L87 691L96 630L89 637L105 596L114 531Z",
  otherForearm:
    "M676 568C665 523 653 487 679 466Q698 449 728 459C760 470 779 506 789 544L799 588L812 596L805 604L814 659L810 688L821 766L811 759L802 790L773 799L735 792L724 778L709 775L701 765L703 730L715 676L700 624L706 616L676 568Z",
};
type Part = keyof typeof masks;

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
  stance,
  action,
  progress,
  portrait = false,
}: {
  source: string;
  stance: Stance;
  action: Reaction | null;
  progress: number;
  portrait?: boolean;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const url = (part: string) => `url(#${id}-${part})`;
  const joint = (part: Part) => (
    <g
      clipPath={url(part)}
      mask={part === "forearm" || part === "otherForearm" ? url("elbow") : undefined}
    >
      <use href={`#${id}-painting`} />
    </g>
  );
  const p = poseAt(stance, action, progress);
  const shoulder = `rotate(${p.left} 263 354)`;
  const farShoulder = `rotate(${-p.right} 640 352)`;
  const wave = Math.sin(progress * Math.PI);
  const aura =
    action === "hurt" ? "#cf5144" : action === "recover" ? "#87d69b" : "#e2b969";
  const dazed = stance === "dazed" || action === "stagger";
  return (
    <svg
      aria-hidden="true"
      viewBox={portrait ? "288 -7 328 328" : "0 0 896 1200"}
      xmlns="http://www.w3.org/2000/svg"
      className="block size-full"
      data-stance={stance}
      data-reaction={action ?? "idle"}
    >
      <defs>
        <image href={source} id={`${id}-painting`} width="896" height="1200" />
        {Object.entries(masks).map(([part, d]) => (
          <clipPath key={part} id={`${id}-${part}`}>
            <path d={d} />
          </clipPath>
        ))}
        {!portrait && (
          <>
            <linearGradient
              id={`${id}-blend`}
              gradientUnits="userSpaceOnUse"
              x1="0"
              x2="0"
              y1="457"
              y2="511"
            >
              <stop stopColor="white" stopOpacity=".62" />
              <stop offset="1" stopColor="white" />
            </linearGradient>
            <mask
              id={`${id}-elbow`}
              maskUnits="userSpaceOnUse"
              x="70"
              y="450"
              width="760"
              height="360"
            >
              <rect x="70" y="450" width="760" height="360" fill={url("blend")} />
            </mask>
          </>
        )}
        <radialGradient id={`${id}-light`} cx=".44" cy=".3" r=".71">
          <stop stopColor="#785137" />
          <stop offset=".66" stopColor="#32221d" />
          <stop offset="1" stopColor="#171311" />
        </radialGradient>
        <linearGradient id={`${id}-neck`} x2="0" y2="1">
          <stop stopColor="#583728" />
          <stop offset="1" stopColor="#291912" />
        </linearGradient>
        <radialGradient id={`${id}-shine`}>
          <stop stopColor={aura} stopOpacity=".9" />
          <stop offset="1" stopColor={aura} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="-10" width="896" height="1220" fill={url("light")} />
      {!portrait && (
        <>
          <g fill="none" stroke="#b48750" opacity=".55">
            <circle cx="448" cy="456" r="369" strokeWidth="2" />
            <circle cx="448" cy="456" r="381" />
            <ellipse cx="448" cy="1127" rx="375" ry="48" strokeWidth="2" />
          </g>
          <ellipse cx="448" cy="1144" rx="344" ry="37" fill="#0e0b09" opacity=".8" />
        </>
      )}
      {action && (
        <circle
          cx="451"
          cy={portrait ? 155 : 455}
          r={portrait ? 230 : 541}
          opacity={wave * 0.67}
          fill={url("shine")}
        />
      )}
      <g
        opacity={stance === "hidden" ? 0.38 : 1}
        style={{
          filter:
            stance === "stone"
              ? "grayscale(1)"
              : stance === "down"
                ? "saturate(.48)"
                : undefined,
        }}
      >
        {!portrait && joint("legs")}
        <g transform={`rotate(${p.torso} 450 ${portrait ? 310 : 628})`}>
          {!portrait && (
            <>
              <g transform={shoulder}>{joint("left")}</g>
              <g transform={farShoulder}>{joint("right")}</g>
            </>
          )}
          {joint("chest")}
          <path d="M389 195L519 198L507 240Q452 278 399 235Z" fill={url("neck")} />
          <g transform={`translate(0 ${p.nod}) rotate(${p.head} 455 239)`}>
            {joint("head")}
            <g opacity={p.eyes}>
              <path d="M410 142Q424 122 441 136L441 143Q427 150 410 142" fill="#be8e6d" />
              <path d="M469 137Q482 122 501 141Q487 148 470 142Z" fill="#885e48" />
              <path
                d="M411 139Q427 145 440 138M470 138Q486 144 501 139"
                fill="none"
                stroke="#38241d"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>
            {stance === "bloodied" && (
              <path d="M396 155L421 171L403 165L411 175Z" fill="#90382f" />
            )}
            {stance === "sick" && (
              <g fill="#bfd87c" stroke="#415c27" strokeWidth="2">
                <circle cx="367" cy="98" r="12" />
                <circle cx="355" cy="63" r="7" />
                <circle cx="533" cy="85" r="9" />
              </g>
            )}
            {stance === "charmed" && (
              <path
                fill="#f59391"
                d="M530 76C487 52 518 30 530 49C546 31 569 54 530 76Z"
              />
            )}
          </g>
          {!portrait && (
            <>
              <g transform={farShoulder}>
                <g transform={`rotate(${p.otherElbow} 708 505)`}>
                  {joint("otherForearm")}
                </g>
              </g>
              <g transform={shoulder}>
                <g
                  transform={`rotate(${-p.elbow} 194 505) translate(194 505) scale(${p.reach}) translate(-194 -505)`}
                >
                  {joint("forearm")}
                </g>
              </g>
            </>
          )}
        </g>
      </g>
      {dazed && (
        <g transform={`rotate(${wave * 12} 450 78)`}>
          <Spark x={364} y={86} r={21} />
          <Spark x={468} y={38} r={15} />
          <Spark x={543} y={78} r={24} />
        </g>
      )}
      {action === "recover" && (
        <g opacity={wave} fill="#b8fac6" transform={`translate(0 ${-55 * progress})`}>
          <path d="M549 107h14v16h16v14h-16v16h-14v-16h-16v-14h16Z" />
          <Spark x={360} y={153} r={17} />
          <Spark x={605} y={310} r={27} />
        </g>
      )}
      {action === "punch" && (
        <g
          fill="none"
          opacity={wave}
          stroke="#ffe2a9"
          strokeWidth="6"
          strokeLinecap="round"
        >
          <path d={portrait ? "M340 188Q320 99 394 52" : "M83 576Q100 285 383 239"} />
          <path
            strokeWidth="2.5"
            d={portrait ? "M321 173Q314 123 340 85" : "M59 558Q84 376 202 289"}
          />
        </g>
      )}
    </svg>
  );
}
