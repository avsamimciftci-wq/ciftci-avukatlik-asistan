"use strict";
// Fotoğrafı çizgi film görünümüne çevirir. Bütün işlem telefonda yapılır; fotoğraf hiçbir hizmete gönderilmez.
// v: RGBA dizi (yerinde değişir), g × y: boyut
function cizgiFilm(v, g, y) {
  const n = g * y, kis = (a, b, c) => a < b ? b : a > c ? c : a;
  let R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { R[i] = v[i * 4]; G[i] = v[i * 4 + 1]; B[i] = v[i * 4 + 2]; }
  const parlak = (r, gg, b) => 0.299 * r + 0.587 * gg + 0.114 * b;
  const bulanik = (k, s) => { // ayrılabilir Gauss
    const r = Math.ceil(s * 3), a = [];
    let t = 0;
    for (let i = -r; i <= r; i++) { const x = Math.exp(-i * i / (2 * s * s)); a.push(x); t += x; }
    const ara = new Float32Array(n), son = new Float32Array(n);
    for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) { let x = 0; for (let d = -r; d <= r; d++) x += k[j * g + kis(i + d, 0, g - 1)] * a[d + r]; ara[j * g + i] = x / t; }
    for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) { let x = 0; for (let d = -r; d <= r; d++) x += ara[kis(j + d, 0, y - 1) * g + i] * a[d + r]; son[j * g + i] = x / t; }
    return son;
  };
  // 1) Parlaklık açıklığı fotoğraftan fotoğrafa eşitlenir
  let L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = parlak(R[i], G[i], B[i]);
  const sira = Float32Array.from(L).sort(), alt = sira[n * 0.02 | 0], ust = Math.max(alt + 40, sira[n * 0.98 | 0]);
  for (const k of [R, G, B]) for (let i = 0; i < n; i++) k[i] = kis((k[i] - alt) * 245 / (ust - alt) + 5, 0, 255);
  for (let i = 0; i < n; i++) L[i] = parlak(R[i], G[i], B[i]);
  // 2) Kenarları koruyan düzleştirme: ten ve kumaş düz boya gibi olur
  const cap = 4, esik = 2 * 24 * 24;
  for (let tur = 0; tur < 4; tur++) {
    const r2 = new Float32Array(n), g2 = new Float32Array(n), b2 = new Float32Array(n);
    for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) {
      const o = j * g + i; let a = 0, r = 0, gg = 0, b = 0;
      for (let dj = -cap; dj <= cap; dj++) { const jj = j + dj; if (jj < 0 || jj >= y) continue;
        for (let di = -cap; di <= cap; di++) { const ii = i + di; if (ii < 0 || ii >= g) continue;
          const p = jj * g + ii, x = R[p] - R[o], z = G[p] - G[o], w = B[p] - B[o];
          const ag = Math.exp(-(x * x + z * z + w * w) / esik - (di * di + dj * dj) / 18);
          a += ag; r += R[p] * ag; gg += G[p] * ag; b += B[p] * ag; } }
      r2[o] = r / a; g2[o] = gg / a; b2[o] = b / a;
    }
    R = r2; G = g2; B = b2;
  }
  // 3) Kalem çizgileri (iki bulanıklığın farkı)
  // Çizgi, düzleştirilmiş resimden çıkar: saç teli ve ten dokusu değil, yalnız ana hatlar çizilir
  for (let i = 0; i < n; i++) L[i] = 0.75 * parlak(R[i], G[i], B[i]) + 0.25 * L[i];
  const ince = bulanik(L, 1.0), kalin = bulanik(L, 1.7), cizgi = new Float32Array(n);
  for (let i = 0; i < n; i++) { const f = ince[i] - kalin[i]; cizgi[i] = f > -1.5 ? 1 : 1 + Math.tanh(0.22 * (f + 1.5)); }
  // 4) Az sayıda ton, canlı renk, üstüne çizgi
  const adim = 255 / 6;
  for (let i = 0; i < n; i++) {
    const l = Math.max(1, parlak(R[i], G[i], B[i])), kat = l / adim, taban = Math.floor(kat);
    const yeni = kis((taban + 0.5 + Math.tanh((kat - taban - 0.5) * 3) / 2) * adim * 0.98 + 10, 0, 255), c = 0.25 + 0.75 * cizgi[i];
    const renk = (k) => kis((yeni + (k - l) * 1.3) * c, 0, 255);
    v[i * 4] = renk(R[i]); v[i * 4 + 1] = renk(G[i]); v[i * 4 + 2] = renk(B[i]);
  }
  return v;
}
// Arka planda çalışır (Worker): çevirme sürerken ekran takılmaz
if (typeof WorkerGlobalScope !== "undefined") self.onmessage = (e) => { const { no, veri, g, y } = e.data; cizgiFilm(veri, g, y); self.postMessage({ no, veri }, [veri.buffer]); };
if (typeof module !== "undefined") module.exports = cizgiFilm;
