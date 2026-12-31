"""Traces the outlines of all drawings in shared/scenery.js for Dot to Dot: python3 tools/outlines.py
Needs playwright and opencv. Writes games/dot-to-dot/js/outlines.js."""
import json
from pathlib import Path
import cv2
import numpy as np
from playwright.sync_api import sync_playwright

HOME = Path(__file__).resolve().parent.parent
K = 6  # pixels for one unit of the drawings, whose box is 160 x 136

with sync_playwright() as p:
    page = p.chromium.launch().new_page(viewport={'width': 160 * K, 'height': 136 * K})
    page.set_content('<body style="margin:0;background:none">')
    page.add_script_tag(path=str(HOME / 'shared/scenery.js'))
    names = page.evaluate('Object.keys(Scenery.THINGS)')
    lines = []
    for name in names:
        page.evaluate("(n) => { document.body.innerHTML = Scenery.wrap(160, 136, Scenery.G(80, 124, 1, Scenery.thing(n))); document.body.firstChild.style.display = 'block'; }", name)
        shot = np.frombuffer(page.screenshot(omit_background=True), np.uint8)
        mask = (cv2.imdecode(shot, cv2.IMREAD_UNCHANGED)[:, :, 3] > 128).astype(np.uint8)
        # Hairs, whiskers and gaps would only make the outline restless.
        round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
        mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_CLOSE, round_(2 * K)), cv2.MORPH_OPEN, round_(int(1.8 * K)))
        found, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        line = cv2.approxPolyDP(max(found, key=cv2.contourArea), 0.35 * K, True)[:, 0, :]
        lines.append(f"    {name}: [{', '.join(f'{x / K:.1f}'.replace('.0', '') for point in line for x in point)}],")
        print(name, len(line), len(found))

(HOME / 'games/dot-to-dot/js/outlines.js').write_text("""/* The outlines of the drawings in shared/scenery.js, made by tools/outlines.py: x, y, x, y ... in a box of 160 x 136. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OUTLINES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return {
""" + '\n'.join(lines) + '\n  };\n});\n')
