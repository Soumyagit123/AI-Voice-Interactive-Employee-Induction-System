/**
 * Economy Pari Components
 * Re-exports shared components from pari and adds economy-specific ones
 */

// Economy-specific audio manager
export { EconomyAudioManager } from './EconomyAudioManager';
export type { AudioManagerState, EconomyAudioManagerCallbacks } from './EconomyAudioManager';

// Shared components from original Pari
export { AvatarDisplay } from '../../pari/components/AvatarDisplay';
export type { AvatarState } from '../../pari/components/AvatarDisplay';

export { SlideViewer } from '../../pari/components/SlideViewer';

export { StatusIndicator } from '../../pari/components/StatusIndicator';
export type { ConnectionStatus, AgentStatus } from '../../pari/components/StatusIndicator';

export { TranscriptDisplay } from '../../pari/components/TranscriptDisplay';
export type { TranscriptEntry } from '../../pari/components/TranscriptDisplay';

export { ProgressBar } from '../../pari/components/ProgressBar';

export { TextInputFallback } from '../../pari/components/TextInputFallback';
