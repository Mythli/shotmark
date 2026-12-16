#!/usr/bin/env node
/**
 * Screenshot annotations for a browser canvas or a Node.js CLI powered by Sharp.
 * Run "node shotmark.mjs help" or import { renderCanvas, renderFile }.
 * Geometry and preset values target Yandex Disk Screenshots for Mac 3.2.53.
 * Coordinates are always output-image pixels. pixelRatio scales tool presets only.
 */

export const palette = Object.freeze({
  black: '#393837',
  white: '#FFFFFF',
  gray: '#888888',
  blue: '#3779BC',
  yellow: '#FFDB4A',
  red: '#E43C31',
  green: '#A5C94B',
  magenta: '#9D65A9'
});

// The native tapered arrow stretches only the tail on long drags. Splitting
// the contour at the tail lets its small rounded cap keep its original radius.
const taperedPath = (extra) => `M128.143 0
 c-.258 0 -.518 .05 -.765 .151 C126.63 .462 126.143 1.19 126.143 2
 l2 8.286 L${2 - extra} 14.428 c-1.105 0 -2 .896 -2 2
 c0 1.104 .895 2 2 2 L128.143 22.571 l-2 8.285
 c0 .811 .487 1.539 1.234 1.85 c.246 .102 .507 .15 .765 .15
 c.521 0 1.033 -.203 1.415 -.586 l16.429 -14.428
 c.375 -.375 .586 -.882 .586 -1.414 s-.211 -1.039 -.586 -1.414
 L129.558 .586 C129.175 .203 128.663 0 128.143 0 Z`;

const dottedHead = `M 127.153 0.915
c -1.956 -1.454 -4.663 -1.106 -6.459 0.554
l -0.002 0.003
c 0 0 -0.197 0.182 -0.542 0.5
c -0.352 0.314 -0.819 0.76 -1.451 1.269
c -1.235 1.024 -2.863 2.302 -4.59 3.42
c -0.833 0.566 -1.7 1.093 -2.528 1.557
c -0.823 0.464 -1.559 0.876 -2.229 1.205
c -1.343 0.655 -2.216 1.032 -2.216 1.032
c -1.131 0.508 -1.914 1.278 -2.167 2.206
c -0.327 0.904 -0.113 1.988 0.513 3.047
c 1.314 2.132 4.246 3.551 6.769 2.609
c 0 0 0.171 -0.064 0.472 -0.176
c 0.299 -0.114 0.741 -0.276 1.236 -0.493
c 0.991 -0.432 2.389 -1.032 3.715 -1.731
c 2.696 -1.364 5.3 -3.133 5.301 -3.132
c -0.001 0 1.665 2.664 3.036 5.634
c 0.712 1.48 1.303 3 1.775 4.184
c 0.237 0.592 0.399 1.082 0.521 1.429
c 0.119 0.349 0.187 0.548 0.187 0.548
c 0.993 2.936 3.923 4.358 6.769 2.609
c 1.445 -0.859 2.456 -2.393 3.024 -4.068
c 0.495 -1.698 0.529 -3.539 -0.155 -5.066
c 0 0 -0.513 -1.186 -1.314 -2.874
c -0.402 -0.844 -0.932 -1.821 -1.479 -2.833
c -0.543 -1.013 -1.154 -2.068 -1.813 -3.097
c -1.259 -2.056 -2.674 -3.978 -3.733 -5.353
c -0.516 -0.689 -1.007 -1.247 -1.327 -1.633
c -0.327 -0.383 -0.515 -0.603 -0.515 -0.603
l -0.002 -0.003
C 127.701 1.371 127.434 1.125 127.153 0.915
Z`;

const toolSpecs = {
  arrow:
    'from, to; style plain | tapered | dotted; optional control [x,y] for the plain or dotted curve',
  line: 'from, to',
  rectangle: 'native rounded outline; bounds [x,y,width,height]; optional radius and fill',
  'rounded-rectangle': 'alias for rectangle; use radius:0 for square corners',
  ellipse: 'bounds; optional fill',
  star: 'bounds; toothed outline with optional fill',
  text: 'position [x,y], text; font Arial | Georgia | Comic Sans MS; size; background none | light | dark | color; backgroundOpacity',
  marker: 'points [[x,y],...]; default yellow at 50% opacity',
  blur: 'bounds; block-averaged mosaic; blockSize defaults to 16 pixels',
  crop: 'integer bounds; background for extended canvas, defaults to transparent',
  image: 'src (local image path), bounds; composites an inserted image',
  redact: 'bounds; opaque color, defaults to pure black'
};

