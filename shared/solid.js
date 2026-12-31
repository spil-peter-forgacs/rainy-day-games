/*
 * A small 3D engine on WebGL 2: shapes built from coloured triangles, one sun with real shadows, haze far away.
 * x goes right, y up, z towards the one who looks. Angles are in radians, colours are '#rrggbb'.
 */
(function (root) {
  'use strict';

  /* ---------- Matrices, column by column ---------- */

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function lookAt(eye, to, up = [0, 1, 0]) {
    const z = unit([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]);
    const x = unit(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  }
  function lens(angle, aspect, near, far) { const f = 1 / Math.tan(angle / 2); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]); }
  const box = (r, near, far) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);
  /** Where a shape stands: moved, turned round y, then x, then z, and scaled (a number or [x, y, z]). */
  function place(x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
    const [a, b, c] = typeof s === 'number' ? [s, s, s] : s;
    const [cy, sy, cx, sx, cz, sz] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(rz), Math.sin(rz)];
    return new Float32Array([
      (cy * cz + sy * sx * sz) * a, cx * sz * a, (cy * sx * sz - sy * cz) * a, 0,
      (sy * sx * cz - cy * sz) * b, cx * cz * b, (sy * sz + cy * sx * cz) * b, 0,
      sy * cx * c, -sx * c, cy * cx * c, 0, x, y, z, 1]);
  }
  /** Lays a pillar of height 1 from one point to another. */
  function between(a, b, r) {
    const y = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const x = unit(Math.abs(y[1]) > Math.abs(y[0]) + Math.abs(y[2]) ? cross(y, [1, 0, 0]) : cross(y, [0, 1, 0]));
    const z = unit(cross(x, y));
    return new Float32Array([x[0] * r, x[1] * r, x[2] * r, 0, y[0], y[1], y[2], 0, z[0] * r, z[1] * r, z[2] * r, 0, a[0], a[1], a[2], 1]);
  }
  const paint = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  /* ---------- Shapes ---------- */

  /** Collects triangles: call its methods, then give it to `solid.mesh`. */
  class Shape {
    constructor() { this.data = []; this.color = [1, 1, 1]; this.move = null; }
    /** The colour for what follows. */
    ink(hex) { this.color = paint(hex); return this; }
    /** Puts what follows somewhere, see `place`; without arguments back to normal. */
    at(...args) { this.move = args.length ? place(...args) : null; return this; }
    point(p, n, uv = [0, 0]) {
      const m = this.move;
      if (m) {
        p = [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
        // Lengths along the axes are divided out twice, so that stretched shapes are lit right.
        const l = [0, 4, 8].map((i) => m[i] ** 2 + m[i + 1] ** 2 + m[i + 2] ** 2 || 1);
        const q = [n[0] / l[0], n[1] / l[1], n[2] / l[2]];
        n = unit([m[0] * q[0] + m[4] * q[1] + m[8] * q[2], m[1] * q[0] + m[5] * q[1] + m[9] * q[2], m[2] * q[0] + m[6] * q[1] + m[10] * q[2]]);
      }
      this.data.push(...p, ...n, ...this.color, ...uv);
    }
    tri(a, b, c, n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]))) { this.point(a, n); this.point(b, n); this.point(c, n); return this; }
    /** Corners against the clock, seen from outside. */
    quad(a, b, c, d) { return this.tri(a, b, c).tri(a, c, d); }
    /** A block round x, z that stands on y. */
    box(x, y, z, w, h, d) {
      const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
      return this.quad([a, c, g], [b, c, g], [b, e, g], [a, e, g]).quad([b, c, f], [a, c, f], [a, e, f], [b, e, f])
        .quad([b, c, g], [b, c, f], [b, e, f], [b, e, g]).quad([a, c, f], [a, c, g], [a, e, g], [a, e, f])
        .quad([a, e, g], [b, e, g], [b, e, f], [a, e, f]).quad([a, c, f], [b, c, f], [b, c, g], [a, c, g]);
    }
    /** A round thing that stands on y: a pillar, a cone or anything between. */
    pillar(x, y, z, low, high, h, n = 16) {
      const lean = (low - high) / (h || 1);
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
        const p = (t, r, k) => [x + Math.cos(t) * r, y + k, z + Math.sin(t) * r];
        const [na, nb] = [a, b].map((t) => unit([Math.cos(t), lean, Math.sin(t)]));
        if (h) {
          this.point(p(a, low, 0), na); this.point(p(b, high, h), nb); this.point(p(b, low, 0), nb);
          if (high) { this.point(p(a, low, 0), na); this.point(p(a, high, h), na); this.point(p(b, high, h), nb); }
        }
        if (high) this.tri([x, y + h, z], p(b, high, h), p(a, high, h), [0, 1, 0]);
      }
      return this;
    }
    /** A ball, or an egg with `tall`; from and to (0 top, 1 bottom) cut a part of it. */
    ball(x, y, z, r, { tall = 1, n = 14, from = 0, to = 1 } = {}) {
      const rows = Math.max(3, Math.round((n / 2) * (to - from)));
      const p = (i, k) => { const [a, b] = [(i / n) * Math.PI * 2, (from + (k / rows) * (to - from)) * Math.PI]; return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; };
      const put = (v) => this.point([x + v[0] * r, y + v[1] * r * tall, z + v[2] * r], unit([v[0], v[1] / tall, v[2]]));
      for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) { const [a, b, c, d] = [p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)]; put(a); put(b); put(c); put(a); put(c); put(d); }
      return this;
    }
    /** A flat shape [[x, z], ...] pulled up from `low` to `high`, both numbers or functions of x and z. */
    slab(points, low, high) {
      const [lo, hi] = [low, high].map((f) => (typeof f === 'function' ? f : () => f));
      let area = 0;
      points.forEach(([x, z], i) => { const [p, q] = points[(i + 1) % points.length]; area += x * q - p * z; });
      const ring = area > 0 ? points.slice().reverse() : points.slice(); // against the clock from above
      ring.forEach(([x, z], i) => { const [p, q] = ring[(i + 1) % ring.length]; this.quad([x, lo(x, z), z], [p, lo(p, q), q], [p, hi(p, q), q], [x, hi(x, z), z]); });
      for (const [a, b, c] of triangles(ring)) this.tri(...[a, b, c].map(([x, z]) => [x, hi(x, z), z]));
      return this;
    }
  }
  /** Cuts a shape without holes into triangles, ear by ear. */
  function triangles(ring) {
    const list = ring.slice();
    const out = [];
    const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = 999;
    while (list.length > 3 && guard--) {
      const i = list.findIndex((b, k) => {
        const [a, c] = [list[(k + list.length - 1) % list.length], list[(k + 1) % list.length]];
        return side(a, b, c) < 0 && !list.some((p) => p !== a && p !== b && p !== c && side(a, b, p) <= 0 && side(b, c, p) <= 0 && side(c, a, p) <= 0);
      });
      const k = i < 0 ? 0 : i;
      out.push([list[(k + list.length - 1) % list.length], list[k], list[(k + 1) % list.length]]);
      list.splice(k, 1);
    }
    out.push(list);
    return out;
  }

  /* ---------- Drawing ---------- */

  const VERTEX = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec2 t;
