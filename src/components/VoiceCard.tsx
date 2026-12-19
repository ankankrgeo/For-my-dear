import { memo, useState, type CSSProperties } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  PEAK_COUNT,
  createFallbackPeaks,
  voiceEngine,
  type VoiceEngineMode,
  type VoiceEngineStatus,
} from '../audio/voiceEngine';
import { content, type VoiceNote } from '../data/content';
import { clamp, formatDuration, formatLongDate } from '../lib/time';
import { ChevronDownIcon, ForwardTenIcon, PauseIcon, PlayIcon, RewindTenIcon } from './icons';
import { WaveformScrubber } from './WaveformScrubber';

interface VoiceCardProps {
  note: VoiceNote;
  index: number;
  position: number;
  duration: number;
  peaks: number[] | undefined;
  mode: VoiceEngineMode;
  isActive: boolean;
  status: VoiceEngineStatus;
  rate: number;
}

/**
 * Recessed darkroom tape window: two brass-hub reels joined by a hairline
 * magnetic tape path. Rotation is pure CSS (transform only) and stays defined
 * at all times with animation-play-state toggled, so pause freezes the reels
 * at their exact current angle instead of snapping back to 0deg.
 */
const TapeDeck = memo(function TapeDeck() {
  return (
    <div className="voice-card__deck" aria-hidden="true">
      <svg className="voice-card__tape" viewBox="0 0 360 78" focusable="false">
        <path className="voice-card__tape-path" d="M110 39 C150 66 210 66 250 39" />
        <path className="voice-card__tape-path voice-card__tape-path--faint" d="M110 39 C150 30 210 30 250 39" />
        <rect className="voice-card__tape-head" x="167" y="58" width="26" height="9" rx="2" />

        <g className="voice-card__reel voice-card__reel--left">
          <circle className="voice-card__reel-rim" cx="84" cy="39" r="26" />
          <circle className="voice-card__reel-pack" cx="84" cy="39" r="20" />
          <path
            className="voice-card__reel-spokes"
            d="M84 18 V29 M84 49 V60 M63 39 H74 M94 39 H105 M69.1 24.1 L76.9 31.9 M91.1 46.1 L98.9 53.9 M98.9 24.1 L91.1 31.9 M76.9 46.1 L69.1 53.9"
          />
          <circle className="voice-card__reel-hub" cx="84" cy="39" r="7.5" />
          <circle className="voice-card__reel-pin" cx="84" cy="39" r="2.2" />
        </g>

        <g className="voice-card__reel voice-card__reel--right">
          <circle className="voice-card__reel-rim" cx="276" cy="39" r="26" />
          <circle className="voice-card__reel-pack" cx="276" cy="39" r="16" />
          <path
            className="voice-card__reel-spokes"
            d="M276 18 V29 M276 49 V60 M255 39 H266 M286 39 H297 M261.1 24.1 L268.9 31.9 M283.1 46.1 L290.9 53.9 M290.9 24.1 L283.1 31.9 M268.9 46.1 L261.1 53.9"
          />
          <circle className="voice-card__reel-hub" cx="276" cy="39" r="7.5" />
          <circle className="voice-card__reel-pin" cx="276" cy="39" r="2.2" />
        </g>
      </svg>
    </div>
  );
});

/**
 * Memoised on primitive playback values, so only the active card re-renders on
 * the 30 fps position ticks; inactive cards keep identical props and skip them.
 */
