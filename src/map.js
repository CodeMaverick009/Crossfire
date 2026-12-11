(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  class ArenaMap {
    constructor(mapId) {
      const def = TacticalArena.MAPS[mapId] || TacticalArena.MAPS.compound;
      this.id = def.id;
      this.name = def.name;
      this.tileSize = TacticalArena.TILE_SIZE;
      this.rows = def.rows.length;
      this.cols = def.rows[0].length;
      this.width = this.cols * this.tileSize;
      this.height = this.rows * this.tileSize;

      // Grid types: 0 = floor, 1 = solid wall, 2 = sandbag low cover
      this.grid = [];
      this.crates = [];
      this.p1Spawn = { x: this.tileSize * 2, y: this.tileSize * 2 };
      this.p2Spawn = { x: this.width - this.tileSize * 2, y: this.tileSize * 2 };
      this.enemySpawns = [];
      this.pickupSpawns = [];

      this._parse(def.rows);
    }

    _parse(rows) {
      const ts = this.tileSize;
      let crateId = 1;

      for (let gy = 0; gy < this.rows; gy++) {
        const rowArr = [];
        const line = rows[gy];
        for (let gx = 0; gx < this.cols; gx++) {
          const ch = line[gx] || '.';
          const cx = gx * ts + ts / 2;
          const cy = gy * ts + ts / 2;

          if (ch === '#') {
            rowArr.push(1);
          } else if (ch === 'S') {
            rowArr.push(2);
          } else {
            rowArr.push(0);
            if (ch === 'C') {
              const pad = 6;
              this.crates.push({
                id: crateId++,
                gx,
                gy,
                x: gx * ts + pad,
                y: gy * ts + pad,
                w: ts - pad * 2,
                h: ts - pad * 2,
                hp: 75,
                maxHp: 75,
              });
            } else if (ch === '1') {
              this.p1Spawn = { x: cx, y: cy };
            } else if (ch === '2') {
              this.p2Spawn = { x: cx, y: cy };
            } else if (ch === 'E') {
              this.enemySpawns.push({ x: cx, y: cy });
            } else if (ch === 'H') {
              this.pickupSpawns.push({ type: 'health', x: cx, y: cy });
            } else if (ch === 'A') {
              this.pickupSpawns.push({ type: 'armor', x: cx, y: cy });
            } else if (ch === 'M') {
              this.pickupSpawns.push({ type: 'ammo', x: cx, y: cy });
            } else if (ch === 'W') {
              this.pickupSpawns.push({ type: 'weapon', x: cx, y: cy });
            }
          }
        }
        this.grid.push(rowArr);
      }
    }

    getTile(gx, gy) {
      if (gx < 0 || gy < 0 || gx >= this.cols || gy >= this.rows) return 1;
      return this.grid[gy][gx];
    }

    _circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
      const closestX = Math.max(rx, Math.min(cx, rx + rw));
      const closestY = Math.max(ry, Math.min(cy, ry + rh));
      const dx = cx - closestX;
      const dy = cy - closestY;
      return dx * dx + dy * dy < r * r;
    }

    _collidesWithSolid(cx, cy, r, includeSandbags) {
      const ts = this.tileSize;
      const minGx = Math.floor((cx - r) / ts);
      const maxGx = Math.floor((cx + r) / ts);
      const minGy = Math.floor((cy - r) / ts);
      const maxGy = Math.floor((cy + r) / ts);

      for (let gy = minGy; gy <= maxGy; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const tile = this.getTile(gx, gy);
          if (tile === 1 || (includeSandbags && tile === 2)) {
            if (this._circleIntersectsRect(cx, cy, r, gx * ts, gy * ts, ts, ts)) {
              return true;
            }
          }
        }
      }

      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        if (c.hp > 0 && this._circleIntersectsRect(cx, cy, r, c.x, c.y, c.w, c.h)) {
          return true;
        }
      }

      return false;
    }

    moveCircle(x, y, radius, dx, dy) {
      let nx = x + dx;
      if (this._collidesWithSolid(nx, y, radius, true)) {
        // Step back smoothly in small increments for clean wall hug
        const stepX = Math.sign(dx) * 0.5;
        let testX = x;
        const steps = Math.min(40, Math.ceil(Math.abs(dx) / 0.5));
        for (let i = 0; i < steps; i++) {
          if (this._collidesWithSolid(testX + stepX, y, radius, true)) break;
          testX += stepX;
        }
        nx = testX;
      }

      let ny = y + dy;
      if (this._collidesWithSolid(nx, ny, radius, true)) {
        const stepY = Math.sign(dy) * 0.5;
        let testY = y;
        const steps = Math.min(40, Math.ceil(Math.abs(dy) / 0.5));
        for (let i = 0; i < steps; i++) {
          if (this._collidesWithSolid(nx, testY + stepY, radius, true)) break;
          testY += stepY;
        }
        ny = testY;
      }

      return { x: nx, y: ny };
    }

    // Bullets pass over sandbags (tile === 2), collide with solid walls (tile === 1) and intact crates
    checkBulletHit(x, y) {
      const ts = this.tileSize;
      const gx = Math.floor(x / ts);
      const gy = Math.floor(y / ts);
      if (this.getTile(gx, gy) === 1) {
        return { hitWall: true, crate: null };
      }
      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        if (c.hp > 0 && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
          return { hitWall: false, crate: c };
        }
      }
      return null;
    }

    raycast(x, y, angle, maxDist) {
      const step = 8;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let d = 0; d <= maxDist; d += step) {
        const px = x + cos * d;
        const py = y + sin * d;
        if (this.checkBulletHit(px, py)) {
          return { x: px, y: py, dist: d, hit: true };
        }
      }
      return {
        x: x + cos * maxDist,
        y: y + sin * maxDist,
        dist: maxDist,
        hit: false,
      };
    }

    hasLineOfSight(x1, y1, x2, y2) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return true;
      const angle = Math.atan2(dy, dx);
      const hit = this.raycast(x1, y1, angle, dist);
      return !hit.hit;
    }
  }

  TacticalArena.ArenaMap = ArenaMap;
})(window);
