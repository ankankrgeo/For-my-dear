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

const VINYL_GROOVES = [
  54.2, 52, 49.9, 47.8, 45.7, 43.4, 41.5, 39.4, 37.3, 35.2, 33, 31.1, 29, 26.9, 25,
] as const;

const VINYL_TRACK_GAPS = [43.4, 33, 25] as const;

/**
 * Heirloom micro-vinyl turntable: an obsidian record with concentric
 * micro-grooves, an oxblood archival label (A · R + track index), a brass
 * spindle, a stationary diagonal light sheen above the disc, and a pivoting
 * antique-gold tonearm. Only the grooved rotor and the tonearm arm move, both
 * through GPU transform; the rotor's animation stays defined at all times with
 * animation-play-state toggled so pausing freezes it at its exact angle.
 */
const VinylDeck = memo(function VinylDeck({ trackNumber }: { trackNumber: string }) {
  const trackIndex = `A${trackNumber.replace(/^0+/, '') || '1'}`;
  return (
    <div className="voice-card__deck" aria-hidden="true">
      <span className="voice-card__deck-mark">
        <span>{`SIDE A · ${trackNumber}`}</span>
        <span>33⅓ RPM</span>
      </span>
      <div className="voice-card__deck-stage">
        <div className="voice-card__platter">
          <svg className="voice-card__disc" viewBox="0 0 120 120" focusable="false">
            <g className="voice-card__disc-rotor">
              <circle className="voice-card__vinyl-rim" cx="60" cy="60" r="57.4" />
              <circle className="voice-card__vinyl" cx="60" cy="60" r="55.2" />
              {VINYL_GROOVES.map((r, i) => (
                <circle
                  key={`g-${r}`}
                  className={`voice-card__groove${i % 4 === 1 ? ' is-bright' : ''}`}
                  cx="60"
                  cy="60"
                  r={r}
                />
              ))}
              {VINYL_TRACK_GAPS.map((r) => (
                <circle key={`t-${r}`} className="voice-card__groove-gap" cx="60" cy="60" r={r} />
              ))}
              <circle className="voice-card__label" cx="60" cy="60" r="22.6" />
              <circle className="voice-card__label-ring" cx="60" cy="60" r="21.2" />
              <circle className="voice-card__label-ring voice-card__label-ring--fine" cx="60" cy="60" r="17" />
              <path className="voice-card__label-ticks" d="M60 38.6 V41 M81.4 60 H79 M60 81.4 V79 M38.6 60 H41" />
              <text className="voice-card__label-title" x="60" y="53.4" textAnchor="middle">
                A · R
              </text>
              <text className="voice-card__label-index" x="60" y="72.4" textAnchor="middle">
                {trackIndex}
              </text>
              <circle className="voice-card__label-hole" cx="60" cy="60" r="3.6" />
            </g>
            <circle className="voice-card__spindle" cx="60" cy="60" r="2.5" />
            <circle className="voice-card__spindle-glint" cx="59.3" cy="59.1" r="0.8" />
          </svg>
          <span className="voice-card__vinyl-sheen" />
        </div>

        <svg className="voice-card__tonearm" viewBox="0 0 40 104" focusable="false">
          <circle className="tonearm__gimbal-base" cx="26" cy="14" r="8.2" />
          <circle className="tonearm__gimbal-ring" cx="26" cy="14" r="5.4" />
          <g className="voice-card__tonearm-arm">
            <rect className="tonearm__weight" x="20.6" y="1.2" width="10.8" height="9.2" rx="2.6" />
            <path className="tonearm__rod" d="M26 14 L10.4 86" />
            <path className="tonearm__headshell" d="M6.2 80.6 L14.6 78.2 L17.2 87.6 L9.2 90 Z" />
            <path className="tonearm__stylus" d="M11.8 89.4 L12.8 94.6 L10 93.4 Z" />
            <circle className="tonearm__pivot" cx="26" cy="14" r="3.1" />
          </g>
        </svg>
      </div>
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

      <VinylDeck trackNumber={note.number} />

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
