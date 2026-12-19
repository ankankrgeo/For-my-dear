import { useRef } from 'react';
import type { Memory } from '../data/content';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { ChapterThreshold } from './ChapterThreshold';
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
 * voice notes → sealed letter → wish. The footer sits outside <main> in App
 * so the contentinfo landmark is top-level. Scroll reveals are set up once for
 * the whole surface so every section shares one arrival language.
 */
export function ExperienceView({ featuredMemory, celebrating }: ExperienceViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useScrollReveal(rootRef, true);

  return (
    <div className="experience" ref={rootRef}>
      <Hero featuredMemory={featuredMemory} celebrating={celebrating} />
      <ChapterThreshold kind="memories" />
      <ErrorBoundary scope="memories">
        <MemoriesSection />
      </ErrorBoundary>
      <ChapterThreshold kind="voices" />
      <VoiceNotesSection />
      <ChapterThreshold kind="letter" />
      <LetterSection />
      <ChapterThreshold kind="wish" />
      <WishSection />
    </div>
  );
}
