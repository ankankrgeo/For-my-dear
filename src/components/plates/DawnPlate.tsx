/** Plate 06 · 4:5 — the sky turning from ink to grey while nobody wants to say goodnight. */
export function DawnPlate() {
  const curtainLeft = Array.from({ length: 5 }, (_, i) => (
    <path
      key={`dl-${i}`}
      className="p-thin"
      d={`M ${58 + i * 11} 72 C ${50 + i * 11} 170, ${64 + i * 10} 270, ${74 + i * 6} 372 C ${66 + i * 8} 440, ${46 + i * 12} 506, ${38 + i * 12} 560`}
    />
  ));
  const curtainRight = Array.from({ length: 5 }, (_, i) => (
    <path
      key={`dr-${i}`}
      className="p-thin"
      d={`M ${582 - i * 11} 72 C ${590 - i * 11} 170, ${576 - i * 10} 270, ${566 - i * 6} 372 C ${574 - i * 8} 440, ${594 - i * 12} 506, ${602 - i * 12} 560`}
    />
  ));
  const tableGrain = Array.from({ length: 6 }, (_, i) => (
    <path
      key={`tg-${i}`}
      className="p-fine"
      d={`M ${-30 + i * 18} ${684 + i * 22} C 160 ${670 + i * 22}, 430 ${700 + i * 22}, 670 ${678 + i * 22}`}
    />
  ));
  const sunRays = Array.from({ length: 9 }, (_, i) => {
    const angle = (-172 + i * 20.5) * (Math.PI / 180);
    return (
      <line
        key={`sr-${i}`}
        className="p-gold-thin"
        x1={422 + Math.cos(angle) * 68}
        y1={452 + Math.sin(angle) * 68}
        x2={422 + Math.cos(angle) * 92}
        y2={452 + Math.sin(angle) * 92}
      />
    );
  });

  return (
    <svg className="plate__svg" viewBox="0 0 640 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Morning wall lines */}
      <path className="p-fine" d="M0 44 H640 M0 588 H640" />
      <path className="p-thin" d="M620 580 V640 M614 580 V640 M604 586 H630" />

      {/* Window frame */}
      <rect className="p-mid" x="98" y="66" width="444" height="484" rx="2" />
      <rect className="p-bg" x="122" y="90" width="396" height="436" />
      <rect className="p-line" x="98" y="66" width="444" height="484" rx="2" />
      <rect className="p-thin" x="110" y="78" width="420" height="460" rx="1" />

      {/* Sky, moon and fading stars */}
      <path className="p-gold-fill" d="M176 118 A22 22 0 1 0 198 152 A17 17 0 1 1 176 118 Z" />
      <g className="p-paper">
        <circle cx="220" cy="140" r="1.6" />
        <circle cx="260" cy="112" r="1.3" />
        <circle cx="300" cy="168" r="1.4" />
        <circle cx="352" cy="118" r="1.6" />
        <circle cx="458" cy="134" r="1.3" />
        <circle cx="482" cy="208" r="1.2" />
        <circle cx="176" cy="232" r="1.2" />
        <circle cx="398" cy="236" r="1.2" />
      </g>
      <path className="p-paper" d="M272 204 l2.2 6 6 2.2 -6 2.2 -2.2 6 -2.2 -6 -6 -2.2 6 -2.2 Z" />
      <path className="p-paper" d="M486 106 l2.2 6 6 2.2 -6 2.2 -2.2 6 -2.2 -6 -6 -2.2 6 -2.2 Z" />

      {/* Long dawn cloud bands */}
      <path className="p-thin" d="M132 258 C190 248 250 252 304 262 C350 270 396 268 440 258" />
      <path className="p-thin" d="M252 288 C310 280 380 284 432 292 C464 296 492 294 512 288" />
      <path className="p-gold-thin" d="M132 332 C188 322 246 324 292 334" />

      {/* Sunrise */}
      <path className="p-gold-soft" d="M122 452 C210 406 446 392 518 436 L518 526 L122 526 Z" opacity="0.2" />
      <circle className="p-gold-thin" cx="422" cy="452" r="112" strokeDasharray="4 10" />
      {sunRays}
      <circle className="p-gold-fill" cx="422" cy="452" r="58" />
      <path className="p-gold-line" d="M372 468 C404 482 442 482 472 466" />
      <path className="p-gold-line" d="M390 490 C414 498 434 498 456 490" />

      {/* Birds greeting the light */}
      <path className="p-line" d="M256 372 C262 366 268 366 274 372 C280 366 286 366 292 372" />
      <path className="p-thin" d="M304 352 C309 347 314 347 319 352 C324 347 329 347 334 352" />
      <path className="p-thin" d="M462 340 C467 335 472 335 477 340 C482 335 487 335 492 340" />

      {/* Rooftops and trees along the horizon */}
      <path
        className="p-fill"
        d="M122 502 L150 502 L150 478 L184 478 L184 492 L210 492 L210 466 L236 450 L262 466 L262 490 L300 490 L300 474 L330 474 L330 494 L362 494 L362 470 L388 470 L388 496 L420 496 L420 480 L448 466 L476 480 L476 494 L500 494 L500 476 L518 476 L518 526 L122 526 Z"
      />
      <path className="p-line" d="M122 502 L150 502 L150 478 L184 478 L184 492 L210 492 L210 466 L236 450 L262 466 L262 490 L300 490 L300 474 L330 474 L330 494 L362 494 L362 470 L388 470 L388 496 L420 496 L420 480 L448 466 L476 480 L476 494 L500 494 L500 476 L518 476" />
      <g className="p-gold-fill">
        <rect x="162" y="490" width="7" height="9" />
        <rect x="228" y="480" width="7" height="10" />
        <rect x="340" y="488" width="6" height="8" />
        <rect x="456" y="492" width="7" height="9" />
      </g>
      <path className="p-mid" d="M274 498 C266 478 280 462 298 466 C304 448 330 446 340 462 C356 458 370 472 364 494 L280 498 Z" />
      <path className="p-thin" d="M284 488 C294 480 304 478 314 480 M318 472 C328 466 340 468 350 476" />

      {/* Mullions and inner shadow line */}
      <path className="p-line" d="M320 90 V526 M122 308 H518" />
      <path className="p-thin" d="M312 90 V526 M328 90 V526 M122 300 H518 M122 316 H518" />

      {/* Curtain rod, curtains and tie-backs */}
      <path className="p-line" d="M24 56 H616" />
      <circle className="p-paper" cx="22" cy="56" r="6" />
      <circle className="p-paper" cx="618" cy="56" r="6" />
      <path className="p-mid" d="M34 64 C82 70 104 100 104 150 C104 236 74 304 80 366 C62 438 40 500 32 560 L18 560 L18 70 Z" />
      <path className="p-mid" d="M606 64 C558 70 536 100 536 150 C536 236 566 304 560 366 C578 438 600 500 608 560 L622 560 L622 70 Z" />
      {curtainLeft}
      {curtainRight}
      <path className="p-line" d="M30 366 C46 376 62 376 80 366 M560 366 C578 376 594 376 610 366" />
      <path className="p-gold-line" d="M40 372 C34 388 34 400 36 412 M598 372 C604 388 604 400 602 412" />

      {/* Sill */}
      <rect className="p-mid" x="82" y="550" width="476" height="26" rx="2" />
      <path className="p-line" d="M82 550 H558 M82 576 H558" />
      <path className="p-thin" d="M96 562 H544" />

      {/* Table plane */}
      <path className="p-deep" d="M0 650 H640 V800 H0 Z" />
      <path className="p-line" d="M0 650 H640" />
      <path className="p-thin" d="M0 666 H640" />
      {tableGrain}

      {/* Open notebook in the foreground */}
      <path className="p-mid" d="M26 716 C66 700 110 702 148 718 L152 784 C112 770 70 768 32 782 Z" />
      <path className="p-mid" d="M148 718 C186 700 232 696 274 710 L278 776 C238 764 194 768 152 784 Z" />
      <path className="p-line" d="M26 716 C66 700 110 702 148 718 C186 700 232 696 274 710 M148 718 L152 784 M26 716 L32 782 C70 768 112 770 152 784 C194 768 238 764 278 776 L274 710 C232 696 186 700 148 718" />
      <path className="p-thin" d="M52 732 C82 722 112 724 136 734 M54 748 C84 738 112 740 136 750 M58 764 C84 756 110 758 134 766 M168 730 C198 722 232 722 262 732 M170 746 C200 738 234 738 264 748 M174 762 C202 754 236 754 266 764" />
      <path className="p-line" d="M96 722 L262 742" strokeWidth="4" />
      <path className="p-gold-fill" d="M96 722 L106 719 L108 726 Z" />

      {/* Cup one */}
      <ellipse className="p-fill" cx="190" cy="716" rx="58" ry="11" />
      <ellipse className="p-thin" cx="190" cy="713" rx="42" ry="7" />
      <path className="p-mid" d="M156 654 L162 704 C174 718 206 718 218 704 L224 654 Z" />
      <path className="p-line" d="M156 654 L162 704 C174 718 206 718 218 704 L224 654" />
      <ellipse className="p-fill" cx="190" cy="654" rx="34" ry="8" />
      <ellipse className="p-line" cx="190" cy="654" rx="34" ry="8" />
      <path className="p-gold-line" d="M160 672 C176 680 204 680 220 672" />
      <path className="p-line" d="M222 668 C256 660 260 704 218 698" />
      <path className="p-steam" d="M180 638 C162 612 198 592 180 562 C166 538 190 522 184 500" />
      <path className="p-steam p-steam--soft" d="M202 638 C218 616 194 598 208 576" />

      {/* Cup two */}
      <ellipse className="p-fill" cx="322" cy="704" rx="50" ry="9" />
      <ellipse className="p-thin" cx="322" cy="702" rx="35" ry="6" />
      <path className="p-mid" d="M292 654 L298 694 C308 706 336 706 346 694 L352 654 Z" />
      <path className="p-line" d="M292 654 L298 694 C308 706 336 706 346 694 L352 654" />
      <ellipse className="p-fill" cx="322" cy="654" rx="30" ry="7" />
      <ellipse className="p-line" cx="322" cy="654" rx="30" ry="7" />
      <path className="p-gold-line" d="M295 670 C310 676 334 676 349 670" />
      <path className="p-line" d="M350 666 C380 660 382 696 348 692" />
      <path className="p-steam" d="M316 640 C300 618 330 600 316 576 C306 558 324 544 318 526" />
      <path className="p-steam p-steam--soft" d="M334 640 C346 622 326 608 338 590" />

      {/* Alarm clock showing ten to six */}
      <circle className="p-gold-thin" cx="524" cy="702" r="52" strokeDasharray="3 8" opacity="0.55" />
      <path className="p-line" d="M494 736 L486 756 M554 736 L562 756" strokeWidth="5" />
      <path className="p-line" d="M494 674 C484 652 496 642 508 654 M554 674 C564 652 552 642 540 654" />
      <path className="p-gold-line" d="M518 654 L524 640 L530 654" />
      <circle className="p-mid" cx="524" cy="702" r="38" />
      <circle className="p-line" cx="524" cy="702" r="38" />
      <circle className="p-paper" cx="524" cy="702" r="29" />
      <circle className="p-line" cx="524" cy="702" r="29" strokeWidth="1.5" />
      <g className="p-hand">
        <line x1="524" y1="702" x2="524" y2="680" />
        <line x1="524" y1="702" x2="506" y2="722" />
      </g>
      <circle className="p-fill" cx="524" cy="702" r="3.2" />
      <path className="p-thin" d="M524 676 V680 M550 702 H546 M524 728 V724 M498 702 H502 M542 684 L540 687 M542 720 L540 717 M506 720 L508 717 M506 684 L508 687" />
    </svg>
  );
}
