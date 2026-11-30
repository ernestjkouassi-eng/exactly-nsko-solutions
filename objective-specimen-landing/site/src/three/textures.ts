import * as THREE from 'three';
import { fontsReady, MONO, SERIF, WIDE } from '../lib/fonts';
import { mulberry } from '../lib/math';
import { isMobile } from '../lib/device';

export const BONE = '#E9EAEC';
export const COBALT = '#1420E6';
export const GLOW = '#2B3CFF';
export const ACCENT = '#4D5BFF';
export const LABEL = '#AAB2FF';
export const INK = '#050609';
export const GRAPHITE = '#22252E';

/** 2D version of the mark: two strands crossing twice. */
export function drawHelix2D(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, a = GLOW, b = BONE, lw?: number) {
  const w = h * 0.42;
  const L = lw ?? h * 0.085;
  ctx.save();
  ctx.lineCap = 'round';
  const strand = (phase: number, col: string, alpha: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const px = x + w / 2 + Math.sin(t * Math.PI * 2 + phase) * (w / 2);
      const py = y + t * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = L;
    ctx.stroke();
  };
  strand(Math.PI, b, 0.9);
  strand(0, a, 1);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  return cx - x;
}

export type LabelSpec = {
  name: string;
  sub: string;
  index: string;
  specs: string[];
  stripe?: string;
};

/** Wrap-around tub label as a transparent canvas texture (front centre at u = 0.5). */
export function makeLabelTexture(spec: LabelSpec) {
  const W = isMobile ? 1024 : 2048;
  const H = Math.round(W * 0.27);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const s = W / 2048;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.scale(s, s);
    const h = 552;
    // cobalt stripe (wraps a vertical band left of the front panel)
    ctx.fillStyle = spec.stripe ?? COBALT;
    ctx.fillRect(612, 0, 74, h);
    ctx.fillStyle = 'rgba(170,178,255,0.9)';
    ctx.fillRect(612, 0, 4, h);
    // mark + wordmark
    drawHelix2D(ctx, 730, 44, 74, GLOW, BONE, 8);
    ctx.fillStyle = BONE;
    ctx.textBaseline = 'alphabetic';
    ctx.font = `500 19px ${WIDE}`;
    spaced(ctx, 'THE OBJECTIVE', 786, 74, 6.5);
    spaced(ctx, 'SPECIMEN', 786, 104, 6.5);
    ctx.font = `400 15px ${MONO}`;
    ctx.fillStyle = LABEL;
    ctx.fillText(spec.index + ' / MEMBERS FIRST', 1120, 74);
    ctx.fillText('NOT FOR SALE · PREVIEW', 1120, 98);
    // product name
    ctx.fillStyle = BONE;
    ctx.font = `400 170px ${SERIF}`;
    ctx.fillText(spec.name, 722, 300);
    ctx.font = `italic 400 44px ${SERIF}`;
    ctx.fillStyle = 'rgba(233,234,236,0.82)';
    ctx.fillText(spec.sub, 728, 356);
    // spec ladder
    ctx.font = `400 17px ${MONO}`;
    spec.specs.forEach((line, i) => {
      const y = 404 + i * 30;
      ctx.fillStyle = LABEL;
      ctx.fillText(`[0${i + 1}]`, 728, y);
      ctx.fillStyle = 'rgba(233,234,236,0.55)';
      ctx.fillRect(782, y - 6, 120, 1.5);
      ctx.fillStyle = BONE;
      ctx.fillText(line, 916, y);
      for (let k = 0; k < 6; k++) ctx.fillRect(1300 + k * 7, y - 14, 2, 14);
    });
    // back panel: barcode + legal
    const rnd = mulberry(7);
    let bx = 1640;
    ctx.fillStyle = BONE;
    while (bx < 1880) {
      const w = 2 + Math.floor(rnd() * 5);
      ctx.fillRect(bx, 380, w, 110);
      bx += w + 2 + Math.floor(rnd() * 5);
    }
    ctx.font = `400 15px ${MONO}`;
    ctx.fillText('OS-' + spec.index + '-2026 · ENCODED FOR THE FEW', 1640, 516);
    ctx.font = `400 15px ${MONO}`;
    ctx.fillStyle = 'rgba(233,234,236,0.6)';
    ['CONCEPT PACKAGING ONLY.', 'NOT A REAL PRODUCT LISTING.', 'NSKO SOLUTIONS PREVIEW.'].forEach((t, i) => ctx.fillText(t, 1640, 90 + i * 24));
    ctx.font = `700 64px ${WIDE}`;
    ctx.fillStyle = BONE;
    ctx.fillText(spec.index, 1640, 300);
    ctx.restore();
    tex.needsUpdate = true;
  };
  draw();
  fontsReady().then(draw);
  return tex;
}

