/** Plate 03 · 3:4 — the long way home, two helmets and a full tank of evening. */
export function RoadPlate() {
  const hillHatch = Array.from({ length: 11 }, (_, i) => (
    <line key={`hh-${i}`} className="p-hatch" x1={64 + i * 26} y1={430 + (i % 3) * 8} x2={46 + i * 26} y2={462 + (i % 3) * 8} />
  ));
  const sunRays = Array.from({ length: 12 }, (_, i) => {
    const angle = (-168 + i * 14) * (Math.PI / 180);
    const x1 = 438 + Math.cos(angle) * 108;
    const y1 = 292 + Math.sin(angle) * 108;
    const x2 = 438 + Math.cos(angle) * 128;
    const y2 = 292 + Math.sin(angle) * 128;
    return <line key={`ray-${i}`} className="p-gold-thin" x1={x1} y1={y1} x2={x2} y2={y2} />;
  });
  const grassLeft = Array.from({ length: 12 }, (_, i) => (
    <path
      key={`gl-${i}`}
      className="p-line"
      d={`M ${12 + i * 14} 880 C ${16 + i * 14} 838, ${4 + i * 16} ${806 - (i % 4) * 14}, ${-2 + i * 17} ${786 - (i % 3) * 16}`}
    />
  ));
  const grassRight = Array.from({ length: 11 }, (_, i) => (
    <path
      key={`gr-${i}`}
      className="p-line"
      d={`M ${648 - i * 10} 880 C ${640 - i * 10} 842, ${652 - i * 11} ${812 - (i % 3) * 16}, ${662 - i * 12} ${794 - (i % 4) * 12}`}
    />
  ));

  const blossoms: Array<[number, number, number, 'gold' | 'paper']> = [
    [38, 84, 13, 'paper'],
    [62, 62, 11, 'gold'],
    [86, 96, 14, 'paper'],
    [104, 68, 10, 'gold'],
    [128, 106, 12, 'paper'],
    [154, 82, 10, 'gold'],
    [58, 126, 10, 'paper'],
    [96, 136, 9, 'gold'],
    [596, 58, 12, 'paper'],
    [622, 84, 14, 'gold'],
    [648, 52, 10, 'paper'],
    [634, 116, 11, 'paper'],
    [588, 92, 9, 'gold'],
  ];

  return (
    <svg className="plate__svg" viewBox="0 0 660 880" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Sun and rays */}
      {sunRays}
      <circle className="p-gold-thin" cx="438" cy="292" r="140" strokeDasharray="4 10" />
      <circle className="p-gold-thin" cx="438" cy="292" r="164" strokeDasharray="2 14" />
      <circle className="p-gold-fill" cx="438" cy="292" r="88" />
      <path className="p-gold-line" d="M364 324 C410 342 468 342 512 322" />
      <path className="p-gold-line" d="M386 350 C420 360 458 360 490 350" />

      {/* Birds */}
      <path className="p-line" d="M196 182 C204 174 211 174 218 182 C225 174 232 174 240 182" />
      <path className="p-thin" d="M270 146 C276 140 281 140 287 146 C293 140 298 140 304 146" />
      <path className="p-thin" d="M520 190 C527 183 533 183 540 190 C547 183 553 183 560 190" />
      <path className="p-thin" d="M168 236 C173 231 177 231 182 236 C187 231 191 231 196 236" />

      {/* Distant hills */}
      <path className="p-mid" d="M0 430 C96 392 186 372 284 398 C376 422 508 380 660 404 L660 480 L0 480 Z" />
      <path className="p-thin" d="M0 442 C96 404 186 384 284 410 C376 434 508 392 660 416" />
      <path className="p-fill" d="M0 462 C88 436 178 438 250 458 C338 480 474 438 660 444 L660 500 L0 500 Z" />
      {hillHatch}

      {/* Trees on the hills */}
      <g>
        <path className="p-line" d="M70 442 L70 404 M70 420 C56 410 44 406 34 406 M70 414 C84 404 96 400 108 400" />
        <circle className="p-fill" cx="68" cy="392" r="30" />
        <path className="p-thin" d="M50 396 C62 388 76 388 88 396 M56 404 C66 398 76 398 84 404" />
        <path className="p-line" d="M590 442 L590 406" />
        <circle className="p-mid" cx="590" cy="392" r="26" />
        <path className="p-thin" d="M574 396 C584 390 596 390 608 396" />
        <circle className="p-fill" cx="612" cy="408" r="18" />
      </g>

      {/* Road: a long S-curve towards the sun */}
      <path className="p-deep" d="M400 428 C380 484 250 544 176 640 C128 706 72 806 18 880 L646 880 C574 800 474 704 532 612 C584 534 508 482 470 428 Z" />
      <path className="p-line" d="M400 428 C380 484 250 544 176 640 C128 706 72 806 18 880" strokeWidth="3" />
      <path className="p-line" d="M470 428 C508 482 584 534 532 612 C474 704 574 800 646 880" strokeWidth="3" />
      <path className="p-gold-thin" d="M410 442 C388 496 272 552 204 644" />
      <path className="p-gold-thin" d="M462 444 C494 492 558 542 516 614" />
      <path className="p-gold-line" strokeDasharray="26 26" strokeWidth="4" d="M435 434 C438 486 410 544 348 614 C300 670 302 766 326 880" />
      <g className="p-fine">
        <path d="M428 456 L442 456 M396 502 L414 506 M338 548 L362 554 M280 602 L310 612 M234 660 L270 674 M198 730 L240 746 M172 808 L222 820" />
      </g>

      {/* Scooter and two riders, rear view */}
      <g transform="translate(300 586)">
        {/* ground shadow */}
        <ellipse className="p-fill" cx="14" cy="170" rx="98" ry="13" />
        <ellipse className="p-thin" cx="14" cy="170" rx="72" ry="8" />

        {/* mirrors and handlebar */}
        <path className="p-line" d="M-46 38 L-78 2 M-78 2 L-92 6 M56 38 L88 2 M88 2 L102 6" />
        <ellipse className="p-fill" cx="-98" cy="-2" rx="13" ry="18" transform="rotate(-18 -98 -2)" />
        <ellipse className="p-mid" cx="108" cy="-4" rx="13" ry="18" transform="rotate(18 108 -4)" />
        <path className="p-line" d="M-70 34 C-28 22 44 22 82 34" />

        {/* rear wheel */}
        <ellipse className="p-fill" cx="18" cy="146" rx="27" ry="42" />
        <ellipse className="p-line" cx="18" cy="146" rx="27" ry="42" />
        <ellipse className="p-thin" cx="18" cy="146" rx="14" ry="25" />
        <circle className="p-paper" cx="18" cy="146" r="5" />
        <path className="p-thin" d="M4 114 L10 122 M32 114 L26 122 M-4 140 L8 140 M28 140 L40 140 M0 160 L9 156 M36 160 L27 156" />

        {/* exhaust and scooter body */}
        <path className="p-line" d="M62 138 L92 146" strokeWidth="7" />
        <path className="p-mid" d="M-36 112 C-48 86 -30 66 2 62 L64 62 C92 68 98 94 84 114 L68 142 L-18 142 Z" />
        <path className="p-line" d="M-36 112 C-48 86 -30 66 2 62 L64 62 C92 68 98 94 84 114 L68 142 L-18 142 Z" />
        <path className="p-thin" d="M-26 108 C-10 120 46 122 74 108" />
        <rect className="p-gold-fill" x="-4" y="80" width="44" height="19" rx="8" />
        <path className="p-gold-line" d="M2 90 H34" />
        <rect className="p-paper" x="4" y="106" width="34" height="20" rx="3" />
        <text className="p-text" x="21" y="120.5" textAnchor="middle" fontSize="12" fontWeight="700">
          2026
        </text>
        <path className="p-thin" d="M72 112 C86 118 96 134 90 148" />

        {/* driver peeking out ahead */}
        <path className="p-fill" d="M-54 24 C-62 4 -44 -14 -22 -12 C-4 -10 8 6 6 26 Z" />
        <circle className="p-mid" cx="-34" cy="-34" r="28" />
        <path className="p-line" d="M-62 -36 C-60 -56 -42 -68 -22 -62 C-8 -57 0 -44 -1 -28" />
        <path className="p-gold-line" d="M-50 -48 C-40 -60 -24 -62 -12 -54" />

        {/* pillion rider: jacket, scarf, helmet */}
        <path className="p-gold-line" d="M-28 20 C-56 8 -74 22 -102 12" />
        <path className="p-thin" d="M-28 28 C-52 18 -68 30 -92 24" />
        <path className="p-fill" d="M-38 94 C-54 56 -36 22 4 18 C46 22 64 56 48 94 L40 134 L-30 134 Z" />
        <path className="p-line" d="M-38 94 C-54 56 -36 22 4 18 C46 22 64 56 48 94 L40 134 L-30 134 Z" />
        <path className="p-thin" d="M4 20 V96 M-34 44 C-58 54 -62 78 -48 98 M42 44 C66 54 70 78 56 98" />
        <path className="p-gold-line" d="M-22 120 H34" />
        <circle className="p-mid" cx="6" cy="-16" r="37" />
        <path className="p-line" d="M-31 -16 C-31 -40 -14 -55 6 -55 C27 -55 43 -40 43 -16 C43 8 27 22 6 22 C-14 22 -31 8 -31 -16 Z" />
        <path className="p-gold-line" d="M-24 -26 C-14 -46 26 -46 36 -26" />
        <path className="p-thin" d="M-21 -6 C-10 14 22 14 33 -6" />
        <path className="p-paper" d="M18 -34 l2.4 6.6 6.6 2.4 -6.6 2.4 -2.4 6.6 -2.4 -6.6 -6.6 -2.4 6.6 -2.4 Z" />
        <path className="p-thin" d="M-2 22 C0 28 12 28 14 22" />
      </g>

      {/* Milestone at the roadside */}
      <g transform="translate(508 776)">
        <path className="p-mid" d="M0 72 L0 22 C0 8 12 0 28 0 H44 C60 0 72 8 72 22 L72 72 Z" />
        <path className="p-line" d="M0 72 L0 22 C0 8 12 0 28 0 H44 C60 0 72 8 72 22 L72 72" />
        <path className="p-thin" d="M8 14 H64 M0 34 H72" />
        <text className="p-text" x="36" y="61" textAnchor="middle" fontSize="31" fontWeight="700" fontStyle="italic">
          26
        </text>
        <path className="p-gold-line" d="M18 24 H54" />
      </g>

      {/* Bougainvillea branches in the top corners */}
      <path className="p-line" d="M0 46 C42 54 86 76 134 118 M60 66 C72 86 74 104 72 126 M100 92 C116 84 136 86 152 96" />
      <path className="p-thin" d="M22 56 C52 44 76 44 96 50 C80 60 54 66 22 56 Z M104 100 C124 104 142 118 154 136 C134 132 116 118 104 100 Z" />
      <path className="p-line" d="M660 40 C620 50 580 72 540 112 M602 64 C590 86 590 104 594 124 M558 92 C540 86 520 90 506 102" />
      <path className="p-thin" d="M636 48 C606 38 584 40 566 48 C582 58 608 60 636 48 Z M552 98 C534 102 518 114 508 132 C526 128 544 114 552 98 Z" />
      {blossoms.map(([cx, cy, r, kind], i) => (
        <g key={`bloom-${i}`}>
          <circle className={kind === 'gold' ? 'p-gold-fill' : 'p-paper'} cx={cx} cy={cy} r={r} />
          <circle className="p-line" cx={cx} cy={cy} r={r} strokeWidth="1.4" />
          <circle className={kind === 'gold' ? 'p-paper' : 'p-gold-fill'} cx={cx} cy={cy} r={r * 0.24} />
        </g>
      ))}

      {/* Roadside grasses */}
      {grassLeft}
      {grassRight}
    </svg>
  );
}
