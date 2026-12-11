(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  class TacticalGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.renderer = new TacticalArena.SplitScreenRenderer(this.canvas);
      this.input = new TacticalArena.InputManager(this.canvas);
      this.sound = new TacticalArena.SoundEngine();

      // DOM elements
      this.topBar = document.getElementById('top-bar');
      this.p1ScoreBadge = document.getElementById('p1-score-badge');
      this.p2ScoreBadge = document.getElementById('p2-score-badge');
      this.modeLabel = document.getElementById('mode-label');
      this.matchStatusLabel = document.getElementById('match-status-label');
      this.bannerOverlay = document.getElementById('banner-overlay');
      this.bannerTitle = document.getElementById('banner-title');
      this.bannerSubtitle = document.getElementById('banner-subtitle');

      this.menuOverlay = document.getElementById('menu-overlay');
      this.pauseOverlay = document.getElementById('pause-overlay');
      this.gameoverOverlay = document.getElementById('gameover-overlay');
      this.gameoverTag = document.getElementById('gameover-tag');
      this.gameoverTitle = document.getElementById('gameover-title');
      this.gameoverStats = document.getElementById('gameover-stats');

      this.muteBtn = document.getElementById('mute-btn');
      this.menuMuteBtn = document.getElementById('menu-mute-btn');
      this.p1MouseToggle = document.getElementById('p1-mouse-toggle');
      this.p1AimHint = document.getElementById('p1-aim-hint');
      this.p1FireHint = document.getElementById('p1-fire-hint');

      // Config
      this.selectedMode = 'pvp';
      this.selectedMap = 'compound';
      this.p1MouseAim = false;

      // Runtime state
      this.phase = 'MENU'; // MENU | PLAYING | PAUSED | GAME_OVER
      this.time = 0;
      this.lastTimestamp = 0;

      this.map = new TacticalArena.ArenaMap(this.selectedMap);
      this.players = [
        new TacticalArena.Player(1, this.map.p1Spawn),
        new TacticalArena.Player(2, this.map.p2Spawn),
      ];
      this.enemies = [];
      this.bullets = [];
      this.pickups = [];
      this.particles = [];
      this.decals = [];
      this.floatingTexts = [];

      // Mode state
      this.round = 1;
      this.roundResetTimer = 0;
      this.wave = 1;
      this.coopScore = 0;
      this.waveSpawnQueue = [];
      this.waveSpawnTimer = 0;
      this.waveIntermissionTimer = 0;
      this.nextEnemyId = 1;
      this.bannerTimer = 0;
      this.emptyClickCooldown = { 1: 0, 2: 0 };

      this._bindUI();
      this._onResize();
      this.renderer.snapCameras(this.players, this.map);

      this.lastTimestamp = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _bindUI() {
      window.addEventListener('resize', () => this._onResize());

      // Mode selector
      const modeBtns = document.querySelectorAll('#mode-selector .select-btn');
      modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          modeBtns.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedMode = btn.dataset.mode;
        });
      });

      // Map selector
      const mapBtns = document.querySelectorAll('#map-selector .select-btn');
      mapBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          mapBtns.forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedMap = btn.dataset.map;
          this.map = new TacticalArena.ArenaMap(this.selectedMap);
        });
      });

      // Mouse aim toggle
      this.p1MouseToggle.addEventListener('change', () => {
        this.p1MouseAim = this.p1MouseToggle.checked;
        this.input.setP1MouseAim(this.p1MouseAim);
        this.p1AimHint.textContent = this.p1MouseAim ? 'MOUSE' : 'Q / E';
        this.p1FireHint.textContent = this.p1MouseAim ? 'L-CLICK' : 'SPACE';
      });

      // Mute toggles
      const handleMute = () => {
        const muted = this.sound.toggleMute();
        const label = muted ? 'SFX: OFF' : 'SFX: ON';
        this.muteBtn.textContent = label;
        this.menuMuteBtn.textContent = label;
        this.muteBtn.blur();
        this.menuMuteBtn.blur();
      };
      this.muteBtn.addEventListener('click', handleMute);
      this.menuMuteBtn.addEventListener('click', handleMute);

      // Menu / Modal buttons
      document.getElementById('start-btn').addEventListener('click', () => {
        this.sound.ensureContext();
        this.startMatch();
      });

      document.getElementById('pause-btn').addEventListener('click', () => {
        this.togglePause();
      });

      document.getElementById('resume-btn').addEventListener('click', () => {
        this.togglePause();
      });

      document.getElementById('restart-btn').addEventListener('click', () => {
        this.startMatch();
      });

      document.getElementById('pause-menu-btn').addEventListener('click', () => {
        this.returnToMenu();
      });

      document.getElementById('rematch-btn').addEventListener('click', () => {
        this.startMatch();
      });

      document.getElementById('gameover-menu-btn').addEventListener('click', () => {
        this.returnToMenu();
      });

      // Global shortcuts (Pause & Mute)
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
            e.preventDefault();
            this.togglePause();
          }
        } else if (e.code === 'KeyM') {
          handleMute();
        }
      });
    }

    _onResize() {
      this.renderer.resize();
    }

    _blurActive() {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    }

    showBanner(title, subtitle, duration) {
      this.bannerTitle.textContent = title;
      this.bannerSubtitle.textContent = subtitle;
      this.bannerOverlay.classList.remove('hidden');
      this.bannerTimer = duration || 2.0;
      this.sound.playBanner();
    }

    startMatch() {
      this._blurActive();
      this.map = new TacticalArena.ArenaMap(this.selectedMap);
      this.players = [
        new TacticalArena.Player(1, this.map.p1Spawn),
        new TacticalArena.Player(2, this.map.p2Spawn),
      ];
      this.enemies = [];
      this.bullets = [];
      this.particles = [];
      this.decals = [];
      this.floatingTexts = [];
      this._initPickups();

      this.round = 1;
      this.roundResetTimer = 0;
      this.wave = 1;
      this.coopScore = 0;
      this.waveSpawnQueue = [];
      this.waveSpawnTimer = 0;
      this.waveIntermissionTimer = 0;

      this.phase = 'PLAYING';
      this.menuOverlay.classList.add('hidden');
      this.pauseOverlay.classList.add('hidden');
      this.gameoverOverlay.classList.add('hidden');
      this.topBar.classList.remove('hidden');

      this.renderer.snapCameras(this.players, this.map);
      this._updateTopBar();

      if (this.selectedMode === 'pvp') {
        this.showBanner('ROUND 1', `FIRST TO ${TacticalArena.PVP_ROUNDS_TO_WIN} WINS`, 2.0);
      } else {
        this._beginWave(1);
      }
    }

    returnToMenu() {
      this._blurActive();
      this.phase = 'MENU';
      this.topBar.classList.add('hidden');
      this.pauseOverlay.classList.add('hidden');
      this.gameoverOverlay.classList.add('hidden');
      this.bannerOverlay.classList.add('hidden');
      this.menuOverlay.classList.remove('hidden');
    }

    togglePause() {
      this._blurActive();
      if (this.phase === 'PLAYING') {
        this.phase = 'PAUSED';
        this.pauseOverlay.classList.remove('hidden');
      } else if (this.phase === 'PAUSED') {
        this.phase = 'PLAYING';
        this.pauseOverlay.classList.add('hidden');
      }
    }

    _initPickups() {
      this.pickups = this.map.pickupSpawns.map((sp, idx) => ({
        id: idx + 1,
        type: sp.type,
        x: sp.x,
        y: sp.y,
        active: true,
        respawnTimer: 0,
        bobPhase: idx * 1.1,
      }));
    }

    _beginWave(waveNum) {
      this.wave = waveNum;
      this.waveSpawnQueue = [];
      const total = 5 + waveNum * 3;
      for (let i = 0; i < total; i++) {
        let type = 'grunt';
        const r = Math.random();
        if (waveNum >= 3 && r < 0.18) {
          type = 'heavy';
        } else if (waveNum >= 2 && r < 0.45) {
          type = 'rusher';
        }
        this.waveSpawnQueue.push(type);
      }
      this.waveSpawnTimer = 0.7;
      this.showBanner(`WAVE ${waveNum}`, `${total} HOSTILES INBOUND`, 2.2);
      this._updateTopBar();
    }

    _updateTopBar() {
      if (this.selectedMode === 'pvp') {
        this.modeLabel.textContent = `1v1 PVP // ${this.map.name}`;
        this.matchStatusLabel.textContent = `ROUND ${this.round}`;
        this.p1ScoreBadge.textContent = `P1: ${this.players[0].roundWins}`;
        this.p2ScoreBadge.textContent = `P2: ${this.players[1].roundWins}`;
      } else {
        this.modeLabel.textContent = `CO-OP // ${this.map.name}`;
        const remaining = this.enemies.length + this.waveSpawnQueue.length;
        this.matchStatusLabel.textContent = `WAVE ${this.wave} · HOSTILES: ${remaining}`;
        this.p1ScoreBadge.textContent = `P1 KILLS: ${this.players[0].kills}`;
        this.p2ScoreBadge.textContent = `P2 KILLS: ${this.players[1].kills}`;
      }
    }

    _loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (this.phase === 'PLAYING') {
        this.time += dt;
        this._update(dt);
      }

      this.renderer.render({
        phase: this.phase,
        mode: this.selectedMode,
        map: this.map,
        players: this.players,
        enemies: this.enemies,
        bullets: this.bullets,
        pickups: this.pickups,
        particles: this.particles,
        decals: this.decals,
        floatingTexts: this.floatingTexts,
        time: this.time,
        p1MouseAim: this.p1MouseAim,
        input: this.input,
      });

      this.input.endFrame();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _update(dt) {
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) {
          this.bannerOverlay.classList.add('hidden');
        }
      }

      // Players
      for (let i = 0; i < this.players.length; i++) {
        this._updatePlayer(this.players[i], dt);
      }

      // Enemies (Co-op)
      if (this.selectedMode === 'coop') {
        this._updateCoopWave(dt);
        for (let i = 0; i < this.enemies.length; i++) {
          this.enemies[i].updateAI(
            dt,
            this.players,
            this.map,
            (cfg) => this._spawnBullet(cfg),
            this.sound
          );
        }
      }

      // Bullets, Pickups, Particles, Texts
      this._updateBullets(dt);
      this._updatePickups(dt);
      this._updateParticles(dt);
      this._updateFloatingTexts(dt);

      // Cameras
      this.renderer.updateCameras(dt, this.players, this.map);

      // Round / Match End Checks
      if (this.selectedMode === 'pvp') {
        this._updatePvpState(dt);
      } else {
        this._checkCoopDefeat();
      }

      this._updateTopBar();
    }

    _updatePlayer(player, dt) {
      player.fireCooldown = Math.max(0, player.fireCooldown - dt);
      player.muzzleFlashTimer = Math.max(0, player.muzzleFlashTimer - dt);
      player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
      player.radarPingTimer = Math.max(0, player.radarPingTimer - dt);
      player.invulnTimer = Math.max(0, player.invulnTimer - dt);
      player.dashCooldown = Math.max(0, player.dashCooldown - dt);
      this.emptyClickCooldown[player.id] = Math.max(
        0,
        this.emptyClickCooldown[player.id] - dt
      );

      if (!player.alive) return;

      const wState = player.getCurrentWeaponState();
      const wDef = player.getCurrentWeaponDef();

      if (wState.reloading) {
        wState.reloadTimer -= dt;
        if (wState.reloadTimer <= 0) {
          const needed = wDef.magSize - wState.mag;
          const load = Math.min(needed, wState.reserve);
          wState.mag += load;
          wState.reserve -= load;
          wState.reloading = false;
          wState.reloadTimer = 0;
        }
      }

      const pScreen =
        player.id === 1 ? this.renderer.getExactPlayerScreenPos(player) : null;
      const inp = this.input.getPlayerInput(player.id, pScreen);

      // Weapon switching
      if (inp.weaponSlot !== null) {
        player.switchWeapon(inp.weaponSlot);
      } else if (inp.switchDelta !== 0) {
        player.switchWeapon(player.weaponIndex + inp.switchDelta);
      }

      // Reload
      if (inp.reload) {
        player.startReload(this.sound);
      }

      // Aim
      if (inp.aimAngleOverride !== null) {
        player.angle = inp.aimAngleOverride;
      } else if (inp.aimDelta !== 0) {
        player.angle = TacticalArena.normalizeAngle(
          player.angle + inp.aimDelta * player.turnSpeed * dt
        );
      }

      // Dash
      if (inp.dash && player.dashCooldown <= 0 && player.dashTimer <= 0) {
        let dx = inp.moveX;
        let dy = inp.moveY;
        if (dx === 0 && dy === 0) {
          dx = Math.cos(player.angle);
          dy = Math.sin(player.angle);
        } else {
          const len = Math.hypot(dx, dy);
          dx /= len;
          dy /= len;
        }
        player.dashDirX = dx;
        player.dashDirY = dy;
        player.dashTimer = player.dashDuration;
        player.dashCooldown = player.dashCooldownMax;
        player.invulnTimer = Math.max(player.invulnTimer, player.dashDuration);
        this.sound.playDash();
        this._spawnBurst(player.x, player.y, '#94a3b8', 7, 130, 0.25);
      }

      // Movement
      let vx = 0;
      let vy = 0;
      if (player.dashTimer > 0) {
        player.dashTimer -= dt;
        vx = player.dashDirX * player.dashSpeed;
        vy = player.dashDirY * player.dashSpeed;
      } else {
        const speed = player.baseSpeed * player.getCurrentWeaponDef().moveMult;
        vx = inp.moveX * speed;
        vy = inp.moveY * speed;
      }

      if (vx !== 0 || vy !== 0) {
        const next = this.map.moveCircle(
          player.x,
          player.y,
          player.radius,
          vx * dt,
          vy * dt
        );
        player.x = next.x;
        player.y = next.y;
      }

      // Firing
      const curState = player.getCurrentWeaponState();
      const curDef = player.getCurrentWeaponDef();
      if (inp.fire && player.fireCooldown <= 0 && !curState.reloading) {
        if (curState.mag <= 0) {
          if (curState.reserve > 0) {
            player.startReload(this.sound);
          } else if (this.emptyClickCooldown[player.id] <= 0) {
            this.sound.playEmpty();
            this.emptyClickCooldown[player.id] = 0.3;
            this._addFloatingText(player.x, player.y - 26, 'NO AMMO', '#ef4444');
          }
        } else {
          curState.mag -= 1;
          player.fireCooldown = curDef.fireRate;
          player.muzzleFlashTimer = 0.055;
          player.radarPingTimer = 1.25;

          const startX = player.x + Math.cos(player.angle) * 14;
          const startY = player.y + Math.sin(player.angle) * 14;
          for (let p = 0; p < curDef.pellets; p++) {
            const shotAngle =
              player.angle + (Math.random() - 0.5) * curDef.spread * 2;
            this._spawnBullet({
              x: startX,
              y: startY,
              angle: shotAngle,
              speed: curDef.bulletSpeed,
              damage: curDef.damage,
              ownerType: 'player',
              ownerId: player.id,
              color: curDef.color,
              tracerLen: curDef.tracerLen,
            });
          }

          // Spent brass shell casing
          this._addDecal({
            kind: 'casing',
            x: player.x + Math.cos(player.angle + 1.3) * 10,
            y: player.y + Math.sin(player.angle + 1.3) * 10,
            angle: Math.random() * Math.PI,
            alpha: 0.75,
            size: 3,
          });

          this.sound.playShot(curDef.id);
          this.renderer.addShake(player.id, curDef.screenShake);

          if (curState.mag === 0 && curState.reserve > 0) {
            player.startReload(this.sound);
          }
        }
      }
    }

    _spawnBullet(cfg) {
      this.bullets.push({
        x: cfg.x,
        y: cfg.y,
        vx: Math.cos(cfg.angle) * cfg.speed,
        vy: Math.sin(cfg.angle) * cfg.speed,
        damage: cfg.damage,
        ownerType: cfg.ownerType,
        ownerId: cfg.ownerId,
        color: cfg.color,
        tracerLen: cfg.tracerLen || 22,
        life: 1.8,
      });
    }

    _updateBullets(dt) {
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.bullets.splice(i, 1);
          continue;
        }

        const stepX = b.vx * dt;
        const stepY = b.vy * dt;
        const dist = Math.hypot(stepX, stepY);
        const subSteps = Math.max(1, Math.ceil(dist / 10));
        const dx = stepX / subSteps;
        const dy = stepY / subSteps;

        let destroyed = false;

        for (let s = 0; s < subSteps; s++) {
          b.x += dx;
          b.y += dy;

          // Wall / Crate check
          const hitGeo = this.map.checkBulletHit(b.x, b.y);
          if (hitGeo) {
            if (hitGeo.crate) {
              hitGeo.crate.hp -= b.damage;
              this._spawnBurst(b.x, b.y, '#c28b4e', 5, 140, 0.28);
              if (hitGeo.crate.hp <= 0) {
                const cx = hitGeo.crate.x + hitGeo.crate.w / 2;
                const cy = hitGeo.crate.y + hitGeo.crate.h / 2;
                this.sound.playCrateBreak();
                this._spawnBurst(cx, cy, '#9a6536', 14, 210, 0.45);
                this._addDecal({
                  kind: 'scorch',
                  x: cx,
                  y: cy,
                  angle: 0,
                  alpha: 0.35,
                  size: 20,
                });
                if (this.selectedMode === 'coop' && Math.random() < 0.35) {
                  this._spawnBonusPickup(cx, cy);
                }
              } else {
                this.sound.playWallHit();
              }
            } else {
              this._spawnBurst(b.x, b.y, '#cbd5e1', 4, 120, 0.2);
              this.sound.playWallHit();
            }
            destroyed = true;
            break;
          }

          // Check Players
          for (let pIdx = 0; pIdx < this.players.length; pIdx++) {
            const p = this.players[pIdx];
            if (!p.alive) continue;
            if (b.ownerType === 'player') {
              if (this.selectedMode === 'coop' || b.ownerId === p.id) continue;
            }
            const pdx = b.x - p.x;
            const pdy = b.y - p.y;
            if (pdx * pdx + pdy * pdy <= (p.radius + 3) * (p.radius + 3)) {
              const res = p.takeDamage(b.damage);
              if (res.hit) {
                this._spawnBurst(b.x, b.y, '#ef4444', 7, 170, 0.3);
                this.renderer.addShake(p.id, 4);
                this.sound.playHurt();

                if (b.ownerType === 'player') {
                  const attacker = this.players[b.ownerId - 1];
                  if (attacker) {
                    attacker.damageDealt += b.damage;
                    if (res.killed) attacker.kills += 1;
                  }
                  this.sound.playHit(res.killed);
                }

                if (res.killed) {
                  this._spawnBurst(p.x, p.y, '#ef4444', 18, 240, 0.55);
                  this._addDecal({
                    kind: 'scorch',
                    x: p.x,
                    y: p.y,
                    angle: 0,
                    alpha: 0.45,
                    size: 18,
                  });
                }
              }
              destroyed = true;
              break;
            }
          }
          if (destroyed) break;

          // Check Enemies
          if (b.ownerType === 'player') {
            for (let eIdx = this.enemies.length - 1; eIdx >= 0; eIdx--) {
              const e = this.enemies[eIdx];
              const edx = b.x - e.x;
              const edy = b.y - e.y;
              if (edx * edx + edy * edy <= (e.radius + 3) * (e.radius + 3)) {
                e.hp -= b.damage;
                e.hitFlashTimer = 0.08;
                this._spawnBurst(b.x, b.y, '#f87171', 6, 160, 0.25);

                const attacker = this.players[b.ownerId - 1];
                if (attacker) attacker.damageDealt += b.damage;

                const killed = e.hp <= 0;
                this.sound.playHit(killed);

                if (killed) {
                  if (attacker) attacker.kills += 1;
                  this.coopScore += e.score;
                  this._spawnBurst(e.x, e.y, e.accent, 15, 220, 0.45);
                  this._addFloatingText(e.x, e.y - 14, `+${e.score}`, '#fbbf24');
                  this.enemies.splice(eIdx, 1);
                }
                destroyed = true;
                break;
              }
            }
            if (destroyed) break;
          }
        }

        if (destroyed) {
          this.bullets.splice(i, 1);
        }
      }
    }

    _spawnBonusPickup(x, y) {
      const types = ['health', 'armor', 'ammo'];
      const type = types[Math.floor(Math.random() * types.length)];
      this.pickups.push({
        id: Date.now() + Math.random(),
        type,
        x,
        y,
        active: true,
        respawnTimer: 0,
        bobPhase: Math.random() * 6,
        oneShot: true,
      });
    }

    _updatePickups(dt) {
      for (let i = this.pickups.length - 1; i >= 0; i--) {
        const pk = this.pickups[i];
        if (!pk.active) {
          if (pk.oneShot) {
            this.pickups.splice(i, 1);
            continue;
          }
          pk.respawnTimer -= dt;
          if (pk.respawnTimer <= 0) {
            pk.active = true;
          }
          continue;
        }

        for (let pIdx = 0; pIdx < this.players.length; pIdx++) {
          const p = this.players[pIdx];
          if (!p.alive) continue;
          const dist = Math.hypot(p.x - pk.x, p.y - pk.y);
          if (dist < p.radius + 16) {
            if (this._applyPickup(p, pk.type)) {
              this.sound.playPickup();
              pk.active = false;
              pk.respawnTimer = TacticalArena.PICKUP_TYPES[pk.type].respawnTime;
              break;
            }
          }
        }
      }
    }

    _applyPickup(player, type) {
      if (type === 'health') {
        if (player.hp >= player.maxHp) return false;
        player.hp = Math.min(player.maxHp, player.hp + 40);
        this._addFloatingText(player.x, player.y - 24, '+40 HP', '#4ade80');
        return true;
      }
      if (type === 'armor') {
        if (player.armor >= player.maxArmor) return false;
        player.armor = Math.min(player.maxArmor, player.armor + 50);
        this._addFloatingText(player.x, player.y - 24, '+50 ARMOR', '#38bdf8');
        return true;
      }
      if (type === 'ammo') {
        for (let i = 0; i < player.weapons.length; i++) {
          const w = player.weapons[i];
          const def = TacticalArena.WEAPONS[w.id];
          w.reserve = Math.min(def.reserveMax, w.reserve + def.magSize * 2);
        }
        this._addFloatingText(player.x, player.y - 24, '+AMMO', '#fbbf24');
        return true;
      }
      if (type === 'weapon') {
        for (let i = 0; i < player.weapons.length; i++) {
          const w = player.weapons[i];
          const def = TacticalArena.WEAPONS[w.id];
          w.mag = def.magSize;
          w.reserve = def.reserveMax;
        }
        player.armor = Math.min(player.maxArmor, player.armor + 25);
        this._addFloatingText(player.x, player.y - 24, 'FULL RESUPPLY', '#f97316');
        return true;
      }
      return false;
    }

    _updateCoopWave(dt) {
      if (this.waveIntermissionTimer > 0) {
        this.waveIntermissionTimer -= dt;
        if (this.waveIntermissionTimer <= 0) {
          this._beginWave(this.wave + 1);
        }
        return;
      }

      const maxActive = 8 + Math.min(8, this.wave);
      if (this.waveSpawnQueue.length > 0 && this.enemies.length < maxActive) {
        this.waveSpawnTimer -= dt;
        if (this.waveSpawnTimer <= 0) {
          const type = this.waveSpawnQueue.shift();
          const spawns = this.map.enemySpawns.length
            ? this.map.enemySpawns
            : [{ x: this.map.width / 2, y: 120 }];
          // Pick spawn farthest from players if possible
          const sp = spawns[Math.floor(Math.random() * spawns.length)];
          this.enemies.push(
            new TacticalArena.Enemy(this.nextEnemyId++, type, sp.x, sp.y, this.wave)
          );
          this.waveSpawnTimer = Math.max(0.45, 1.0 - this.wave * 0.05);
        }
      }

      if (this.waveSpawnQueue.length === 0 && this.enemies.length === 0) {
        // Wave cleared! Revive downed players and heal squad
        this.waveIntermissionTimer = 2.6;
        this.showBanner(`WAVE ${this.wave} CLEARED`, 'RESUPPLY & PREPARE', 2.2);
        for (let i = 0; i < this.players.length; i++) {
          const p = this.players[i];
          if (!p.alive) {
            const sp = p.id === 1 ? this.map.p1Spawn : this.map.p2Spawn;
            p.resetForRound(sp);
          } else {
            p.hp = Math.min(p.maxHp, p.hp + 35);
            p.armor = Math.min(p.maxArmor, p.armor + 25);
            for (let w = 0; w < p.weapons.length; w++) {
              const ws = p.weapons[w];
              const def = TacticalArena.WEAPONS[ws.id];
              ws.reserve = Math.min(def.reserveMax, ws.reserve + def.magSize);
            }
          }
        }
        for (let k = 0; k < this.pickups.length; k++) {
          this.pickups[k].active = true;
          this.pickups[k].respawnTimer = 0;
        }
      }
    }

    _checkCoopDefeat() {
      if (!this.players[0].alive && !this.players[1].alive) {
        this._endMatch('SQUAD ELIMINATED', `SURVIVED TO WAVE ${this.wave}`);
      }
    }

    _updatePvpState(dt) {
      const p1Alive = this.players[0].alive;
      const p2Alive = this.players[1].alive;

      if (p1Alive && p2Alive) return;

      if (this.roundResetTimer <= 0) {
        this.roundResetTimer = 2.3;
        if (p1Alive && !p2Alive) {
          this.players[0].roundWins += 1;
          this.showBanner('PLAYER 1 WINS ROUND', 'ALPHA TAKES THE POINT', 2.1);
        } else if (p2Alive && !p1Alive) {
          this.players[1].roundWins += 1;
          this.showBanner('PLAYER 2 WINS ROUND', 'BRAVO TAKES THE POINT', 2.1);
        } else {
          this.showBanner('ROUND DRAW', 'MUTUAL ELIMINATION', 2.1);
        }
      } else {
        this.roundResetTimer -= dt;
        if (this.roundResetTimer <= 0) {
          const p1Wins = this.players[0].roundWins;
          const p2Wins = this.players[1].roundWins;
          if (p1Wins >= TacticalArena.PVP_ROUNDS_TO_WIN) {
            this._endMatch('PLAYER 1 VICTORY', `FINAL SCORE ${p1Wins} - ${p2Wins}`);
          } else if (p2Wins >= TacticalArena.PVP_ROUNDS_TO_WIN) {
            this._endMatch('PLAYER 2 VICTORY', `FINAL SCORE ${p1Wins} - ${p2Wins}`);
          } else {
            this.round += 1;
            this.map = new TacticalArena.ArenaMap(this.selectedMap);
            this.bullets = [];
            this.particles = [];
            this.decals = [];
            this._initPickups();
            this.players[0].resetForRound(this.map.p1Spawn);
            this.players[1].resetForRound(this.map.p2Spawn);
            this.renderer.snapCameras(this.players, this.map);
            this.showBanner(`ROUND ${this.round}`, 'ENGAGE', 1.8);
          }
        }
      }
    }

    _endMatch(title, tag) {
      this.phase = 'GAME_OVER';
      this.bannerOverlay.classList.add('hidden');
      this.gameoverTag.textContent = tag;
      this.gameoverTitle.textContent = title;

      const p1 = this.players[0];
      const p2 = this.players[1];
      this.gameoverStats.innerHTML = `
        <div class="stat-box" style="border-top: 2px solid #4ade80">
          <strong style="color:#4ade80">PLAYER 1 (ALPHA)</strong>
          <div>${this.selectedMode === 'pvp' ? `Rounds Won: ${p1.roundWins}` : `Kills: ${p1.kills}`}</div>
          <div>Damage Dealt: ${Math.round(p1.damageDealt)}</div>
          <div>Downs: ${p1.deaths}</div>
        </div>
        <div class="stat-box" style="border-top: 2px solid #38bdf8">
          <strong style="color:#38bdf8">PLAYER 2 (BRAVO)</strong>
          <div>${this.selectedMode === 'pvp' ? `Rounds Won: ${p2.roundWins}` : `Kills: ${p2.kills}`}</div>
          <div>Damage Dealt: ${Math.round(p2.damageDealt)}</div>
          <div>Downs: ${p2.deaths}</div>
        </div>
      `;
      this.gameoverOverlay.classList.remove('hidden');
    }

    _spawnBurst(x, y, color, count, maxSpeed, maxLife) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 25 + Math.random() * maxSpeed;
        const life = maxLife * (0.5 + Math.random() * 0.5);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          color,
          size: 1.8 + Math.random() * 2.8,
          life,
          maxLife: life,
        });
      }
    }

    _addDecal(decal) {
      this.decals.push(decal);
      if (this.decals.length > 140) {
        this.decals.shift();
      }
    }

    _addFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 0.95,
      });
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    _updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y -= 28 * dt;
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new TacticalGame();
  });
})(window);
