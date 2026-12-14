/* cluster_featview.js - a cluster centroid drawn in the run's OWN feature space (2026-12-14).
 *
 * Shared by cluster_visualizer*.html and cluster_exploded.html. The bundle's "feat:<set>" entries
 * (make_feature_views.py) give, per electrode, the features of the sets whose features are not a band x
 * time map; the pages average them exactly as they average a map (loading-weighted, the sliders apply)
 * and hand the mean here:
 *   moments - one ellipse per time window and sign: centre = where the activity sits (time, band),
 *             width / height = its spread, rotation = its tilt, line thickness = its strength (mass);
 *             red = increases, blue = decreases
 *   grad    - the smoothed map, with arrows pointing up its gradient (where activity rises across time
 *             and bands), arrow length = the steepness
 *   dct     - the image rebuilt from the DCT block, the 6 x 10 coefficients per condition underneath
 *
 * CFV.draw(ctx, W, H, mean, geom, opts) -> true when drawn. geom = the index entry (conds, view, unit);
 * opts.scale sizes text and lines (1 at 380 px); opts.compact drops the axes, the colour bar and the key.
 */
(function () {
  "use strict";
  const T = { bg: "#ffffff", fg: "#1b232c", muted: "#68727d", grid: "#c9ced4", faint: "#e3e6ea",
              sep: "#1b232c", cue: "#68727d", up: "#c1121f", down: "#1f5fa8", arrow: "#1b232c" };
  const RDBU = [[103,0,31],[178,24,43],[214,96,77],[244,165,130],[253,219,199],[247,247,247],
                [209,229,240],[146,197,222],[67,147,195],[33,102,172],[5,48,97]];
  function rdbu_r(t) {
    t = Math.max(0, Math.min(1, 1 - t));
    const x = t * (RDBU.length - 1), i = Math.min(RDBU.length - 2, Math.floor(x)), f = x - i, a = RDBU[i], b = RDBU[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  const clip01 = v => Math.max(0, Math.min(1, v));

  // a band x time heatmap (rows = bands, origin lower) of nc conditions into the box (x, y, w, h)
  function heat(ctx, x, y, w, h, nc, nb, nt, get, vlim) {
    const img = ctx.createImageData(nc * nt, nb);
    for (let c = 0; c < nc; c++) for (let b = 0; b < nb; b++) for (let t = 0; t < nt; t++) {
      const rgb = rdbu_r((get(c, b, t) + vlim) / (2 * vlim)), o = ((nb - 1 - b) * nc * nt + c * nt + t) * 4;
      img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
    }
    const off = document.createElement("canvas"); off.width = nc * nt; off.height = nb;
    off.getContext("2d").putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(off, x, y, w, h);
  }
  function colourBar(ctx, x, y, w, h, vlim, unit, S) {
    for (let i = 0; i < h; i++) { const rgb = rdbu_r(1 - i / Math.max(1, h - 1)); ctx.fillStyle = `rgb(${rgb[0]|0},${rgb[1]|0},${rgb[2]|0})`; ctx.fillRect(x, y + i, w, 1); }
    ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = T.muted; ctx.textAlign = "left"; ctx.font = `${Math.round(9 * S)}px sans-serif`;
    ctx.fillText(`+${vlim.toFixed(1)}`, x + w + 3 * S, y + 8 * S);
    ctx.fillText("0", x + w + 3 * S, y + h / 2 + 3 * S);
    ctx.fillText(`−${vlim.toFixed(1)}`, x + w + 3 * S, y + h - 1);
    if (unit) { ctx.save(); ctx.translate(x + w + 30 * S, y + h / 2); ctx.rotate(Math.PI / 2); ctx.textAlign = "center"; ctx.fillText(unit, 0, 0); ctx.restore(); }
  }
  // condition separators, the GO cue at 50 %, the condition names under the box
  function condFrame(ctx, P, conds, S, Hd, compact, hCue) {
    const nc = conds.length;
    ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.strokeRect(P.x + 0.5, P.y + 0.5, P.w - 1, P.h - 1);
    for (let c = 0; c < nc; c++) {
      const x0 = P.x + P.w * c / nc, xm = x0 + P.w / nc / 2;
      if (c) { ctx.strokeStyle = T.sep; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, P.y); ctx.lineTo(Math.round(x0) + 0.5, P.y + P.h); ctx.stroke(); }
      ctx.strokeStyle = T.cue; ctx.setLineDash([4 * S, 3 * S]); ctx.beginPath(); ctx.moveTo(xm + 0.5, P.y); ctx.lineTo(xm + 0.5, P.y + (hCue || P.h)); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = T.muted; ctx.font = `${compact ? 9 : Math.round(10 * S)}px sans-serif`; ctx.textAlign = "center";
      ctx.fillText(conds[c], xm, Hd - (compact ? 2 : 4) * S);
    }
  }
  // three band labels on the left: the lowest band, the middle one, the highest
  function bandAxis(ctx, P, labels, nb, S) {
    if (!labels || !labels.length) return;
    ctx.fillStyle = T.muted; ctx.font = `${Math.round(8 * S)}px sans-serif`; ctx.textAlign = "right";
    for (const b of [0, Math.floor(nb / 2), nb - 1]) {
      const y = P.y + P.h * (1 - (b + 0.5) / nb);
      ctx.fillText(String(labels[b] || "").replace(" Hz", ""), P.x - 3 * S, y + 3 * S);
    }
    ctx.fillText("Hz", P.x - 3 * S, P.y + 7 * S + 9 * S);
  }

  // ── moments: ellipses ────────────────────────────────────────────────────────
  function drawMoments(ctx, P, mean, g, S, compact) {
    const v = g.view, conds = g.conds, nc = conds.length, wins = v.windows, nw = wins.length, ns = v.stats.length;
    const nb = v.nb_img, ntot = v.nt_img, bw = P.w / nc, bin = bw / ntot, band = P.h / nb;
    const per = nw * 2 * ns;
    // the window borders, faint, so each ellipse can be read against the cell it was measured in
    ctx.strokeStyle = T.faint; ctx.lineWidth = 1; ctx.setLineDash([2 * S, 2 * S]);
    for (let c = 0; c < nc; c++) for (const [a] of wins) {
      if (a === 0 || a === ntot / 2) continue;               // the block edge and the GO cue are drawn already
      const x = P.x + c * bw + a * bin; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, P.y); ctx.lineTo(Math.round(x) + 0.5, P.y + P.h); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let c = 0; c < nc; c++) {
      ctx.save(); ctx.beginPath(); ctx.rect(P.x + c * bw, P.y, bw, P.h); ctx.clip();
      // decreases first, so an increase in the same place is drawn on top
      for (const si of [1, 0]) for (let wi = 0; wi < nw; wi++) {
        const o = c * per + (wi * 2 + si) * ns, m = mean[o];
        if (!(m > v.mass_floor)) continue;                   // nothing above threshold in this cell: the prior only
        const [a, b] = wins[wi], ntp = b - a;
        const t = mean[o + 1], f = mean[o + 2], sdt = Math.max(mean[o + 3], 0), sdf = Math.max(mean[o + 4], 0);
        const r = Math.max(-0.99, Math.min(0.99, mean[o + 5]));
        const cx = P.x + c * bw + (a + t * ntp) * bin, cy = P.y + P.h - f * nb * band;
        // 1-SD ellipse of the weighted activity, in pixels; y runs down, so the tilt's sign flips
        const sx = Math.max(sdt * ntp * bin, 1.5 * S), sy = Math.max(sdf * nb * band, 1.5 * S), cxy = -r * sx * sy;
        const tr = (sx * sx + sy * sy) / 2, df = Math.sqrt(((sx * sx - sy * sy) / 2) ** 2 + cxy * cxy);
        const r1 = Math.sqrt(tr + df), r2 = Math.sqrt(Math.max(tr - df, 0.5)), ang = 0.5 * Math.atan2(2 * cxy, sx * sx - sy * sy);
        const s = clip01(m / v.mass_ref), col = si === 0 ? T.up : T.down;
        ctx.beginPath(); ctx.ellipse(cx, cy, r1, r2, ang, 0, 2 * Math.PI);
        ctx.globalAlpha = 0.06 + 0.12 * s; ctx.fillStyle = col; ctx.fill();
        ctx.globalAlpha = 0.35 + 0.65 * s; ctx.strokeStyle = col; ctx.lineWidth = (0.7 + 4.8 * s) * S; ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, (1 + 1.2 * s) * S, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.restore();
    }
    if (!compact) {                                          // the key, top right of the last block
      const kx = P.x + P.w - 4 * S, ky = P.y + 9 * S;
      ctx.font = `${Math.round(8 * S)}px sans-serif`; ctx.textAlign = "right";
      ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fillRect(kx - 120 * S, ky - 8 * S, 122 * S, 21 * S);
      ctx.fillStyle = T.up; ctx.fillText("increase", kx - 58 * S, ky);
      ctx.fillStyle = T.down; ctx.fillText("decrease", kx, ky);
      ctx.fillStyle = T.muted; ctx.fillText("thicker = stronger (mass)", kx, ky + 10 * S);
    }
  }

  // ── gradient: the map and its arrows ─────────────────────────────────────────
  function drawGrad(ctx, P, mean, g, S) {
    const v = g.view, nc = g.conds.length, nb = v.nb_img, nt = v.nt_img, vlim = v.vlim || 3;
    const at = (c, b, t) => mean[(c * nb + b) * nt + t];
    heat(ctx, P.x, P.y, P.w, P.h, nc, nb, nt, at, vlim);
    const bin = P.w / nc / nt, band = P.h / nb, [sb, st] = v.arrow_step || [2, 2];
    const ref = v.grad_ref || 1, cell = Math.min(st * bin, sb * band);
    ctx.strokeStyle = T.arrow; ctx.fillStyle = T.arrow;
    for (let c = 0; c < nc; c++) for (let b = Math.floor(sb / 2); b < nb; b += sb) for (let t = Math.floor(st / 2); t < nt; t += st) {
      // np.gradient's rule: central differences inside, one-sided at the edges (the run's own channels)
      const dt = t === 0 ? at(c, b, 1) - at(c, b, 0) : t === nt - 1 ? at(c, b, t) - at(c, b, t - 1) : (at(c, b, t + 1) - at(c, b, t - 1)) / 2;
      const dfq = b === 0 ? at(c, 1, t) - at(c, 0, t) : b === nb - 1 ? at(c, b, t) - at(c, b - 1, t) : (at(c, b + 1, t) - at(c, b - 1, t)) / 2;
      const mag = Math.hypot(dt, dfq), s = clip01(mag / ref);
      if (s < 0.15) continue;
      // the direction on screen: per pixel, so a rise across bands points up even though a band is taller than a bin
      let gx = dt / bin, gy = -dfq / band; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      const L = cell * (0.25 + 0.7 * s), x = P.x + (c * nt + t + 0.5) * bin, y = P.y + P.h - (b + 0.5) * band;
      const x0 = x - gx * L / 2, y0 = y - gy * L / 2, x1 = x + gx * L / 2, y1 = y + gy * L / 2;
      const h = Math.max(2.6 * S, L * 0.38), a = Math.atan2(y1 - y0, x1 - x0);
      const head = () => { ctx.beginPath(); ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - h * Math.cos(a - 0.45), y1 - h * Math.sin(a - 0.45));
        ctx.lineTo(x1 - h * Math.cos(a + 0.45), y1 - h * Math.sin(a + 0.45)); ctx.closePath(); };
      ctx.globalAlpha = 0.55 + 0.45 * s;
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = (1.8 + 1.2 * s) * S;           // halo
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); head(); ctx.stroke();
      ctx.strokeStyle = T.arrow; ctx.fillStyle = T.arrow; ctx.lineWidth = (0.7 + 0.9 * s) * S;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); head(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ── DCT: the rebuilt image, the coefficients underneath ─────────────────────
  function drawDct(ctx, P, mean, g, S, compact) {
    const v = g.view, nc = g.conds.length, nb = v.nb_img, nt = v.nt_img, kf = v.kf, kt = v.kt, per = nb * nt + kf * kt;
    const gap = 4 * S, hImg = Math.round((P.h - gap) * 0.74), hCoef = P.h - gap - hImg;
    heat(ctx, P.x, P.y, P.w, hImg, nc, nb, nt, (c, b, t) => mean[c * per + b * nt + t], v.vlim || 3);
    // each condition's 6 x 10 block, low frequencies bottom left as in the image above it
    const cl = v.coef_lim || 3, yC = P.y + hImg + gap;
    heat(ctx, P.x, yC, P.w, hCoef, nc, kf, kt, (c, b, t) => mean[c * per + nb * nt + b * kt + t], cl);
    ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.strokeRect(P.x + 0.5, yC + 0.5, P.w - 1, hCoef - 1);
    for (let c = 1; c < nc; c++) { const x = Math.round(P.x + P.w * c / nc) + 0.5; ctx.strokeStyle = T.sep; ctx.beginPath(); ctx.moveTo(x, yC); ctx.lineTo(x, yC + hCoef); ctx.stroke(); }
    if (!compact) {
      ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.font = `${Math.round(8 * S)}px sans-serif`; ctx.textAlign = "left";
      ctx.fillText(`DCT coefficients ±${cl.toFixed(1)}`, P.x + 3 * S, yC + 9 * S);
    }
    return { hImg };
  }

  function draw(ctx, Wd, Hd, mean, g, opts) {
    const v = g && g.view; if (!v || !mean) return false;
    const S = (opts && opts.scale) || 1, compact = !!(opts && opts.compact);
    const heatKind = v.kind === "grad" || v.kind === "dct";
    // compact = the exploded view's 202 x 48 label canvas: the bottom 12 px carry the condition names, as before
    const padL = compact ? 0 : 34 * S, padR = compact ? 0 : (heatKind ? 46 * S : 6 * S), padT = compact ? 0 : 8 * S, padB = compact ? 12 : 16 * S;
    const P = { x: padL, y: padT, w: Wd - padL - padR, h: Hd - padT - padB };
    ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = T.bg; ctx.fillRect(0, 0, Wd, Hd);
    let hBand = P.h;
    if (v.kind === "moments") drawMoments(ctx, P, mean, g, S, compact);
    else if (v.kind === "grad") drawGrad(ctx, P, mean, g, S);
    else if (v.kind === "dct") hBand = drawDct(ctx, P, mean, g, S, compact).hImg;
    else return false;
    condFrame(ctx, P, g.conds, S, Hd, compact, hBand);
    if (!compact) {
      bandAxis(ctx, { x: P.x, y: P.y, w: P.w, h: hBand }, v.band_labels, v.nb_img, S);
      if (heatKind) colourBar(ctx, Wd - padR + 8 * S, P.y, 9 * S, hBand, v.vlim || 3, g.unit, S);
    }
    return true;
  }
  // one line for a tooltip or a panel note
  function describe(g) {
    const v = g && g.view; if (!v) return "";
    if (v.kind === "moments") return "the run's own features: per time window and sign one ellipse - centre = where the activity sits, size = its spread, rotation = its tilt, thickness = its strength (mass); red = increase, blue = decrease";
    if (v.kind === "grad") return "the run's own features: the smoothed noise-normalised map; arrows point where activity rises across time and bands, longer = steeper";
    if (v.kind === "dct") return "the run's own features: the image rebuilt from the 6 x 10 DCT block (top) and the coefficients themselves (bottom, low frequencies bottom left)";
    return "";
  }
  window.CFV = { draw, describe };
})();
