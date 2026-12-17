/** Plate 05 · 4:3 — Diwali on the balcony: five diyas, two cups, one glittering city. */
import type { ReactElement } from 'react';

const BASE_Y = 506;

const BUILDINGS: Array<{ x: number; w: number; h: number; roof?: 'flat' | 'dome' | 'spire' | 'tank'; lit?: boolean }> = [
  { x: 20, w: 74, h: 112, roof: 'tank', lit: true },
  { x: 102, w: 52, h: 76 },
  { x: 162, w: 84, h: 142, roof: 'dome', lit: true },
  { x: 254, w: 62, h: 96 },
  { x: 324, w: 94, h: 128, roof: 'spire' },
  { x: 426, w: 54, h: 82, lit: true },
  { x: 488, w: 82, h: 154, roof: 'tank' },
  { x: 578, w: 60, h: 104, lit: true },
  { x: 646, w: 88, h: 132 },
  { x: 742, w: 56, h: 92, lit: true },
  { x: 806, w: 74, h: 158, roof: 'spire' },
];

const DIYA_X = [150, 300, 450, 600, 750];
const BALUSTER_X = [36, 112, 188, 264, 340, 416, 492, 568, 644, 720, 796, 862];

export function DiwaliPlate() {
  const balusters = BALUSTER_X.map((x) => (
    <g key={`bal-${x}`}>
      <path className="p-line" d={`M ${x} 512 V612`} />
      <ellipse className="p-thin" cx={x} cy="560" rx="11" ry="19" />
      <circle className="p-thin" cx={x} cy="528" r="5" />
      <circle className="p-thin" cx={x} cy="594" r="5" />
    </g>
  ));

  const fireworks = Array.from({ length: 20 }, (_, i) => {
    const angle = (i / 20) * Math.PI * 2 + 0.12;
    const inner = 26;
    const outer = 72 + ((i * 13) % 38);
    return (
      <g key={`fw-${i}`}>
        <line
          className={i % 3 === 0 ? 'p-gold-line' : 'p-gold-thin'}
          x1={690 + Math.cos(angle) * inner}
          y1={128 + Math.sin(angle) * inner}
          x2={690 + Math.cos(angle) * outer}
          y2={128 + Math.sin(angle) * outer}
        />
        <circle
          className={i % 2 === 0 ? 'p-gold-fill' : 'p-paper'}
          cx={690 + Math.cos(angle) * (outer + 10)}
          cy={128 + Math.sin(angle) * (outer + 10)}
          r={i % 4 === 0 ? 3 : 2}
        />
      </g>
    );
  });

  const stringLights = [0.08, 0.22, 0.38, 0.54, 0.7, 0.86].map((t, i) => {
    const x = 232 * t;
    const y = 40 + 2 * (1 - t) * t * 96 + 48 * t;
    return (
      <g key={`bulb-${i}`}>
        <line className="p-thin" x1={x} y1={y} x2={x} y2={y + 12} />
        <circle className="p-gold-thin" cx={x} cy={y + 20} r="13" />
        <circle className="p-gold-fill" cx={x} cy={y + 20} r="6" />
      </g>
    );
  });

  return (
    <svg className="plate__svg" viewBox="0 0 900 675" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Stars */}
      <g className="p-paper">
        <circle cx="64" cy="148" r="1.8" />
        <circle cx="112" cy="198" r="1.3" />
        <circle cx="176" cy="112" r="1.5" />
        <circle cx="260" cy="168" r="1.3" />
        <circle cx="322" cy="94" r="1.7" />
        <circle cx="398" cy="186" r="1.2" />
        <circle cx="460" cy="124" r="1.5" />
        <circle cx="540" cy="190" r="1.3" />
        <circle cx="592" cy="84" r="1.6" />
        <circle cx="806" cy="98" r="1.6" />
        <circle cx="848" cy="214" r="1.2" />
        <circle cx="760" cy="250" r="1.3" />
        <circle cx="600" cy="296" r="1.2" />
      </g>
      <path className="p-paper" d="M246 70 l2.4 6.4 6.4 2.4 -6.4 2.4 -2.4 6.4 -2.4 -6.4 -6.4 -2.4 6.4 -2.4 Z" />
      <path className="p-gold-fill" d="M474 76 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2 Z" />
      <path className="p-paper" d="M840 138 l2 5.4 5.4 2 -5.4 2 -2 5.4 -2 -5.4 -5.4 -2 5.4 -2 Z" />

      {/* Quiet firework */}
      <circle className="p-gold-thin" cx="690" cy="128" r="40" strokeDasharray="3 8" opacity="0.7" />
      {fireworks}

      {/* String of bulbs at the left corner */}
      <path className="p-line" d="M0 36 Q 112 100 236 56" />
      {stringLights}

      {/* Hanging marigold toran at centre */}
      <path className="p-line" d="M392 0 C412 36 438 58 450 74 C462 58 488 36 508 0" />
      {[
        [408, 24, 9],
        [426, 46, 10],
        [450, 70, 13],
        [474, 46, 10],
        [492, 24, 9],
      ].map(([cx, cy, r], i) => (
        <g key={`marigold-${i}`}>
          <circle className={i % 2 === 0 ? 'p-gold-fill' : 'p-paper'} cx={cx} cy={cy} r={r} />
          <circle className="p-line" cx={cx} cy={cy} r={r} strokeWidth="1.4" />
          <circle className={i % 2 === 0 ? 'p-paper' : 'p-gold-fill'} cx={cx} cy={cy} r={r * 0.28} />
        </g>
      ))}
      <path className="p-thin" d="M438 84 C426 92 420 104 420 118 C432 110 440 98 438 84 Z M462 84 C474 92 480 104 480 118 C468 110 460 98 462 84 Z" />

      {/* Warm haze behind the skyline */}
      <circle className="p-gold-thin" cx="450" cy="512" r="310" opacity="0.28" />
      <circle className="p-gold-thin" cx="450" cy="512" r="236" opacity="0.36" strokeDasharray="3 10" />
      <circle className="p-gold-thin" cx="450" cy="512" r="164" opacity="0.42" />

      {/* Skyline */}
      {BUILDINGS.map((b, index) => {
        const top = BASE_Y - b.h;
        const cols = Math.max(1, Math.floor((b.w - 14) / 17));
        const rows = Math.max(1, Math.floor((b.h - 24) / 22));
        const gridW = cols * 17 - 7;
        const startX = b.x + (b.w - gridW) / 2;
        const windows: ReactElement[] = [];
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const lit = ((r * 3 + c * 5 + index * 2 + (b.lit ? 1 : 0)) % 4) !== 0;
            if (!lit) continue;
            windows.push(
              <rect
                key={`w-${index}-${r}-${c}`}
                className="p-gold-fill"
                x={startX + c * 17}
                y={top + 14 + r * 22}
                width="8"
                height="11"
                rx="1"
              />,
            );
          }
        }
        return (
          <g key={`b-${index}`}>
            <rect className="p-fill" x={b.x} y={top} width={b.w} height={b.h} />
            <rect className="p-line" x={b.x} y={top} width={b.w} height={b.h} />
            <line className="p-thin" x1={b.x + 10} y1={top + 8} x2={b.x + b.w - 10} y2={top + 8} />
            {b.roof === 'dome' && (
              <>
                <path className="p-mid" d={`M ${b.x + 16} ${top} C ${b.x + 16} ${top - 42}, ${b.x + b.w - 16} ${top - 42}, ${b.x + b.w - 16} ${top} Z`} />
                <path className="p-line" d={`M ${b.x + 16} ${top} C ${b.x + 16} ${top - 42}, ${b.x + b.w - 16} ${top - 42}, ${b.x + b.w - 16} ${top}`} />
                <path className="p-gold-line" d={`M ${b.x + b.w / 2} ${top - 34} V ${top - 50}`} />
                <circle className="p-gold-fill" cx={b.x + b.w / 2} cy={top - 53} r="4" />
              </>
            )}
            {b.roof === 'spire' && (
              <>
                <path className="p-line" d={`M ${b.x + b.w / 2} ${top} V ${top - 40}`} />
                <path className="p-gold-line" d={`M ${b.x + b.w / 2 - 12} ${top - 30} H ${b.x + b.w / 2 + 12}`} />
                <circle className="p-gold-fill" cx={b.x + b.w / 2} cy={top - 42} r="4" />
              </>
            )}
            {b.roof === 'tank' && (
              <>
                <rect className="p-mid" x={b.x + b.w - 34} y={top - 20} width="24" height="14" rx="3" />
                <path className="p-line" d={`M ${b.x + b.w - 31} ${top - 20} V ${top} M ${b.x + b.w - 13} ${top - 20} V ${top}`} />
              </>
            )}
            {windows}
          </g>
        );
      })}

      {/* A few birds heading home */}
      <path className="p-thin" d="M356 252 C362 246 367 246 373 252 C379 246 384 246 390 252" />
      <path className="p-thin" d="M398 232 C403 227 407 227 412 232 C417 227 421 227 426 232" />
      <path className="p-thin" d="M540 260 C546 254 551 254 557 260 C563 254 568 254 574 260" />

      {/* Terrace floor */}
      <rect className="p-deep" x="0" y="624" width="900" height="51" />

      {/* Railing */}
      {balusters}
      <rect className="p-mid" x="0" y="500" width="900" height="12" />
      <path className="p-line" d="M0 500 H900 M0 512 H900" />
      <rect className="p-mid" x="0" y="612" width="900" height="12" />
      <path className="p-line" d="M0 612 H900 M0 624 H900" />
      <path className="p-gold-thin" d="M0 506 H900" opacity="0.55" />

      {/* Diyas along the rail */}
      {DIYA_X.map((x, i) => (
        <g key={`diya-${x}`}>
          <circle className="p-gold-thin" cx={x} cy="472" r="34" opacity="0.55" />
          <circle className="p-gold-thin" cx={x} cy="472" r="48" strokeDasharray="2 7" opacity="0.45" />
          <path
            className="p-gold-fill"
            d={`M ${x} 456 C ${x + 13} 470 ${x + 11} 484 ${x} 494 C ${x - 11} 484 ${x - 13} 470 ${x} 456 Z`}
          />
          <path className="p-paper" d={`M ${x} 474 C ${x + 5} 481 ${x + 4} 488 ${x} 492 C ${x - 4} 488 ${x - 5} 481 ${x} 474 Z`} />
          <path
            className="p-mid"
            d={`M ${x - 34} 502 C ${x - 24} 522 ${x + 24} 522 ${x + 34} 502 L ${x + 44} 494 C ${x + 30} 494 ${x + 20} 498 ${x + 8} 502 L ${x - 8} 502 C ${x - 20} 498 ${x - 30} 494 ${x - 44} 494 Z`}
          />
          <path
            className="p-line"
            d={`M ${x - 34} 502 C ${x - 24} 522 ${x + 24} 522 ${x + 34} 502 L ${x + 44} 494 C ${x + 30} 494 ${x + 20} 498 ${x + 8} 502 L ${x - 8} 502 C ${x - 20} 498 ${x - 30} 494 ${x - 44} 494 Z`}
          />
          <path className="p-gold-line" d={`M ${x - 26} 504 C ${x - 16} 514 ${x + 16} 514 ${x + 26} 504`} />
          <path key={`petal-${i}`} className="p-thin" d={`M ${x - 12} 516 C ${x - 4} 512 ${x + 4} 512 ${x + 12} 516`} />
        </g>
      ))}

      {/* Chalk rangoli on the terrace */}
      <path className="p-gold-thin" d="M 586 676 C 604 652 694 652 712 676 M 614 676 C 628 660 670 660 684 676 M 638 676 C 644 668 654 668 660 676" opacity="0.65" />
      <g className="p-gold-fill">
        <circle cx="604" cy="672" r="2.2" />
        <circle cx="694" cy="672" r="2.2" />
        <circle cx="626" cy="658" r="2" />
        <circle cx="672" cy="658" r="2" />
        <circle cx="649" cy="650" r="2.4" />
      </g>

      {/* Two cups at the left of the ledge */}
      <g>
        <ellipse className="p-fill" cx="104" cy="620" rx="40" ry="9" />
        <ellipse className="p-thin" cx="104" cy="618" rx="29" ry="6" />
        <path className="p-mid" d="M76 574 L80 608 C88 620 112 620 120 608 L124 574 Z" />
        <path className="p-line" d="M76 574 L80 608 C88 620 112 620 120 608 L124 574" />
        <ellipse className="p-fill" cx="100" cy="574" rx="24" ry="6" />
        <ellipse className="p-line" cx="100" cy="574" rx="24" ry="6" />
        <path className="p-gold-line" d="M79 588 C92 594 110 594 122 588" />
        <path className="p-line" d="M123 582 C146 578 148 604 122 602" />
        <path className="p-steam p-steam--soft" d="M96 560 C84 544 106 532 94 514 C88 504 96 496 100 488" />
        <path className="p-steam p-steam--soft" d="M110 560 C122 546 104 534 116 520" />

        <ellipse className="p-fill" cx="178" cy="620" rx="36" ry="8" />
        <path className="p-mid" d="M154 580 L158 608 C164 619 186 619 194 608 L198 580 Z" />
        <path className="p-line" d="M154 580 L158 608 C164 619 186 619 194 608 L198 580" />
        <ellipse className="p-fill" cx="176" cy="580" rx="22" ry="5.5" />
        <ellipse className="p-line" cx="176" cy="580" rx="22" ry="5.5" />
        <path className="p-gold-line" d="M157 593 C168 598 184 598 196 593" />
        <path className="p-line" d="M197 588 C218 584 220 606 197 605" />
        <path className="p-steam p-steam--soft" d="M170 568 C160 554 178 544 168 528 C164 520 170 514 174 508" />
      </g>
    </svg>
  );
}
