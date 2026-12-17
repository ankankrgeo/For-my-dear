/** Plate 02 · 3:2 — monsoon on the windscreen, parked under the old neem tree. */
export function RainPlate() {
  const rainLines = Array.from({ length: 48 }, (_, i) => {
    const x = 56 + ((i * 149) % 790);
    const y = 48 + ((i * 71) % 330);
    const length = 36 + ((i * 31) % 68);
    return (
      <line
        key={`rain-${i}`}
        className={i % 5 === 0 ? 'p-gold-thin' : 'p-thin'}
        x1={x}
        y1={y}
        x2={x - 13}
        y2={y + length}
      />
    );
  });

  const canopyHatch = Array.from({ length: 14 }, (_, i) => (
    <line key={`canopy-${i}`} className="p-hatch" x1={30 + i * 15} y1={72 + (i % 4) * 9} x2={16 + i * 15} y2={106 + (i % 4) * 9} />
  ));

  const leftTreeHatch = Array.from({ length: 9 }, (_, i) => (
    <line key={`lth-${i}`} className="p-hatch" x1={76 + i * 17} y1={286 + (i % 3) * 14} x2={62 + i * 17} y2={324 + (i % 3) * 14} />
  ));

  const rightTreeHatch = Array.from({ length: 8 }, (_, i) => (
    <line key={`rth-${i}`} className="p-hatch" x1={720 + i * 16} y1={300 + (i % 3) * 12} x2={706 + i * 16} y2={336 + (i % 3) * 12} />
  ));

  const cloudHatch = Array.from({ length: 10 }, (_, i) => (
    <line key={`ch-${i}`} className="p-hatch" x1={522 + i * 20} y1={118 + (i % 3) * 8} x2={508 + i * 20} y2={146 + (i % 3) * 8} />
  ));

  const droplets = [
    { x: 150, y: 180, s: 0.9 },
    { x: 262, y: 118, s: 0.7 },
    { x: 336, y: 238, s: 1.1 },
    { x: 408, y: 162, s: 0.8 },
    { x: 556, y: 208, s: 1.0 },
    { x: 640, y: 110, s: 0.75 },
    { x: 742, y: 236, s: 1.1 },
    { x: 806, y: 172, s: 0.7 },
    { x: 226, y: 330, s: 0.8 },
    { x: 508, y: 300, s: 0.9 },
    { x: 788, y: 338, s: 0.8 },
  ];

  return (
    <svg className="plate__svg" viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Outside darkens toward the horizon */}
      <rect className="p-deep" x="0" y="0" width="900" height="600" />
      <path className="p-gold-soft" d="M44 350 C240 330 650 330 856 352 L856 450 L44 450 Z" opacity="0.12" />

      {/* Faint stars above the rain */}
      <g className="p-paper">
        <circle cx="180" cy="76" r="1.4" />
        <circle cx="332" cy="96" r="1.2" />
        <circle cx="676" cy="74" r="1.4" />
        <circle cx="800" cy="96" r="1.1" />
      </g>

      {/* Clouds */}
      <path
        className="p-mid"
        d="M310 150 C292 130 312 102 340 106 C352 76 400 68 424 94 C450 76 494 86 500 116 C528 112 546 134 532 154 Z"
      />
      {cloudHatch}
      <path
        className="p-thin"
        d="M600 128 C590 112 606 96 624 100 C632 80 664 76 680 94 C700 84 726 96 728 116 C746 116 756 128 746 140 L604 140"
      />

      {/* Tree line and hills */}
      <path className="p-thin" d="M44 412 C130 392 220 396 310 410 C420 392 560 394 670 408 C750 398 820 402 856 412" />
      <path className="p-mid" d="M70 300 C62 264 88 240 120 246 C126 214 166 202 190 224 C222 212 250 238 240 270 C270 280 266 318 236 326 L86 330 C64 326 58 312 70 300 Z" />
      {leftTreeHatch}
      <path className="p-line" d="M158 330 L158 420 M158 372 C136 356 120 350 104 350 M158 356 C180 340 200 334 218 334" />
      <path className="p-thin" d="M158 400 C132 384 112 380 92 382 M158 394 C186 378 212 376 236 378" />

      <path className="p-mid" d="M700 316 C690 284 714 262 744 268 C752 240 790 230 812 252 C842 244 862 268 854 296 C876 304 874 334 850 342 L714 344 C696 340 690 328 700 316 Z" />
      {rightTreeHatch}
      <path className="p-line" d="M782 344 L782 420 M782 380 C760 366 742 360 724 358" />

      {/* Road and puddles */}
      <path className="p-fill" d="M356 420 L544 420 L862 530 L38 530 Z" />
      <path className="p-thin" d="M356 420 L38 530 M544 420 L862 530" />
      <path className="p-gold-thin" strokeDasharray="20 18" d="M450 424 L450 528" />
      <path className="p-fine" d="M408 424 L236 528 M492 424 L664 528" />
      <ellipse className="p-thin" cx="286" cy="500" rx="86" ry="10" />
      <ellipse className="p-fine" cx="286" cy="500" rx="54" ry="6" />
      <ellipse className="p-gold-thin" cx="286" cy="500" rx="24" ry="3" />
      <ellipse className="p-thin" cx="644" cy="492" rx="72" ry="9" />
      <ellipse className="p-fine" cx="644" cy="492" rx="42" ry="5" />
      <ellipse className="p-gold-thin" cx="644" cy="492" rx="18" ry="2.5" />
      <ellipse className="p-thin" cx="744" cy="514" rx="48" ry="6" />

      {/* Streetlamp and its halo rings */}
      <path className="p-gold-soft" d="M628 180 A44 44 0 1 1 556 224 L640 230 Z" opacity="0.28" />
      <circle className="p-gold-thin" cx="640" cy="186" r="42" />
      <circle className="p-gold-thin" cx="640" cy="186" r="76" strokeDasharray="4 9" />
      <circle className="p-gold-thin" cx="640" cy="186" r="112" strokeDasharray="2 13" />
      <path className="p-line" d="M708 470 L708 196 C708 162 688 148 662 148 L646 148" />
      <path className="p-thin" d="M718 470 L718 200 C718 172 700 158 664 158" />
      <path className="p-fill" d="M628 162 L648 144 L674 150 L676 168 L656 170 Z" />
      <path className="p-gold-fill" d="M640 164 L670 160 L668 180 L644 184 Z" />
      <path className="p-line" d="M700 470 H728 L732 484 H696 Z" />
      <path className="p-gold-thin" d="M640 196 L560 430 M650 198 L716 432 M664 194 L812 428" strokeDasharray="5 11" />

      {/* Neem branch and leaves in the top-left foreground */}
      <path className="p-mid" d="M0 22 C60 36 122 60 182 104 C136 76 84 58 0 54 Z" />
      <path className="p-line" d="M0 36 C64 52 120 76 170 108" />
      {[
        [38, 56, -22],
        [66, 52, 14],
        [92, 66, -26],
        [118, 74, 10],
        [142, 90, -18],
        [72, 88, -4],
        [108, 100, 20],
        [150, 112, 12],
      ].map(([cx, cy, angle], i) => (
        <g key={`leaf-${i}`} transform={`translate(${cx} ${cy}) rotate(${angle})`}>
          <path className="p-line" d="M0 0 C16 -14 44 -15 64 0 C44 13 16 12 0 0 Z" />
          <path className="p-thin" d="M4 0 C22 -3 40 -2 60 0" />
        </g>
      ))}
      {canopyHatch}
      <g className="p-thin">
        <path d="M198 124 C206 180 196 220 202 262" />
        <path d="M234 108 C240 144 234 176 238 202" />
        <path d="M282 92 C286 122 282 146 286 166" />
        <path d="M328 78 C332 100 328 120 330 136" />
      </g>

      {/* Rain streaks across the windscreen */}
      {rainLines}

      {/* Droplets caught on the glass */}
      {droplets.map((drop, i) => (
        <g key={`drop-${i}`} transform={`translate(${drop.x} ${drop.y}) scale(${drop.s})`}>
          <path className="p-line" d="M0 -16 C11 -3 13 6 8 13 C4 19 -6 19 -10 13 C-15 6 -11 -3 0 -16 Z" />
          <path className="p-thin" d="M-5 7 C-4 10 -1 12 2 12" />
        </g>
      ))}
      <g className="p-thin">
        <path d="M336 258 C340 278 334 292 338 308" />
        <path d="M742 258 C746 284 740 300 744 320" />
        <path d="M556 228 C560 250 554 264 558 278" />
      </g>

      {/* Windscreen edge and wiper */}
      <path className="p-line" d="M44 36 H856 Q868 36 868 48 V524 H32 V48 Q32 36 44 36 Z" />
      <path className="p-fine" d="M52 46 H848 Q858 46 858 56 V514 H42 V56 Q42 46 52 46 Z" />
      <path className="p-line" d="M446 532 L318 364" />
      <path className="p-thin" d="M462 526 L336 354" />
      <path className="p-line" d="M262 308 C300 322 338 340 372 364" strokeWidth="6" />
      <circle className="p-paper" cx="450" cy="534" r="9" />
      <circle className="p-line" cx="450" cy="534" r="16" />

      {/* Dashboard */}
      <path className="p-mid" d="M0 532 C230 488 670 488 900 532 L900 600 L0 600 Z" />
      <path className="p-line" d="M0 532 C230 488 670 488 900 532" />
      <path className="p-gold-thin" d="M0 540 C230 498 670 498 900 540" />
      <path className="p-thin" d="M38 562 C260 522 640 522 862 562" />

      {/* Steering wheel arc */}
      <circle className="p-line" cx="150" cy="648" r="126" />
      <circle className="p-thin" cx="150" cy="648" r="104" />
      <path className="p-thin" d="M60 576 L82 590 M240 576 L218 590 M150 544 V568" />

      {/* Cup resting on the dashboard */}
      <ellipse className="p-thin" cx="648" cy="576" rx="58" ry="11" />
      <path className="p-fill" d="M612 522 L620 566 C632 578 664 578 676 566 L684 522 Z" />
      <ellipse className="p-mid" cx="648" cy="522" rx="36" ry="8" />
      <ellipse className="p-line" cx="648" cy="522" rx="36" ry="8" />
      <path className="p-gold-line" d="M617 540 C634 548 662 548 679 540" />
      <path className="p-steam p-steam--soft" d="M640 508 C626 488 656 474 640 452 C632 440 642 430 648 420" />
      <path className="p-steam p-steam--soft" d="M660 510 C674 492 650 478 662 462" />

      {/* Vent slots */}
      <g className="p-thin">
        <rect x="752" y="540" width="94" height="20" rx="10" />
        <path d="M766 550 H832" />
      </g>
    </svg>
  );
}
