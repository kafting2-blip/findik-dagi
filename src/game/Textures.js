import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { srgb = true, repeat = null, wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (repeat) {
    tex.repeat.set(repeat[0], repeat[1]);
  }
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function rand(seedObj) {
  // simple deterministic PRNG (Mulberry32 style step)
  seedObj.s = (seedObj.s + 0x6d2b79f5) | 0;
  let t = Math.imul(seedObj.s ^ (seedObj.s >>> 15), 1 | seedObj.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createTextures() {
  const textures = {};

  // 1. Hazelnut Shell (albedo + bump) for LatheGeometry V: 0 (base hilum) -> 1 (pointed tip)
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const b = makeCanvas(256, 256);
    const bctx = b.getContext('2d');

    const grad = ctx.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0.0, '#c7a477'); // pale flat hilum base
    grad.addColorStop(0.16, '#b88c5d');
    grad.addColorStop(0.24, '#8d5329');
    grad.addColorStop(0.65, '#6e3819');
    grad.addColorStop(0.92, '#4a2310');
    grad.addColorStop(1.0, '#2e160a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);

    const rng = { s: 1337 };
    for (let i = 0; i < 120; i++) {
      const x = rand(rng) * 256;
      const w = 0.8 + rand(rng) * 2.2;
      ctx.fillStyle = rand(rng) > 0.5 ? 'rgba(42,18,6,0.28)' : 'rgba(185,120,66,0.18)';
      ctx.fillRect(x, 0, w, 215);
      bctx.fillStyle = rand(rng) > 0.5 ? 'rgba(45,45,45,0.45)' : 'rgba(215,215,215,0.35)';
      bctx.fillRect(x, 0, w, 215);
    }

    // rough hilum speckles at bottom
    for (let i = 0; i < 220; i++) {
      const x = rand(rng) * 256;
      const y = 212 + rand(rng) * 44;
      ctx.fillStyle = rand(rng) > 0.5 ? 'rgba(230,206,170,0.45)' : 'rgba(145,108,68,0.4)';
      ctx.fillRect(x, y, 3, 2);
      bctx.fillStyle = rand(rng) > 0.5 ? '#c4c4c4' : '#4a4a4a';
      bctx.fillRect(x, y, 3, 3);
    }

    textures.hazelnutAlbedo = finalizeTexture(c, { srgb: true });
    textures.hazelnutBump = finalizeTexture(b, { srgb: false });
  }

  // 2. Mountain Core (densely packed overlapping hazelnuts albedo + bump)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const b = makeCanvas(512, 512);
    const bctx = b.getContext('2d');

    ctx.fillStyle = '#2d160a';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#181818';
    bctx.fillRect(0, 0, 512, 512);

    const rng = { s: 4201 };
    const palette = ['#6e3a1a', '#824621', '#5a2e13', '#96572b', '#4d2610', '#a66838', '#753d1c'];
    for (let i = 0; i < 1100; i++) {
      const x = rand(rng) * 512;
      const y = rand(rng) * 512;
      const rx = 7 + rand(rng) * 8;
      const ry = 9 + rand(rng) * 9;
      const rot = rand(rng) * Math.PI * 2;
      const col = palette[Math.floor(rand(rng) * palette.length)];

      for (const ox of [0, 512, -512]) {
        for (const oy of [0, 512, -512]) {
          if (x + ox < -20 || x + ox > 532 || y + oy < -20 || y + oy > 532) continue;
          ctx.save();
          ctx.translate(x + ox, y + oy);
          ctx.rotate(rot);
          const g = ctx.createRadialGradient(-rx * 0.25, -ry * 0.25, 1, 0, 0, ry);
          g.addColorStop(0, '#c08552');
          g.addColorStop(0.35, col);
          g.addColorStop(1, '#2a1308');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          bctx.save();
          bctx.translate(x + ox, y + oy);
          bctx.rotate(rot);
          const bg = bctx.createRadialGradient(0, 0, 1, 0, 0, ry);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.75, '#8a8a8a');
          bg.addColorStop(1, '#0d0d0d');
          bctx.fillStyle = bg;
          bctx.beginPath();
          bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          bctx.fill();
          bctx.restore();
        }
      }
    }

    textures.mountainCore = finalizeTexture(c, { srgb: true, repeat: [7, 4] });
    textures.mountainBump = finalizeTexture(b, { srgb: false, repeat: [7, 4] });
  }

  // 3. Karadeniz Lush Grass
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4c7b35';
    ctx.fillRect(0, 0, 512, 512);
    const rng = { s: 9001 };

    // soft soil/moss patches
    for (let i = 0; i < 65; i++) {
      const x = rand(rng) * 512;
      const y = rand(rng) * 512;
      const r = 18 + rand(rng) * 46;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const tone = rand(rng) > 0.35 ? 'rgba(62,102,38,0.34)' : 'rgba(96,120,48,0.28)';
      g.addColorStop(0, tone);
      g.addColorStop(1, 'rgba(76,123,53,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // fine blades
    for (let i = 0; i < 5500; i++) {
      const x = rand(rng) * 512;
      const y = rand(rng) * 512;
      const h = 4 + rand(rng) * 8;
      const pick = rand(rng);
      ctx.strokeStyle = pick < 0.33 ? '#3b6826' : pick < 0.72 ? '#5a8f3d' : '#74a84c';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand(rng) - 0.5) * 4, y - h);
      ctx.stroke();
    }

    // tiny clover & yellow dots
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = rand(rng) > 0.5 ? '#f5f0c6' : '#f3d04f';
      ctx.beginPath();
      ctx.arc(rand(rng) * 512, rand(rng) * 512, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    textures.grass = finalizeTexture(c, { srgb: true, repeat: [18, 18] });
  }

  // 4. Dirt Path
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#a27e54';
    ctx.fillRect(0, 0, 256, 256);
    const rng = { s: 2222 };
    for (let i = 0; i < 1800; i++) {
      const x = rand(rng) * 256;
      const y = rand(rng) * 256;
      const r = 0.8 + rand(rng) * 2.8;
      const p = rand(rng);
      ctx.fillStyle = p < 0.3 ? '#86643e' : p < 0.7 ? '#b79266' : '#c7b293';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    textures.dirtPath = finalizeTexture(c, { srgb: true, repeat: [1, 4] });
  }

  // 5. Tree Bark
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const b = makeCanvas(256, 256);
    const bctx = b.getContext('2d');
    ctx.fillStyle = '#5a402c';
    ctx.fillRect(0, 0, 256, 256);
    bctx.fillStyle = '#707070';
    bctx.fillRect(0, 0, 256, 256);
    const rng = { s: 3331 };
    for (let i = 0; i < 180; i++) {
      const x = rand(rng) * 256;
      const w = 1 + rand(rng) * 5;
      ctx.fillStyle = rand(rng) > 0.45 ? 'rgba(48,30,18,0.48)' : 'rgba(116,88,62,0.34)';
      ctx.fillRect(x, 0, w, 256);
      bctx.fillStyle = rand(rng) > 0.5 ? '#353535' : '#bcbcbc';
      bctx.fillRect(x, 0, w, 256);
    }
    textures.bark = finalizeTexture(c, { srgb: true, repeat: [2, 2] });
    textures.barkBump = finalizeTexture(b, { srgb: false, repeat: [2, 2] });
  }

  // 6. Stump Wood Rings (for log anvil top)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#6f4c2f';
    ctx.fillRect(0, 0, 512, 512);
    const cx = 256;
    const cy = 256;
    for (let r = 248; r > 6; r -= 7) {
      const t = r / 248;
      ctx.fillStyle = r % 14 === 0
        ? `rgb(${Math.floor(178 - t * 50)}, ${Math.floor(132 - t * 42)}, ${Math.floor(82 - t * 30)})`
        : `rgb(${Math.floor(148 - t * 48)}, ${Math.floor(104 - t * 38)}, ${Math.floor(60 - t * 26)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // subtle hammer marks and cracks
    ctx.strokeStyle = 'rgba(54,32,14,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = i * 1.55 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
      ctx.lineTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
      ctx.stroke();
    }
    textures.woodRings = finalizeTexture(c, { srgb: true });
  }

  // 7. Planks (for stalls, fences, barn, workbench)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const rng = { s: 7771 };
    const rows = 8;
    const rh = 512 / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * rh;
      const shade = Math.floor(rand(rng) * 28 - 14);
      ctx.fillStyle = `rgb(${138 + shade}, ${92 + shade}, ${54 + shade})`;
      ctx.fillRect(0, y, 512, rh);
      for (let g = 0; g < 18; g++) {
        ctx.fillStyle = rand(rng) > 0.5 ? 'rgba(62,36,16,0.16)' : 'rgba(205,156,104,0.12)';
        ctx.fillRect(0, y + rand(rng) * rh, 512, 1.5 + rand(rng) * 2);
      }
      ctx.fillStyle = '#3c2412';
      ctx.fillRect(0, y, 512, 3);
    }
    textures.planks = finalizeTexture(c, { srgb: true, repeat: [2, 2] });
  }

  // 8. Burlap Jute Sack
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b99667';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(130,94,52,0.38)' : 'rgba(215,186,140,0.28)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? 'rgba(110,76,40,0.36)' : 'rgba(212,182,135,0.26)';
      ctx.fillRect(x, 0, 2, 256);
    }
    textures.burlap = finalizeTexture(c, { srgb: true, repeat: [2, 2] });
  }

  // 9. Flannel Plaid Shirt (Karadeniz red/navy/cream rolled sleeve)
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9c221f';
    ctx.fillRect(0, 0, 256, 256);
    // dark navy bands
    ctx.fillStyle = 'rgba(24,34,54,0.72)';
    for (let i = 0; i < 256; i += 64) {
      ctx.fillRect(i, 0, 18, 256);
      ctx.fillRect(0, i, 256, 18);
    }
    // subtle cream thin stripes
    ctx.fillStyle = 'rgba(245,232,202,0.58)';
    for (let i = 34; i < 256; i += 64) {
      ctx.fillRect(i, 0, 3, 256);
      ctx.fillRect(0, i, 256, 3);
    }
    // diagonal twill weave texture
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 256; i += 4) {
      ctx.fillRect(i, 0, 1, 256);
    }
    textures.flannel = finalizeTexture(c, { srgb: true, repeat: [2, 2] });
  }

  // 10. Red & White Awning Stripes
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? '#b92622' : '#f4eee2';
      ctx.fillRect(x, 0, 32, 256);
    }
    // fabric shadow gradient
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    textures.awning = finalizeTexture(c, { srgb: true, repeat: [2, 1] });
  }

  // 11. Industrial Corrugated Steel
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const b = makeCanvas(256, 256);
    const bctx = b.getContext('2d');
    for (let x = 0; x < 256; x++) {
      const wave = Math.sin((x / 256) * Math.PI * 16);
      const lum = Math.floor(156 + wave * 34);
      ctx.fillStyle = `rgb(${lum - 8}, ${lum}, ${lum + 8})`;
      ctx.fillRect(x, 0, 1, 256);
      const bl = Math.floor(128 + wave * 90);
      bctx.fillStyle = `rgb(${bl},${bl},${bl})`;
      bctx.fillRect(x, 0, 1, 256);
    }
    // horizontal rivet seams
    ctx.fillStyle = 'rgba(40,48,56,0.35)';
    ctx.fillRect(0, 126, 256, 3);
    textures.corrugatedSteel = finalizeTexture(c, { srgb: true, repeat: [3, 2] });
    textures.corrugatedBump = finalizeTexture(b, { srgb: false, repeat: [3, 2] });
  }

  // 12. Painted Metal helper (Green / Blue / Copper)
  const makeMetalTex = (baseHex, stripeHex) => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    const rng = { s: baseHex.charCodeAt(1) * 97 };
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand(rng) > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.055)';
      ctx.fillRect(rand(rng) * 256, rand(rng) * 256, 12, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 248);
    // rivets
    ctx.fillStyle = stripeHex;
    for (let i = 20; i <= 236; i += 36) {
      for (const [rx, ry] of [[i, 16], [i, 240], [16, i], [240, i]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return finalizeTexture(c, { srgb: true });
  };

  textures.metalGreen = makeMetalTex('#2e6f4f', '#95b9a6');
  textures.metalBlue = makeMetalTex('#275b8c', '#8db4d8');
  textures.copper = makeMetalTex('#b56639', '#e5ad86');

  // 13. Hazard stripe (yellow/black)
  {
    const c = makeCanvas(256, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e5b324';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#222222';
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x - 16, 64);
      ctx.lineTo(x - 32, 64);
      ctx.closePath();
      ctx.fill();
    }
    textures.hazard = finalizeTexture(c, { srgb: true, repeat: [2, 1] });
  }

  return textures;
}

export function createSignTexture(title, subtitle = '', bg = '#222c26', border = '#d8a648', textColor = '#fff7e0') {
  const c = makeCanvas(512, 192);
  const ctx = c.getContext('2d');
  drawSignCanvas(ctx, title, subtitle, bg, border, textColor);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return { canvas: c, ctx, tex };
}

export function updateSignTexture(signObj, title, subtitle = '', bg = '#222c26', border = '#d8a648', textColor = '#fff7e0') {
  drawSignCanvas(signObj.ctx, title, subtitle, bg, border, textColor);
  signObj.tex.needsUpdate = true;
}

function drawSignCanvas(ctx, title, subtitle, bg, border, textColor) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, 256, subtitle ? 74 : 96, 460);

  if (subtitle) {
    ctx.fillStyle = '#f5cc6c';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 256, 134, 460);
  }
}

export function createWorldBadge() {
  const c = makeCanvas(320, 128);
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 10;
  sprite.scale.set(2.8, 1.12, 1);
  return { canvas: c, ctx, tex, sprite, lastKey: '' };
}

export function updateWorldBadge(badge, title, statusText, fillRatio, accentColor, subText = '') {
  const key = `${title}|${statusText}|${Math.round(fillRatio * 50)}|${accentColor}|${subText}`;
  if (badge.lastKey === key) return;
  badge.lastKey = key;

  const ctx = badge.ctx;
  ctx.clearRect(0, 0, 320, 128);

  // rounded card
  ctx.fillStyle = 'rgba(20, 16, 12, 0.84)';
  roundRect(ctx, 8, 8, 304, 112, 18);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  roundRect(ctx, 8, 8, 304, 112, 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(title, 160, 36, 280);

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(statusText, 160, 62, 280);

  // fill bar
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 28, 74, 264, 18, 9);
  ctx.fill();

  const w = Math.max(0, Math.min(1, fillRatio)) * 264;
  if (w > 2) {
    ctx.fillStyle = accentColor;
    roundRect(ctx, 28, 74, w, 18, 9);
    ctx.fill();
  }

  if (subText) {
    ctx.fillStyle = '#e7d7b5';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(subText, 160, 110, 280);
  }

  badge.tex.needsUpdate = true;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
