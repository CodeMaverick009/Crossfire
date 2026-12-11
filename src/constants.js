(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  TacticalArena.TILE_SIZE = 64;
  TacticalArena.PLAYER_RADIUS = 17;
  TacticalArena.ENEMY_RADIUS = 17;
  TacticalArena.PVP_ROUNDS_TO_WIN = 3; // Best of 5

  TacticalArena.WEAPONS = {
    rifle: {
      id: 'rifle',
      slot: 1,
      name: 'M4 TACTICAL',
      shortName: 'M4',
      damage: 19,
      fireRate: 0.125,
      magSize: 30,
      reserveMax: 150,
      reloadTime: 1.45,
      bulletSpeed: 980,
      pellets: 1,
      spread: 0.045,
      moveMult: 1.0,
      color: '#fbbf24',
      tracerLen: 26,
      screenShake: 2.2,
      laserSight: false,
    },
    shotgun: {
      id: 'shotgun',
      slot: 2,
      name: 'M870 BREACHER',
      shortName: 'M870',
      damage: 14,
      fireRate: 0.68,
      magSize: 6,
      reserveMax: 36,
      reloadTime: 1.85,
      bulletSpeed: 840,
      pellets: 6,
      spread: 0.22,
      moveMult: 0.94,
      color: '#fb923c',
      tracerLen: 18,
      screenShake: 5.5,
      laserSight: false,
    },
    smg: {
      id: 'smg',
      slot: 3,
      name: 'MP5 RECON',
      shortName: 'MP5',
      damage: 13,
      fireRate: 0.075,
      magSize: 35,
      reserveMax: 175,
      reloadTime: 1.2,
      bulletSpeed: 900,
      pellets: 1,
      spread: 0.075,
      moveMult: 1.08,
      color: '#fde047',
      tracerLen: 20,
      screenShake: 1.5,
      laserSight: false,
    },
    dmr: {
      id: 'dmr',
      slot: 4,
      name: 'MK14 MARKSMAN',
      shortName: 'MK14',
      damage: 48,
      fireRate: 0.52,
      magSize: 8,
      reserveMax: 40,
      reloadTime: 1.75,
      bulletSpeed: 1380,
      pellets: 1,
      spread: 0.008,
      moveMult: 0.92,
      color: '#f87171',
      tracerLen: 40,
      screenShake: 4.5,
      laserSight: true,
    },
  };

  TacticalArena.WEAPON_ORDER = ['rifle', 'shotgun', 'smg', 'dmr'];

  TacticalArena.ENEMY_TYPES = {
    grunt: {
      id: 'grunt',
      name: 'RIFLEMAN',
      hp: 65,
      speed: 145,
      damage: 10,
      fireRate: 0.24,
      burstCount: 3,
      burstCooldown: 1.35,
      bulletSpeed: 640,
      spread: 0.09,
      preferredDist: 250,
      color: '#b45309',
      accent: '#f59e0b',
      radius: 16,
      score: 100,
    },
    rusher: {
      id: 'rusher',
      name: 'BREACHER',
      hp: 50,
      speed: 225,
      damage: 12,
      fireRate: 0.7,
      burstCount: 1,
      burstCooldown: 0.85,
      bulletSpeed: 580,
      spread: 0.16,
      preferredDist: 105,
      color: '#991b1b',
      accent: '#f87171',
      radius: 15,
      score: 125,
    },
    heavy: {
      id: 'heavy',
      name: 'JUGGERNAUT',
      hp: 190,
      speed: 98,
      damage: 14,
      fireRate: 0.15,
      burstCount: 6,
      burstCooldown: 1.7,
      bulletSpeed: 680,
      spread: 0.12,
      preferredDist: 280,
      color: '#475569',
      accent: '#cbd5e1',
      radius: 21,
      score: 250,
    },
  };

  TacticalArena.PICKUP_TYPES = {
    health: {
      id: 'health',
      label: '+40 HP',
      color: '#4ade80',
      respawnTime: 16,
    },
    armor: {
      id: 'armor',
      label: '+50 ARMOR',
      color: '#38bdf8',
      respawnTime: 20,
    },
    ammo: {
      id: 'ammo',
      label: 'AMMO',
      color: '#fbbf24',
      respawnTime: 14,
    },
    weapon: {
      id: 'weapon',
      label: 'WEAPON',
      color: '#f97316',
      respawnTime: 22,
    },
  };

  // Legend:
  // '#' = Solid Concrete Wall
  // 'C' = Destructible Wooden Crate
  // 'S' = Sandbag Low Cover (blocks movement, bullets pass over)
  // '1' = P1 Spawn
  // '2' = P2 Spawn
  // 'E' = Enemy Co-op Spawn
  // 'H' = Health Pickup Spawn
  // 'A' = Armor Pickup Spawn
  // 'M' = Ammo Pickup Spawn
  // 'W' = Weapon Crate Pickup Spawn
  TacticalArena.MAPS = {
    compound: {
      id: 'compound',
      name: 'COMPOUND',
      rows: [
        '############################',
        '#1..S.........E.........S.2#',
        '#..####..CC......CC..####..#',
        '#..#........M..M........#..#',
        '#..#..C..............C..#..#',
        '#.....C...SS....SS...C.....#',
        '#E.......#........#.......E#',
        '#...H....#...CC...#....H...#',
        '#........#...CC...#........#',
        '#..CC........W.........CC..#',
        '#..CC........A.........CC..#',
        '#........#...CC...#........#',
        '#...M....#...CC...#....M...#',
        '#E.......#........#.......E#',
        '#.....C...SS....SS...C.....#',
        '#..#..C..............C..#..#',
        '#..#........W..A........#..#',
        '#..####..CC......CC..####..#',
        '#.............E............#',
        '############################',
      ],
    },
    warehouse: {
      id: 'warehouse',
      name: 'WAREHOUSE',
      rows: [
        '############################',
        '#1....#.......E......#....2#',
        '#..C..#..CC......CC..#..C..#',
        '#.....S......M.......S.....#',
        '#..####..............####..#',
        '#E..........####..........E#',
        '#..CC..H....#..#....H..CC..#',
        '#...........#..#...........#',
        '#.....####........####.....#',
        '#..M..#......W.......#..M..#',
        '#.....#......A.......#.....#',
        '#.....####........####.....#',
        '#...........#..#...........#',
        '#..CC..A....#..#....W..CC..#',
        '#E..........####..........E#',
        '#..####..............####..#',
        '#.....S......M.......S.....#',
        '#..C..#..CC......CC..#..C..#',
        '#.....#.......E......#.....#',
        '############################',
      ],
    },
  };
})(window);