/** Lid top disc: centred mark. */
export function makeLidTexture() {
  const S = isMobile ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    ctx.clearRect(0, 0, S, S);
    const k = S / 512;
    ctx.save();
    ctx.scale(k, k);
    ctx.strokeStyle = 'rgba(233,234,236,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.stroke();
    drawHelix2D(ctx, 226, 150, 150, GLOW, BONE, 12);
    ctx.font = `500 15px ${WIDE}`;
    ctx.fillStyle = 'rgba(233,234,236,0.8)';
    ctx.textAlign = 'center';
    ctx.fillText('T H E   O B J E C T I V E   S P E C I M E N', 256, 360);
    ctx.restore();
    tex.needsUpdate = true;
  };
  draw();
  fontsReady().then(draw);
  return tex;
}

/** 2x2 atlas of soft cumulus puffs (white, faint graphite underside). */
export function makeCloudAtlas() {
  const S = isMobile ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const ctx = c.getContext('2d')!;
  const rnd = mulberry(42);
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * S;
    const oy = Math.floor(k / 2) * S;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, S, S);
    ctx.clip();
    const blobs = 95;
    for (let i = 0; i < blobs; i++) {
      const ang = rnd() * Math.PI * 2;
      const rr = Math.pow(rnd(), 0.8) * 0.28;
      const x = ox + S * (0.5 + Math.cos(ang) * rr * 1.25);
      // flat-ish base, billowing top
      const y = oy + S * (0.6 - Math.abs(Math.sin(ang)) * rr * 0.9 + rnd() * 0.04);
      const r = S * (0.05 + rnd() * 0.11);
      const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.35, r * 0.05, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.45, 'rgba(240,241,244,0.5)');
      g.addColorStop(0.8, 'rgba(200,203,212,0.18)');
      g.addColorStop(1, 'rgba(200,203,212,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // soft underside shadow
    const sh = ctx.createLinearGradient(0, oy + S * 0.5, 0, oy + S * 0.72);
    sh.addColorStop(0, 'rgba(34,37,46,0)');
    sh.addColorStop(1, 'rgba(34,37,46,0.35)');
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = sh;
    ctx.fillRect(ox, oy, S, S);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** "0" / "1" glyph atlas for binary flecks drifting off the helix. */
export function makeGlyphAtlas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  const draw = () => {
    ctx.clearRect(0, 0, 128, 64);
    ctx.fillStyle = '#fff';
    ctx.font = `500 46px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', 32, 34);
    ctx.fillText('1', 96, 34);
    tex.needsUpdate = true;
  };
  draw();
  fontsReady().then(draw);
  return tex;
}

/** soft round sprite */
export function makeDotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** vertical light shaft gradient */
export function makeShaftTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const h = ctx.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,1)');
  h.addColorStop(0.5, 'rgba(0,0,0,0)');
  h.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = h;
  ctx.fillRect(0, 0, 64, 256);
  return new THREE.CanvasTexture(c);
}
