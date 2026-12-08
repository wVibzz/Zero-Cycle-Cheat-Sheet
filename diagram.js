// Top-down block diagrams of the diagonal End pillar next to each setup.
//
// End pillars sit at fixed spots on a radius-42 ring; for the diagonal node the
// "front" setups are beside the pillar at (33, -25) and the "back" setups beside
// the pillar at (-34, 24). Which tower stands there varies per seed: its height
// is 76 + 3n and its radius 2 + floor(n / 3) for n = 0..9, with n = 1 and 2
// caged. Obsidian fills every block whose offset from the centre satisfies
// dx^2 + dz^2 <= r^2 + 1.
//
// Each view is rotated by a quarter turn so the tower is at the top and the
// standing spots are below it, the same way round for front and back. The
// compass letters on the edges give the real directions.
window.Diagram = (function() {
  const SIDES = {
    // up = East, right = South, down = West, left = North
    front: { cx: 33, cz: -25, toScreen: (dx, dz) => [dz, -dx], compass: { up: 'E', right: 'S', down: 'W', left: 'N' } },
    // up = West, right = North, down = East, left = South
    back: { cx: -34, cz: 24, toScreen: (dx, dz) => [-dz, dx], compass: { up: 'W', right: 'N', down: 'E', left: 'S' } }
  };

  // Screen window in blocks, the tower centre at (0, 0): the whole tower plus
  // a one block margin, and room below-left for every standing and bed spot
  // in the data. The block size is the same for every tower, so their sizes
  // compare directly.
  const CELL = 10;
  const PAD = 12;
  const SCALE = 1.25;
  function windowFor(geo) {
    return { x0: -8, x1: geo.r + 1, y0: -geo.r - 1, y1: 10 };
  }

  function towerGeometry(tower) {
    if (!tower || tower.node !== 'Diagonal' || typeof tower.h !== 'number') return null;
    const n = (tower.h - 76) / 3;
    if (!Number.isInteger(n) || n < 0 || n > 9) return null;
    return { h: tower.h, r: 2 + Math.floor(n / 3), caged: n === 1 || n === 2 };
  }

  function parseCoords(s) {
    return [...String(s ?? '').matchAll(/(-?\d+)\s+(-?\d+)/g)].map(m => ({ x: +m[1], z: +m[2] }));
  }

  // Highest block the tower occupies: bedrock at h, or the top of the cage.
  function topY(geo) {
    return geo.caged ? geo.h + 3 : geo.h;
  }

  function svg(side, geo, opt, standY, labels) {
    const S = SIDES[side];
    if (!S) return '';
    const WIN = windowFor(geo);
    const cols = WIN.x1 - WIN.x0 + 1;
    const rows = WIN.y1 - WIN.y0 + 1;
    const W = cols * CELL + PAD * 2;
    const H = rows * CELL + PAD * 2;
    const px = sx => PAD + (sx - WIN.x0) * CELL;
    const py = sy => PAD + (sy - WIN.y0) * CELL;
    const inWin = (sx, sy) => sx >= WIN.x0 && sx <= WIN.x1 && sy >= WIN.y0 && sy <= WIN.y1;
    const below = typeof standY === 'number' && standY > topY(geo);

    const cell = (dx, dz, cls, title) => {
      const [sx, sy] = S.toScreen(dx, dz);
      if (!inWin(sx, sy)) return '';
      const t = title ? `<title>${title}</title>` : '';
      return `<rect class="${cls}" x="${px(sx)}" y="${py(sy)}" width="${CELL}" height="${CELL}">${t}</rect>`;
    };

    let out = `<svg class="zc-diagram${below ? ' zc-tower-below' : ''}" viewBox="0 0 ${W} ${H}" width="${Math.round(W * SCALE)}" height="${Math.round(H * SCALE)}" role="img" aria-label="${esc(labels.aria)}">`;

    // Grid
    out += `<rect class="zc-bg" x="${PAD}" y="${PAD}" width="${cols * CELL}" height="${rows * CELL}" rx="2"/>`;
    let grid = '';
    for (let i = 1; i < cols; i++) grid += `M${PAD + i * CELL} ${PAD}v${rows * CELL}`;
    for (let j = 1; j < rows; j++) grid += `M${PAD} ${PAD + j * CELL}h${cols * CELL}`;
    out += `<path class="zc-grid" d="${grid}"/>`;

    // Tower footprint
    out += '<g class="zc-tower">';
    const r = geo.r;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dz * dz > r * r + 1) continue;
        const centre = dx === 0 && dz === 0;
        const title = `${centre ? labels.bedrock : labels.obsidian} ${S.cx + dx} ${S.cz + dz}`;
        out += cell(dx, dz, centre ? 'zc-bedrock' : 'zc-obsidian', esc(title));
      }
    }
    if (geo.caged) {
      // Iron bar cage: a 5x5 ring around the top of the tower.
      const [sx, sy] = [-2, -2];
      out += `<rect class="zc-cage" x="${px(sx) + 1}" y="${py(sy) + 1}" width="${5 * CELL - 2}" height="${5 * CELL - 2}"/>`;
    }
    out += '</g>';

    // Beds, then standing spots on top
    const beds = parseCoords(opt.bed);
    beds.forEach(b => {
      out += cell(b.x - S.cx, b.z - S.cz, 'zc-bed', esc(`${labels.bed} ${b.x} ${b.z}`));
    });
    const stands = parseCoords(opt.player);
    stands.slice(1).forEach(p => {
      out += cell(p.x - S.cx, p.z - S.cz, 'zc-stand-alt', esc(`${labels.stand} ${p.x} ${p.z}`));
    });
    if (stands[0]) {
      const p = stands[0];
      const [sx, sy] = S.toScreen(p.x - S.cx, p.z - S.cz);
      if (inWin(sx, sy)) {
        out += `<g><title>${esc(`${labels.stand} ${p.x} ${p.z}`)}</title>` +
          `<rect class="zc-stand" x="${px(sx)}" y="${py(sy)}" width="${CELL}" height="${CELL}"/>` +
          `<circle class="zc-stand-dot" cx="${px(sx) + CELL / 2}" cy="${py(sy) + CELL / 2}" r="${CELL * 0.16}"/></g>`;
      }
    }

    // Compass
    const midX = PAD + (cols * CELL) / 2;
    const midY = PAD + (rows * CELL) / 2;
    out += `<g class="zc-compass">` +
      `<text x="${midX}" y="${PAD - 3}">${S.compass.up}</text>` +
      `<text x="${midX}" y="${H - 2}">${S.compass.down}</text>` +
      `<text x="${PAD / 2}" y="${midY + 3}">${S.compass.left}</text>` +
      `<text x="${W - PAD / 2}" y="${midY + 3}">${S.compass.right}</text>` +
      `</g>`;

    out += '</svg>';
    return out;
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  return { towerGeometry, topY, svg };
})();
