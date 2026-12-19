import { useRef } from 'react';
import type { Memory } from '../data/content';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { ChapterBridge } from './ChapterInterlude';
import { ErrorBoundary } from './ErrorBoundary';
import { Hero } from './Hero';
import { LetterSection } from './LetterSection';
import { MemoriesSection } from './MemoriesSection';
import { VoiceNotesSection } from './VoiceNotesSection';
import { WishSection } from './WishSection';

interface ExperienceViewProps {
  featuredMemory: Memory;
  celebrating: boolean;
}

/**
 * The opened 2027 keepsake. Order is the reading path: cover → memories →
 * voice notes → sealed letter → wish. Static palette bridges keep the page
 * surface seamless; fullscreen chapter interludes are owned by App. The
 * footer sits outside <main> in App so the contentinfo landmark is top-level.
 * Scroll reveals are set up once for the whole surface so every section shares
 * one arrival language.
 */
export function ExperienceView({ featuredMemory, celebrating }: ExperienceViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useScrollReveal(rootRef, true);

  return (
    <div className="experience" ref={rootRef}>
      <Hero featuredMemory={featuredMemory} celebrating={celebrating} />
      <ChapterBridge chapter="memories" />
      <ErrorBoundary scope="memories">
        <MemoriesSection />
      </ErrorBoundary>
      <ChapterBridge chapter="voices" />
      <VoiceNotesSection />
      <ChapterBridge chapter="letter" />
      <LetterSection />
      <ChapterBridge chapter="wish" />
      <WishSection />
    </div>
  );
}
