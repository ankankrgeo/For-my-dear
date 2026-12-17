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
  const label = unlocked ? content.preview.actionToSealed : content.preview.actionToOpened;
  return (
    <button
      type="button"
      className={`preview-toggle preview-toggle--${variant} ${className}`.trim()}
      onClick={onToggle}
      aria-label={label}
      title={label}
    >
      <span className={`preview-toggle__dot ${unlocked ? 'is-open' : ''}`} aria-hidden="true" />
      {variant === 'header' ? <span className="preview-toggle__key">{content.preview.label}</span> : null}
      <span className="preview-toggle__state">
        {variant === 'footer'
          ? unlocked
            ? content.preview.footerToSealed
            : content.preview.footerToOpened
          : unlocked
            ? content.preview.opened
            : content.preview.sealed}
      </span>
    </button>
  );
}
