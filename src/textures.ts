import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalize(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  hazelnutShell: THREE.CanvasTexture;
  mountainSurface: THREE.CanvasTexture;
  mountainBump: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  woodBark: THREE.CanvasTexture;
  treeRings: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  burlap: THREE.CanvasTexture;
  plaidShirt: THREE.CanvasTexture;
  redAwning: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  tarp: THREE.CanvasTexture;
  kernel: THREE.CanvasTexture;
}

let cached: TextureLibrary | null = null;

export function getTextures(): TextureLibrary {
  if (cached) return cached;
  cached = {
    hazelnutShell: createHazelnutShellTexture(),
    mountainSurface: createMountainSurfaceTexture(),
    mountainBump: createMountainBumpTexture(),
    grass: createGrassTexture(),
    dirt: createDirtTexture(),
    woodBark: createWoodBarkTexture(),
    treeRings: createTreeRingTexture(),
    woodPlank: createWoodPlankTexture(),
    burlap: createBurlapTexture(),
    plaidShirt: createPlaidShirtTexture(),
    redAwning: createRedAwningTexture(),
    brushedMetal: createBrushedMetalTexture(),
    tarp: createTarpTexture(),
    kernel: createKernelTexture(),
  };
  return cached;
}

function createHazelnutShellTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#4f2912'); // pointed tip darker
  g.addColorStop(0.18, '#8a4c21');
  g.addColorStop(0.55, '#a8612b');
  g.addColorStop(0.82, '#7d441d');
  g.addColorStop(0.86, '#cfa575'); // hilum rim
  g.addColorStop(1.0, '#e0c097'); // pale flat base scar
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Longitudinal woody stripes (çizgili kabuk)
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 256;
    const w = 1 + (i % 3);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(46, 22, 8, 0.28)' : 'rgba(220, 160, 96, 0.14)';
    ctx.fillRect(x, 0, w, 218);
  }

  // Slight organic mottling
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 215;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(40,18,6,0.16)' : 'rgba(235,180,115,0.10)';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + Math.random() * 5, 1 + Math.random() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(c, 1, 1, true);
}

function createMountainSurfaceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#3b1f0d';
  ctx.fillRect(0, 0, 512, 512);

  // Seeded deterministic PRNG
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1400; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 7.5;
    const angle = rand() * Math.PI * 2;
    const hueShift = (rand() - 0.5) * 28;
    const cr = Math.min(255, Math.max(70, 148 + hueShift));
    const cg = Math.min(255, Math.max(38, 86 + hueShift * 0.6));
    const cb = Math.min(255, Math.max(16, 38 + hueShift * 0.35));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Shadow underneath
    ctx.fillStyle = 'rgba(20, 9, 3, 0.55)';
    ctx.beginPath();
    ctx.ellipse(1.5, 2.2, r * 1.05, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Nut body
    const ng = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r * 1.2);
    ng.addColorStop(0, `rgb(${Math.min(255, cr + 38)}, ${Math.min(255, cg + 28)}, ${Math.min(255, cb + 18)})`);
    ng.addColorStop(0.65, `rgb(${cr}, ${cg}, ${cb})`);
    ng.addColorStop(1, `rgb(${cr * 0.45}, ${cg * 0.42}, ${cb * 0.38})`);
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.1, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Occasional light hilum scar
    if (rand() > 0.62) {
      ctx.fillStyle = 'rgba(218, 178, 128, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, 0, r * 0.32, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stripes
    ctx.strokeStyle = 'rgba(52, 22, 7, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.28);
    ctx.lineTo(r * 0.8, -r * 0.12);
    ctx.moveTo(-r * 0.5, r * 0.26);
    ctx.lineTo(r * 0.8, r * 0.10);
    ctx.stroke();

    ctx.restore();
  }
  return finalize(c, 5, 3, true);
}

function createMountainBumpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#202020';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 950; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 3.5 + rand() * 4.5;
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, '#f0f0f0');
    g.addColorStop(0.7, '#999999');
    g.addColorStop(1, '#1c1c1c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(c, 5, 3, false);
}

function createGrassTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#476d2c';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 4 + Math.random() * 10;
    const lean = (Math.random() - 0.5) * 6;
    const gVal = 92 + Math.floor(Math.random() * 56);
    const rVal = 54 + Math.floor(Math.random() * 38);
    ctx.strokeStyle = `rgb(${rVal}, ${gVal}, ${28 + Math.floor(Math.random() * 22)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean, y - h);
    ctx.stroke();
  }
  // Tiny clover / earth specks
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(92,70,42,0.22)' : 'rgba(165,190,82,0.18)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 1.5 + Math.random() * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(c, 16, 16, true);
}

function createDirtTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b6f4e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = (Math.random() - 0.5) * 40;
    ctx.fillStyle = `rgb(${132 + v}, ${105 + v * 0.8}, ${74 + v * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, 1 + Math.random() * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(c, 3, 3, true);
}

function createWoodBarkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4e3522';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(32,18,10,0.45)' : 'rgba(116,84,54,0.32)';
    ctx.fillRect(x, 0, 2 + Math.random() * 7, 256);
  }
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = 'rgba(26,15,8,0.28)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 12 + Math.random() * 20, 2);
  }
  return finalize(c, 2, 1, true);
}

function createTreeRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c2925e';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 122; r > 6; r -= 7) {
    ctx.strokeStyle = r % 14 === 0 ? 'rgba(92,58,28,0.35)' : 'rgba(148,104,58,0.24)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Bark rim
  ctx.strokeStyle = '#4e3522';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 123, 0, Math.PI * 2);
  ctx.stroke();
  // Subtle wood crack
  ctx.strokeStyle = 'rgba(54,32,14,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(192, 174);
  ctx.stroke();
  return finalize(c, 1, 1, true);
}

function createWoodPlankTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8b5e36';
  ctx.fillRect(0, 0, 256, 256);
  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = (i % 2 === 0 ? 1 : -1) * 12;
    ctx.fillStyle = `rgb(${139 + shade}, ${94 + shade * 0.7}, ${54 + shade * 0.4})`;
    ctx.fillRect(0, i * ph + 1, 256, ph - 2);
    ctx.fillStyle = 'rgba(42,24,10,0.6)';
    ctx.fillRect(0, i * ph, 256, 2);
    for (let g = 0; g < 16; g++) {
      ctx.fillStyle = 'rgba(72,42,18,0.16)';
      ctx.fillRect(0, i * ph + 3 + Math.random() * (ph - 6), 256, 1.5);
    }
  }
  return finalize(c, 1, 1, true);
}

function createBurlapTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#a88754';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 6) {
    ctx.fillStyle = i % 12 === 0 ? 'rgba(66,46,22,0.22)' : 'rgba(218,190,136,0.18)';
    ctx.fillRect(i, 0, 3, 256);
    ctx.fillRect(0, i, 256, 3);
  }
  return finalize(c, 2, 2, true);
}

function createPlaidShirtTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9e2626'; // Karadeniz red plaid
  ctx.fillRect(0, 0, 256, 256);
  // Dark navy/green checks
  for (let i = 0; i < 256; i += 64) {
    ctx.fillStyle = 'rgba(22, 34, 48, 0.55)';
    ctx.fillRect(i, 0, 24, 256);
    ctx.fillRect(0, i, 256, 24);
    ctx.fillStyle = 'rgba(240, 224, 198, 0.5)';
    ctx.fillRect(i + 42, 0, 4, 256);
    ctx.fillRect(0, i + 42, 256, 4);
  }
  return finalize(c, 1, 1, true);
}

function createRedAwningTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#c42b2b' : '#f4eee2';
    ctx.fillRect(i * 32, 0, 32, 256);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(0, 232, 256, 24);
  return finalize(c, 2, 1, true);
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#737d87';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = (Math.random() - 0.5) * 28;
    ctx.fillStyle = `rgba(${130 + v}, ${140 + v}, ${150 + v}, 0.25)`;
    ctx.fillRect(0, y, 256, 1.5);
  }
  return finalize(c, 2, 2, true);
}

function createTarpTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d4b5a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(i, 0, 2, 256);
    ctx.fillRect(0, i, 256, 2);
  }
  return finalize(c, 4, 4, true);
}

function createKernelTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(50, 42, 6, 64, 64, 64);
  g.addColorStop(0, '#fff2c4');
  g.addColorStop(0.55, '#e8bc66');
  g.addColorStop(1, '#ba8130');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalize(c, 1, 1, true);
}
