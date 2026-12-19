import * as THREE from 'three';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function createSeededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const squareTexCache = new Map<string, THREE.CanvasTexture>();
const coordsTexCache = new Map<string, THREE.CanvasTexture>();

export function createSquareTexture(
  type: 'wood' | 'marble' | 'matte' | 'grid',
  baseHex: string,
  seed: number
): THREE.CanvasTexture {
  const key = `${type}|${baseHex}|${seed}`;
  const cached = squareTexCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(seed);
  const [r, g, b] = hexToRgb(baseHex);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (type === 'wood') {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    const freqY = 0.045 + rand() * 0.025;
    const freqX = 0.014 + rand() * 0.01;
    const phase = rand() * Math.PI * 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave =
          Math.sin(y * freqY + Math.sin(x * freqX + phase) * 2.6) * 0.5 +
          Math.sin(y * freqY * 2.3 + x * 0.008) * 0.25;
        const fine = (Math.sin(y * 0.55 + x * 0.03) * 0.5 + 0.5) * 6 - 3;
        const delta = wave * 16 + fine;
        const idx = (y * size + x) * 4;
        data[idx] = clampByte(r + delta);
        data[idx + 1] = clampByte(g + delta * 0.85);
        data[idx + 2] = clampByte(b + delta * 0.65);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (type === 'marble') {
    for (let i = 0; i < 40; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 25 + rand() * 70;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      const bright = rand() > 0.5 ? 18 : -16;
      grad.addColorStop(
        0,
        `rgba(${clampByte(r + bright)}, ${clampByte(g + bright)}, ${clampByte(b + bright)}, 0.12)`
      );
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const isLight = (r + g + b) / 3 > 128;
    const veinCount = 4 + Math.floor(rand() * 3);
    for (let v = 0; v < veinCount; v++) {
      ctx.beginPath();
      let x = rand() * size;
      let y = 0;
      ctx.moveTo(x, y);
      for (let step = 0; step <= 14; step++) {
        y = (step / 14) * size;
        x += (rand() - 0.45) * 34;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isLight
        ? `rgba(115, 126, 145, ${0.14 + rand() * 0.14})`
        : `rgba(215, 224, 240, ${0.1 + rand() * 0.12})`;
      ctx.lineWidth = 0.8 + rand() * 1.8;
      ctx.stroke();
    }
  } else if (type === 'matte') {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const grain = (rand() - 0.5) * 10 + Math.sin(x * 0.6) * Math.cos(y * 0.6) * 2.5;
        const idx = (y * size + x) * 4;
        data[idx] = clampByte(r + grain);
        data[idx + 1] = clampByte(g + grain);
        data[idx + 2] = clampByte(b + grain);
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (type === 'grid') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, `rgb(${clampByte(r + 12)}, ${clampByte(g + 16)}, ${clampByte(b + 22)})`);
    grad.addColorStop(1, `rgb(${clampByte(r - 8)}, ${clampByte(g - 8)}, ${clampByte(b - 6)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(56, 232, 255, 0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, size - 8, size - 8);

    ctx.strokeStyle = 'rgba(56, 232, 255, 0.07)';
    ctx.lineWidth = 1;
    for (let p = 32; p < size; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  squareTexCache.set(key, texture);
  return texture;
}

/**
 * Bakes all 32 board coordinate labels (A-H, 1-8 on all 4 frame borders)
 * into a single transparent overlay texture — 1 draw call instead of 32!
 */
export function createBoardCoordsTexture(colorHex: string): THREE.CanvasTexture {
  const cached = coordsTexCache.get(colorHex);
  if (cached) return cached;

  const size = 1024;
  const worldSpan = 9.12;
  const pxPerUnit = size / worldSpan;
  const center = size / 2;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = colorHex;
  ctx.globalAlpha = 0.82;
  ctx.font = '700 28px "Zain", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const drawAt = (label: string, wx: number, wz: number, rotRad = 0) => {
    const px = center + wx * pxPerUnit;
    const py = center + wz * pxPerUnit;
    ctx.save();
    ctx.translate(px, py);
    if (rotRad !== 0) ctx.rotate(rotRad);
    ctx.fillText(label, 0, 1);
    ctx.restore();
  };

  for (let i = 0; i < 8; i++) {
    const wx = i - 3.5;
    const wzRank = 3.5 - i;
    drawAt(files[i], wx, 4.32, 0);
    drawAt(files[i], wx, -4.32, Math.PI);
    drawAt(String(i + 1), -4.32, wzRank, 0);
    drawAt(String(i + 1), 4.32, wzRank, Math.PI);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  coordsTexCache.set(colorHex, texture);
  return texture;
}