const help = `shotmark — local screenshot annotation
  shotmark tools
  shotmark example
  shotmark render input.png output.png recipe.json
  shotmark render input.png output.jpg -       (recipe on stdin)
  shotmark demo preview.png

Recipe: {"pixelRatio":2,"annotations":[{"type":"arrow","from":[60,90],"to":[280,90]}]}
Operations are applied in array order. After a crop, coordinates start at its top left.
Edit, reorder, duplicate, or remove entries and render again from the original image.
pixelRatio defaults to 2 (Retina reference). Use 1 for single-density tool presets.
thickness: "thin", "medium", or "thick". An explicit width is in image pixels.
Text size, blockSize, and explicit corner radius are also in image pixels.
Colors: palette names or #RGB, #RRGGBB, #RRGGBBAA. Opacity is 0–1.
Input: PNG, JPEG or WebP. Output: PNG or JPEG. Assets are relative to the recipe.
Import renderFile(inputPath, outputPath, recipe, {baseDir}) in Node, or
renderCanvas(image, recipe, assets) in a browser. assets maps src to decoded images.
CLI runtime: Node.js 20.9+ with Sharp. npm installs Sharp with the package.
Rendering runs locally using libvips. Font appearance depends on the installed fonts.`;

function numeric(value, name, min = -1e7, max = 1e7) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw Error(`${name} must be a number in [${min}, ${max}]`);
  return value;
}
function tuple(value, length, name) {
  if (!Array.isArray(value) || value.length !== length)
    throw Error(`${name} requires ${length} numbers`);
  return value.map((n) => numeric(n, name));
}
function bounds(value) {
  const box = tuple(value, 4, 'bounds');
  if (box[2] <= 0 || box[3] <= 0) throw Error('bounds must have positive width and height');
  return box;
}
function color(value) {
  if (Object.hasOwn(palette, value)) return palette[value];
  if (value === 'transparent') return '#00000000';
  if (typeof value !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value))
    throw Error(`invalid color ${value}`);
  return value;
}
function checkDimensions(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w * h > 100_000_000)
    throw Error('invalid canvas dimensions (maximum 100 megapixels)');
}
function makeCanvas(w, h) {
  checkDimensions(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}
function strokeWidth(op, presets, ratio, defaultThickness = 'medium') {
  const index = ['thin', 'medium', 'thick'].indexOf(op.thickness ?? defaultThickness);
  if (index < 0) throw Error('thickness must be thin, medium or thick');
  return numeric(op.width ?? presets[index] * ratio, 'width', 0.1, 2000);
}

// All geometry is expressed as path data. Both Path2D and Sharp's SVG renderer
// consume these same curves, including the contours recovered from Yandex.
function ellipsePath(cx, cy, rx, ry) {
  if (!rx) return `M${cx} ${cy - ry}v${2 * ry}`;
  if (!ry) return `M${cx - rx} ${cy}h${2 * rx}`;
  return `M${cx + rx} ${cy}a${rx} ${ry} 0 1 1 ${-2 * rx} 0a${rx} ${ry} 0 1 1 ${2 * rx} 0Z`;
}

function arrowTransform(tip, angle, scale, left = 0, top = 0) {
  const cos = scale * Math.cos(angle),
    sin = scale * Math.sin(angle);
  return [cos, sin, -sin, cos, tip[0] + left * cos - top * sin, tip[1] + left * sin + top * cos];
}

function arrowPaths(op, ratio, ink) {
  const a = tuple(op.from, 2, 'from'),
    b = tuple(op.to, 2, 'to');
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    length = Math.hypot(dx, dy);
  if (!length) throw Error('arrow endpoints must differ');
  const style = op.style ?? 'plain';
  const preset = { plain: [2, 4, 12], tapered: [2.7, 5.3, 12], dotted: [8.55, 13.44, 29.44] };
  if (!Object.hasOwn(preset, style)) throw Error('unknown arrow style');
  const w = strokeWidth(op, preset[style], ratio);
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const control = op.control ? tuple(op.control, 2, 'control') : mid;
  const angle = Math.atan2(dy, dx);
  let shadow;
  if (style !== 'plain') {
    // The colored casts in the Mac editor are hard 1-by-2 pixel offsets.
    const shadows = {
      red: '#35030066',
      green: '#445F0266',
      yellow: '#96790266',
      blue: '#001D4866',
      magenta: '#2A003366',
      gray: '#45454566',
      white: '#A9A9A966',
      black: '#8B8B8B66'
    };
    const name = Object.keys(palette).find((k) => palette[k].toLowerCase() === ink.toLowerCase());
    shadow = shadows[name] ?? '#00000066';
  }
  if (style === 'tapered') {
    if (op.control) throw Error('tapered arrows have a straight shaft');
    const scale = Math.min(w / 5, length / 146.572);
    const extra = Math.max(0, length / scale - 146.572);
    return [
      {
        d: taperedPath(extra),
        fill: ink,
        shadow,
        matrix: arrowTransform(b, angle, scale, -147.072, -16.428)
      }
    ];
  }
  if (style === 'plain') {
    const endAngle =
      control[0] === b[0] && control[1] === b[1]
        ? angle
        : Math.atan2(b[1] - control[1], b[0] - control[0]);
    const scale = Math.min(w / 2, length / 16);
    const neck = 10 * scale;
    const end = [b[0] - neck * Math.cos(endAngle), b[1] - neck * Math.sin(endAngle)];
    const shaft = op.control ? `M${a} Q${control} ${end}` : `M${a} L${end}`;
    return [
      { d: shaft, stroke: ink, width: w },
      { d: 'M-14 -7 L0 0 L-14 7 L-11 0 Z', fill: ink, matrix: arrowTransform(b, endAngle, scale) }
    ];
  }

  // The native automatic bow depends on the angle of the drag. Axial drags
  // have no bow. A control point sets the curve explicitly.
  const skew = Math.min(Math.abs(dx), Math.abs(dy)) / Math.max(Math.abs(dx), Math.abs(dy));
  const bow = 0.405 * skew * (dx * dy >= 0 ? 1 : -1);
  const bend = op.control ? control : [mid[0] - dy * bow, mid[1] + dx * bow];
  const scale = Math.min(w / 15, length / 42);
  const radius = scale * 5;
  const minSpacing = 3 * radius;
  const maxSpacing = minSpacing * 1.125;
  const dots = [];
  let last = a,
    t = 0,
    step = 0.001,
    lower = step;
  function dot([x, y]) {
    dots.push(ellipsePath(x, y, radius, radius));
  }
  dot(a);
  // Search for a chord in the editor's spacing interval, reusing the last
  // accepted parameter step. This also handles a nonuniform Bezier speed.
  for (let n = 0; t + step < 1 && n < 100000; n++) {
    const next = t + step,
      u = 1 - next;
    const point = [
      u * u * a[0] + 2 * u * next * bend[0] + next * next * b[0],
      u * u * a[1] + 2 * u * next * bend[1] + next * next * b[1]
    ];
    const chord = Math.hypot(point[0] - last[0], point[1] - last[1]);
    if (chord > minSpacing && chord < maxSpacing) {
      if (Math.hypot(b[0] - point[0], b[1] - point[1]) < minSpacing) break;
      dot(point);
      last = point;
      t = next;
    } else if (chord >= maxSpacing) {
      if (step - lower < 0.000001) lower /= 2;
      step = (step + lower) / 2;
    } else {
      lower = step;
      step *= 2;
    }
  }
  const headAngle = Math.atan2(b[1] - last[1], b[0] - last[0]) + Math.PI / 2;
  return [
    { d: dots.join(' '), fill: ink, shadow },
    { d: dottedHead, fill: ink, shadow, matrix: arrowTransform(b, headAngle, scale, -124.9, 0.9) }
  ];
}

function shapePath(op, ratio, ink) {
  const [x, y, w, h] = bounds(op.bounds);
  const stroke = Math.min(strokeWidth(op, [3, 5, 12], ratio), w, h);
  const inset = stroke / 2,
    left = x + inset,
    top = y + inset;
  const innerW = w - stroke,
    innerH = h - stroke;
  const path = { stroke: ink, width: stroke };
  if (op.fill !== undefined) path.fill = color(op.fill);
  if (op.type === 'ellipse') {
    path.d = ellipsePath(x + w / 2, y + h / 2, innerW / 2, innerH / 2);
  } else if (op.type === 'star') {
    // Build the outside polygon first. An inward mitered outline preserves
    // both the sharp tips and the narrow valleys of the native starburst.
    const pen = Math.min(stroke, Math.min(w, h) / (4 + 27 / Math.PI));
    const gap = 2 * pen,
      rx = x + gap,
      ry = y + gap,
      rw = w - 2 * gap,
      rh = h - 2 * gap;
    const radius = Math.min((27 * pen) / (2 * Math.PI), rw / 2, rh / 2);
    const horiz = rw - 2 * radius,
      vert = rh - 2 * radius,
      arc = (radius * Math.PI) / 2;
    const perimeter = 2 * (horiz + vert) + 4 * arc;
    const count = Math.max(4, Math.round(perimeter / (3 * pen)));
    if (!Number.isFinite(count) || count > 200000) throw Error('star has too many teeth');
    const pitch = perimeter / count;
    function perimeterPoint(distance) {
      let d = ((distance % perimeter) + perimeter) % perimeter;
      for (let side = 0; side < 4; side++) {
        const run = side % 2 ? vert : horiz;
        const angle = ((side - 1) * Math.PI) / 2;
        const cx = [rx + rw - radius, rx + rw - radius, rx + radius, rx + radius][side];
        const cy = [ry + radius, ry + rh - radius, ry + rh - radius, ry + radius][side];
        if (d <= run)
          return [
            cx + radius * Math.cos(angle) - (run - d) * Math.cos((side * Math.PI) / 2),
            cy + radius * Math.sin(angle) - (run - d) * Math.sin((side * Math.PI) / 2)
          ];
        d -= run;
        if (d <= arc || side === 3)
          return [
            cx + radius * Math.cos(angle + d / radius),
            cy + radius * Math.sin(angle + d / radius)
          ];
        d -= arc;
      }
    }
    const start = horiz / 2 - pitch / 2;
    const vertices = [];
    for (let i = 0; i < count; i++) {
      const a = perimeterPoint(start + i * pitch),
        b = perimeterPoint(start + (i + 1) * pitch);
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        len = Math.hypot(dx, dy);
      vertices.push(a, [(a[0] + b[0]) / 2 + (gap * dy) / len, (a[1] + b[1]) / 2 - (gap * dx) / len]);
    }
    path.d = 'M' + vertices.join(' L') + 'Z';
    path.clip = true;
    path.width = 2 * pen;
  } else {
    const r = Math.min(numeric(op.radius ?? stroke, 'radius', 0), innerW / 2, innerH / 2);
    const right = left + innerW,
      bottom = top + innerH;
    const corner = `a${r} ${r} 0 0 1`;
    path.d = r
      ? [
          `M${left + r} ${top}`,
          `H${right - r} ${corner} ${r} ${r}`,
          `V${bottom - r} ${corner} ${-r} ${r}`,
          `H${left + r} ${corner} ${-r} ${-r}`,
          `V${top + r} ${corner} ${r} ${-r}Z`
        ].join(' ')
      : `M${left} ${top}H${right}V${bottom}H${left}Z`;
  }
  return path;
}

function vectorPaths(op, ratio, ink) {
  if (op.type === 'arrow') return arrowPaths(op, ratio, ink);
  if (op.type === 'line') {
    const d = `M${tuple(op.from, 2, 'from')} L${tuple(op.to, 2, 'to')}`;
    return [{ d, stroke: ink, width: strokeWidth(op, [3, 5, 12], ratio) }];
  }
  if (op.type === 'marker') {
    if (!Array.isArray(op.points) || !op.points.length) throw Error('marker needs at least one point');
    const points = op.points.map((p) => tuple(p, 2, 'point'));
    const width = strokeWidth(op, [5, 12, 20], ratio, 'thin');
    if (points.length === 1) return [{ d: ellipsePath(...points[0], width / 2, width / 2), fill: ink }];
    const parts = [`M${points[0]}`];
    for (let i = 1; i < points.length - 1; i++) {
      const [px, py] = points[i],
        [nx, ny] = points[i + 1];
      parts.push(`Q${px} ${py} ${(px + nx) / 2} ${(py + ny) / 2}`);
    }
    parts.push(`L${points.at(-1)}`);
    return [{ d: parts.join(' '), stroke: ink, width }];
  }
  return [shapePath(op, ratio, ink)];
}

function drawVectorPaths(ctx, paths) {
  for (const part of paths) {
    ctx.save();
    if (part.matrix) ctx.transform(...part.matrix);
    if (part.shadow) {
      ctx.shadowColor = part.shadow;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 2;
    }
    const path = new Path2D(part.d);
    if (part.clip) ctx.clip(path);
    if (part.fill) {
      ctx.fillStyle = part.fill;
      ctx.fill(path);
    }
    if (part.stroke) {
      ctx.lineWidth = part.width;
      ctx.strokeStyle = part.stroke;
      ctx.lineJoin = part.clip ? 'miter' : 'round';
      ctx.stroke(path);
    }
    ctx.restore();
  }
}

function svgPaint(attribute, paint, opacity) {
  if (!paint) return `${attribute}="none"`;
  if (paint.length === 9) {
    opacity *= parseInt(paint.slice(7), 16) / 255;
    paint = paint.slice(0, 7);
  }
  return `${attribute}="${paint}" ${attribute}-opacity="${opacity}"`;
}

let nextClipId = 0;
function vectorSvg(op, ratio, ink, opacity) {
  return vectorPaths(op, ratio, ink)
    .map((part) => {
      const transform = part.matrix ? ` transform="matrix(${part.matrix.join(' ')})"` : '';
      const geometry = `d="${part.d}"${transform}`;
      const fill = svgPaint('fill', part.fill, opacity);
      const stroke = svgPaint('stroke', part.stroke, opacity);
      const pen = part.stroke
        ? ` stroke-width="${part.width}" stroke-linecap="round" stroke-linejoin="${part.clip ? 'miter' : 'round'}" stroke-miterlimit="10"`
        : '';
      const path = `<path ${geometry} ${fill} ${stroke}${pen}/>`;
      if (part.clip) {
        const id = `shotmark-star-${++nextClipId}`;
        return `<defs><clipPath id="${id}"><path ${geometry}/></clipPath></defs><g clip-path="url(#${id})">${path}</g>`;
      }
      if (part.shadow) {
        const inkAlpha = part.fill.length === 9 ? parseInt(part.fill.slice(7), 16) / 255 : 1;
        const shadow = svgPaint('fill', part.shadow, opacity * inkAlpha);
        return `<g transform="translate(1 2)"><path ${geometry} ${shadow}/></g>${path}`;
      }
      return path;
    })
    .join('');
}

function mosaicRegion(width, height, op) {
  const [x, y, w, h] = bounds(op.bounds);
  const left = Math.max(0, Math.floor(x)),
    top = Math.max(0, Math.floor(y));
  const right = Math.min(width, Math.ceil(x + w)),
    bottom = Math.min(height, Math.ceil(y + h));
  const block = numeric(op.blockSize ?? 16, 'blockSize', 1, 2048);
  if (!Number.isInteger(block)) throw Error('blockSize must be an integer');
  return { left, top, right, bottom, block };
}

function mosaicPixels(data, stride, { left, top, right, bottom, block }) {
  for (let by = top; by < bottom; by += block)
    for (let bx = left; bx < right; bx += block) {
      const ey = Math.min(bottom, by + block),
        ex = Math.min(right, bx + block);
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let yy = by; yy < ey; yy++)
        for (let xx = bx; xx < ex; xx++) {
          const k = 4 * (yy * stride + xx),
            alpha = data[k + 3];
          r += data[k] * alpha;
          g += data[k + 1] * alpha;
          b += data[k + 2] * alpha;
          a += alpha;
        }
      const pixel = [
        Math.floor(r / (a || 1)),
        Math.floor(g / (a || 1)),
        Math.floor(b / (a || 1)),
        Math.floor(a / ((ey - by) * (ex - bx)))
      ];
      for (let yy = by; yy < ey; yy++)
        for (let xx = bx; xx < ex; xx++) data.set(pixel, 4 * (yy * stride + xx));
    }
}

