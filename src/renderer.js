(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  class SplitScreenRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;

      this.cameras = {
        1: { x: 0, y: 0, shake: 0 },
        2: { x: 0, y: 0, shake: 0 },
      };

      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(320, Math.floor(rect.width || window.innerWidth));
      this.height = Math.max(240, Math.floor(rect.height || window.innerHeight));
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
    }

    snapCameras(players, map) {
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const cam = this.cameras[p.id];
        cam.x = p.x;
        cam.y = p.y;
        cam.shake = 0;
      }
    }

    addShake(playerId, amount) {
      const cam = this.cameras[playerId];
      if (cam) {
        cam.shake = Math.min(14, cam.shake + amount);
      }
    }

    updateCameras(dt, players, map) {
      const halfW = this.width / 2;
      const viewH = this.height;

      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        const cam = this.cameras[p.id];
        const lookAhead = p.alive ? 55 : 0;
        const targetX = p.x + Math.cos(p.angle) * lookAhead;
        const targetY = p.y + Math.sin(p.angle) * lookAhead;

        const smooth = 1 - Math.exp(-9 * dt);
        cam.x += (targetX - cam.x) * smooth;
        cam.y += (targetY - cam.y) * smooth;

        // Soft clamp so arena remains well framed
        const minX = Math.min(map.width / 2, halfW * 0.35);
        const maxX = Math.max(map.width / 2, map.width - halfW * 0.35);
        const minY = Math.min(map.height / 2, viewH * 0.35);
        const maxY = Math.max(map.height / 2, map.height - viewH * 0.35);
        cam.x = Math.max(minX, Math.min(maxX, cam.x));
        cam.y = Math.max(minY, Math.min(maxY, cam.y));

        cam.shake = Math.max(0, cam.shake - 28 * dt);
      }
    }

    getPlayerScreenPos(playerId) {
      const halfW = this.width / 2;
      const vx = playerId === 1 ? 0 : halfW;
      return {
        x: vx + halfW / 2,
        y: this.height / 2,
      };
    }

    getExactPlayerScreenPos(player) {
      const halfW = this.width / 2;
      const vx = player.id === 1 ? 0 : halfW;
      const cam = this.cameras[player.id];
      return {
        x: vx + halfW / 2 + (player.x - cam.x),
        y: this.height / 2 + (player.y - cam.y),
      };
    }

    render(state) {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      ctx.fillStyle = '#0c1014';
      ctx.fillRect(0, 0, this.width, this.height);

      const halfW = Math.floor(this.width / 2);
      const viewports = [
        { player: state.players[0], x: 0, y: 0, w: halfW, h: this.height },
        { player: state.players[1], x: halfW, y: 0, w: this.width - halfW, h: this.height },
      ];

      for (let i = 0; i < viewports.length; i++) {
        const vp = viewports[i];
        this._renderViewport(ctx, vp, state);
      }

      // Split-screen tactical center divider
      ctx.fillStyle = '#0b0f12';
      ctx.fillRect(halfW - 3, 0, 6, this.height);
      ctx.fillStyle = '#33414d';
      ctx.fillRect(halfW - 1, 0, 2, this.height);

      // P1 Mouse Aim Reticle (only inside P1 left viewport)
      if (state.p1MouseAim && state.phase === 'PLAYING' && state.input) {
        const mx = state.input.mouseX;
        const my = state.input.mouseY;
        if (mx >= 0 && mx <= halfW && my >= 0 && my <= this.height) {
          this._drawCrosshair(ctx, mx, my, '#4ade80');
        }
      }

      ctx.restore();
    }

    _drawCrosshair(ctx, x, y, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.moveTo(x - 13, y);
      ctx.lineTo(x - 4, y);
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + 13, y);
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x, y - 4);
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x, y + 13);
      ctx.stroke();
      ctx.restore();
    }

    _renderViewport(ctx, vp, state) {
      const player = vp.player;
      const cam = this.cameras[player.id];
      const shakeX = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
      const shakeY = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 2 : 0;

      ctx.save();
      ctx.beginPath();
      ctx.rect(vp.x, vp.y, vp.w, vp.h);
      ctx.clip();

      // World transform
      const offsetX = vp.x + vp.w / 2 - cam.x + shakeX;
      const offsetY = vp.y + vp.h / 2 - cam.y + shakeY;
      ctx.save();
      ctx.translate(offsetX, offsetY);

      this._drawFloor(ctx, state.map, cam, vp);
      this._drawDecals(ctx, state.decals);
      this._drawPickups(ctx, state.pickups, state.time);
      this._drawMapGeometry(ctx, state.map);
      this._drawEnemies(ctx, state.enemies);
      this._drawPlayers(ctx, state.players, state.map);
      this._drawBullets(ctx, state.bullets);
      this._drawParticles(ctx, state.particles);
      this._drawFloatingTexts(ctx, state.floatingTexts);

      ctx.restore();

      // Low HP tactical vignette
      if (player.alive && player.hp < 35) {
        const alpha = (1 - player.hp / 35) * 0.28;
        ctx.fillStyle = `rgba(220, 38, 38, ${alpha.toFixed(3)})`;
        ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
      }

      // Viewport Military HUD
      this._drawViewportHUD(ctx, vp, player, state);
      this._drawMinimap(ctx, vp, player, state);

      ctx.restore();
    }

    _drawFloor(ctx, map, cam, vp) {
      const ts = map.tileSize;
      ctx.fillStyle = '#1b2228';
      ctx.fillRect(0, 0, map.width, map.height);

      // Grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx <= map.cols; gx++) {
        const x = gx * ts;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, map.height);
      }
      for (let gy = 0; gy <= map.rows; gy++) {
        const y = gy * ts;
        ctx.moveTo(0, y);
        ctx.lineTo(map.width, y);
      }
      ctx.stroke();

      // Subtle tactical center ring
      ctx.strokeStyle = 'rgba(226, 168, 59, 0.09)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(map.width / 2, map.height / 2, ts * 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    _drawDecals(ctx, decals) {
      for (let i = 0; i < decals.length; i++) {
        const d = decals[i];
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.globalAlpha = d.alpha;
        if (d.kind === 'casing') {
          ctx.fillStyle = '#d97706';
          ctx.fillRect(-3, -1.2, 6, 2.4);
        } else if (d.kind === 'scorch') {
          ctx.fillStyle = '#0f1417';
          ctx.beginPath();
          ctx.arc(0, 0, d.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawMapGeometry(ctx, map) {
      const ts = map.tileSize;

      // Sandbags (tile === 2)
      for (let gy = 0; gy < map.rows; gy++) {
        for (let gx = 0; gx < map.cols; gx++) {
          if (map.grid[gy][gx] === 2) {
            const x = gx * ts;
            const y = gy * ts;
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(x + 8, y + 10, ts - 12, ts - 12);

            ctx.fillStyle = '#78684e';
            ctx.strokeStyle = '#4a3f2d';
            ctx.lineWidth = 2;
            ctx.fillRect(x + 6, y + 6, ts - 12, ts - 12);
            ctx.strokeRect(x + 6, y + 6, ts - 12, ts - 12);

            // Sandbag segments
            ctx.strokeStyle = '#5c4f3b';
            ctx.beginPath();
            ctx.moveTo(x + 6, y + ts / 2);
            ctx.lineTo(x + ts - 6, y + ts / 2);
            ctx.moveTo(x + ts / 2, y + 6);
            ctx.lineTo(x + ts / 2, y + ts - 6);
            ctx.stroke();
          }
        }
      }

      // Destructible Crates
      for (let i = 0; i < map.crates.length; i++) {
        const c = map.crates[i];
        if (c.hp <= 0) continue;

        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(c.x + 4, c.y + 5, c.w, c.h);

        ctx.fillStyle = '#855832';
        ctx.strokeStyle = '#3f2814';
        ctx.lineWidth = 2;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        ctx.strokeRect(c.x, c.y, c.w, c.h);

        // Inner wood cross brace
        ctx.strokeStyle = '#5e3c1f';
        ctx.lineWidth = 2;
        ctx.strokeRect(c.x + 6, c.y + 6, c.w - 12, c.h - 12);
        ctx.beginPath();
        ctx.moveTo(c.x + 6, c.y + 6);
        ctx.lineTo(c.x + c.w - 6, c.y + c.h - 6);
        ctx.moveTo(c.x + c.w - 6, c.y + 6);
        ctx.lineTo(c.x + 6, c.y + c.h - 6);
        ctx.stroke();

        // Damage cracks
        if (c.hp < c.maxHp * 0.65) {
          ctx.strokeStyle = '#1f1308';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(c.x + 10, c.y + c.h * 0.3);
          ctx.lineTo(c.x + c.w * 0.5, c.y + c.h * 0.55);
          ctx.lineTo(c.x + c.w - 12, c.y + c.h * 0.42);
          ctx.stroke();
        }
      }

      // Solid Concrete Walls (tile === 1)
      for (let gy = 0; gy < map.rows; gy++) {
        for (let gx = 0; gx < map.cols; gx++) {
          if (map.grid[gy][gx] === 1) {
            const x = gx * ts;
            const y = gy * ts;

            // Drop shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fillRect(x + 5, y + 6, ts, ts);

            // Wall body
            ctx.fillStyle = '#2d3741';
            ctx.fillRect(x, y, ts, ts);

            // Top bevel highlight
            ctx.fillStyle = '#3b4754';
            ctx.fillRect(x + 3, y + 3, ts - 6, ts - 6);

            ctx.strokeStyle = '#171d23';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);
          }
        }
      }
    }

    _drawPickups(ctx, pickups, time) {
      for (let i = 0; i < pickups.length; i++) {
        const pk = pickups[i];
        const def = TacticalArena.PICKUP_TYPES[pk.type];
        if (!pk.active) {
          // Inactive pad
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pk.x, pk.y, 14, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }

        const bob = Math.sin(time * 4 + pk.bobPhase) * 3;
        ctx.save();
        ctx.translate(pk.x, pk.y + bob);

        // Tactical glow pad
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.arc(0, 4 - bob, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#182129';
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        ctx.fillRect(-13, -13, 26, 26);
        ctx.strokeRect(-13, -13, 26, 26);

        ctx.fillStyle = def.color;
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const icon =
          pk.type === 'health'
            ? '+'
            : pk.type === 'armor'
            ? 'A'
            : pk.type === 'ammo'
            ? '≡'
            : 'W';
        ctx.fillText(icon, 0, 1);

        ctx.restore();
      }
    }

    _drawPlayers(ctx, players, map) {
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p.alive) {
          // Draw downed marker
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.strokeStyle = p.id === 1 ? '#4ade80' : '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, -10);
          ctx.lineTo(10, 10);
          ctx.moveTo(10, -10);
          ctx.lineTo(-10, 10);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const wDef = p.getCurrentWeaponDef();
        const wState = p.getCurrentWeaponState();
        const primary = p.id === 1 ? '#22c55e' : '#0ea5e9';
        const dark = p.id === 1 ? '#14532d' : '#0c4a6e';

        // Laser sight (MK14 or subtle aim guide)
        const maxLaser = wDef.laserSight ? 520 : 125;
        const ray = map.raycast(p.x, p.y, p.angle, maxLaser);
        ctx.save();
        ctx.strokeStyle = wDef.laserSight
          ? 'rgba(248, 113, 113, 0.55)'
          : p.id === 1
          ? 'rgba(74, 222, 128, 0.22)'
          : 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = wDef.laserSight ? 1.5 : 1;
        ctx.setLineDash(wDef.laserSight ? [] : [5, 5]);
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(p.angle) * 20, p.y + Math.sin(p.angle) * 20);
        ctx.lineTo(ray.x, ray.y);
        ctx.stroke();
        ctx.restore();

        // Dash halo
        if (p.dashTimer > 0) {
          ctx.strokeStyle = primary;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + 7, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.arc(2, 3, p.radius, 0, Math.PI * 2);
        ctx.fill();

        // Tactical shoulders / vest
        ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : dark;
        ctx.strokeStyle = '#0a0e12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-12, -15, 22, 30, 6);
        ctx.fill();
        ctx.stroke();

        // Gun barrel
        const barrelLen = wDef.id === 'dmr' ? 28 : wDef.id === 'shotgun' ? 24 : 21;
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(4, -3, barrelLen, 6);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(barrelLen - 4, -2, 6, 4);

        // Muzzle flash
        if (p.muzzleFlashTimer > 0) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(barrelLen + 3, -5);
          ctx.lineTo(barrelLen + 19, 0);
          ctx.lineTo(barrelLen + 3, 5);
          ctx.closePath();
          ctx.fill();
        }

        // Helmet
        ctx.fillStyle = p.hitFlashTimer > 0 ? '#fecaca' : primary;
        ctx.strokeStyle = '#0a0e12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Visor slit
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4, -6, 5, 12);

        ctx.restore();

        // Reload progress arc around player
        if (wState.reloading) {
          const progress = 1 - wState.reloadTimer / wDef.reloadTime;
          ctx.strokeStyle = '#e2a83b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(
            p.x,
            p.y,
            p.radius + 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * progress
          );
          ctx.stroke();
        }
      }
    }

    _drawEnemies(ctx, enemies) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];

        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(e.angle);

        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.arc(2, 3, e.radius, 0, Math.PI * 2);
        ctx.fill();

        // Body
        ctx.fillStyle = e.hitFlashTimer > 0 ? '#ffffff' : e.color;
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Weapon barrel
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(4, -3, e.radius + 8, 6);

        if (e.muzzleFlashTimer > 0) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(e.radius + 12, -4);
          ctx.lineTo(e.radius + 24, 0);
          ctx.lineTo(e.radius + 12, 4);
          ctx.closePath();
          ctx.fill();
        }

        // Accent helmet stripe
        ctx.fillStyle = e.accent;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // HP bar if damaged
        if (e.hp < e.maxHp) {
          const bw = e.radius * 2.2;
          const bx = e.x - bw / 2;
          const by = e.y - e.radius - 11;
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillRect(bx, by, bw, 4);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), 4);
        }
      }
    }

    _drawBullets(ctx, bullets) {
      for (let i = 0; i < bullets.length; i++) {
        const b = bullets[i];
        const angle = Math.atan2(b.vy, b.vx);
        const tailX = b.x - Math.cos(angle) * b.tracerLen;
        const tailY = b.y - Math.sin(angle) * b.tracerLen;

        ctx.strokeStyle = b.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, texts) {
      ctx.save();
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < texts.length; i++) {
        const ft = texts[i];
        ctx.globalAlpha = Math.min(1, ft.life / 0.4);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    _drawViewportHUD(ctx, vp, player, state) {
      const pColor = player.id === 1 ? '#4ade80' : '#38bdf8';
      const wDef = player.getCurrentWeaponDef();
      const wState = player.getCurrentWeaponState();

      // Player Tag
      const tagX = vp.x + 14;
      const tagY = vp.y + 14;
      ctx.fillStyle = 'rgba(11, 15, 19, 0.8)';
      ctx.fillRect(tagX, tagY, 138, 26);
      ctx.strokeStyle = pColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tagX, tagY, 138, 26);

      ctx.fillStyle = pColor;
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `P${player.id} // ${player.id === 1 ? 'ALPHA' : 'BRAVO'}`,
        tagX + 10,
        tagY + 13
      );

      // Downed indicator (Co-op)
      if (!player.alive) {
        ctx.fillStyle = 'rgba(15, 20, 25, 0.86)';
        ctx.fillRect(vp.x + vp.w / 2 - 125, vp.y + vp.h / 2 - 32, 250, 64);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(vp.x + vp.w / 2 - 125, vp.y + vp.h / 2 - 32, 250, 64);
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 16px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('OPERATOR DOWN', vp.x + vp.w / 2, vp.y + vp.h / 2 - 8);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '12px Consolas, monospace';
        ctx.fillText(
          state.mode === 'coop' ? 'RESPAWNS NEXT WAVE' : 'ROUND LOST',
          vp.x + vp.w / 2,
          vp.y + vp.h / 2 + 14
        );
      }

      // Bottom Status Card
      const cardW = Math.min(320, vp.w - 28);
      const cardH = 82;
      const cardX = vp.x + 14;
      const cardY = vp.y + vp.h - cardH - 14;

      ctx.fillStyle = 'rgba(11, 15, 19, 0.86)';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.strokeStyle = '#303d47';
      ctx.lineWidth = 1;
      ctx.strokeRect(cardX, cardY, cardW, cardH);

      // HP Bar
      const barW = cardW * 0.52;
      ctx.fillStyle = '#1f2933';
      ctx.fillRect(cardX + 10, cardY + 12, barW, 13);
      ctx.fillStyle = player.hp > 35 ? '#4ade80' : '#ef4444';
      ctx.fillRect(cardX + 10, cardY + 12, barW * (player.hp / player.maxHp), 13);
      ctx.fillStyle = '#e6edf3';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`HP ${Math.ceil(player.hp)}`, cardX + 14, cardY + 19);

      // Armor Bar
      ctx.fillStyle = '#1f2933';
      ctx.fillRect(cardX + 10, cardY + 30, barW, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cardX + 10, cardY + 30, barW * (player.armor / player.maxArmor), 10);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText(`ARM ${Math.ceil(player.armor)}`, cardX + 14, cardY + 35);

      // Dash Bar
      const dashReady = player.dashCooldown <= 0;
      const dashPct = dashReady ? 1 : 1 - player.dashCooldown / player.dashCooldownMax;
      ctx.fillStyle = '#1f2933';
      ctx.fillRect(cardX + 10, cardY + 46, barW, 7);
      ctx.fillStyle = dashReady ? '#e2a83b' : '#64748b';
      ctx.fillRect(cardX + 10, cardY + 46, barW * dashPct, 7);
      ctx.fillStyle = dashReady ? '#e2a83b' : '#8b9aa6';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText(dashReady ? 'DASH READY' : 'DASH CHARGING', cardX + 10, cardY + 66);

      // Weapon & Ammo readout (right side of card)
      const rightX = cardX + cardW - 10;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e2a83b';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(wDef.name, rightX, cardY + 18);

      ctx.fillStyle = wState.reloading ? '#fbbf24' : '#ffffff';
      ctx.font = 'bold 19px Consolas, monospace';
      ctx.fillText(
        wState.reloading ? 'RELOAD' : `${wState.mag} / ${wState.reserve}`,
        rightX,
        cardY + 43
      );

      // Weapon slot pips
      ctx.font = '10px Consolas, monospace';
      let pipX = rightX;
      for (let i = TacticalArena.WEAPON_ORDER.length - 1; i >= 0; i--) {
        const active = i === player.weaponIndex;
        ctx.fillStyle = active ? '#e2a83b' : '#475569';
        ctx.fillText(`[${i + 1}]`, pipX, cardY + 66);
        pipX -= 22;
      }
    }

    _drawMinimap(ctx, vp, player, state) {
      const map = state.map;
      const scale = 3.2;
      const mw = map.cols * scale;
      const mh = map.rows * scale;
      const mx = vp.x + vp.w - mw - 12;
      const my = vp.y + 12;

      ctx.save();
      ctx.fillStyle = 'rgba(11, 15, 19, 0.82)';
      ctx.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
      ctx.strokeStyle = '#303d47';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - 2, my - 2, mw + 4, mh + 4);

      // Walls
      ctx.fillStyle = '#475569';
      for (let gy = 0; gy < map.rows; gy++) {
        for (let gx = 0; gx < map.cols; gx++) {
          if (map.grid[gy][gx] === 1) {
            ctx.fillRect(mx + gx * scale, my + gy * scale, scale, scale);
          }
        }
      }

      // Active pickups
      for (let i = 0; i < state.pickups.length; i++) {
        const pk = state.pickups[i];
        if (!pk.active) continue;
        ctx.fillStyle = TacticalArena.PICKUP_TYPES[pk.type].color;
        ctx.fillRect(
          mx + (pk.x / map.tileSize) * scale - 1,
          my + (pk.y / map.tileSize) * scale - 1,
          2.2,
          2.2
        );
      }

      // Enemies (Co-op)
      ctx.fillStyle = '#ef4444';
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        ctx.fillRect(
          mx + (e.x / map.tileSize) * scale - 1.5,
          my + (e.y / map.tileSize) * scale - 1.5,
          3,
          3
        );
      }

      // Players (In PvP, opponent appears only when firing/pinged; in Co-op, both always visible)
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        if (!p.alive) continue;
        const visible =
          p.id === player.id || state.mode === 'coop' || p.radarPingTimer > 0;
        if (!visible) continue;
        ctx.fillStyle = p.id === 1 ? '#4ade80' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(
          mx + (p.x / map.tileSize) * scale,
          my + (p.y / map.tileSize) * scale,
          2.8,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      ctx.restore();
    }
  }

  TacticalArena.SplitScreenRenderer = SplitScreenRenderer;
})(window);
