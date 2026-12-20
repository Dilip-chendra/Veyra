/**
 * Pure Edge- & browser-safe ISO/IEC 18004 QR Code Matrix Generator (Byte mode, ECC Level M).
 * Zero external network calls or binary dependencies. Supports Versions 1–8 (up to 152 UTF-8 bytes).
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const work = new Array(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) work[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = work[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        work[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return work.slice(data.length);
}

interface QrVersionSpec {
  version: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number[]; // length per group block (for versions 1-8 M)
  alignCenters: number[];
}

// ISO/IEC 18004 Level M specs for Versions 1..8
const VERSION_SPECS: QrVersionSpec[] = [
  { version: 1, dataCodewords: 16, ecPerBlock: 10, blocks: [16], alignCenters: [] },
  { version: 2, dataCodewords: 28, ecPerBlock: 16, blocks: [28], alignCenters: [6, 18] },
  { version: 3, dataCodewords: 44, ecPerBlock: 26, blocks: [44], alignCenters: [6, 22] },
  { version: 4, dataCodewords: 64, ecPerBlock: 18, blocks: [32, 32], alignCenters: [6, 26] },
  { version: 5, dataCodewords: 86, ecPerBlock: 24, blocks: [43, 43], alignCenters: [6, 30] },
  { version: 6, dataCodewords: 108, ecPerBlock: 16, blocks: [27, 27, 27, 27], alignCenters: [6, 34] },
  { version: 7, dataCodewords: 124, ecPerBlock: 18, blocks: [31, 31, 31, 31], alignCenters: [6, 22, 38] },
  { version: 8, dataCodewords: 154, ecPerBlock: 22, blocks: [38, 38, 39, 39], alignCenters: [6, 24, 42] },
];

const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
};

function computeFormatBits(maskPattern: number): number {
  // ECC Level M = 00
  const data = (0b00 << 3) | (maskPattern & 0x7);
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeCodewords(bytes: Uint8Array): { spec: QrVersionSpec; interleaved: number[] } {
  // Each byte payload needs 4-bit mode + 8-bit length + bytes + up to 4-bit terminator
  const neededBytes = Math.ceil((12 + bytes.length * 8) / 8);
  const spec = VERSION_SPECS.find((s) => s.dataCodewords >= neededBytes) || VERSION_SPECS[VERSION_SPECS.length - 1];
  const clipped = bytes.slice(0, spec.dataCodewords - 2);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(clipped.length, 8);
  for (let i = 0; i < clipped.length; i++) pushBits(clipped[i], 8);

  const maxBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCws: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCws.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCws.length < spec.dataCodewords) {
    dataCws.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  // Split into RS blocks and compute EC
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (const blen of spec.blocks) {
    const blk = dataCws.slice(cursor, cursor + blen);
    cursor += blen;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, spec.ecPerBlock));
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      if (i < ec.length) interleaved.push(ec[i]);
    }
  }
  return { spec, interleaved };
}

function buildMatrix(spec: QrVersionSpec, codewords: number[]): boolean[][] {
  const size = spec.version * 4 + 17;
  const modules: (boolean | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = val;
    isFunction[r][c] = true;
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const onOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inSep = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        setFn(r, c, !inSep && (onOuter || inCore));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = spec.alignCenters;
  for (const r of centers) {
    for (const c of centers) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.max(Math.abs(dr), Math.abs(dc)) === 2 || (dr === 0 && dc === 0);
          setFn(r + dr, c + dc, val);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFn(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFn(i, 6, i % 2 === 0);
  }

  // Dark module
  setFn(4 * spec.version + 9, 8, true);

  // Reserve format & version areas
  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) setFn(8, i, false);
    if (!isFunction[i][8]) setFn(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFn(8, size - 1 - i, false);
    setFn(size - 1 - i, 8, false);
  }
  if (spec.version >= 7) {
    const vBits = VERSION_INFO_BITS[spec.version] || 0;
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >> i) & 1);
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setFn(r, c, bit);
      setFn(c, r, bit);
    }
  }

  // Place data bits in zig-zag order
  const allBits: boolean[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push(Boolean((cw >> i) & 1));
  }
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = right + dc;
        if (!isFunction[r][c]) {
          modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : false;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate 8 mask patterns and choose lowest penalty
  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid: boolean[][] = [];

  for (let mask = 0; mask < 8; mask++) {
    const grid = modules.map((row, r) =>
      row.map((val, c) => {
        if (isFunction[r][c]) return Boolean(val);
        let flip = false;
        if (mask === 0) flip = (r + c) % 2 === 0;
        else if (mask === 1) flip = r % 2 === 0;
        else if (mask === 2) flip = c % 3 === 0;
        else if (mask === 3) flip = (r + c) % 3 === 0;
        else if (mask === 4) flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        else if (mask === 5) flip = ((r * c) % 2) + ((r * c) % 3) === 0;
        else if (mask === 6) flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        else flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        return Boolean(val) !== flip;
      })
    );

    // Apply format bits for mask evaluation
    const fmt = computeFormatBits(mask);
    for (let i = 0; i < 6; i++) grid[8][i] = Boolean((fmt >> (14 - i)) & 1);
    grid[8][7] = Boolean((fmt >> 8) & 1);
    grid[8][8] = Boolean((fmt >> 7) & 1);
    grid[7][8] = Boolean((fmt >> 6) & 1);
    for (let i = 0; i < 6; i++) grid[5 - i][8] = Boolean((fmt >> i) & 1);
    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = Boolean((fmt >> i) & 1);
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = Boolean((fmt >> (14 - i)) & 1);

    let penalty = 0;
    for (let r = 0; r < size; r++) {
      let runLen = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) runLen += 1;
        else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c++) {
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) runLen += 1;
        else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = mask;
      bestGrid = grid;
    }
  }

  void bestMask;
  return bestGrid;
}

export function generateQrMatrix(text: string): boolean[][] {
  const te = new TextEncoder();
  const bytes = te.encode(String(text || "https://veyrai.world"));
  const { spec, interleaved } = encodeCodewords(bytes);
  return buildMatrix(spec, interleaved);
}