export const VoiceCard = memo(function VoiceCard({
  note,
  index,
  position: rawPosition,
  duration: rawDuration,
  peaks: rawPeaks,
  mode,
  isActive,
  status,
  rate,
}: VoiceCardProps) {
  const [noteOpen, setNoteOpen] = useState(false);
  const isPlaying = isActive && status === 'playing';
  const isLoading = isActive && status === 'loading';
  const duration = rawDuration;
  const position = clamp(rawPosition, 0, duration);
  const peaks = rawPeaks ?? createFallbackPeaks(note.demoSeed, PEAK_COUNT);
  const showSample = isActive && mode === 'demo';
  const panelId = `voice-note-${note.id}`;

  const playLabel = `${isPlaying ? content.ui.pauseNote : content.ui.playNote}: ${note.title}`;

  const handlePlayToggle = () => {
    if (isPlaying) {
      voiceEngine.toggle(note.id);
      try {
        soundEngine.playTapeStop();
      } catch {
        // The tape detent is optional; playback still toggles.
      }
      return;
    }
    try {
      soundEngine.playTapePlay();
    } catch {
      // The tape detent is optional; playback still toggles.
    }
    voiceEngine.toggle(note.id);
  };

  return (
    <article
      className={`voice-card ${isActive ? 'is-active' : ''} ${isPlaying ? 'is-playing' : ''}`}
      data-reveal
      style={{ '--reveal-delay': `${(index % 3) * 70}ms` } as CSSProperties}
    >
      <span className="voice-card__aura" aria-hidden="true" />

      <header className="voice-card__head">
        <div className="voice-card__heading">
          <p className="voice-card__stamp">
            <span className="voice-card__pilot" aria-hidden="true">
              <span className={`voice-card__lamp ${isPlaying ? 'is-lit' : ''}`} />
              <span className="voice-card__pilot-glow" />
            </span>
            <span>{content.ui.voiceNotePrefix} {note.number}</span>
            <span className="voice-card__stamp-dot" aria-hidden="true" />
            <time dateTime={note.date}>{formatLongDate(note.date)}</time>
          </p>
          <h3 className="voice-card__title">{note.title}</h3>
        </div>
        <div className="voice-card__length" aria-label={`${content.ui.totalLength} ${formatDuration(duration)}`}>
          <span className="voice-card__length-label">{content.ui.total}</span>
          <span className="voice-card__length-value">{formatDuration(duration)}</span>
        </div>
      </header>

      <p className="voice-card__summary">{note.summary}</p>

      <TapeDeck />

      <div className="voice-card__player">
        <button
          type="button"
          className="voice-card__play"
          onClick={handlePlayToggle}
          aria-label={playLabel}
          aria-busy={isLoading || undefined}
          data-sound="none"
        >
          {isLoading ? (
            <span className="voice-card__spinner" aria-hidden="true" />
          ) : isPlaying ? (
            <PauseIcon size={24} />
          ) : (
            <PlayIcon size={24} />
          )}
        </button>

        <div className="voice-card__track">
          <WaveformScrubber
            noteId={note.id}
            title={note.title}
            peaks={peaks}
            duration={duration}
            position={position}
            isPlaying={isPlaying}
          />
          <div className="voice-card__timers" aria-hidden="true">
            <span className="voice-card__elapsed">{formatDuration(position)}</span>
            <span className="voice-card__remaining">−{formatDuration(Math.max(0, duration - position))}</span>
          </div>
        </div>
      </div>

      <div className="voice-card__tools">
        <div className="voice-card__transport">
          <button
            type="button"
            className="player-tool"
            onClick={() => voiceEngine.skip(note.id, -10)}
            aria-label={`${content.ui.backTen}: ${note.title}`}
            title={content.ui.backTen}
          >
            <RewindTenIcon size={22} />
          </button>
          <button
            type="button"
            className="player-tool"
            onClick={() => voiceEngine.skip(note.id, 10)}
            aria-label={`${content.ui.forwardTen}: ${note.title}`}
            title={content.ui.forwardTen}
          >
            <ForwardTenIcon size={22} />
          </button>
          <button
            type="button"
            className={`player-tool player-tool--speed ${rate === 1.25 ? 'is-fast' : ''}`}
            onClick={() => voiceEngine.cycleRate()}
            aria-label={`${content.ui.speedLabel}: ${rate === 1 ? '1 times' : '1.25 times'}. ${content.ui.speedAction}`}
            title={content.ui.speedAction}
          >
            {rate === 1 ? '1×' : '1.25×'}
          </button>
          {showSample ? (
            <span className="voice-card__sample" title={content.ui.sampleToneTitle}>
              {content.ui.sampleTone}
            </span>
          ) : isLoading ? (
            <span className="voice-card__sample">{content.ui.loadingTone}</span>
          ) : null}
        </div>

        <button
          type="button"
          className={`voice-card__toggle ${noteOpen ? 'is-open' : ''}`}
          aria-expanded={noteOpen}
          aria-controls={panelId}
          onClick={() => setNoteOpen((open) => !open)}
        >
          <span>{noteOpen ? content.ui.hideNote : content.ui.readNote}</span>
          <ChevronDownIcon size={18} />
        </button>
      </div>

      <div id={panelId} className={`voice-card__transcript ${noteOpen ? 'is-open' : ''}`} inert={!noteOpen}>
        <div className="voice-card__transcript-inner">
          <div className="voice-card__transcript-body">
            {note.transcript.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
});
