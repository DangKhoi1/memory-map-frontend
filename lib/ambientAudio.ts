// Trình phát nhạc nền ambient nhẹ nhàng bằng Web Audio API (không cần tải file ngoài)

class AmbientMusicPlayer {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private step = 0;
  private active = false;

  // Chuỗi hợp âm ấm áp: Cmaj7 - Am7 - Fmaj7 - G6
  private readonly chords: number[][] = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];

  start(): void {
    if (this.active || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.active = true;
    this.playChord();
    this.timerId = window.setInterval(() => this.playChord(), 2800);
  }

  private playChord(): void {
    if (!this.ctx || !this.active) return;
    const now = this.ctx.currentTime;
    const chord = this.chords[this.step % this.chords.length];
    this.step += 1;

    chord.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);

      gain.gain.setValueAtTime(0.0001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.035, now + i * 0.08 + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + 2.75);
    });
  }

  stop(): void {
    this.active = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const ambientPlayer = new AmbientMusicPlayer();
