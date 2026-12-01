// Plays the commentator's voice: small pieces of 24 kHz, 16-bit PCM audio,
// one right after the other, with no gaps.
const SAMPLE_RATE = 24_000;

export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextTime = 0;
  private playing = new Set<AudioBufferSourceNode>();
  /** Called when the last queued piece has finished playing. */
  onDrained: () => void = () => {};

  private context() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /** Call from a click (like Play), so the browser allows sound. */
  unlock() {
    this.context();
  }

  /** Queues one piece of audio right after the previous one. */
  play(base64: string) {
    const ctx = this.context();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gain!);
    const at = Math.max(ctx.currentTime + 0.05, this.nextTime);
    source.start(at);
    this.nextTime = at + buffer.duration;
    this.playing.add(source);
    source.onended = () => {
      this.playing.delete(source);
      if (this.playing.size === 0) this.onDrained();
    };
  }

  /** Seconds of audio still to play (0 when quiet). */
  get remaining() {
    if (!this.ctx || this.playing.size === 0) return 0;
    return Math.max(0, this.nextTime - this.ctx.currentTime);
  }

  /** True while audio is still playing or queued. */
  get busy() {
    return this.playing.size > 0;
  }

  /** Stops now and drops everything queued. */
  stop() {
    for (const source of this.playing) {
      source.onended = null;
      source.stop();
    }
    this.playing.clear();
    this.nextTime = 0;
  }

  /** Mute: the volume goes to 0 at once. */
  setMuted(muted: boolean) {
    if (this.gain) this.gain.gain.value = muted ? 0 : 1;
  }

  close() {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}
