import { useRef } from 'react';
import { content } from '../data/content';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { ArrowRightIcon, ArrowUpIcon } from './icons';
import { PreviewToggle } from './PreviewToggle';

interface FooterProps {
  unlocked: boolean;
  onTogglePreview: () => void;
}

export function Footer({ unlocked, onTogglePreview }: FooterProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  useScrollReveal(footerRef, true);
  const fromInitial = content.people.from.slice(0, 1);
  const toInitial = content.people.to.slice(0, 1);

  return (
    <footer ref={footerRef} className="site-footer" role="contentinfo" data-sound-section>
      <div className="container site-footer__inner" data-reveal>
        <p className="site-footer__closing">
          <span>{content.footer.closingLead}</span> <em>{content.footer.closingAccent}</em>
        </p>

        <div className="site-footer__row">
          <span className="site-footer__monogram" aria-hidden="true">
            <span>{fromInitial}</span>
            <ArrowRightIcon size={15} />
            <span>{toInitial}</span>
          </span>
          <p className="site-footer__note">{content.footer.note}</p>
          <div className="site-footer__actions">
            <PreviewToggle unlocked={unlocked} onToggle={onTogglePreview} variant="footer" />
            <a href="#top" className="site-footer__top">
              <ArrowUpIcon size={16} />
              <span>{content.footer.backToTop}</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
