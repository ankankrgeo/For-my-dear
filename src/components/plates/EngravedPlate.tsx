import type { ComponentType } from 'react';
import { content, type Memory, type PlateMotif } from '../../data/content';
import { ChaiPlate } from './ChaiPlate';
import { RainPlate } from './RainPlate';
import { RoadPlate } from './RoadPlate';
import { KitchenPlate } from './KitchenPlate';
import { DiwaliPlate } from './DiwaliPlate';
import { DawnPlate } from './DawnPlate';

const SCENES: Record<PlateMotif, ComponentType> = {
  chai: ChaiPlate,
  rain: RainPlate,
  road: RoadPlate,
  kitchen: KitchenPlate,
  diwali: DiwaliPlate,
  dawn: DawnPlate,
};

interface EngravedPlateProps {
  memory: Memory;
  /** Used by the hero stack, where the plate is offset and slightly rotated. */
  compact?: boolean;
}

/**
 * Art-directed fallback for a memory without a photo: an engraved night plate
 * on a mineral tone field. Purely presentational; the parent supplies the
 * accessible name via the memory's alt text.
 */
export function EngravedPlate({ memory, compact = false }: EngravedPlateProps) {
  const Scene = SCENES[memory.plate.motif] ?? ChaiPlate;
  return (
    <div className={`plate plate--${memory.plate.tone}${compact ? ' plate--compact' : ''}`} aria-hidden="true">
      <Scene />
      <span className="plate__frame" />
      <span className="plate__stamp">{memory.plate.label}</span>
        <span className="plate__seal">
        <span>{content.people.from.slice(0, 1)}</span>
      </span>
      <span className="plate__grain" />
    </div>
  );
}
