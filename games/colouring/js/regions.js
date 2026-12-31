/* Finds the areas of a page: draws it once in made-up colours and looks which pixels belong together.
   Gives { w, h, labels, regions, lines }: `labels` has the number of the area for every pixel, `lines` is a
   picture with all black lines, `regions` are { color, fill, x, y, box } with a point deep inside at x, y. */
(function (root) {
  'use strict';

  const { W, H, FINE, coded } = root.PAGES;
  const SMALL = 110; // areas with fewer pixels (at 600 x 780) belong to their neighbours

  const TINY = 13; // areas with less than this from edge to middle are filled in already

  root.findRegions = function (page, w, done) {
    const h = Math.round((w * H) / W);
    const { svg, areas } = coded(page);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      done(analyse(ctx.getImageData(0, 0, w, h).data, w, h, areas));
    };
    img.src = root.Scenery.url(svg.replace('<svg ', `<svg width="${w}" height="${h}" shape-rendering="crispEdges" `).replaceAll(`stroke-width="${FINE}"`, `stroke-width="${(FINE * w) / W}"`)); // these lines don't grow with the drawing by themselves
  };

  function analyse(data, w, h, areas) {
    const n = w * h;
    const unit = w / W;
    const area = new Int16Array(n); // which made-up colour, -1 where two mix
    for (let i = 0; i < n; i++) {
      let code = 0;
      for (let c = 0, factor = 1; c < 3; c++, factor *= 7) {
        const value = data[i * 4 + c];
        const step = Math.round(value / 42);
        if (step > 6 || Math.abs(value - step * 42) > 8) { code = -1; break; }
        code += step * factor;
      }
      area[i] = code >= 0 && code < areas.length ? code : -1;
    }
    // Pixels of one colour that touch are one area; very small ones are given up.
    const labels = new Int32Array(n).fill(-1);
    const regions = [];
    const stack = new Int32Array(n);
    for (let start = 0; start < n; start++) {
      if (area[start] < 0 || labels[start] >= 0) continue;
      const code = area[start];
      const id = regions.length;
      let [top, end] = [1, 0];
      stack[0] = start;
      labels[start] = id;
      const cells = [];
      while (top) {
        const i = stack[--top];
        cells[end++] = i;
        const x = i % w;
        if (x && area[i - 1] === code && labels[i - 1] < 0) { labels[i - 1] = id; stack[top++] = i - 1; }
        if (x < w - 1 && area[i + 1] === code && labels[i + 1] < 0) { labels[i + 1] = id; stack[top++] = i + 1; }
        if (i >= w && area[i - w] === code && labels[i - w] < 0) { labels[i - w] = id; stack[top++] = i - w; }
        if (i < n - w && area[i + w] === code && labels[i + w] < 0) { labels[i + w] = id; stack[top++] = i + w; }
      }
      if (!areas[code].ink && end < SMALL * unit * unit) { for (const i of cells) { labels[i] = -1; area[i] = -1; } continue; }
      regions.push({ color: areas[code].color, ink: areas[code].ink, size: end, deep: 0, x: 0, y: 0, box: [w, h, 0, 0] });
    }
    // What is left over goes to the nearest area.
    let edge = [];
    for (let i = 0; i < n; i++) if (labels[i] < 0) edge.push(i);
    for (let round = 0; edge.length && round < 200; round++) {
      const next = [];
      const now = [];
      for (const i of edge) {
        const x = i % w;
        const near = [x ? labels[i - 1] : -1, x < w - 1 ? labels[i + 1] : -1, i >= w ? labels[i - w] : -1, i < n - w ? labels[i + w] : -1].filter((l) => l >= 0);
        if (near.length) now.push(i, near.find((l) => !regions[l].ink) ?? near[0]); else next.push(i);
      }
      for (let k = 0; k < now.length; k += 2) labels[now[k]] = now[k + 1];
      edge = next;
    }
    // How far every pixel is from the edge of its area (in thirds of a pixel).
    const far = new Uint16Array(n).fill(9999);
    for (let i = 0; i < n; i++) if ((i % w && labels[i - 1] !== labels[i]) || (i >= w && labels[i - w] !== labels[i])) far[i] = 0;
    for (let i = 0; i < n; i++) { const x = i % w; let f = far[i]; if (x) f = Math.min(f, far[i - 1] + 3); if (i >= w) { f = Math.min(f, far[i - w] + 3); if (x) f = Math.min(f, far[i - w - 1] + 4); if (x < w - 1) f = Math.min(f, far[i - w + 1] + 4); } far[i] = f; }
    for (let i = n - 1; i >= 0; i--) { const x = i % w; let f = far[i]; if (x < w - 1) f = Math.min(f, far[i + 1] + 3); if (i < n - w) { f = Math.min(f, far[i + w] + 3); if (x < w - 1) f = Math.min(f, far[i + w + 1] + 4); if (x) f = Math.min(f, far[i + w - 1] + 4); } far[i] = f; }
    const line = new Uint8ClampedArray(n);
    const thick = 1.25 * unit * 3;
    for (let i = 0; i < n; i++) {
      const region = regions[labels[i]];
      const x = i % w;
      const y = (i - x) / w;
      if (far[i] > region.deep) { region.deep = far[i]; region.x = x; region.y = y; }
      if (x < region.box[0]) region.box[0] = x;
      if (y < region.box[1]) region.box[1] = y;
      if (x > region.box[2]) region.box[2] = x;
      if (y > region.box[3]) region.box[3] = y;
      line[i] = region.ink || far[i] <= thick ? 255 : 0;
    }
    // Only areas a finger can hit are for colouring; smaller ones have their colour from the start.
    for (const region of regions) { region.fill = !region.ink && region.deep > 3 * TINY * unit; region.x /= unit; region.y /= unit; }
    // The black lines, with soft edges.
    const soft = document.createElement('canvas');
    soft.width = w;
    soft.height = h;
    const out = new ImageData(w, h);
    for (let i = 0; i < n; i++) {
      const x = i % w;
      let sum = 0;
      if (x && x < w - 1 && i >= w && i < n - w) sum = line[i] * 4 + (line[i - 1] + line[i + 1] + line[i - w] + line[i + w]) * 2 + line[i - w - 1] + line[i - w + 1] + line[i + w - 1] + line[i + w + 1];
      else sum = line[i] * 16;
      out.data[i * 4] = 18;
      out.data[i * 4 + 1] = 50;
      out.data[i * 4 + 2] = 59;
      out.data[i * 4 + 3] = sum / 16;
    }
    soft.getContext('2d').putImageData(out, 0, 0);
    return { w, h, unit, labels, regions, lines: soft };
  }
})(window);
