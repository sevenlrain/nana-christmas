import * as THREE from 'three';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture() {
  return canvasTex(256, 256, (g, w) => {
    const r = w / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.25)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

export function raysTexture() {
  return canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2 + (Math.random() - 0.5) * 0.05;
      const main = i % 8 === 0;
      const len = c * (main ? 0.98 : i % 2 === 0 ? 0.5 + Math.random() * 0.3 : 0.22 + Math.random() * 0.3);
      const wd = c * (main ? 0.024 : 0.011) * (0.6 + Math.random() * 0.8);
      g.save(); g.translate(c, c); g.rotate(a);
      const gr = g.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, `rgba(255,255,255,${main ? 0.95 : 0.6})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -wd); g.lineTo(len, 0); g.lineTo(0, wd); g.closePath(); g.fill();
      g.restore();
    }
  });
}

export function streakTexture() {
  return canvasTex(512, 64, (g, w, h) => {
    g.save(); g.translate(w / 2, h / 2); g.scale(1, h / w);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  });
}

export function bokehTexture() {
  return canvasTex(128, 128, (g, w) => {
    const r = w / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.32)');
    gr.addColorStop(0.72, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.86, 'rgba(255,255,255,0.7)');
    gr.addColorStop(0.95, 'rgba(255,255,255,0.15)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}

export function flakeTexture() {
  return canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    g.translate(c, c);
    g.strokeStyle = 'rgba(255,255,255,0.95)';
    g.lineCap = 'round';
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 16;
    g.lineWidth = 7;
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate((i * Math.PI) / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -c * 0.8);
      for (const s of [0.34, 0.56]) {
        g.moveTo(0, -c * s); g.lineTo(c * 0.17, -c * (s + 0.15));
        g.moveTo(0, -c * s); g.lineTo(-c * 0.17, -c * (s + 0.15));
      }
      g.stroke(); g.restore();
    }
  });
}
