// Deterministic 1/f noise used by TeamSpeak playback comfort noise.
// The generator matches the native "New Shade of Pink" (Stefan Stenzel /
// Paul Stoffregen Audio) state machine and FIR tables.

const TAPS = 0x46000001;
const INITIAL_SEED = 0x5eeed1f5;
const INITIAL_STEP = 0xccc;
const HARD_MASKS = Object.freeze([
  0x0800, 0x0400, 0x0800, 0x0200,
  0x0800, 0x0400, 0x0800, 0x0100,
  0x0800, 0x0400, 0x0800, 0x0200,
  0x0800, 0x0400, 0x0800,
]);

function filterTerm(coefficient, state, shift) {
  const sign = (state >>> shift) & 1 ? 1 : -1;
  return 2048 * coefficient * sign;
}

function filterBank(coefficients, state) {
  let sum = 0;
  for (let index = 0; index < coefficients.length; index += 1) {
    sum += filterTerm(coefficients[index], state, index);
  }
  return Math.trunc(sum);
}

const PFIR_A = Object.freeze(
  Array.from({ length: 64 }, (_, state) =>
    filterBank(
      [1.190566, 0.162580, 0.002208, 0.025475, -0.001522, 0.007322],
      state,
    ),
  ),
);

const PFIR_B = Object.freeze(
  Array.from({ length: 64 }, (_, state) =>
    filterBank(
      [0.001774, 0.004529, -0.001561, 0.000776, -0.000486, 0.002017],
      state,
    ),
  ),
);

const PNMASK = new Uint16Array(256);
for (let index = 1; index < PNMASK.length; index += 1) {
  const lowestBit = index & -index;
  PNMASK[index] = 0x80 >>> (31 - Math.clz32(lowestBit));
}

export function comfortNoiseGain(level) {
  const decibels = Number(level);
  if (!Number.isFinite(decibels) || decibels > 0 || decibels <= -200) return 0;
  const exponent = Math.fround(decibels * Math.fround(0.1));
  return Math.fround(Math.sqrt(10 ** exponent));
}

export class ComfortNoiseGenerator {
  constructor(seed = INITIAL_SEED) {
    this.lfsr = seed >>> 0;
    this.inc = INITIAL_STEP;
    this.dec = INITIAL_STEP;
    this.accu = 0;
    this.pncnt = 0;
    this.batch = new Int16Array(16);
    this.batchOffset = 16;
  }

  nextStep(mask) {
    const bit = this.lfsr >>> 31;
    this.dec &= ~mask;
    this.lfsr = (this.lfsr << 1) >>> 0;
    this.dec |= this.inc & mask;
    if (bit) this.inc ^= mask;
    this.accu += this.inc - this.dec;
    if (bit) this.lfsr = (this.lfsr ^ TAPS) >>> 0;
    return (
      this.accu +
      PFIR_A[this.lfsr & 0x3f] +
      PFIR_B[(this.lfsr >>> 6) & 0x3f]
    );
  }

  generateBatch() {
    const mask = PNMASK[this.pncnt];
    this.pncnt = (this.pncnt + 1) & 0xff;
    this.batch[0] = this.nextStep(mask);
    for (let index = 0; index < HARD_MASKS.length; index += 1) {
      this.batch[index + 1] = this.nextStep(HARD_MASKS[index]);
    }
    this.batchOffset = 0;
    return this.batch;
  }

  fillSilence(outputChannels, level) {
    const channels = (Array.isArray(outputChannels)
      ? outputChannels
      : [outputChannels]).filter(Boolean);
    const frames = channels[0]?.length ?? 0;
    if (!channels.length || !frames) return;
    const scale = comfortNoiseGain(level);
    for (let frame = 0; frame < frames; frame += 1) {
      for (let channelIndex = 0; channelIndex < channels.length; channelIndex += 1) {
        if (this.batchOffset >= this.batch.length) this.generateBatch();
        const noise = this.batch[this.batchOffset++];
        const pcm16 = Math.trunc(Math.fround(noise * scale));
        if (pcm16) channels[channelIndex][frame] += pcm16 / 32768;
      }
    }
  }

  state() {
    return {
      lfsr: this.lfsr,
      inc: this.inc,
      dec: this.dec,
      accu: this.accu,
      pncnt: this.pncnt,
    };
  }
}

export function fillComfortNoiseIfSilent(outputChannels, generator, level) {
  const channels = (Array.isArray(outputChannels)
    ? outputChannels
    : [outputChannels]).filter(Boolean);
  const frames = channels[0]?.length ?? 0;
  if (!channels.length || !frames) return false;
  for (const samples of channels) {
    for (let index = 0; index < frames; index += 1) {
      if (samples[index] !== 0) return false;
    }
  }
  generator.fillSilence(channels, level);
  return true;
}
