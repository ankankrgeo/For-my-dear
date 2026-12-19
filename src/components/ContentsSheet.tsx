import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { content } from '../data/content';
import { useModal } from '../hooks/useModal';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { requestChapterJump, type ChapterId } from './ChapterInterlude';
import { ArrowRightIcon, CloseIcon } from './icons';

const CHAPTER_BY_SECTION: Record<string, ChapterId> = {
  memories: 'memories',
  'voice-notes': 'voices',
  letter: 'letter',
  wish: 'wish',
};

interface ContentsSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Full-screen mobile chapter index. Rendered in a portal so the page shell can
 * be inert while it is open; closes on Escape, backdrop intent or link choice.
 */
export function ContentsSheet({ open, onClose }: ContentsSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef(0);
  const navTimer = useRef(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    window.clearTimeout(closeTimer.current);
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (rendered) {
      setClosing(true);
      closeTimer.current = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, reducedMotion ? 20 : 300);
    }
    return () => window.clearTimeout(closeTimer.current);
    // `rendered` intentionally not a dependency: it would restart the exit timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reducedMotion]);

  // Declared before useModal so the shell is no longer inert when focus returns.
  useEffect(() => {
    if (!rendered) return;
    const shell = document.getElementById('site-shell');
    if (shell) shell.inert = true;
    return () => {
      if (shell) shell.inert = false;
    };
  }, [rendered]);

  useModal({ active: rendered, containerRef: sheetRef, onClose, initialFocusSelector: '[data-autofocus]' });

  useEffect(
    () => () => {
      window.clearTimeout(closeTimer.current);
      window.clearTimeout(navTimer.current);
    },
    [],
  );

  if (!rendered) return null;

  const handleNavigate = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    const chapter = CHAPTER_BY_SECTION[id];
    if (chapter && requestChapterJump(chapter, id)) {
      // The fullscreen interlude takes ownership: it positions the page
      // behind its opaque veil and returns focus after the sheet closes.
      window.clearTimeout(navTimer.current);
      onClose();
      return;
    }
    onClose();
    window.clearTimeout(navTimer.current);
    navTimer.current = window.setTimeout(
      () => {
        const target = document.getElementById(id);
        if (!target) return;
        try {
          target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        } catch {
          // Navigation still lands on the target if smooth scroll is restricted.
        }
        target.focus({ preventScroll: true });
      },
      reducedMotion ? 70 : 330,
    );
  };

  return createPortal(
    <div
      ref={sheetRef}
      className={`contents-sheet ${closing ? 'is-closing' : 'is-open'}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="contents-title"
      id="contents-sheet"
      tabIndex={-1}
    >
      <div className="contents-sheet__inner">
        <div className="contents-sheet__top">
          <span className="contents-sheet__monogram" aria-hidden="true">
            {content.site.monogram}
          </span>
          <button
            type="button"
            className="icon-button icon-button--dark"
            onClick={onClose}
            aria-label={content.ui.closeContents}
            data-autofocus
            data-sound="none"
          >
            <CloseIcon size={22} />
          </button>
        </div>

        <h2 id="contents-title" className="contents-sheet__title">
          {content.ui.contentsTitle}
        </h2>

        <nav className="contents-sheet__nav" aria-label={content.ui.primaryNavLabel}>
          <ul>
            {content.navigation.map((item, index) => (
              <li key={item.id} style={{ '--index': index } as CSSProperties}>
                <a href={`#${item.id}`} onClick={(event) => handleNavigate(event, item.id)} data-sound="none">
                  <span className="contents-sheet__label">{item.label}</span>
                  <span className="contents-sheet__hint">{item.hint}</span>
                  <ArrowRightIcon size={22} />
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="contents-sheet__foot">
          <p>
            {content.people.from} <span aria-hidden="true">·</span> {content.people.to} <span aria-hidden="true">·</span> {content.people.year}
          </p>
          <span className="contents-sheet__foot-line" aria-hidden="true" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
