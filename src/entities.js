(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  class Player {
    constructor(id, spawn) {
      this.id = id;
      this.x = spawn.x;
      this.y = spawn.y;
      this.radius = TacticalArena.PLAYER_RADIUS;
      this.angle = id === 1 ? 0 : Math.PI;
      this.baseSpeed = 245;
      this.turnSpeed = 4.2;

      this.maxHp = 100;
      this.hp = 100;
      this.maxArmor = 100;
      this.armor = 50;
      this.alive = true;

      this.roundWins = 0;
      this.kills = 0;
      this.deaths = 0;
      this.damageDealt = 0;

      // Dash
      this.dashDuration = 0.15;
      this.dashSpeed = 690;
      this.dashCooldownMax = 2.0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDirX = 0;
      this.dashDirY = 0;

      // Combat timers
      this.fireCooldown = 0;
      this.muzzleFlashTimer = 0;
      this.hitFlashTimer = 0;
      this.radarPingTimer = 0;
      this.invulnTimer = 0;

      // Weapons inventory
      this.weaponIndex = 0;
      this.weapons = TacticalArena.WEAPON_ORDER.map((wId) => {
        const def = TacticalArena.WEAPONS[wId];
        const startReserve =
          wId === 'rifle' ? 90 : wId === 'smg' ? 105 : wId === 'shotgun' ? 18 : 16;
        return {
          id: wId,
          mag: def.magSize,
          reserve: startReserve,
          reloading: false,
          reloadTimer: 0,
        };
      });
    }

    resetForRound(spawn) {
      this.x = spawn.x;
      this.y = spawn.y;
      this.angle = this.id === 1 ? 0 : Math.PI;
      this.hp = this.maxHp;
      this.armor = 50;
      this.alive = true;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.fireCooldown = 0;
      this.muzzleFlashTimer = 0;
      this.hitFlashTimer = 0;
      this.radarPingTimer = 0;
      this.invulnTimer = 0.6;
      this.weaponIndex = 0;
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        const def = TacticalArena.WEAPONS[w.id];
        w.mag = def.magSize;
        w.reserve =
          w.id === 'rifle' ? 90 : w.id === 'smg' ? 105 : w.id === 'shotgun' ? 18 : 16;
        w.reloading = false;
        w.reloadTimer = 0;
      }
    }

    getCurrentWeaponState() {
      return this.weapons[this.weaponIndex];
    }

    getCurrentWeaponDef() {
      return TacticalArena.WEAPONS[this.weapons[this.weaponIndex].id];
    }

    switchWeapon(newIndex) {
      const len = this.weapons.length;
      const wrapped = ((newIndex % len) + len) % len;
      if (wrapped === this.weaponIndex) return;
      const current = this.getCurrentWeaponState();
      current.reloading = false;
      current.reloadTimer = 0;
      this.weaponIndex = wrapped;
      this.fireCooldown = 0.14;
    }

    startReload(sound) {
      const wState = this.getCurrentWeaponState();
      const wDef = this.getCurrentWeaponDef();
      if (wState.reloading || wState.mag >= wDef.magSize || wState.reserve <= 0) {
        return false;
      }
      wState.reloading = true;
      wState.reloadTimer = wDef.reloadTime;
      if (sound) sound.playReload();
      return true;
    }

    takeDamage(amount) {
      if (!this.alive || this.invulnTimer > 0) return { hit: false, killed: false };
      let remaining = amount;
      if (this.armor > 0) {
        const absorbed = Math.min(this.armor, remaining * 0.6);
        this.armor -= absorbed;
        remaining -= absorbed;
      }
      this.hp = Math.max(0, this.hp - remaining);
      this.hitFlashTimer = 0.14;
      if (this.hp <= 0) {
        this.alive = false;
        this.deaths += 1;
        return { hit: true, killed: true };
      }
      return { hit: true, killed: false };
    }
  }

  class Enemy {
    constructor(id, typeId, x, y, waveScale) {
      const def = TacticalArena.ENEMY_TYPES[typeId] || TacticalArena.ENEMY_TYPES.grunt;
      this.id = id;
      this.typeId = def.id;
      this.name = def.name;
      this.x = x;
      this.y = y;
      this.radius = def.radius;
      this.angle = 0;
      this.maxHp = Math.round(def.hp * (1 + (waveScale - 1) * 0.12));
      this.hp = this.maxHp;
      this.speed = def.speed;
      this.damage = Math.round(def.damage * (1 + (waveScale - 1) * 0.06));
      this.fireRate = def.fireRate;
      this.burstCount = def.burstCount;
      this.burstCooldownMax = def.burstCooldown;
      this.bulletSpeed = def.bulletSpeed;
      this.spread = def.spread;
      this.preferredDist = def.preferredDist;
      this.color = def.color;
      this.accent = def.accent;
      this.score = def.score;

      this.burstRemaining = 0;
      this.burstCooldown = 0.6 + Math.random() * 0.7;
      this.fireTimer = 0;
      this.strafeDir = Math.random() < 0.5 ? 1 : -1;
      this.strafeTimer = 1.2 + Math.random() * 1.4;
      this.hitFlashTimer = 0;
      this.muzzleFlashTimer = 0;
      this.stuckTimer = 0;
      this.lastX = x;
      this.lastY = y;
    }

    updateAI(dt, players, map, spawnBulletFn, sound) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);

      // Find nearest alive player
      let target = null;
      let bestDist = Infinity;
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (!p.alive) continue;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < bestDist) {
          bestDist = d;
          target = p;
        }
      }
      if (!target) return;

      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const desiredAngle = Math.atan2(dy, dx);
      const hasLOS = map.hasLineOfSight(this.x, this.y, target.x, target.y);

      // Smooth turn toward target
      const diff = normalizeAngle(desiredAngle - this.angle);
      const maxTurn = 5.2 * dt;
      this.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));

      // Strafe timer
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeDir *= -1;
        this.strafeTimer = 1.4 + Math.random() * 1.5;
      }

      // Movement vector
      let moveX = 0;
      let moveY = 0;
      const dirX = dx / dist;
      const dirY = dy / dist;
      const perpX = -dirY * this.strafeDir;
      const perpY = dirX * this.strafeDir;

      if (!hasLOS || dist > this.preferredDist + 35) {
        moveX += dirX;
        moveY += dirY;
      } else if (dist < this.preferredDist - 45) {
        moveX -= dirX * 0.7;
        moveY -= dirY * 0.7;
      }

      if (hasLOS) {
        moveX += perpX * 0.55;
        moveY += perpY * 0.55;
      } else if (this.stuckTimer > 0.35) {
        // Wall avoidance side-step
        moveX += perpX * 1.3;
        moveY += perpY * 1.3;
      }

      const mLen = Math.hypot(moveX, moveY);
      if (mLen > 0.01) {
        const vx = (moveX / mLen) * this.speed * dt;
        const vy = (moveY / mLen) * this.speed * dt;
        const next = map.moveCircle(this.x, this.y, this.radius, vx, vy);
        const moved = Math.hypot(next.x - this.x, next.y - this.y);
        this.x = next.x;
        this.y = next.y;
        if (moved < this.speed * dt * 0.25) {
          this.stuckTimer += dt;
        } else {
          this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
        }
      }

      // Burst firing when in LOS
      if (hasLOS && dist < 720) {
        if (this.burstRemaining > 0) {
          this.fireTimer -= dt;
          if (this.fireTimer <= 0) {
            this.fireTimer = this.fireRate;
            this.burstRemaining -= 1;
            const muzzleX = this.x + Math.cos(this.angle) * (this.radius + 10);
            const muzzleY = this.y + Math.sin(this.angle) * (this.radius + 10);
            const shotAngle = this.angle + (Math.random() - 0.5) * this.spread * 2;
            spawnBulletFn({
              x: muzzleX,
              y: muzzleY,
              angle: shotAngle,
              speed: this.bulletSpeed,
              damage: this.damage,
              ownerType: 'enemy',
              ownerId: this.id,
              color: this.accent,
              tracerLen: 20,
            });
            this.muzzleFlashTimer = 0.05;
            if (sound) sound.playShot(this.typeId === 'heavy' ? 'rifle' : 'smg');
          }
        } else {
          this.burstCooldown -= dt;
          if (this.burstCooldown <= 0) {
            this.burstRemaining = this.burstCount;
            this.fireTimer = 0;
            this.burstCooldown = this.burstCooldownMax * (0.85 + Math.random() * 0.3);
          }
        }
      } else {
        this.burstRemaining = 0;
        this.burstCooldown = Math.max(0.2, this.burstCooldown - dt * 0.5);
      }
    }
  }

  TacticalArena.Player = Player;
  TacticalArena.Enemy = Enemy;
  TacticalArena.normalizeAngle = normalizeAngle;
})(window);
