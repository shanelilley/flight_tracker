import type { NarrationCue } from './types';

/**
 * Narration engine for the disaster briefings.
 *
 * Two delivery channels, both driven by the replay clock in the disasters store:
 *  1. Timed on-screen subtitles — always available, derived purely from cue timestamps.
 *  2. Optional spoken audio via the Web Speech API — best effort; silently disabled when the browser
 *     has no speech voices (headless test runners, some Linux installs).
 */

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** The cue active at replay time t, or undefined before the first cue. */
export function cueAt(cues: NarrationCue[], t: number): NarrationCue | undefined {
  let active: NarrationCue | undefined;
  for (const c of cues) {
    if (c.t <= t) active = c;
    else break;
  }
  return active;
}

/** Index of the cue active at replay time t, or -1 before the first cue. */
export function cueIndexAt(cues: NarrationCue[], t: number): number {
  let idx = -1;
  for (let i = 0; i < cues.length; i++) {
    if (cues[i]!.t <= t) idx = i;
    else break;
  }
  return idx;
}

/**
 * Spoken narration controller. One utterance per cue, spoken when the replay clock crosses it.
 * Seeking backwards re-arms the queue; closing the briefing cancels any speech in flight.
 */
export class Narrator {
  private spokenThrough = -1;
  private enabled = false;

  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (!enabled) this.cancel();
  }

  /** Call on every clock tick with the index of the cue now active; speaks newly-crossed cues. */
  advance(cueIndex: number): void {
    if (!this.enabled || !speechSupported()) return;
    if (cueIndex <= this.spokenThrough) {
      // Seeked backwards: re-arm so crossed cues can speak again.
      if (cueIndex < this.spokenThrough) this.cancel();
      return;
    }
    const cues = this.cuesRef;
    for (let i = this.spokenThrough + 1; i <= cueIndex; i++) {
      const cue = cues[i];
      if (cue) this.speak(cue.text);
    }
    this.spokenThrough = cueIndex;
  }

  reset(cues: NarrationCue[]): void {
    this.cuesRef = cues;
    this.spokenThrough = -1;
    this.cancel();
  }

  cancel(): void {
    this.spokenThrough = -1;
    if (speechSupported()) window.speechSynthesis.cancel();
  }

  private cuesRef: NarrationCue[] = [];

  private speak(text: string): void {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    window.speechSynthesis.speak(u);
  }
}