function mosaic(ctx, op) {
  const { left, top, right, bottom, block } = mosaicRegion(ctx.canvas.width, ctx.canvas.height, op);
  if (right <= left || bottom <= top) return;
  const img = ctx.getImageData(left, top, right - left, bottom - top);
  mosaicPixels(img.data, img.width, { left: 0, top: 0, right: img.width, bottom: img.height, block });
  ctx.putImageData(img, left, top);
}

const labelFonts = {
  // Native font ascenders and descenders in units per 2048-em.
  Arial: { family: 'Arial, "Liberation Sans", sans-serif', ascent: 1854, descent: 434 },
  Georgia: { family: 'Georgia, "Liberation Serif", serif', ascent: 1878, descent: 449 },
  'Comic Sans MS': { family: '"Comic Sans MS", "Comic Sans", cursive', ascent: 2257, descent: 597 }
};

function labelLayout(op, ratio) {
  const [x, y] = tuple(op.position, 2, 'position');
  if (typeof op.text !== 'string') throw Error('text must be a string');
  const size = numeric(op.size ?? 24 * ratio, 'size', 1, 2048);
  const name = op.font ?? 'Arial';
  if (!Object.hasOwn(labelFonts, name)) throw Error('unknown font');
  const font = labelFonts[name];
  const lines = op.text.split(/\r?\n/);
  const margin = 3.5 * ratio;
  const pad = size * 0.28 + margin;
  const bg = op.background ?? 'none';
  const background =
    bg === 'none' ? null : bg === 'dark' ? '#000' : bg === 'light' ? '#fff' : color(bg);
  const backgroundOpacity = background
    ? numeric(op.backgroundOpacity ?? 0.8, 'backgroundOpacity', 0, 1)
    : 0;
  return { x, y, font, size, lines, margin, pad, background, backgroundOpacity };
}

