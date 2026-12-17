import { memo, useState, type CSSProperties } from 'react';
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

  return (
    <article
      className={`voice-card ${isActive ? 'is-active' : ''} ${isPlaying ? 'is-playing' : ''}`}
      data-reveal
      style={{ '--reveal-delay': `${(index % 3) * 70}ms` } as CSSProperties}
    >
      <header className="voice-card__head">
        <div className="voice-card__heading">
          <p className="voice-card__stamp">
            <span className={`voice-card__lamp ${isActive ? 'is-lit' : ''}`} aria-hidden="true" />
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

      <div className="voice-card__player">
        <button
          type="button"
          className="voice-card__play"
          onClick={() => voiceEngine.toggle(note.id)}
          aria-label={playLabel}
          aria-busy={isLoading || undefined}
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
          <WaveformScrubber noteId={note.id} title={note.title} peaks={peaks} duration={duration} position={position} />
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
