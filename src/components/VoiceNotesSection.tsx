import { content } from '../data/content';
import { useVoiceEngine } from '../hooks/useVoiceEngine';
import { VoiceCard } from './VoiceCard';

export function VoiceNotesSection() {
  const snapshot = useVoiceEngine();
  const listening = snapshot.status === 'playing';

  return (
    <section
      id="voice-notes"
      className={`voice${listening ? ' voice--listening' : ''}`}
      aria-labelledby="voice-title"
      tabIndex={-1}
      data-sound-section
    >
      <div className="container voice__inner">
        <div className="voice__aside">
          <div className="voice__intro" data-reveal>
            <h2 id="voice-title" className="section-title voice__title">
              <span>{content.voice.titleLead}</span> <em>{content.voice.titleAccent}</em>
            </h2>
            <p className="voice__lede">{content.voice.intro}</p>
            <p className="voice__aside-note">
              <span className="voice__aside-rule" aria-hidden="true" />
              {content.voice.aside}
            </p>
          </div>

          <svg
            className={`voice__reel ${snapshot.status === 'playing' ? 'is-spinning' : ''}`}
            viewBox="0 0 260 76"
            aria-hidden="true"
            focusable="false"
            data-reveal
          >
            <g className="voice__reel-wheel voice__reel-wheel--left">
              <circle cx="38" cy="38" r="24" />
              <circle cx="38" cy="38" r="7" />
              <path d="M38 14 V31 M38 45 V62 M14 38 H31 M45 38 H62 M21 21 L33 33 M43 43 L55 55 M55 21 L43 33 M33 43 L21 55" />
            </g>
            <g className="voice__reel-wheel voice__reel-wheel--right">
              <circle cx="222" cy="38" r="24" />
              <circle cx="222" cy="38" r="7" />
              <path d="M222 14 V31 M222 45 V62 M198 38 H215 M229 38 H246 M205 21 L217 33 M227 43 L239 55 M239 21 L227 33 M217 43 L205 55" />
            </g>
            <path className="voice__reel-tape" d="M62 38 C100 8 160 8 198 38 M62 38 C100 68 160 68 198 38" />
            <path className="voice__reel-wave" d="M86 38 v-6 v12 v-18 v24 v-14 v8 M98 38 v-10 v20 v-26 v32 v-18 v12 M110 38 v-4 v8 v-14 v20 v-10 v6 M122 38 v-12 v24 v-30 v36 v-20 v10 M134 38 v-6 v12 v-18 v24 v-14 v8 M146 38 v-2 v4 v-10 v16 v-8 M158 38 v-8 v16 v-22 v28 v-16 v8 M170 38 v-4 v8 v-12 v16 v-8 M182 38 v-6 v12 v-16 v20 v-10" />
            <text x="130" y="70" textAnchor="middle">
              {content.voice.reelLabel}
            </text>
          </svg>
        </div>

        <div className="voice__cards">
          {content.voice.items.map((note, index) => {
            const isActive = snapshot.activeId === note.id;
            const runtime = snapshot.all[note.id];
            return (
              <VoiceCard
                key={note.id}
                note={note}
                index={index}
                position={runtime?.position ?? 0}
                duration={runtime?.duration ?? note.duration}
                peaks={runtime?.peaks}
                mode={runtime?.mode ?? 'unknown'}
                isActive={isActive}
                status={isActive ? snapshot.status : 'idle'}
                rate={snapshot.rate}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
