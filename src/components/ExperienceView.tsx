import { useRef } from 'react';
import type { Memory } from '../data/content';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { Footer } from './Footer';
import { Hero } from './Hero';
import { LetterSection } from './LetterSection';
import { MemoriesSection } from './MemoriesSection';
import { VoiceNotesSection } from './VoiceNotesSection';
import { WishSection } from './WishSection';

interface ExperienceViewProps {
  featuredMemory: Memory;
  celebrating: boolean;
  onTogglePreview: () => void;
}

/**
 * The opened 2027 keepsake. Order is the reading path: cover → memories →
 * voice notes → sealed letter → wish → closing. Scroll reveals are set up once
 * for the whole surface so every section shares one arrival language.
 */
export function ExperienceView({ featuredMemory, celebrating, onTogglePreview }: ExperienceViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useScrollReveal(rootRef, true);

  return (
    <div className="experience" ref={rootRef}>
      <Hero featuredMemory={featuredMemory} celebrating={celebrating} />
      <MemoriesSection />
      <VoiceNotesSection />
      <LetterSection />
      <WishSection />
      <Footer unlocked onTogglePreview={onTogglePreview} />
    </div>
  );
}
