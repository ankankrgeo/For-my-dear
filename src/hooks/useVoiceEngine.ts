import { useSyncExternalStore } from 'react';
import { voiceEngine, type VoiceEngineSnapshot } from '../audio/voiceEngine';

export function useVoiceEngine(): VoiceEngineSnapshot {
  return useSyncExternalStore(voiceEngine.subscribe, voiceEngine.getSnapshot, voiceEngine.getSnapshot);
}
