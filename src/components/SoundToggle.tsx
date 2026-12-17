import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useSoundMuted } from '../hooks/useSoundEngine';
import { SoundOffIcon, SoundOnIcon } from './icons';

/**
 * Quiet SFX on/off control in the header. Persists the preference, mirrors
 * state in aria-pressed, and gives an audible confirmation when sound returns.
 */
export function SoundToggle() {
  const muted = useSoundMuted();
  const label = muted ? content.sound.turnOn : content.sound.turnOff;

  const handleClick = () => {
    const willUnmute = soundEngine.isMuted();
    soundEngine.toggleMuted();
    if (willUnmute) {
      // This click is the gesture: create/resume the context, then confirm audibly.
      soundEngine.unlock();
      soundEngine.play('tap');
    }
  };

  return (
    <button
      type="button"
      className={`audio-toggle sound-toggle ${muted ? 'is-muted' : 'is-on'}`}
      onClick={handleClick}
      aria-label={label}
      aria-pressed={!muted}
      title={label}
    >
      <span className="audio-toggle__icon" aria-hidden="true">
        {muted ? <SoundOffIcon size={18} /> : <SoundOnIcon size={18} />}
      </span>
      <span className={`audio-toggle__dot ${muted ? '' : 'is-on'}`} aria-hidden="true" />
      <span className="audio-toggle__key" aria-hidden="true">
        {content.sound.label}
      </span>{' '}
      <span className="audio-toggle__state" aria-hidden="true">
        {muted ? content.sound.off : content.sound.on}
      </span>
    </button>
  );
}
