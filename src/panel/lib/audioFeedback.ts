// Synthesized click feedback via Web Audio API — no external file needed

class AudioFeedbackEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private getCtx(): AudioContext | null {
    if (typeof AudioContext === "undefined" && typeof (window as any).webkitAudioContext === "undefined") return null;
    if (!this.ctx) {
      try {
        this.ctx = new (AudioContext || (window as any).webkitAudioContext)();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  play(type: "click" | "soft" = "click") {
    if (this.muted) return;
    const ctx = this.getCtx();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "click") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(1200, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.04);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.07);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.04);
      }
    } catch {
      // ignore audio errors
    }
  }

  setMuted(muted: boolean) { this.muted = muted; }
  isMuted() { return this.muted; }
  toggle() { this.muted = !this.muted; return this.muted; }
}

export const audioFeedback = new AudioFeedbackEngine();