function label(ctx, op, ratio) {
  const { x, y, font, size, lines, margin, pad, background, backgroundOpacity } = labelLayout(
    op,
    ratio
  );
  ctx.font = `${size}px ${font.family}`;
  const metrics = ctx.measureText('Mg');
  const ascent = metrics.fontBoundingBoxAscent ?? size * 0.9;
  const height = Math.ceil(ascent + (metrics.fontBoundingBoxDescent ?? size * 0.3));
  if (background) {
    ctx.save();
    ctx.globalAlpha *= backgroundOpacity;
    ctx.fillStyle = background;
    const width = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
    ctx.beginPath();
    ctx.roundRect(x, y, Math.ceil(width) + 2 * pad, height * lines.length + 2 * margin, 3 * ratio);
    ctx.fill();
    ctx.restore();
  }
  lines.forEach((line, i) => ctx.fillText(line, x + pad, y + margin + ascent + i * height));
}

function escapeSvgText(value) {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '\uFFFD')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

// With no viewport, librsvg reports the ink bounds. A bar at each end includes
// leading and trailing spaces in that measurement. Measuring all lines at the
// same origin gives the widest in a single pass, even with fallback glyphs.
async function widestSvgLine(sharp, lines, family, size) {
  const probeSize = Math.max(16, Math.min(64, size));
  const fontAttrs = `font-family='${family}' font-size="${probeSize}" xml:space="preserve"`;
  async function width(strings) {
    const text = strings.map((line) => `<text x="0" y="0">|${line}|</text>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><g ${fontAttrs}>${text}</g></svg>`;
    return (await sharp(Buffer.from(svg)).metadata()).width;
  }
  const [withBars, bars] = await Promise.all([width(lines), width([''])]);
  return Math.max(0, Math.ceil(((withBars - bars) * size) / probeSize));
}

async function labelSvg(sharp, op, ratio, ink, opacity) {
  const { x, y, font, size, lines, margin, pad, background, backgroundOpacity } = labelLayout(
    op,
    ratio
  );
  const fontAttrs = `font-family='${font.family}' font-size="${size}" xml:space="preserve"`;
  const ascent = Math.round((size * font.ascent) / 2048);
  const height = ascent + Math.round((size * font.descent) / 2048);
  const escaped = lines.map(escapeSvgText);
  let plate = '';
  if (background) {
    const width = await widestSvgLine(sharp, escaped, font.family, size);
    plate = `<rect x="${x}" y="${y}" width="${width + 2 * pad}" height="${height * lines.length + 2 * margin}" rx="${3 * ratio}" fill="${background}" opacity="${opacity * backgroundOpacity}"/>`;
  }
  // Match the native glyph weight at screenshot resolution. Keeping the
  // outline under a pixel avoids thickening large headings.
  const stroke = Math.min(0.55, size * 0.018);
  const offset = Math.min(0.25, size * 0.01);
  const hasAlpha = ink.length === 9;
  const fill = hasAlpha ? ink.slice(0, 7) : ink;
  const alpha = opacity * (hasAlpha ? parseInt(ink.slice(7), 16) / 255 : 1);
  const text = escaped
    .map(
      (line, i) =>
        `<text x="${x + pad - offset}" y="${y + margin + ascent + i * height - offset}" opacity="${alpha}">${line}</text>`
    )
    .join('');
  return (
    plate +
    `<g ${fontAttrs} fill="${fill}" stroke="${fill}" stroke-width="${stroke}" stroke-linejoin="round">${text}</g>`
  );
}

function paint(op) {
  const defaultInk = op.type === 'marker' ? 'yellow' : op.type === 'redact' ? '#000' : 'red';
  return {
    ink: color(op.color ?? defaultInk),
    opacity: numeric(op.opacity ?? (op.type === 'marker' ? 0.5 : 1), 'opacity', 0, 1)
  };
}

function redactionBounds(op, ink, opacity) {
  if (opacity !== 1 || (ink.length === 9 && ink.slice(-2).toLowerCase() !== 'ff'))
    throw Error('redact requires an opaque color');
  const [x, y, w, h] = bounds(op.bounds);
  return [
    Math.floor(x),
    Math.floor(y),
    Math.ceil(x + w) - Math.floor(x),
    Math.ceil(y + h) - Math.floor(y)
  ];
}

function cropBounds(op) {
  const box = bounds(op.bounds);
  if (!box.every(Number.isInteger)) throw Error('crop bounds must be integers');
  checkDimensions(box[2], box[3]);
  return box;
}

// Returns a new canvas and leaves the supplied source and recipe reusable.
export function renderCanvas(source, recipe, assets = {}) {
  if (!Array.isArray(recipe?.annotations)) throw Error('recipe requires an annotations array');
  const ratio = numeric(recipe.pixelRatio ?? 2, 'pixelRatio', 0.1, 8);
  let canvas = makeCanvas(source.naturalWidth ?? source.width, source.naturalHeight ?? source.height);
  let ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  for (const [index, op] of recipe.annotations.entries()) {
    try {
      if (!op || !Object.hasOwn(toolSpecs, op.type)) throw Error('unknown annotation type');
      if (op.type === 'crop') {
        const [x, y, w, h] = cropBounds(op);
        const next = makeCanvas(w, h);
        ctx = next.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = color(op.background ?? 'transparent');
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(canvas, -x, -y);
        canvas = next;
        continue;
      }
      ctx.save();
      const { ink, opacity } = paint(op);
      ctx.fillStyle = ctx.strokeStyle = ink;
      ctx.globalAlpha = opacity;
      ctx.lineJoin = ctx.lineCap = 'round';
      switch (op.type) {
        case 'arrow':
        case 'line':
        case 'rectangle':
        case 'rounded-rectangle':
        case 'ellipse':
        case 'star':
        case 'marker':
          drawVectorPaths(ctx, vectorPaths(op, ratio, ink));
          break;
        case 'text':
          label(ctx, op, ratio);
          break;
        case 'blur':
          if (ctx.globalAlpha !== 1) throw Error('blur requires full opacity');
          mosaic(ctx, op);
          break;
        case 'redact': {
          ctx.fillRect(...redactionBounds(op, ink, opacity));
          break;
        }
        case 'image': {
          if (!Object.hasOwn(assets, op.src)) throw Error('missing image asset');
          ctx.drawImage(assets[op.src], ...bounds(op.bounds));
          break;
        }
      }
      ctx.restore();
    } catch (e) {
      throw Error(`annotation ${index + 1} (${op?.type ?? '?'}): ${e.message}`);
    }
  }
  return canvas;
}

export function example() {
  return {
    pixelRatio: 2,
    annotations: [
      { type: 'rounded-rectangle', bounds: [260, 70, 126, 42], width: 4, radius: 5 },
      { type: 'arrow', from: [70, 175], to: [250, 99] },
      { type: 'text', position: [18, 185], size: 21, text: 'Open settings', background: 'light' }
    ]
  };
}

// A repeatable tool sheet doubles as a smoke test with no external image assets.
function demoSvg() {
  const parts = ['<rect width="1100" height="680" fill="#F5F6F8"/>'];
  function text(value, x, y, size, weight = 400, ink = '#232A34') {
    parts.push(
      `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${ink}">${escapeSvgText(value)}</text>`
    );
  }
  text('Screenshot annotation tools', 36, 60, 37, 600);
  for (const [x, y, w, h, title] of [
    [36, 91, 493, 263, 'Arrows'],
    [547, 91, 517, 263, 'Shapes'],
    [36, 372, 493, 272, 'Text and marker'],
    [547, 372, 517, 272, 'Blur and redaction']
  ]) {
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff"/>`);
    text(title, x + 24, y + 39, 19, 600);
  }
  for (const [title, y] of [
    ['Plain', 178],
    ['Tapered', 245],
    ['Dotted', 311]
  ]) {
    text(title, 61, y, 16, 400, '#566271');
  }
  text('Highlight this part of the screenshot', 60, 595, 21);
  const rows = [
    ['Contact', 'alex@example.test'],
    ['Phone', '+1 202 555 0143']
  ];
  rows.forEach(([key, value], i) => {
    const y = 476 + 79 * i;
    text(key, 572, y, 14, 600, '#606A75');
    text(value, 572, y + 30, 22);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="680" font-family="Arial, Liberation Sans, sans-serif">${parts.join('')}</svg>`;
}

function demoRecipe() {
  return {
    pixelRatio: 1,
    annotations: [
      { type: 'arrow', from: [160, 173], to: [487, 173], width: 6 },
      { type: 'arrow', style: 'tapered', from: [160, 240], to: [487, 240] },
      {
        type: 'arrow',
        style: 'dotted',
        from: [162, 313],
        to: [487, 313],
        control: [310, 245],
        width: 10
      },
      { type: 'line', from: [580, 170], to: [671, 182], color: 'blue', width: 4 },
      { type: 'rectangle', bounds: [704, 154, 103, 43], width: 4 },
      { type: 'rounded-rectangle', bounds: [846, 154, 142, 43], width: 4, radius: 11, color: 'green' },
      { type: 'ellipse', bounds: [596, 234, 121, 68], width: 4, color: 'magenta' },
      { type: 'star', bounds: [762, 227, 144, 82], width: 5 },
      { type: 'text', position: [56, 444], text: 'Clear background', size: 22 },
      {
        type: 'text',
        position: [56, 485],
        text: 'Dark background',
        size: 22,
        background: 'dark',
        color: 'white',
        font: 'Georgia'
      },
      {
        type: 'text',
        position: [56, 530],
        text: 'Light background',
        size: 19,
        background: 'light',
        color: 'blue',
        font: 'Comic Sans MS'
      },
      {
        type: 'marker',
        points: [
          [62, 588],
          [214, 587],
          [393, 589]
        ],
        width: 19
      },
      { type: 'blur', bounds: [569, 481, 226, 32], blockSize: 9 },
      { type: 'redact', bounds: [569, 562, 187, 27], color: 'black' }
    ]
  };
}

async function loadSharp() {
  try {
    return (await import('sharp')).default;
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.includes("package 'sharp'"))
      throw error;
    throw Error(
      'Install Sharp alongside shotmark.mjs: npm install --prefix . --no-save --package-lock=false sharp@0.35.6'
    );
  }
}

async function readRaster(sharp, file) {
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(file);
  const png = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!png && !jpeg && !webp) throw Error(`expected PNG, JPEG or WebP: ${file}`);
  return sharp(bytes, { limitInputPixels: 100_000_000 }).autoOrient().toColourspace('srgb');
}

function rgba(pipeline) {
  return pipeline.ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true });
}

function rawInput(frame) {
  const { width, height, channels } = frame.info;
  return { raw: { width, height, channels } };
}

async function cropFrame(sharp, frame, op) {
  const [x, y, width, height] = cropBounds(op);
  const background = color(op.background ?? 'transparent');
  const left = Math.max(x, 0),
    top = Math.max(y, 0);
  const w = Math.min(x + width, frame.info.width) - left;
  const h = Math.min(y + height, frame.info.height) - top;
  const next = sharp({ create: { width, height, channels: 4, background } });
  if (w <= 0 || h <= 0) return rgba(next);
  const part = sharp(frame.data, rawInput(frame)).extract({ left, top, width: w, height: h });
  if (background === '#00000000' && w === width && h === height) return rgba(part);
  const region = await rgba(part);
  next.composite([{ input: region.data, ...rawInput(region), left: left - x, top: top - y }]);
  return rgba(next);
}

// Adjacent drawings share an SVG layer. A crop or mosaic consumes the pixels
// produced so far, so finish the layer before applying either raster operation.
async function annotateFrame(sharp, frame, recipe, baseDir, sourcePaths) {
  const path = await import('node:path');
  const ratio = numeric(recipe.pixelRatio ?? 2, 'pixelRatio', 0.1, 8);
  const assets = new Map();
  const fragments = [];
  async function flush() {
    if (!fragments.length) return;
    const { width, height } = frame.info;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">${fragments.join('')}</svg>`;
    // This SVG is generated here. The relaxed XML text limit permits embedded
    // screenshot-sized PNGs. The canvas dimensions are checked separately.
    const overlay = { input: Buffer.from(svg), unlimited: true, limitInputPixels: 100_000_000 };
    frame = await rgba(sharp(frame.data, rawInput(frame)).composite([overlay]));
    fragments.length = 0;
  }
  for (const [index, op] of recipe.annotations.entries()) {
    try {
      if (!op || !Object.hasOwn(toolSpecs, op.type)) throw Error('unknown annotation type');
      if (op.type === 'crop') {
        await flush();
        frame = await cropFrame(sharp, frame, op);
        continue;
      }
      const { ink, opacity } = paint(op);
      switch (op.type) {
        case 'blur':
          if (opacity !== 1) throw Error('blur requires full opacity');
          await flush();
          mosaicPixels(
            frame.data,
            frame.info.width,
            mosaicRegion(frame.info.width, frame.info.height, op)
          );
          break;
        case 'redact': {
          const [x, y, w, h] = redactionBounds(op, ink, opacity);
          fragments.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${ink}"/>`);
          break;
        }
        case 'image': {
          const [x, y, w, h] = bounds(op.bounds);
          if (typeof op.src !== 'string' || !op.src.trim()) throw Error('image needs a local src path');
          const file = path.resolve(baseDir, op.src);
          if (!assets.has(file)) {
            const img = await readRaster(sharp, file);
            const png = await img.png().toBuffer();
            assets.set(file, png.toString('base64'));
            sourcePaths.add(file);
          }
          fragments.push(
            `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" opacity="${opacity}" xlink:href="data:image/png;base64,${assets.get(file)}"/>`
          );
          break;
        }
        case 'text':
          fragments.push(await labelSvg(sharp, op, ratio, ink, opacity));
          break;
        default:
          fragments.push(vectorSvg(op, ratio, ink, opacity));
      }
    } catch (error) {
      throw Error(`annotation ${index + 1} (${op?.type ?? '?'}): ${error.message}`);
    }
  }
  await flush();
  return frame;
}

async function renderWithSharp(input, output, recipe, { baseDir = process.cwd(), demo = false } = {}) {
  const fs = await import('node:fs/promises'),
    path = await import('node:path');
  const { randomUUID } = await import('node:crypto');
  if (!Array.isArray(recipe?.annotations)) throw Error('recipe requires an annotations array');
  const ext = path.extname(output).toLowerCase();
  if (!['.png', '.jpeg', '.jpg'].includes(ext)) throw Error('output must end in .png, .jpg or .jpeg');
  const sharp = await loadSharp();
  const image = demo ? sharp(Buffer.from(demoSvg())) : await readRaster(sharp, input);
  const sourcePaths = new Set(demo ? [] : [input]);
  const frame = await annotateFrame(sharp, await rgba(image), recipe, baseDir, sourcePaths);

  // Protect originals, including inputs addressed through a hard link or symlink.
  const existing = await fs.stat(output).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (existing) {
    for (const source of sourcePaths) {
      const st = await fs.stat(source);
      if (st.dev === existing.dev && st.ino === existing.ino)
        throw Error('output must be separate from input images');
    }
  }

  const result = sharp(frame.data, rawInput(frame));
  if (ext === '.png') result.png();
  else result.flatten({ background: '#fff' }).jpeg({ quality: 95 });
  const partial = path.join(path.dirname(output), `.shotmark-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(partial, await result.toBuffer(), { flag: 'wx', mode: 0o600 });
    await fs.rename(partial, output);
    return path.resolve(output);
  } finally {
    await fs.rm(partial, { force: true });
  }
}

export function renderFile(input, output, recipe, options = {}) {
  return renderWithSharp(input, output, recipe, { baseDir: options.baseDir });
}

async function main(args) {
  const [cmd, ...rest] = args;
  if (!cmd || ['help', '--help', '-h'].includes(cmd)) return console.log(help);
  if (cmd === 'tools') {
    for (const [name, description] of Object.entries(toolSpecs))
      console.log(`${name.padEnd(19)}${description}`);
    console.log(
      '\nPalette  ' +
        Object.entries(palette)
          .map(([k, v]) => k + ' ' + v)
          .join(', ')
    );
    return;
  }
  if (cmd === 'example') return console.log(JSON.stringify(example(), null, 2));
  if (cmd === 'demo' && rest.length === 1)
    return console.log(await renderWithSharp(null, rest[0], demoRecipe(), { demo: true }));
  if (cmd !== 'render' || rest.length !== 3)
    throw Error('usage: shotmark render INPUT OUTPUT RECIPE.json|- (see help)');
  const fs = await import('node:fs/promises'),
    path = await import('node:path');
  const [input, output, file] = rest;
  const { text } = await import('node:stream/consumers');
  const recipe = JSON.parse(file === '-' ? await text(process.stdin) : await fs.readFile(file, 'utf8'));
  console.log(
    await renderFile(input, output, recipe, {
      baseDir: file === '-' ? process.cwd() : path.dirname(path.resolve(file))
    })
  );
}

if (typeof process !== 'undefined' && process.versions?.node && process.argv[1]) {
  const { realpath } = await import('node:fs/promises'),
    { fileURLToPath } = await import('node:url');
  if ((await realpath(process.argv[1]).catch(() => null)) === fileURLToPath(import.meta.url)) {
    main(process.argv.slice(2)).catch((error) => {
      console.error('shotmark: ' + error.message);
      process.exitCode = 1;
    });
  }
}
