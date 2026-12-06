let ctx: AudioContext | undefined;

/** A soft two-note chime used for overhead alerts. */
export function chime(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);
    [
      [880, 0],
      [1318.5, 0.16],
    ].forEach(([freq, delay]) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq!;
      gain.gain.setValueAtTime(0, now + delay!);
      gain.gain.linearRampToValueAtTime(1, now + delay! + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay! + 0.9);
      osc.connect(gain).connect(master);
      osc.start(now + delay!);
      osc.stop(now + delay! + 1);
    });
  } catch {
    // Audio is best-effort.
  }
}
