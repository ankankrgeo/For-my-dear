import { content } from '../data/content';

interface PreviewToggleProps {
  unlocked: boolean;
  onToggle: () => void;
  variant?: 'header' | 'footer';
  className?: string;
}

/**
 * Discreet two-state preview control. Switches between the sealed midnight
 * countdown and the opened 2027 keepsake without reloading the page.
 */
export function PreviewToggle({ unlocked, onToggle, variant = 'header', className = '' }: PreviewToggleProps) {
  const actionLabel = unlocked ? content.preview.actionToSealed : content.preview.actionToOpened;
  const stateLabel = unlocked ? content.preview.opened : content.preview.sealed;
  const footerLabel = unlocked ? content.preview.footerToSealed : content.preview.footerToOpened;
  const accessibleLabel = variant === 'footer' ? footerLabel : actionLabel;

  return (
    <button
      type="button"
      className={`preview-toggle preview-toggle--${variant} ${className}`.trim()}
      onClick={onToggle}
      aria-label={accessibleLabel}
      title={actionLabel}
      data-sound="none"
    >
      <span className={`preview-toggle__dot ${unlocked ? 'is-open' : ''}`} aria-hidden="true" />
      {variant === 'header' ? <span className="preview-toggle__key">{content.preview.label}</span> : null}{' '}
      <span className="preview-toggle__state">{variant === 'footer' ? footerLabel : stateLabel}</span>
    </button>
  );
}
