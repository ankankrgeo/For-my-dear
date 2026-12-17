/** Plate 04 · 1:1 — Sunday kitchen, no recipe, one heroic pan. */
export function KitchenPlate() {
  const tileV = [78, 156, 234, 312, 390, 468, 546, 624].map((x) => (
    <line key={`tv-${x}`} className="p-fine" x1={x} y1="0" x2={x} y2="448" />
  ));
  const tileH = [84, 162, 240, 318, 396].map((y) => (
    <line key={`th-${y}`} className="p-fine" x1="0" y1={y} x2="700" y2={y} />
  ));
  const counterHatch = Array.from({ length: 22 }, (_, i) => (
    <line key={`ch-${i}`} className="p-hatch" x1={316 + i * 17} y1="532" x2={302 + i * 17} y2="558" />
  ));
  const flames = [88, 114, 140, 166, 192].map((x, i) => (
    <g key={`flame-${i}`}>
      <path
        className="p-gold-fill"
        d={`M ${x} 446 C ${x - 10} 436, ${x - 3} 427, ${x + 1} 418 C ${x + 8} 427, ${x + 11} 437, ${x} 446 Z`}
      />
      <path className="p-paper" d={`M ${x} 442 C ${x - 4} 437, ${x - 1} 432, ${x + 1} 428 C ${x + 4} 433, ${x + 5} 438, ${x} 442 Z`} />
    </g>
  ));
  const towelStripes = [26, 58, 90, 122, 154].map((x) => (
    <path key={`ts-${x}`} className="p-gold-line" d={`M ${x} 552 C ${x + 8} 602, ${x - 6} 652, ${x - 12} 700`} />
  ));
  const bowlHatch = Array.from({ length: 7 }, (_, i) => (
    <line key={`bh-${i}`} className="p-hatch" x1={512 + i * 14} y1="642" x2={504 + i * 14} y2="664" />
  ));

  return (
    <svg className="plate__svg" viewBox="0 0 700 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {/* Tiled wall */}
      {tileV}
      {tileH}

      {/* Utensil rail */}
      <path className="p-line" d="M34 60 H408" />
      <circle className="p-paper" cx="36" cy="60" r="5" />
      <circle className="p-paper" cx="406" cy="60" r="5" />

      {/* Ladle */}
      <path className="p-line" d="M86 60 V136" />
      <path className="p-mid" d="M64 142 C64 126 108 126 108 142 C108 168 84 180 78 180 C70 176 64 160 64 142 Z" />
      <path className="p-thin" d="M74 146 C82 140 94 140 100 146" />
      <circle className="p-line" cx="86" cy="62" r="7" />

      {/* Whisk */}
      <path className="p-line" d="M162 60 V122" />
      <path className="p-thin" d="M162 122 C138 140 140 186 162 200 C184 186 186 140 162 122 Z M162 122 C150 144 150 182 162 200 M162 122 C174 144 174 182 162 200" />
      <circle className="p-line" cx="162" cy="62" r="7" />

      {/* Spatula */}
      <path className="p-line" d="M238 60 V120" />
      <path className="p-mid" d="M220 120 H256 L262 180 Q239 190 214 180 Z" />
      <path className="p-thin" d="M230 136 V170 M238 134 V174 M246 136 V170" />
      <circle className="p-line" cx="238" cy="62" r="7" />

      {/* Small strainer */}
      <path className="p-line" d="M314 60 V118" />
      <circle className="p-mid" cx="314" cy="146" r="28" />
      <path className="p-thin" d="M294 132 L334 160 M300 124 L340 152 M292 144 L328 170 M300 164 L330 136 M296 156 L322 124" />
      <circle className="p-line" cx="314" cy="62" r="7" />

      {/* Measuring spoons */}
      <path className="p-line" d="M374 60 V104 M386 60 V118" />
      <ellipse className="p-mid" cx="370" cy="112" rx="13" ry="9" />
      <ellipse className="p-mid" cx="390" cy="128" rx="11" ry="8" />
      <circle className="p-line" cx="374" cy="62" r="6" />
      <circle className="p-line" cx="386" cy="62" r="6" />

      {/* Night window */}
      <rect className="p-mid" x="474" y="38" width="188" height="196" rx="3" />
      <rect className="p-fill" x="490" y="54" width="156" height="164" />
      <path className="p-gold-fill" d="M606 82 A20 20 0 1 0 624 114 A16 16 0 1 1 606 82 Z" />
      <g className="p-paper">
        <circle cx="520" cy="82" r="1.8" />
        <circle cx="548" cy="118" r="1.4" />
        <circle cx="576" cy="72" r="1.5" />
        <circle cx="628" cy="156" r="1.3" />
        <circle cx="528" cy="170" r="1.3" />
      </g>
      <path className="p-line" d="M568 54 V218 M490 136 H646" />
      <path className="p-thin" d="M574 54 V218 M490 130 H646" />
      <rect className="p-mid" x="460" y="232" width="216" height="16" rx="2" />
      <path className="p-line" d="M472 248 H664" />

      {/* Potted herb on the sill */}
      <path className="p-mid" d="M492 212 H538 L532 250 H498 Z" />
      <path className="p-line" d="M492 212 H538 L532 250 H498 Z" />
      <path className="p-line" d="M514 212 C510 188 500 176 490 164 M514 212 C518 188 530 172 542 160 M514 212 C514 190 516 174 514 154" />
      <path className="p-thin" d="M500 184 C490 178 486 170 486 160 C496 166 502 174 500 184 Z M530 180 C540 176 548 168 550 158 C540 162 532 170 530 180 Z M516 166 C508 158 510 148 514 140 C520 148 522 158 516 166 Z" />

      {/* Counter */}
      <rect className="p-deep" x="0" y="448" width="700" height="252" />
      <path className="p-line" d="M0 448 H700" />
      <path className="p-thin" d="M0 532 H700" />
      {counterHatch}

      {/* Gas stove */}
      <path className="p-mid" d="M36 436 H356 L346 520 H46 Z" />
      <path className="p-line" d="M36 436 H356 L346 520 H46 Z" />
      <path className="p-thin" d="M52 474 H340 M76 494 V506 M116 494 V506 M156 494 V506 M196 494 V506 M236 494 V506 M276 494 V506" />
      <ellipse className="p-line" cx="136" cy="438" rx="86" ry="12" />
      <ellipse className="p-line" cx="272" cy="440" rx="48" ry="8" />
      <circle className="p-line" cx="96" cy="486" r="7" />
      <circle className="p-line" cx="122" cy="486" r="7" />
      <circle className="p-gold-fill" cx="302" cy="486" r="6" />

      {/* Flames */}
      {flames}

      {/* Big pan */}
      <path className="p-line" d="M44 384 L8 370" strokeWidth="9" />
      <path className="p-mid" d="M36 390 C44 442 228 442 236 390 Z" />
      <path className="p-line" d="M36 390 C44 442 228 442 236 390 Z" />
      <ellipse className="p-fill" cx="136" cy="390" rx="100" ry="25" />
      <ellipse className="p-line" cx="136" cy="390" rx="100" ry="25" />
      <ellipse className="p-thin" cx="136" cy="390" rx="84" ry="19" />
      <path className="p-thin" d="M68 404 C96 420 178 420 204 404" />
      <g className="p-gold-fill">
        <circle cx="104" cy="390" r="4" />
        <circle cx="130" cy="398" r="3" />
        <circle cx="154" cy="386" r="4.5" />
        <circle cx="176" cy="395" r="3" />
      </g>
      <g className="p-paper">
        <circle cx="118" cy="384" r="2.2" />
        <circle cx="148" cy="394" r="2.2" />
        <circle cx="166" cy="382" r="2.2" />
      </g>

      {/* Saucepan on the second burner */}
      <path className="p-line" d="M226 410 L206 402 M318 410 L338 402" strokeWidth="5" />
      <path className="p-fill" d="M226 406 L236 448 C248 458 296 458 308 448 L318 406 Z" />
      <path className="p-line" d="M226 406 L236 448 C248 458 296 458 308 448 L318 406 Z" />
      <ellipse className="p-mid" cx="272" cy="406" rx="46" ry="11" />
      <ellipse className="p-line" cx="272" cy="406" rx="46" ry="11" />
      <ellipse className="p-thin" cx="272" cy="406" rx="34" ry="6" />
      <path className="p-gold-line" d="M238 436 C258 444 286 444 306 436" />

      {/* Steam from both vessels */}
      <path className="p-steam" d="M96 366 C72 326 118 298 96 254 C78 218 108 194 98 160 C92 138 102 122 112 108" />
      <path className="p-steam p-steam--soft" d="M128 362 C144 330 112 302 130 268 C144 242 128 220 138 198" />
      <path className="p-steam" d="M160 366 C142 334 182 306 164 272 C152 248 174 232 170 210" />
      <path className="p-steam p-steam--soft" d="M262 392 C246 366 282 346 264 320 C252 302 270 288 268 270" />
      <path className="p-steam p-steam--soft" d="M286 392 C300 370 278 352 292 332" />

      {/* Spice jar sitting between the burners and the board */}
      <rect className="p-mid" x="360" y="472" width="34" height="58" rx="4" />
      <rect className="p-line" x="360" y="472" width="34" height="58" rx="4" />
      <rect className="p-gold-fill" x="357" y="462" width="40" height="12" rx="3" />
      <rect className="p-paper" x="366" y="492" width="22" height="24" rx="2" />
      <path className="p-thin" d="M370 500 H384 M370 507 H382" />
      <g className="p-gold-fill">
        <circle cx="372" cy="522" r="2" />
        <circle cx="380" cy="516" r="2" />
        <circle cx="384" cy="524" r="1.6" />
      </g>

      {/* Cutting board */}
      <g transform="rotate(-3 520 522)">
        <rect className="p-mid" x="390" y="474" width="262" height="104" rx="16" />
        <rect className="p-line" x="390" y="474" width="262" height="104" rx="16" />
        <rect className="p-thin" x="402" y="486" width="238" height="80" rx="9" />
        <circle className="p-fill" cx="626" cy="526" r="9" />
        <circle className="p-line" cx="626" cy="526" r="9" />

        {/* Knife */}
        <path className="p-paper" d="M510 490 L596 480 L604 490 L516 502 Z" />
        <path className="p-line" d="M510 490 L596 480 L604 490 L516 502 Z" />
        <path className="p-fill" d="M604 490 L640 484 L642 496 L606 502 Z" />
        <path className="p-line" d="M604 490 L640 484 L642 496 L606 502 Z" />
        <circle className="p-paper" cx="634" cy="490" r="2" />

        {/* Tomatoes */}
        <circle className="p-gold-fill" cx="446" cy="520" r="22" />
        <circle className="p-line" cx="446" cy="520" r="22" />
        <path className="p-thin" d="M432 520 C436 510 446 506 458 510 M436 534 C446 540 458 536 462 526 M446 504 L446 512 M438 508 L448 514 M454 508 L444 514" />
        <circle className="p-gold-fill" cx="486" cy="538" r="16" />
        <circle className="p-line" cx="486" cy="538" r="16" />
        <path className="p-thin" d="M486 526 L486 532 M480 530 L490 534 M492 530 L482 534" />
        <circle className="p-gold-fill" cx="422" cy="544" r="13" />
        <circle className="p-line" cx="422" cy="544" r="13" />

        {/* Lemon */}
        <ellipse className="p-paper" cx="548" cy="516" rx="24" ry="16" />
        <ellipse className="p-line" cx="548" cy="516" rx="24" ry="16" />
        <path className="p-thin" d="M528 516 C536 508 560 508 568 516" />
        <g className="p-gold-fill">
          <circle cx="540" cy="520" r="1.4" />
          <circle cx="552" cy="512" r="1.4" />
          <circle cx="560" cy="522" r="1.4" />
          <circle cx="548" cy="528" r="1.4" />
        </g>

        {/* Herb sprig */}
        <path className="p-gold-line" d="M578 556 C590 532 604 510 626 492" />
        <path className="p-thin" d="M588 538 C578 530 574 520 576 510 C586 516 592 526 588 538 Z M598 522 C600 510 608 502 618 498 C616 510 608 520 598 522 Z M590 548 C602 546 614 550 622 558 C610 562 598 558 590 548 Z" />

        {/* Garlic */}
        <path className="p-paper" d="M612 540 C600 530 606 514 618 518 C622 506 638 508 638 520 C652 522 650 540 636 544 C628 550 620 546 612 540 Z" />
        <path className="p-line" d="M612 540 C600 530 606 514 618 518 C622 506 638 508 638 520 C652 522 650 540 636 544 C628 550 620 546 612 540 Z" />
        <path className="p-thin" d="M618 520 C620 528 626 534 634 536 M624 518 C626 526 630 530 636 532" />
      </g>

      {/* Kitchen towel draped over the front edge */}
      <path className="p-mid" d="M0 546 L190 560 C200 602 180 648 166 700 L0 700 Z" />
      <path className="p-line" d="M0 546 L190 560 C200 602 180 648 166 700" />
      {towelStripes}
      <path className="p-thin" d="M40 566 C46 606 38 648 26 692 M104 562 C112 608 98 652 88 696" />

      {/* Wooden spoon */}
      <path className="p-line" d="M250 678 L426 640" strokeWidth="8" />
      <ellipse className="p-mid" cx="444" cy="634" rx="30" ry="17" transform="rotate(-12 444 634)" />
      <ellipse className="p-line" cx="444" cy="634" rx="30" ry="17" transform="rotate(-12 444 634)" />
      <ellipse className="p-thin" cx="444" cy="634" rx="20" ry="10" transform="rotate(-12 444 634)" />
      <circle className="p-paper" cx="262" cy="676" r="3" />

      {/* Salt bowl */}
      <ellipse className="p-paper" cx="566" cy="616" rx="56" ry="12" />
      <path className="p-thin" d="M522 614 C538 600 592 600 610 614" />
      <g className="p-gold-fill">
        <circle cx="548" cy="610" r="1.5" />
        <circle cx="570" cy="606" r="1.5" />
        <circle cx="586" cy="612" r="1.5" />
        <circle cx="560" cy="614" r="1.3" />
      </g>
      <path className="p-mid" d="M504 618 C512 668 620 668 628 618 Z" />
      <path className="p-line" d="M504 618 C512 668 620 668 628 618" />
      <ellipse className="p-line" cx="566" cy="618" rx="62" ry="14" />
      {bowlHatch}

      {/* Scattered peppercorns and a star anise */}
      <g className="p-paper">
        <circle cx="216" cy="676" r="3" />
        <circle cx="232" cy="690" r="2.4" />
        <circle cx="288" cy="698" r="2.6" />
        <circle cx="360" cy="684" r="2.2" />
        <circle cx="648" cy="684" r="2.6" />
      </g>
      <g transform="translate(676 632)">
        {[0, 45, 90, 135].map((angle) => (
          <ellipse key={angle} className="p-line" cx="0" cy="0" rx="13" ry="4.5" transform={`rotate(${angle})`} />
        ))}
        <circle className="p-gold-fill" cx="0" cy="0" r="3" />
      </g>
    </svg>
  );
}