uniform mat4 M, V, S; uniform float wave; out vec3 at, no, co; out vec2 uv; out vec4 sh;
void main() { vec4 w = M * vec4(p, 1.); if (wave > 0.) w.y += .045 * (sin(w.x * .9 + wave * 1.3) + sin(w.z * 1.1 - wave * 1.1) + sin((w.x + w.z) * .6 + wave * .8)); at = w.xyz; mat3 m = mat3(M); no = m * (n / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); co = c; uv = t; sh = S * vec4(at + normalize(no) * .03, 1.); gl_Position = V * w; }`;
  const PIXEL = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 at, no, co; in vec2 uv; in vec4 sh; out vec4 o;
uniform vec3 sun, sunC, skyC, lowC, eye, haze, roof; uniform float far, shine, glow, shade, wave; uniform vec4 tint; uniform sampler2D tex; uniform sampler2DShadow map;
float lit() { vec3 q = sh.xyz * .5 + .5; if (shade < .5 || any(greaterThan(abs(q - .5), vec3(.499)))) return 1.; float s = 0., d = 1.1 / float(textureSize(map, 0).x);
  for (int i = -1; i < 2; i++) for (int k = -1; k < 2; k++) s += texture(map, vec3(q.xy + vec2(i, k) * d, q.z - .0012)); s /= 9.; vec2 e = smoothstep(.42, .5, abs(q.xy - .5)); return mix(s, 1., max(e.x, e.y)); }
// Small waves for the way the water shines; far away they get flat, so nothing flickers.
vec2 ripple(vec2 p, vec2 d, float k, float t) { return d * cos(dot(p, d) * k + t); }
void main() { vec3 n = normalize(no); if (wave > 0.) { vec2 q = at.xz; float c = 1. / (1. + distance(eye, at) * .07);
    vec2 s = ripple(q, vec2(.8, .6), 1.7, wave * 1.4) + ripple(q, vec2(-.5, .87), 2.9, wave * 1.9) * .8 + ripple(q, vec2(.95, -.3), 4.7, wave * 2.3) * .6 + ripple(q, vec2(.2, 1.), 7.9, wave * 3.1) * .45; n = normalize(vec3(-s.x * .075 * c, 1., -s.y * .075 * c)); } vec3 v = normalize(eye - at); if (dot(n, v) < 0.) n = -n; vec4 k = texture(tex, uv) * vec4(co, 1.) * tint; float l = max(dot(n, sun), 0.) * lit();
  vec3 a = k.rgb * (mix(lowC, skyC, n.y * .5 + .5) + sunC * l); a += sunC * shine * pow(max(dot(n, normalize(v + sun)), 0.), 60.) * step(.01, l); a = mix(a, k.rgb, glow); if (wave > 0.) { float w = pow(1. - max(dot(n, v), 0.), 3.); a = mix(a, mix(haze, roof, clamp(reflect(-v, n).y * 2.2, 0., 1.)), w * .85); k.a = mix(k.a, 1., w); }
  float f = 1. - exp(-pow(distance(eye, at) / far, 2.)); o = vec4(mix(a, haze, f), 1.) * k.a; }`;
  const DARK = `#version 300 es
precision mediump float; void main() {}`;

  /** Returns null when the device has no WebGL 2. */
  function createSolid(canvas, { alpha = false, shadow = 2048 } = {}) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha, powerPreference: 'low-power' });
    if (!gl) return null;
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => root.location.reload()); // games are saved, so this loses nothing

    const program = (vertex, pixel) => {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, pixel]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.linkProgram(p);
      const where = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); where[name] = gl.getUniformLocation(p, name); }
      return { p, where };
    };
    const light = program(VERTEX, PIXEL);
    const dark = program(VERTEX, DARK);

    const map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadow, shadow);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['COMPARE_MODE', 'COMPARE_REF_TO_TEXTURE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    const room = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, room);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    /** A picture (canvas) to lay on a shape that has uv. */
    function picture(source) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl.CLAMP_TO_EDGE);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    }
    const dot1 = document.createElement('canvas');
    dot1.width = dot1.height = 1;
    const pen = dot1.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, 1, 1);
    const plain = picture(dot1);

    function mesh(shape) {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.data), gl.STATIC_DRAW);
      [[3, 0], [3, 12], [3, 24], [2, 36]].forEach(([size, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 44, from); });
      gl.bindVertexArray(null);
      return { vao, count: shape.data.length / 11, free() { gl.deleteVertexArray(vao); gl.deleteBuffer(buffer); } };
    }

    let view = null; // what the last picture was seen with
    /**
     * Draws a list of { mesh, at, tint, alpha, shine, glow, picture, shade: false when it throws no shadow, wave: the time, for water }.
     * look: { eye, to, angle, sun, sunC, skyC, lowC, haze, roof (the sky that water mirrors), far, focus, reach }; colours are '#rrggbb', focus and reach say where shadows are.
     */
    function draw(list, look) {
      const [w, h] = [canvas.width, canvas.height];
      const sun = unit(look.sun);
      const focus = look.focus || look.to;
      const reach = look.reach || 14;
      const S = mul(box(reach, 1, reach * 5), lookAt([0, 1, 2].map((i) => focus[i] + sun[i] * reach * 2.5), focus, Math.abs(sun[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]));
      const V = mul(lens(look.angle || 0.9, w / h, look.near || 0.1, look.end || 300), lookAt(look.eye, look.to, look.up));
      view = { V, eye: look.eye, w, h };
      const still = place();
      const go = (where, item) => { gl.uniformMatrix4fv(where.M, false, item.at || still); gl.bindVertexArray(item.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count); };

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, room);
      gl.viewport(0, 0, shadow, shadow);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(dark.p);
      gl.uniformMatrix4fv(dark.where.V, false, S);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 3);
      for (const item of list) if (item.shade !== false && (item.alpha ?? 1) > 0.6) go(dark.where, item);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.clearColor(...(alpha ? [0, 0, 0, 0] : [...paint(look.haze), 1]));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(light.p);
      const u = light.where;
      gl.uniformMatrix4fv(u.V, false, V);
      gl.uniformMatrix4fv(u.S, false, S);
      gl.uniform3fv(u.sun, sun);
      gl.uniform3fv(u.eye, look.eye);
      for (const [k, d] of [['sunC', '#c8b898'], ['skyC', '#8f9aa8'], ['lowC', '#5a6a5a'], ['haze', '#cfe6ee'], ['roof', '#7cc4ea']]) gl.uniform3fv(u[k], paint(look[k] || d));
      gl.uniform1f(u.far, look.far || 60);
      gl.uniform1i(u.tex, 0);
      gl.uniform1i(u.map, 1);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.activeTexture(gl.TEXTURE0);
      const show = (item) => {
        gl.uniform4f(u.tint, ...(item.tint ? paint(item.tint) : [1, 1, 1]), item.alpha ?? 1);
        gl.uniform1f(u.shine, item.shine || 0);
        gl.uniform1f(u.glow, item.glow || 0);
        gl.uniform1f(u.wave, item.wave || 0);
        gl.uniform1f(u.shade, item.shade === 'none' ? 0 : 1);
        gl.bindTexture(gl.TEXTURE_2D, item.picture || plain);
        go(u, item);
      };
      for (const item of list) if ((item.alpha ?? 1) >= 1) show(item);
      // What one can see through comes last.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const item of list) if ((item.alpha ?? 1) < 1) show(item);
      gl.depthMask(true);
      gl.bindVertexArray(null);
    }

    /** Where a point is on the canvas, 0 to 1 from the left and the top; null behind the eye. */
    function project(x, y, z) {
      const m = view.V;
      const k = m[3] * x + m[7] * y + m[11] * z + m[15];
      return k <= 0 ? null : [((m[0] * x + m[4] * y + m[8] * z + m[12]) / k + 1) / 2, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / k) / 2];
    }
    function resize(width, height, most = 2) {
      const dpr = Math.min(root.devicePixelRatio || 1, most);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
    }
    return { gl, mesh, picture, draw, project, resize, free: (t) => gl.deleteTexture(t) };
  }

  root.Solid = { create: createSolid, Shape, place, between, mul, unit, cross, triangles };
})(typeof self !== 'undefined' ? self : this);
