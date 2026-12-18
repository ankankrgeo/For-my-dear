import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic, soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { ArrowRightIcon, ContentsIcon } from './icons';
import { ContentsSheet } from './ContentsSheet';
import { MusicToggle } from './MusicToggle';
import { PreviewToggle } from './PreviewToggle';
import { SoundToggle } from './SoundToggle';

interface SiteHeaderProps {
  unlocked: boolean;
  onTogglePreview: () => void;
}

export function SiteHeader({ unlocked, onTogglePreview }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;

  const openMenu = useCallback(() => {
    if (menuOpenRef.current) return;
    menuOpenRef.current = true;
    soundEngine.play('open');
    haptic(6);
    setMenuOpen(true);
  }, []);

  const closeMenu = useCallback(() => {
    if (!menuOpenRef.current) return;
    menuOpenRef.current = false;
    soundEngine.play('close');
    haptic(4);
    setMenuOpen(false);
  }, []);

  // Close the sheet and return to the top of the threshold when the state flips.
  useEffect(() => {
    if (!unlocked) {
      setMenuOpen(false);
      setActiveSection('');
      setHidden(false);
    }
  }, [unlocked]);

  // Chrome recedes: the header gains a ground after 24px and tucks away on
  // deliberate downward scrolling once there are memories to read.
  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    let frame = 0;
    const update = () => {
      frame = 0;
      ticking = false;
      const y = Math.max(0, window.scrollY);
      setScrolled(y > 24);
      const delta = y - lastY;
      if (Math.abs(delta) > 5) {
        if (unlockedRef.current && y > 220 && delta > 0) setHidden(true);
        else if (delta < 0 || y < 120) setHidden(false);
        lastY = y;
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      try {
        frame = requestAnimationFrame(update);
      } catch {
        update();
      }
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Highlight the chapter currently crossing the middle of the viewport.
  useEffect(() => {
    if (!unlocked || typeof IntersectionObserver === 'undefined') return;
    const sections = content.navigation
      .map((item) => document.getElementById(item.id))
      .filter((section): section is HTMLElement => Boolean(section));
    if (sections.length === 0) return;
    let observer: IntersectionObserver;
    try {
      observer = new IntersectionObserver(
        (entries) => {
          try {
            entries.forEach((entry) => {
              if (entry.isIntersecting) setActiveSection(entry.target.id);
            });
          } catch {
            // Highlighting is decorative; never let it break navigation.
          }
        },
        { rootMargin: '-42% 0px -52% 0px', threshold: 0 },
      );
      sections.forEach((section) => observer.observe(section));
    } catch {
      return;
    }
    return () => {
      try {
        observer.disconnect();
      } catch {
        // Ignore teardown failures.
      }
    };
  }, [unlocked]);

  const fromInitial = content.people.from.slice(0, 1);
  const toInitial = content.people.to.slice(0, 1);

  return (
    <>
      <header
        className={[
          'site-header',
          unlocked ? 'site-header--opened' : 'site-header--sealed',
          scrolled ? 'is-scrolled' : '',
          hidden && unlocked && !menuOpen ? 'is-hidden' : '',
          menuOpen ? 'is-menu-open' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="site-header__inner">
          <a href="#top" className="wordmark">
            <span className="wordmark__letter">{fromInitial}</span>
            <ArrowRightIcon size={16} className="wordmark__arrow" />
            <span className="wordmark__letter">{toInitial}</span>
            <span className="sr-only">, {content.footer.backToTop}</span>
          </a>

          {unlocked ? (
            <nav className="site-nav" aria-label={content.ui.primaryNavLabel}>
              <ul>
                {content.navigation.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className={`site-nav__link ${activeSection === item.id ? 'is-active' : ''}`}
                      aria-current={activeSection === item.id ? 'location' : undefined}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className="site-header__actions">
            <PreviewToggle unlocked={unlocked} onToggle={onTogglePreview} variant="header" />
            <div className="audio-controls" role="group" aria-label={content.sound.groupLabel}>
              <SoundToggle />
              <MusicToggle />
            </div>
            {unlocked ? (
              <button
                type="button"
                className="menu-trigger"
                onClick={openMenu}
                aria-label={content.ui.openContents}
                aria-expanded={menuOpen}
                aria-controls="contents-sheet"
                data-sound="none"
              >
                <ContentsIcon size={19} />
                <span className="menu-trigger__label" aria-hidden="true">
                  {content.ui.contentsTitle}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {unlocked ? <ContentsSheet open={menuOpen} onClose={closeMenu} /> : null}
    </>
  );
}
