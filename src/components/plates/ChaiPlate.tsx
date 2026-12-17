/** Plate 01 · 4:5 — a chai on the sill, the last night of the year. */
export function ChaiPlate() {
  const curtainFoldsLeft = Array.from({ length: 7 }, (_, i) => (
    <path
      key={`cl-${i}`}
      className="p-thin"
      d={`M ${82 + i * 9} 86 C ${70 + i * 8} 210, ${104 + i * 8} 360, ${86 + i * 9} 520`}
    />
  ));
  const curtainFoldsRight = Array.from({ length: 7 }, (_, i) => (
    <path
      key={`cr-${i}`}
      className="p-thin"
      d={`M ${558 - i * 9} 86 C ${570 - i * 8} 210, ${536 - i * 8} 360, ${554 - i * 9} 520`}
    />
  ));
  const sillHatch = Array.from({ length: 28 }, (_, i) => (
    <line key={`sh-${i}`} className="p-hatch" x1={108 + i * 15} y1="518" x2={96 + i * 15} y2="534" />
  ));
  const tableGrain = Array.from({ length: 7 }, (_, i) => (
    <path
      key={`tg-${i}`}
      className="p-fine"
      d={`M ${-40 + i * 20} ${676 + i * 19} C 160 ${662 + i * 19}, 420 ${694 + i * 19}, 690 ${672 + i * 19}`}
    />
  ));
  const radiatorBars = Array.from({ length: 16 }, (_, i) => (
    <line key={`rb-${i}`} className="p-thin" x1={128 + i * 26} y1="552" x2={128 + i * 26} y2="624" />
  ));

  return (
    <svg className="plate__svg" viewBox="0 0 640 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Arch window recess and night sky */}
      <path className="p-mid" d="M120 520 L120 260 C120 140 212 70 320 70 C428 70 520 140 520 260 L520 520 Z" />
      <path className="p-fill" d="M154 512 L154 262 C154 164 226 104 320 104 C414 104 486 164 486 262 L486 512 Z" />

      {/* Low band of warm horizon light behind the rooftops */}
      <path className="p-gold-soft" d="M154 430 C250 414 386 414 486 430 L486 512 L154 512 Z" />

      {/* Crescent moon and stars */}
      <path className="p-gold-fill" d="M392 152 A38 38 0 1 0 432 214 A30 30 0 1 1 392 152 Z" />
      <circle className="p-gold-thin" cx="410" cy="186" r="49" />
      <g className="p-paper">
        <circle cx="204" cy="192" r="1.9" />
        <circle cx="242" cy="132" r="1.4" />
        <circle cx="284" cy="178" r="1.5" />
        <circle cx="354" cy="270" r="1.7" />
        <circle cx="450" cy="160" r="1.5" />
        <circle cx="442" cy="262" r="1.3" />
        <circle cx="226" cy="278" r="1.5" />
        <circle cx="312" cy="132" r="1.2" />
      </g>
      <path className="p-paper" d="M270 146 l2.6 7.2 7.2 2.6 -7.2 2.6 -2.6 7.2 -2.6 -7.2 -7.2 -2.6 7.2 -2.6 Z" />
      <path className="p-paper" d="M436 226 l2 5.6 5.6 2 -5.6 2 -2 5.6 -2 -5.6 -5.6 -2 5.6 -2 Z" />

      {/* Rooftops with a few lit windows */}
      <path
        className="p-fill"
        d="M154 480 L190 480 L190 456 L230 456 L230 472 L272 472 L272 442 L308 442 L308 470 L346 470 L346 458 L394 458 L394 446 L426 446 L426 474 L458 474 L458 462 L486 462 L486 512 L154 512 Z"
      />
      <g className="p-gold-fill">
        <rect x="206" y="464" width="8" height="11" />
        <rect x="288" y="454" width="7" height="12" />
        <rect x="366" y="468" width="8" height="10" />
        <rect x="410" y="456" width="7" height="9" />
        <rect x="466" y="472" width="7" height="10" />
      </g>
      <path className="p-thin" d="M240 480 L240 512 M326 480 L326 512 M440 480 L440 512" />

      {/* Mullions and inner arch line */}
      <path className="p-line" d="M320 105 L320 512 M154 280 L486 280" />
      <path className="p-thin" d="M143 512 L143 262 C143 154 220 92 320 92 C420 92 497 154 497 262 L497 512" />
      <path className="p-fine" d="M166 512 L166 264 C166 172 232 116 320 116 C408 116 474 172 474 264 L474 512" />

      {/* Curtain rod and curtains */}
      <path className="p-line" d="M40 62 H600" />
      <circle className="p-paper" cx="38" cy="62" r="6" />
      <circle className="p-paper" cx="602" cy="62" r="6" />
      <path className="p-mid" d="M56 68 C120 76 148 112 148 178 C148 304 122 418 134 540 L58 548 Z" />
      <path className="p-mid" d="M584 68 C520 76 492 112 492 178 C492 304 518 418 506 540 L582 548 Z" />
      {curtainFoldsLeft}
      {curtainFoldsRight}
      <path className="p-gold-line" d="M62 356 C86 370 114 370 138 356" />
      <path className="p-gold-line" d="M502 356 C526 370 554 370 578 356" />
      <path className="p-line" d="M70 368 C64 380 62 392 62 404 M98 372 C94 382 94 392 96 402 M570 368 C576 380 578 392 578 404 M542 372 C546 382 546 392 544 402" />

      {/* Sill */}
      <rect className="p-mid" x="92" y="512" width="456" height="24" rx="2" />
      <path className="p-line" d="M108 536 H532" />
      {sillHatch}

      {/* Wainscot panel under the sill */}
      <path className="p-thin" d="M96 566 H544 M96 632 H544 M116 566 V632 M524 566 V632" />
      {radiatorBars}

      {/* Table plane */}
      <path className="p-deep" d="M0 652 H640 V800 H0 Z" />
      <path className="p-line" d="M0 652 H640" />
      <path className="p-thin" d="M0 668 H640" />
      {tableGrain}

      {/* Linen runner under the cups */}
      <path className="p-mid" d="M150 736 C260 720 400 720 510 736 L604 788 L84 788 Z" />
      <path className="p-gold-thin" d="M170 750 C270 738 392 738 492 750 M148 768 C260 758 400 758 514 768" />

      {/* Tea light at the edge */}
      <circle className="p-gold-thin" cx="86" cy="690" r="44" strokeDasharray="3 7" />
      <circle className="p-gold-thin" cx="86" cy="690" r="28" />
      <path className="p-gold-fill" d="M86 662 C98 678 100 690 86 702 C72 690 74 678 86 662 Z" />
      <path className="p-paper" d="M86 680 C92 688 91 695 86 700 C81 695 80 688 86 680 Z" opacity="0.82" />
      <ellipse className="p-line" cx="86" cy="730" rx="33" ry="10" />
      <path className="p-line" d="M53 730 L58 748 C66 756 106 756 114 748 L119 730" />
      <path className="p-thin" d="M66 730 C68 712 104 712 106 730" />

      {/* Cup one — the big one */}
      <ellipse className="p-fill" cx="252" cy="740" rx="104" ry="17" />
      <ellipse className="p-thin" cx="252" cy="737" rx="80" ry="11" />
      <path className="p-mid" d="M198 654 L212 724 C232 742 272 742 292 724 L306 654 Z" />
      <ellipse className="p-fill" cx="252" cy="654" rx="54" ry="12" />
      <ellipse className="p-line" cx="252" cy="654" rx="54" ry="12" />
      <path className="p-gold-line" d="M207 676 C234 686 270 686 297 676" />
      <path className="p-thin" d="M209 690 C234 699 270 699 295 690" />
      <path className="p-line" d="M304 670 C352 660 358 716 300 712" />
      <path className="p-thin" d="M306 682 C330 680 334 700 302 700" />
      <path className="p-line" d="M226 700 l6 6 6 -6 6 6 6 -6" />

      {/* Cup two — smaller, with dotted stars */}
      <ellipse className="p-fill" cx="424" cy="734" rx="80" ry="13" />
      <ellipse className="p-thin" cx="424" cy="732" rx="60" ry="8" />
      <path className="p-mid" d="M382 672 L393 720 C410 734 438 734 455 720 L466 672 Z" />
      <ellipse className="p-fill" cx="424" cy="672" rx="42" ry="9" />
      <ellipse className="p-line" cx="424" cy="672" rx="42" ry="9" />
      <path className="p-gold-line" d="M388 690 C408 698 440 698 460 690" />
      <path className="p-line" d="M464 684 C500 678 504 716 462 712" />
      <g className="p-gold-fill">
        <circle cx="408" cy="704" r="2" />
        <circle cx="424" cy="712" r="2" />
        <circle cx="440" cy="704" r="2" />
        <circle cx="424" cy="696" r="2" />
      </g>

      {/* Steam curls crossing the window */}
      <path className="p-steam" d="M234 636 C208 594 264 568 240 520 C220 482 256 456 244 424 C236 402 250 386 258 370" />
      <path className="p-steam p-steam--soft" d="M270 638 C286 604 254 574 276 540 C294 512 276 488 288 462" />
      <path className="p-steam" d="M414 654 C394 624 438 604 418 574 C404 550 426 534 420 510 C416 494 424 480 430 468" />
      <path className="p-steam p-steam--soft" d="M438 658 C452 634 428 614 444 594" />

      {/* Little folded note on the table */}
      <path className="p-fill" d="M540 694 L612 684 L626 738 L554 748 Z" />
      <path className="p-gold-line" d="M552 708 L604 701 M555 720 L608 713 M558 732 L596 727" />
      <path className="p-thin" d="M596 686 L608 700" />
    </svg>
  );
}
