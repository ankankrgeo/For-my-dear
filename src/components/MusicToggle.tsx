import { bgmEngine } from '../audio/bgmEngine';
import { soundEngine } from '../audio/soundEngine';
import { content } from '../data/content';
import { useMusicMuted } from '../hooks/useSoundEngine';
import { MusicOffIcon, MusicOnIcon } from './icons';

/**
 * Background music on/off control. Independent from the SFX toggle, persisted
 * in localStorage, and mirrored in aria-pressed for assistive tech.
 */
export function MusicToggle() {
  const muted = useMusicMuted();
  const label = muted ? content.music.turnOn : content.music.turnOff;

  const handleClick = () => {
    const willUnmute = bgmEngine.isMuted();
    if (willUnmute) soundEngine.unlock();
    bgmEngine.toggleMuted();
    if (willUnmute) bgmEngine.onUserGesture();
  };

  return (
    <button
      type="button"
      className={`audio-toggle music-toggle ${muted ? 'is-muted' : 'is-on'}`}
      onClick={handleClick}
      aria-label={label}
      aria-pressed={!muted}
      title={label}
    >
      <span className="audio-toggle__icon" aria-hidden="true">
        {muted ? <MusicOffIcon size={18} /> : <MusicOnIcon size={18} />}
      </span>
      <span className={`audio-toggle__dot ${muted ? '' : 'is-on'}`} aria-hidden="true" />
      <span className="audio-toggle__key" aria-hidden="true">
        {content.music.label}
      </span>{' '}
      <span className="audio-toggle__state" aria-hidden="true">
        {muted ? content.music.off : content.music.on}
      </span>
    </button>
  );
}
