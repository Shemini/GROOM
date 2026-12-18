"use strict";
// =================================================================
// DEV_MODE — the developer tools. Off for the live game. Set to true while testing to get them
// back:
//   `  (backtick)  debug panel: +$1000, +level, heal, clear enemies
//   B             release the cursor and open the tuning panel (LUT, pixel size...)
//   H / G / T     start a horde / send a boss guest / skip a minute ahead
//   J / K         the R rises or says its sentence now / skip its current sentence
//   N             drop a mystery box
// =================================================================
const DEV_MODE = false;

// =================================================================
// CONFIG
// =================================================================
const EYE_HEIGHT = 1.68;
const SCALE_CORRECTION = 1; // confirmed correct at 1:1 against the reference box
const PLAYER_RADIUS = 0.35;
const ZOMBIE_RADIUS = 0.4;
const WALK_SPEED = 7.5;    // 1.5x the original 5.0
const RUN_SPEED = 15.0;    // 1.5x the original 10.0
const ZOMBIE_SPEED_MULT = 3.75; // 1.5x the original 2.5

// Sprint stamina. Drain is 1 unit/sec so STAMINA_MAX reads directly as "seconds of sprinting".
const PLAYER_STAMINA_MAX = 10;      // seconds of continuous sprinting
const PLAYER_STAMINA_DRAIN = 1;     // units per second while sprinting
const PLAYER_STAMINA_RECOVER = 2;   // units per second while not sprinting (full refill in 5s)
// Once fully drained, sprinting stays locked until this much has come back. Without it, the
// bar would flicker between empty and one frame's worth of recovery, letting you stutter-sprint
// indefinitely at zero stamina.
const PLAYER_STAMINA_RESUME = 2;
// Below this, the panting cue plays — a warning that a sword swing is about to lose its shove
// and that sprinting is about to be unavailable.
const PLAYER_STAMINA_LOW = 2.5;

// Cake sword (the evolved fists).
const SWORD_DAMAGE_VS_FISTS = 0.85;  // a hit is this fraction of the fists' at the moment they evolve
const SWORD_STAMINA_FRACTION = 0.12; // of the stamina bar, per swing
const SWORD_KNOCK_DIST = 0.06;       // metres; the guns' shove is 0.3
const SWORD_STAGGER_TIME = 0.08;     // seconds; the default stagger is 0.35
// false: an empty bar stops the swings until it recovers to PLAYER_STAMINA_RESUME.
// true: you can keep swinging with no stamina (you just stop spending it).
const SWORD_SWING_WHEN_EXHAUSTED = false;
const GRAVITY = 22;
// Jumping (Space). Take-off speed sets the height: v²/2g, so 6.3 m/s is a hop of about 0.9 m —
// enough to clear a bench or a low wall, not enough to reach a roof.
const JUMP_VELOCITY = 6.3;
// Nav grid cell size in metres. Finer = more faithful to real doorways and pillars (a zombie
// is only ~0.4m wide, so 2m cells were very coarse). Build cost is no longer the constraint
// thanks to the collision acceleration structure; see FLOW_FIELD_FINE_RADIUS in world.js.
const FINE_CELL = 0.6;
// The coarse nav grid is this many fine cells across (0.6 * 4 = 2.4m). It's downsampled from
// the fine grid, and its flow field covers the WHOLE level with no distance cap — cheap,
// because a street network's walkable area is only a small share of the map's footprint.
const COARSE_FACTOR = 4;
// Minimum upward component of a surface normal for it to count as walkable ground rather than
// a wall. 0.5 allows slopes up to ~60 degrees; lower it if steep ramps should still block.
const WALKABLE_NORMAL_Y = 0.5;
const STEP_SMOOTH_MAX = 1.2; // meters — normal walkable step/slope tolerance
const LEDGE_DROP_MAX = 4.0;  // meters — max one-way drop zombies/paths will take off a ledge
const INTERACT_RADIUS = 2.6;
const STAGGER_DURATION = 0.35;
const KNOCKBACK_DIST = 0.3;
const DROP_LIFETIME = 15;
const DROP_TYPES = ['ammo','health','double','instakill'];
// Pickup spritesheet: 1024x1024, an 8x8 grid of 128px frames. Each pickup owns two rows, so
// its 16 frames run left-to-right along the first row and continue onto the second.
const WEAPON_DIR = './Weapons/';   // first-person sprites and HUD icons
const DROP_TEXTURE = './Pickups1024.png';
const DROP_SHEET_COLS = 8, DROP_SHEET_ROWS = 8;
const DROP_ANIM_FRAMES = 16;
const DROP_ANIM_FPS = 12;
const DROP_SPRITE_SIZE = 1.0;      // world height of the billboard, in metres
const DROP_DEFS = {
  double:    { startRow:0, light:0xffd54a, label:'Postre — 2x dinero y XP' },   // dessert, yellow
  ammo:      { startRow:2, light:0xff8c26, label:'Plato fuerte — munición' },   // main course, orange
  health:    { startRow:4, light:0x5ce85c, label:'Ensalada — salud' },          // salad, green
  instakill: { startRow:6, light:0xe83030, label:'Vermut — x3 daño' },// vermouth, red
};
// Kept for anything still asking for a flat colour (the HUD badge, particles).
const DROP_COLORS = { ammo:0xff8c26, health:0x5ce85c, double:0xffd54a, instakill:0xe83030 };
// Vermut used to make every hit lethal, which trivialised anything with area damage or a
// high tick rate (laser, bubbles, the stream weapons). A flat multiplier scales with what the
// weapon actually does instead of flattening the difference between them.
const VERMUT_DURATION = 15;        // seconds
const VERMUT_DAMAGE_MULT = 3;
const BOX_COST = 1500;

// Laser wind-up: held on one target, damage climbs to this multiple over this many seconds.
const BEAM_RAMP_MAX = 2.5;
const BEAM_RAMP_TIME = 2.2;
// Bubbles burst for a small area hit rather than only striking whoever touched them.
const BUBBLE_POP_RADIUS_MULT = 2.6;      // of the bubble's own radius
const BUBBLE_SPLASH_FRACTION = 0.55;     // damage to everyone but the guest actually hit

// =================================================================
// COMBO
// Timers shorten sharply with each stage: Mad is meant to be barely holdable, which is what
// makes its payout defensible.
// =================================================================
// =================================================================
// DRAFT MODE  —  set to false to restore the original shop/box progression.
//
// Weapons are chosen from the level-up screen instead of bought, and a choice is permanent
// for the run. That removes the worst trade in the old system (swapping a levelled weapon for
// a fresh Lv1 one) while keeping the randomness, since a wanted weapon still has to be
// offered. Everything it changes is applied in the patch block further down, so flipping this
// single flag reverts the lot.
// =================================================================
const DRAFT_MODE = true;
const DRAFT_XP_MULT = 0.56;       // level up ~44% more often (was 0.7, then a further 20%)
// Cards reserved for not-yet-owned weapons while a slot is still open, out of the three on
// offer. Higher means a wanted weapon turns up sooner, at the cost of fewer stat choices.
const DRAFT_GUARANTEED_OFFERS = 2;
const DRAFT_WEAPON_POOL = [1,2,3,4,5,6,7,8,9,10];   // draftable weapons (11 is gone: see below)
let DRAFT_STATION_AMMO_ONLY = false, DRAFT_DISABLE_BOX = false;

// =================================================================
// CONTINUOUS SPAWNING — no waves. Everything runs off the run clock (game time, so pausing
// and level-up screens stop it).
//
// Difficulty: enemies get tougher with a "difficulty level" that climbs with time. It plays
// the part the wave number used to: level 1 at the start, +1.25 a minute (so minute 8 is about
// what wave 11 used to be).
// =================================================================
const DIFFICULTY_PER_MINUTE = 1.25;
// The director spends a spawn budget, measured in "cost" (each enemy type has one; a TrajeA is
// 1). Budget comes in at SPAWN_RATE cost per second, and is only spent while the enemies alive
// add up to less than SPAWN_CAP. Cheap (weak) enemies are picked more often: a type's chance is
// proportional to 1/cost.
const SPAWN_RATE_BASE = 0.55;        // cost per second at the start (a TrajeA every ~1.8 s)
const SPAWN_RATE_PER_MINUTE = 0.16;  // ...plus this per minute (2.15/s at minute 10)
const SPAWN_CAP_BASE = 8;            // cost alive at once at the start
const SPAWN_CAP_PER_MINUTE = 3;      // ...plus this per minute
const SPAWN_CAP_MAX = 60;            // hard ceiling, for the frame rate's sake
const SPAWN_BUDGET_MAX = 6;          // budget banked while capped, so a lull isn't followed by a flood
// Sed de sangre makes the crowd bigger as well as tougher: this much more rate and cap per point.
const SPAWN_INTENSITY_BONUS = 0.10;
// Pickups: each kill has this chance of dropping one (was ~1-2 per wave).
const DROP_CHANCE_PER_KILL = 0.06;

// Events, in minutes of run time.
const HORDE_EVERY_MIN = 4;           // a horde at minutes 4, 8, 12...
const HORDE_DURATION = 30;           // seconds
const HORDE_RATE_MULT = 3.0;         // spawn rate during a horde
const HORDE_CAP_MULT = 1.5;          // and how many can be alive
const HORDE_MAX_COST = 1.2;          // only types this cheap or cheaper take part (the weak ones)
const MINIBOSS_FIRST_MIN = 2;        // the first boss guest at minute 2...
const MINIBOSS_EVERY_MIN = 4;        // ...then every 4 minutes (6, 10, 14...)
const MINIBOSS_SCALE = 1.5;
const MINIBOSS_HP = 10;
const MINIBOSS_SPEED = 1.25;         // children keep their normal speed
const MINIBOSS_XP = 20;              // times an ordinary kill's XP
const MINIBOSS_BAR_RANGE = 70;       // metres: further than this its floating bar is hidden
const BOSS_SUMMON_MIN = 10;          // the R rises at minute 10
const BOSS_RETURN_MIN = 10;          // and, once beaten, again this many minutes after it falls
// Pecholata's coraza used to refill every wave; with no waves it refills on this timer.
const SHIELD_REFILL_SECONDS = 60;
// TEST KEYS (only with DEV_MODE): H starts a horde, G sends a boss guest, T skips a minute
// ahead, N drops a mystery box.
const DIRECTOR_DEBUG_KEYS = DEV_MODE;

// Spawning around where you WERE: candidates are taken within SPAWN_MAX_DIST of your position
// this many seconds ago, and never closer than SPAWN_MIN_DIST to where you are now. Walking
// into a corridor, the enemies keep coming from behind you for a while instead of appearing
// in front and sandwiching you.
const SPAWN_ANCHOR_DELAY = 15;       // seconds
const SPAWN_ANCHOR_SAMPLE = 0.5;     // seconds between remembered positions

// Enemy speed growth per difficulty level, and its ceiling.
const ENEMY_SPEED_PER_WAVE = 0.03;
const ENEMY_SPEED_CAP = 0.75;

// Status tints, laid over whatever colour the enemy type already uses. With more than one
// effect running the sprite cycles between them rather than blending, which would muddy into
// an unreadable brown.
const STATUS_TINT_INFECTED = 0x7dff8a;   // covid — green
const STATUS_TINT_BURNING  = 0xff6a3d;   // flames — red
const STATUS_TINT_DRUNK    = 0xffe066;   // garrafón — yellow
const STATUS_FLICKER_PERIOD = 0.28;      // seconds each effect holds when several are active
const HIT_FLASH_COLOR = 0xb4b4b4;        // added glow on a discrete hit — white, so it reads on any status colour
const HIT_FLASH_TIME = 0.12;

const ENEMY_HP_BASE = 44;        // was 55 (-20%)
const ENEMY_HP_PER_WAVE = 11.9;  // was 14 (-15%)

// Per-spawn dress variation, applied only where the mask is white. Saturation never drops
// below half, and brightness only wanders a little, so the result stays a plausible dress
// rather than a grey smear or a blown-out highlight.
const DRESS_SATURATION_MIN = 0.5;
const DRESS_BRIGHT_MIN = 0.85, DRESS_BRIGHT_MAX = 1.15;

// Footsteps. The player's are on a timer rather than an animation, since there's no visible
// stride to match; enemies use the frames listed on each type, because the artists weren't
// consistent about when the foot actually lands.
const PLAYER_STEP_WALK = 0.42;    // seconds between steps at walking pace
const PLAYER_STEP_RUN = 0.30;     // ...and when sprinting
const FOOTSTEP_FALLOFF = 22;      // metres to silence, shorter than voices
const FOOTSTEP_ENEMY_VOLUME = 0.5;
const FOOTSTEP_PLAYER_VOLUME = 0.32;

// Letter enemies: glyph drawing and how long to wait for their fonts. If a font hasn't
// arrived in time the R is drawn in a fallback face rather than holding up the level.
const GLYPH_FONT_PX = 320;          // drawn large so it survives the pixel filter intact
const GLYPH_FONT_TIMEOUT_MS = 5000;
const SENTENCE_FONT_PX = 200;     // resolution of each sentence letter's texture

// =================================================================
// THE R (boss) — rises at minute BOSS_SUMMON_MIN (see CONTINUOUS SPAWNING). It recites its
// sentences in order, one at a time: the next only comes once every R the last one sent is
// dead. Each sentence is an equal share of its health.
// =================================================================
const BOSS_ENABLED = true;
const BOSS_FIRST_DELAY = 6;          // seconds after it's on its feet before the first sentence
const BOSS_SENTENCE_GAP = 4;         // seconds between clearing a sentence's Rs and the next one
// It isn't always there: it gets up off the ground at the start of a wave, and falls back
// down when beaten. Both are slow, heavy and loud.
const BOSS_RISE_TIME = 9.0;          // seconds to stand up
const BOSS_FALL_TIME = 6.5;          // seconds to topple back down when defeated
// Health: one share per sentence. Within a sentence, every R it sends is worth an equal slice
// of that share — 20 Rs in a sentence of five makes each 1% of the total.
const BOSS_SHAKE = 0.07;             // camera shake at the peak of the rise or fall, metres
// TEST KEYS while tuning: J recites (or makes it rise if it's down); K takes a whole round.
const BOSS_DEBUG_KEYS = DEV_MODE;     // J: the R rises / says its sentence now; K: skip a sentence
const BOSS_RUMBLE_VOLUME = 0.85;
// A recorded rumble in Audio/Boss/, without extension, replaces the synthesised one. null =
// synthesise it. (Left null so the game doesn't request a file that doesn't exist yet.)
const BOSS_RUMBLE_FILE = null;
// Recited in this order, so list them from fewest Rs to most: the last one is the final round.
// Each can carry a recording in Audio/Boss/ (`voice`, file name without .ogg). While the voice
// plays, the letters stream out of the R at the speed of the speech. Without one, the line
// flies out at a fixed pace. Only the trilled Rs count (see BOSS_ONLY_STRONG_R); the number
// after each line is how many that is.
// PLACEHOLDERS except El perro de San Roque: replace them with your own lines.
const BOSS_SENTENCES = [
  { text:'Rápido corre el ratón' },                                                   // 4
  { text:'El perro de San Roque no tiene rabo porque Ramón Ramírez se lo ha arrancado',
    voice:'ElPerroDeSanRoque' },                                                      // 8
  { text:'Erre con erre cigarro, erre con erre barril' },                             // 12
  { text:'Erre con erre guitarra, erre con erre barril, rápido ruedan los carros cargados de azúcar del ferrocarril' }, // 20
];
const BOSS_VOICE_DIR = './Audio/Boss/';
const BOSS_VOICE_VOLUME = 1.0;        // constant: no falloff, it's meant to fill the sky
// Stereo panning only knows left from right, so a voice behind you would sound the same as
// one in front. Muffling it when the R is behind the camera gives that missing cue.
const BOSS_VOICE_BEHIND_CUTOFF = 1500; // Hz, low-pass when facing directly away
// Only the trilled Rs glow and drop enemies (word-initial, doubled, or after n/l/s). Set to
// false to make every R in the sentence count.
const BOSS_ONLY_STRONG_R = true;
const BOSS_DROP_INTERVAL = 1.5;      // seconds between drops from one R
const BOSS_MINION_SPEED = 32;        // metres a second, falling toward its spawn point
// The R on the horizon
const BOSS_COLOR = 0x7a1f2b;
const BOSS_HAZE_COLOR = 0xa9c8e8;    // the air between it and you
const BOSS_HAZE_AMOUNT = 0.42;       // how far its colour is pulled toward the haze
// Sized by how much of the sky it fills from the middle of the level, not by a fixed height:
// the level is over 500m across, so any fixed size either vanishes behind the trees or has
// to be tuned again whenever the level changes.
const BOSS_VIEW_ANGLE_DEG = 30;      // apparent height from the level's centre
const BOSS_MIN_HEIGHT = 130;         // metres, a floor for very small levels
const BOSS_EXTRA_DISTANCE = 170;     // metres beyond the level's edge
const BOSS_SIZE_MULT = 1.5;          // scale on top of the view-angle sizing
const BOSS_DEPTH_FRACTION = 0.16;    // extrusion depth, as a fraction of letter height
const BOSS_SPEAK_TIME = 3.0;
// The flying sentence
const SENTENCE_LETTER_HEIGHT = 15;   // metres — doubled; large and legible through the pixel filter
// Larger than before: the pixel font fills more of its cell than the serif Rs do, so at the
// old ratio the highlighted Rs no longer stood clear of the letters around them.
const SENTENCE_R_SCALE = 1.75;       // highlighted Rs are drawn this much larger
const SENTENCE_SPACE_ADVANCE = 0.45; // word gap, as a fraction of letter height
const SENTENCE_ALTITUDE = 21;        // metres above the player's eye
const SENTENCE_SWEEP_DISTANCE = 62;  // metres in front of the player where it crosses
const SENTENCE_SWEEP_HALFWIDTH = 75;
const SENTENCE_SPEED_TRAVEL = 85;    // m/s on its way in and out
// Measured in characters, not metres: the pixel font is monospaced and twice as wide as the
// serif faces, so a fixed speed in metres would scroll half as many letters past per second.
const SENTENCE_READ_CPS = 6;         // characters a second while over the arena
// Ordinary letters are in the game's own pixel font, styled like the HUD: pale with a hard
// dark drop shadow, which reads against bright sky and dark stone alike. Only the hard Rs
// get a special font, their enemy's colour and a glow.
const SENTENCE_FONT = { family:'Press Start 2P', weight:'400', style:'normal' };
const SENTENCE_TEXT_COLOR = '#efe6cf';
const SENTENCE_TEXT_SHADOW = '#1a120d';
const SENTENCE_HALO_COLOR = '#fff6e0'; // the glow behind the highlighted Rs
// R enemies come only from the boss. Set true to also mix them into the ordinary spawns.
const R_IN_NORMAL_WAVES = false;
// Elites: one per highlighted R, in that R's colour.
const R_ELITE_SCALE = 1.15, R_ELITE_HP = 3, R_ELITE_DAMAGE = 2;
const R_ELITE_DROP_CHANCE = 0.15;    // chance an elite leaves a pickup
// How much of the spawn budget a boss R takes when it lands (see SPAWN_RATE_BASE): while the
// R's minions are out, fewer ordinary guests are sent.
const R_SPAWN_COST_UPPER = 1.0;      // a capital (adult)
const R_SPAWN_COST_LOWER = 0.35;     // each lowercase child
const R_SPAWN_COST_ELITE = 2.5;      // multiplier for the elite
// What each highlighted R in a sentence sends down. A capital sends adults one at a time; a
// lowercase r sends packs of children. One of them is always the elite.
const BOSS_DROPS_UPPER = 3;          // single adults
const BOSS_DROPS_LOWER = 2;          // packs of children...
const R_CHILD_PACK = 3;              // ...this many to a pack
// Font behaviours
const R_MINE_LIFE = 4.5;             // seconds a thrown r hangs in the air
const R_MINE_RADIUS = 0.9;           // metres: touch it and it hurts
const R_MINE_THROW_TIME = 0.7;       // seconds to drift out to where it hangs
const R_HOP_INTERVAL = [0.6, 1.5];   // seconds between sideways hops
const R_HOP_DISTANCE = 2.2;          // metres (children hop shorter)
const R_HOP_TIME = 0.35;
const R_KAMIKAZE_TRIGGER = 4.5;      // metres from the player when it lights its fuse
const R_KAMIKAZE_FUSE = 6.0;         // seconds from lighting to going off
const R_KAMIKAZE_RADIUS = 5.0;
const R_KAMIKAZE_DAMAGE = 3.0;       // times its normal hit
const R_SPAWNER_INTERVAL = 20;       // seconds between Fredericka's offspring
const R_SPAWNER_MAX_CHILDREN = 5;    // alive at once, per parent

const SWARM_SPREAD = 2.4;   // metres around a pack's anchor that its members appear within
// Seconds the level-up screen ignores input for, so a shot or keypress from the fight
// doesn't choose a card that can never be undone.
const LEVELUP_ARM_DELAY = 0.5;

// Anything quieter than this (about -35 dB) counts as silence when lining a voice up with
// an animation.
const VOICE_SILENCE_LEVEL = 0.018;

const COMBO_KILLS_PER_STAGE = 10;
// Small helpers the perks share. Here rather than in each file, so every system asks the
// same question the same way.
function statEvolved(key){ return !!(player.statEvolved && player.statEvolved[key]); }
let playerSprinting = false;   // set by the movement code each frame
const DEMON_FACE_TINT = 'rgba(205,18,24,0.5)';
const COMBO_STAGES = [
  { label:'SERIO',     mood:'serious', timer:10.0 },
  { label:'CONTENTO',  mood:'happy',   timer:7.5  },
  { label:'EUFÓRICO',  mood:'excited', timer:5.0  },
  { label:'LOCO',      mood:'mad',     timer:2.5  },   // 'mad' as in crazy, not angry
  // Only reachable with Pacto con Satán (see comboMaxStage). Loco's face, tinted red.
  { label:'DEMONIO',   mood:'mad',     timer:2.0, demon:true },
];
const COMBO_DAMAGE_BONUS = 0.15;           // per stage, additive -> +45% at Mad
const COMBO_REWARD_BONUS = 0.15;           // gold and XP, same scale
const COMBO_DAMAGE_TAKEN_PENALTY = 0.10;   // per stage -> +30% incoming at Mad
// Weapon stations and the party box are placed in this ring around the spawn point, so
// everything is quick to reach when testing.
// A tray split between a crowd used to vanish almost instantly, and one with a single eater
// sat there far too long. The shared budget is still computed the same way; the result is just
// clamped to something playable.
// Blowing bubbles: hold as long as you like, but the rate falls away as you run out of air.
// Full rate for the first stretch, easing to a trickle, and recovering when you stop — so the
// weapon rewards short controlled puffs over holding the trigger down.
const BUBBLE_BREATH_FULL = 2.0;     // seconds at full rate
const BUBBLE_BREATH_EMPTY = 6.0;    // seconds of continuous blowing to reach the floor
const BUBBLE_BREATH_MIN_RATE = 0.2; // rate multiplier when completely out of air
const BUBBLE_BREATH_RECOVER = 1.6;  // air returns this many times faster than it drains

const BAIT_MIN_SECONDS = 5;
const BAIT_MAX_SECONDS = 15;

const SHOP_MIN_DIST = 6;
const SHOP_MAX_DIST = 22;

// Enemy spawning. Points come from an optional SpawnZones model (see below); without it the
// game falls back to sampling rings around the player as before.
const SPAWN_MIN_DIST = 20;      // metres — never closer than this to the player
const SPAWN_MAX_DIST = 100;     // metres — never further than this
const SPAWN_POINT_DENSITY = 4;  // roughly one candidate point per this many square metres

// Sprite-based enemy sizing. Fractions are relative to the 128x256 reference sheet, so they
// carry over unchanged once the real (animated) spritesheet replaces this static test image.
const AVG_ZOMBIE_HEIGHT = EYE_HEIGHT + 0.30; // tested value
const ZOMBIE_HEIGHT_VARIATION = 0.10;        // total spread across the population, as a fraction of the average
const HITBOX_WIDTH_FRACTION = 50/128;        // central width counted as the collidable body
const HEAD_HEIGHT_FRACTION = 40/256;         // top portion counted as the head, for headshots

// "TrajeA" enemy spritesheet: 2048x2048, 8 columns x 4 rows, each cell the same 1:2 aspect
// as the original static reference image. Row order top-to-bottom in the source PNG:
// 0 = walk toward player (looping), 1 = walk away from player (looping),
// 2 = attack/punch (looping, overrides walk while in range), 3 = death (plays once).
const SPRITE_COLS = 8, SPRITE_ROWS = 4;
const ANIM_FRAME_DURATION = 1/8; // 8 frames per second -> a full 8-frame cycle takes 1s
const ANIM_WALK_TOWARD = 'walkToward', ANIM_WALK_AWAY = 'walkAway', ANIM_ATTACK = 'attack', ANIM_DEATH = 'death';

// =================================================================
// ENEMY TYPES
// Everything that varies between enemies lives here, so adding a new one means adding a table
// entry rather than editing the spawning, animation, combat and reward code in turn.
//
// Animations are declared as {startRow, frames, duration} and may span several rows: frames
// run left-to-right along a row and continue onto the next, so a 16-frame attack on an 8-wide
// sheet occupies two rows. `duration` is the length of one full cycle in seconds.
//
// Sizing fractions are relative to a single frame's pixel dimensions, so they stay correct
// whatever the sheet's overall size.
//
// Rewards are expressed as a multiplier on the shared base values below, so the whole economy
// can be retuned from one place while keeping each enemy's relative worth intact.
// =================================================================
const BASE_MONEY_REWARD = 10;      // plus a small random spread, see killZombie()
const BASE_MONEY_HEADSHOT_BONUS = 8;
const BASE_XP_REWARD = 14;         // plus a per-difficulty-level increment, see killZombie()

// Optional per-type fields beyond the basics:
//   tint          multiplies the sprite's colours — lets several enemies share one sheet
//                 until each has art of its own
//   attackRange   distance at which it starts attacking (default 1.0, i.e. melee)
//   rangedAttack  { aoeRadius, fallTime, particles } — throws instead of striking; the damage
//                 lands where the player WAS, so it can be dodged
//   swarmSize     [min,max] spawned together as a group rather than one at a time
//   unlockMin     minute of the run it starts appearing
//   spawnCost     share of the spawn budget it takes (per member, for a swarm); 0 = never
//                 picked by the director
//   wander        sideways drift on its approach, in radians of heading noise
const ENEMY_TYPES = {
  TrajeA: {
    id:'TrajeA',
    footstepFrames:[1, 5],      // walk frames on which a foot lands
    texture:'./TrajeA.png',
    cols:8, rows:4,
    anims:{
      walkToward:{ startRow:0, frames:8,  duration:1.0 },
      walkAway:  { startRow:1, frames:8,  duration:1.0 },
      attack:    { startRow:2, frames:8,  duration:1.0 },
      death:     { startRow:3, frames:8,  duration:1.0 },
    },
    heightMult:1.0,          // relative to AVG_ZOMBIE_HEIGHT
    widthStretch:1.0,        // render wider than the frame's true aspect
    hitboxWidthFraction:100/256,
    headHeightFraction:80/512,
    hpMult:1.0, speedMult:1.0, damageMult:1.0, rewardMult:1.0,
    // Frame numbers below are 1-based, matching how the frames are counted in the art.
    attackDamageFrame:5,     // damage lands on this frame of the attack animation
    attackSpeedMult:1.0,     // movement speed while the attack animation is playing
    // Spawning: unlockMin is the minute it starts appearing; spawnCost is what it takes from the
    // director's budget. Its chance of being picked is proportional to 1/spawnCost, so cheap
    // (weak) enemies are the common ones.
    unlockMin:0,
    spawnCost:1.0,
    slowField:null,
    deathExplosion:null,
  },
  TrajeB: {
    id:'TrajeB',
    footstepFrames:[3, 7],      // walk frames on which a foot lands
    footstepVolume:1.15,
    texture:'./TrajeB.png',
    cols:8, rows:6,
    anims:{
      walkToward:{ startRow:0, frames:8,  duration:1.0 },
      walkAway:  { startRow:1, frames:8,  duration:1.0 },
      attack:    { startRow:2, frames:16, duration:1.5 },  // rows 2-3
      death:     { startRow:4, frames:16, duration:1.25 }, // rows 4-5
    },
    heightMult:1.05,
    widthStretch:1.25,
    hitboxWidthFraction:150/256,
    headHeightFraction:80/512,
    hpMult:4.0, speedMult:1.0, damageMult:2.0, rewardMult:3.0,
    attackDamageFrame:11,    // his swing is long, so the hit lands well into it
    attackSpeedMult:0.5,     // he lumbers while winding up
    unlockMin:5,
    spawnCost:4.0,           // the tank: four times a TrajeA, so about a quarter as common
    // Drags the player down while close: full speed beyond `radius`, easing to `minMult` at
    // `innerRadius` and no worse below that.
    slowField:{ radius:15, innerRadius:4, minMult:0.75 },
    // On death, damages every OTHER enemy nearby for a share of his own maximum health.
    deathExplosion:{ radius:4.5, healthFraction:0.10, frame:13 },
    // Voice lines timed to the animation rather than fired off on an event (see
    // scheduleTimedAttackVoice / startTimedDeathVoice in zombies.js).
    voiceTiming:{
      // The shout finishes just after the blow lands, overlapping the impact sound.
      attack:{ impact:'TrajeB_Attack_Impact', overlap:0.15 },
      // The cry finishes as frame 9 appears, and the explosion goes off there. Frames 1-8 are
      // slowed to fit the cry rather than cutting it: the clips are 1-1.6s of voice and the
      // animation would otherwise reach frame 9 after 0.63s.
      dying:{ endFrame:9, explosion:'TrajeB_Dying_Explosion' },
    },
    audioCounts:{ passive:6 },   // he has six idle groans, not TrajeA's eight
  },

  // --- Borrowing TrajeA's sheet until each has its own; `tint` keeps them distinguishable. ---
  MujerA: {
    id:'MujerA',
    footstepFrames:[6, 14],      // walk frames on which a foot lands
    texture:'./MujerA.png',
    // Black-and-white companion sheet: white marks the dress, which is recoloured per spawn
    // so a crowd of guests isn't wearing the same frock.
    mask:'./MujerA_Alpha.jpg',
    cols:16, rows:4,
    anims:{
      walkToward:{ startRow:0, frames:16, duration:16/12 },   // 12 fps
      walkAway:  { startRow:1, frames:16, duration:16/12 },
      attack:    { startRow:2, frames:16, duration:16/16 },   // 16 fps
      death:     { startRow:3, frames:16, duration:16/12 },
    },
    heightMult:0.9,             // 90% of TrajeA, same proportions
    widthStretch:1.0,
    hitboxWidthFraction:100/256,
    headHeightFraction:80/512,
    hpMult:0.7, speedMult:1.0, damageMult:0.5, rewardMult:1.1,
    attackRange:4.5,
    attackDamageFrame:11,       // lands ~62% in, so the wind-up is readable before the throw
    attackSpeedMult:0.0,        // plants her feet to throw
    rangedAttack:{ aoeRadius:1.9, fallTime:0.45, particles:34 },
    unlockMin:1,
    spawnCost:1.1,
    slowField:null,
    deathExplosion:null,
  },
  NinoA: {
    id:'NinoA',
    footstepFrames:[3, 7],      // walk frames on which a foot lands
    footstepVolume:0.7,
    texture:'./Nino.png',
    cols:8, rows:6,
    anims:{
      walkToward:{ startRow:0, frames:8,  duration:8/12 },    // 12 fps
      walkAway:  { startRow:1, frames:8,  duration:8/12 },
      attack:    { startRow:2, frames:16, duration:16/12 },   // rows 2-3, 12 fps
      death:     { startRow:4, frames:16, duration:16/12 },   // rows 4-5, 12 fps
    },
    heightMult:0.7,             // 70% of TrajeA
    widthStretch:1.0,
    hitboxWidthFraction:100/256,
    headHeightFraction:110/512, // proportionally bigger head
    hpMult:0.33, speedMult:1.25, damageMult:0.125, rewardMult:0.45,
    // The punch loops, so it lands twice per cycle for half damage each rather than once for
    // full — see attackDamageFrames in fireFrameEvents.
    attackDamageFrames:[5, 13],  // a quarter and three quarters through the 16 frames
    attackSpeedMult:1.0,
    swarmSize:[3,6],
    wander:0.55,
    unlockMin:3,
    // Per child; a pack of 3-6 costs 1.35-2.7. Two child types share the role, so between
    // them they turn up about as often as a TrajeA — but four or five at a time.
    spawnCost:0.45,
    slowField:null,
    deathExplosion:null,
  },
  NinaA: {
    id:'NinaA',
    footstepFrames:[3, 7],      // walk frames on which a foot lands
    footstepVolume:0.7,
    texture:'./Nina.png',
    // Five rows used of six; the last is blank, which costs nothing since frames are
    // addressed by row and column rather than counted off the end of the sheet.
    cols:8, rows:6,
    anims:{
      walkToward:{ startRow:0, frames:8,  duration:8/12 },   // 12 fps
      walkAway:  { startRow:1, frames:8,  duration:8/12 },
      attack:    { startRow:2, frames:8,  duration:8/6 },    // single row at 6 fps
      death:     { startRow:3, frames:16, duration:16/12 },  // rows 3-4, 12 fps
    },
    heightMult:0.7,
    widthStretch:1.0,
    hitboxWidthFraction:100/256,
    headHeightFraction:110/512,
    hpMult:0.33, speedMult:1.25, damageMult:0.125, rewardMult:0.45,
    attackDamageFrames:[3, 7],   // the same quarter and three-quarter points, over 8 frames
    attackSpeedMult:1.0,
    swarmSize:[3,6],
    wander:0.55,
    unlockMin:3,
    // Per child; a pack of 3-6 costs 1.35-2.7. Two child types share the role, so between
    // them they turn up about as often as a TrajeA — but four or five at a time.
    spawnCost:0.45,
    slowField:null,
    deathExplosion:null,
  },

};

// =================================================================
// INFANTICIDE OFF (Settings): the children wear TrajeA's suit instead, at their own size.
// Each child type gets a stand-in definition: its own stats, speed, pack size and timing, with
// TrajeA's sheet, animation rows and proportions. The punch still lands twice per cycle, at a
// quarter and three quarters through, mapped onto the suit's attack frames.
// =================================================================
let showChildren = true;          // set from the saved settings (menus.js)
const KID_SUIT_SKINS = {};
(function(){
  const suit = ENEMY_TYPES.TrajeA;
  ['NinoA', 'NinaA'].forEach(id=>{
    const kid = ENEMY_TYPES[id];
    if(!kid || !suit) return;
    const n = suit.anims.attack.frames;
    KID_SUIT_SKINS[id] = Object.assign({}, kid, {
      texKey: suit.id, texture: suit.texture, mask: undefined, tint: suit.tint,
      cols: suit.cols, rows: suit.rows,
      anims: {
        walkToward: Object.assign({}, suit.anims.walkToward, { duration: kid.anims.walkToward.duration }),
        walkAway:   Object.assign({}, suit.anims.walkAway,   { duration: kid.anims.walkAway.duration }),
        attack:     Object.assign({}, suit.anims.attack,     { duration: kid.anims.attack.duration }),
        death:      suit.anims.death,
      },
      footstepFrames: suit.footstepFrames,
      headHeightFraction: suit.headHeightFraction,
      hitboxWidthFraction: suit.hitboxWidthFraction,
      widthStretch: suit.widthStretch,
      attackDamageFrames: [Math.max(1, Math.round(n*0.25)), Math.max(1, Math.round(n*0.75))],
      suitSkin: true,
    });
  });
})();
// The definition an enemy of this type should actually be built from.
function enemySkinFor(def){
  return (!showChildren && def && KID_SUIT_SKINS[def.id]) || def;
}

// =================================================================
// LETTER ENEMIES
// Each R is a combination of three things, built here rather than written out twelve times:
//   CASE   uppercase = adult (spawns alone, average speed and health)
//          lowercase = child (comes in packs: fast, fragile, light hits)
//   FONT   its behaviour — see R_FONTS
//   COLOUR black for ordinary ones; an elite wears its font's colour (applied at spawn, see
//          R_ELITE_* — it isn't a separate type)
// Stats multiply age by font, and then scale with the wave like every other enemy.
// =================================================================
const R_BLACK = 0x1d1b20;

const R_AGES = {
  U: { hp:1.0,  speed:1.0,  damage:1.0, height:1.0,  walk:0.70, attack:1.0,  footstep:1.0, range:1.0 },
  L: { hp:0.33, speed:1.4,  damage:0.3, height:0.7,  walk:0.45, attack:0.7,  footstep:0.7, range:0.7 },
};

const R_FONTS = {
  // Like TrajeB — huge, slow to swing, bursts on death and hurts the guests around it — but
  // without TrajeB's slowing aura.
  bartle: { family:'BBH Bartle', weight:'400', style:'normal', colour:0xa3243f,
            hp:4.0, damage:2.0, speed:0.9, height:1.08, attackTime:1.4, attackSpeedMult:0.5,
            deathExplosion:{ radius:4.5, healthFraction:0.10, frame:6 }, footstep:1.3 },
  // Throws hovering rs that drift into the air and hang there; walking into one hurts.
  berkshire: { family:'Berkshire Swash', weight:'400', style:'normal', colour:0x7a52c7,
            hp:0.9, damage:1.0, speed:0.95, ranged:'mine', range:9, attackSpeedMult:0 },
  // Hops sideways at random as it comes at you: the clown of the set.
  kranky: { family:'Kranky', weight:'400', style:'normal', colour:0xd0489a, boost:0.03,
            hp:0.9, damage:1.0, speed:1.1, hops:true },
  // Kamikaze: gets close, lights its fuse, and goes off six seconds later.
  fascinate: { family:'Fascinate Inline', weight:'400', style:'normal', colour:0x2ea3c9,
            hp:2.5, damage:1.0, speed:1.05, kamikaze:true },
  // Only ever arrives as a capital, and keeps producing lowercase copies of itself.
  fredericka: { family:'Fredericka the Great', weight:'400', style:'normal', colour:0x3f6fd8, boost:0.025,
            hp:1.3, damage:1.0, speed:0.95, spawner:true, adultOnly:true },
  // The plain one.
  roboto: { family:'Roboto', weight:'700', style:'normal', colour:0xb0703e,
            hp:1.0, damage:1.0, speed:1.0 },
};

function rTypeId(font, upper){ return 'R_' + font + '_' + (upper ? 'U' : 'L'); }

function buildRTypes(){
  const out = {};
  for(const fk in R_FONTS){
    const f = R_FONTS[fk];
    for(const ak of ['U','L']){
      const a = R_AGES[ak], upper = ak === 'U';
      const id = rTypeId(fk, upper);
      const attack = a.attack*(f.attackTime||1);
      out[id] = {
        id, font:fk, upper,
        glyph:{ char: upper ? 'R' : 'r', family:f.family, weight:f.weight, style:f.style, boost:f.boost||0 },
        tint: R_BLACK, eliteTint: f.colour,
        static:true, noVoice:true, cols:1, rows:1,
        anims:{
          walkToward:{ startRow:0, frames:4, duration:a.walk/(f.speed||1) },
          walkAway:  { startRow:0, frames:4, duration:a.walk/(f.speed||1) },
          attack:    { startRow:0, frames:8, duration:attack },
          death:     { startRow:0, frames:8, duration:0.55 },
        },
        footstepFrames:[1, 3], footstepVolume:a.footstep*(f.footstep||1),
        heightMult:a.height*(f.height||1), widthStretch:1.0,
        hitboxWidthFraction:0.62, headHeightFraction:0.28,
        hpMult:a.hp*f.hp, speedMult:a.speed*f.speed, damageMult:a.damage*f.damage,
        rewardMult: Math.max(0.4, a.hp*f.hp*0.6),
        swarmSize: upper ? null : [R_CHILD_PACK, R_CHILD_PACK],
        wander: upper ? 0 : 0.35,
        attackDamageFrame:6,
        attackSpeedMult: f.attackSpeedMult !== undefined ? f.attackSpeedMult : 0.8,
        attackRange: f.ranged ? f.range*a.range : undefined,
        rangedMine: f.ranged === 'mine',
        hops: !!f.hops, kamikaze: !!f.kamikaze, spawner: !!f.spawner && upper, adultOnly: !!f.adultOnly,
        deathExplosion: f.deathExplosion || null, slowField:null,
        // Only the boss's sentences bring these in (spawnCost 0 keeps them out of the
        // director's ordinary picks). What they take from the budget is R_SPAWN_COST_*.
        unlockMin:0, spawnCost: R_IN_NORMAL_WAVES ? 1.5 : 0,
      };
    }
  }
  return out;
}
Object.assign(ENEMY_TYPES, buildRTypes());
const DEFAULT_ENEMY_TYPE = 'TrajeA';

// Sun light-travel direction, converted from the 3ds Max (-0.29, 0.222, -0.916) Z-up vector
// to three.js's Y-up convention via the same (x,y,z) -> (x,z,-y) mapping used for the
// FBX/glTF export pipeline elsewhere in this project.
const SUN_DIRECTION = new THREE.Vector3(-0.29, -0.916, -0.222).normalize();

// =================================================================
// NAV NODES — no longer used by pathfinding. The flow field solves routing directly from the
// collision mesh, so hand-placed waypoints aren't needed. Kept only because the capture UI
// still writes here and the coordinates are handy reference points; safe to empty out.
// =================================================================
const NAV_NODES = [
  { id:'node1', x:-47.65, z:-9.52 },
  { id:'node2', x:-59.4, z:-13.85 },
  { id:'node3', x:-92.57, z:-33.51 },
  { id:'node4', x:-124.56, z:-56.6 },
  { id:'node5', x:-95.94, z:-89.75 },
  { id:'node6', x:-67.17, z:-70.69 },
  { id:'node7', x:-40.85, z:-56.42 },
  { id:'node8', x:-27.44, z:-97.52 },
  { id:'node9', x:-11.12, z:-90.03 },
  { id:'node10', x:-18.78, z:-70.51 },
  { id:'node11', x:-46.6, z:-106.3 },
  { id:'node12', x:-75.44, z:-115.22 },
  { id:'node13', x:-58.96, z:-133.03 },
  { id:'node14', x:-36.39, z:-125.29 },
  { id:'node15', x:-0.38, z:-112.09 },
  { id:'node16', x:12.87, z:-146.75 },
  { id:'node17', x:65.03, z:-132.94 },
  { id:'node18', x:74.21, z:-177.54 },
  { id:'node19', x:-20.48, z:-196.06 },
  { id:'node20', x:-44.85, z:-152.98 },
  { id:'node21', x:101.66, z:-124.21 },
  { id:'node22', x:138.58, z:-112.57 },
  { id:'node23', x:160.07, z:-194.01 },
  { id:'node24', x:127.92, z:-197.67 },
  { id:'node25', x:81.29, z:-196.03 },
  { id:'node26', x:74.87, z:-177.31 },
  { id:'node27', x:-3.97, z:-227.91 },
  { id:'node28', x:127.08, z:-92.95 },
  { id:'node29', x:112.6, z:-55.91 },
  { id:'node30', x:107.2, z:-32.89 },
  { id:'node31', x:128.02, z:-25.23 },
  { id:'node32', x:139.84, z:-39.47 },
  { id:'node33', x:182.17, z:-81.03 },
  { id:'node34', x:205.13, z:-108.69 },
  { id:'node35', x:146.46, z:-11.86 },
  { id:'node36', x:187.95, z:12.54 },
  { id:'node37', x:202.53, z:41.19 },
  { id:'node38', x:200.39, z:79.06 },
  { id:'node39', x:191.41, z:121.78 },
  { id:'node40', x:207.08, z:151.44 },
  { id:'node41', x:194.85, z:179.41 },
  { id:'node42', x:232.32, z:169.87 },
  { id:'node43', x:178.53, z:109.12 },
  { id:'node44', x:164.05, z:95.32 },
  { id:'node45', x:146.88, z:83.98 },
  { id:'node46', x:122.66, z:75.43 },
  { id:'node47', x:107.64, z:71.47 },
  { id:'node48', x:77.81, z:87.76 },
  { id:'node49', x:81.01, z:115.5 },
  { id:'node50', x:64.72, z:147.37 },
  { id:'node51', x:70.23, z:90.83 },
  { id:'node52', x:29.48, z:84.15 },
  { id:'node53', x:16.76, z:100.55 },
  { id:'node54', x:6.47, z:123.22 },
  { id:'node55', x:4.22, z:72.57 },
  { id:'node56', x:-21.61, z:112.98 },
  { id:'node57', x:5.77, z:68.45 },
  { id:'node58', x:-10.8, z:58.69 },
  { id:'node59', x:-47.81, z:26.35 },
  { id:'node60', x:-74.88, z:24.03 },
  { id:'node61', x:-111.55, z:0.84 },
  { id:'node62', x:-152.73, z:-18.9 },
  { id:'node63', x:-163.51, z:8.91 },
  { id:'node64', x:-59, z:13.74 },
  { id:'node65', x:-48.41, z:25.06 },
];

const ALL_WEAPONS = [
  // 0 — melee, permanently occupies slot 0 and cannot be levelled or dropped.
  { name:'PUÑOS', type:'melee', dmg:34, fireRate:0.45, mag:1, reserveMax:0, cost:0, ammoCost:0,
    meleeRange:2.6, meleeArc:70, noAmmo:true, noLevel:true, singleTarget:true },
  // 1 — the starting firearm, unchanged from the old pistol.
  { name:'PISTOLA DE PLOMOS', type:'hitscan', dmg:26, fireRate:0.35, mag:12, reserveMax:72, cost:0, ammoCost:0,
    spread:0.010, pellets:1 },
  // 2 — the hunter cousin's stock: slow, precise, heavy.
  { name:'ESCOPETILLA DE PLOMOS', type:'hitscan', dmg:88, fireRate:1.24, mag:5, reserveMax:40, cost:1400, ammoCost:250,
    spread:0.004, pellets:1 },
  // 3 — fast, weak, ricochets between guests.
  { name:'METRALLETA DE BALINES', type:'chain', dmg:8, fireRate:0.14, mag:30, reserveMax:180, cost:900, ammoCost:180,
    // chainCount is the TOTAL number of guests a pellet touches, not the number of bounces:
    // 3 here means the primary hit plus 2 ricochets.
    chainCount:3, chainRadius:6.5 },
  // 4 — held to blow a stream; see the soap/breath handling in tryShoot().
  // Homing gives it a role as a low-skill, low-aim option; the base damage is up but its
  // per-level growth is down, since COVID already makes the evolved version very strong.
  { name:'VARITA DE BURBUJAS', type:'bubble', dmg:10, fireRate:0.12, mag:60, reserveMax:240,
    bubbleSpeed:11, bubbleLife:6, bubbleRadius:0.55,
    homingRange:3.0, homingStrength:3.4 },
  // 5 — bait. Shared distraction budget, drains faster the bigger the crowd.
  { name:'JAMÓN IBÉRICO', type:'bait', dmg:0, fireRate:1.4, mag:1, reserveMax:5,
    launchSpeed:13, baitRadius:16, baitSeconds:40, cholesterolMult:1.35 },
  // 6 — the old grenade launcher, rethemed.
  { name:'PETARDOS', type:'grenade', dmg:55, fireRate:1.1, mag:2, reserveMax:10,
    launchSpeed:16, blastRadius:4.5, fuseDelay:0.35 },
  // 7 — puddle DoT.
  { name:'TEQUIFRESA', type:'puddle', dmg:0, fireRate:1.0, mag:2, reserveMax:16,
    launchSpeed:14, puddleRadius:3.4, puddleDuration:5, dps:31, puddleSlow:0.85 },   // 15% slower while standing in it
  // 8 — single heavy spread with hard knockback.
  // Crowd control first, damage second: everything inside the cone is shoved to its far edge.
  { name:'CAÑÓN DE CONFETTI', type:'cone', dmg:57, fireRate:1.15, mag:2, reserveMax:20,
    coneRange:5, coneAngle:42, knockback:1.1, knockbackBonus:2.0 },   // +2m beyond the cone's edge
  // 9 — continuous cone of particles: light DoT plus a slow.
  { name:'CAÑÓN DE CO2', type:'stream', dmg:0, fireRate:0.05, mag:120, reserveMax:480,
    streamSpeed:16, streamLife:1.1, streamRadius:0.5, streamGrow:2.6, streamDps:27, streamSlow:0.55 },
  // 10 — constant beam, ticks fast, doubles on the eyes.
  { name:'PUNTERO LÁSER', type:'beam', dmg:0, fireRate:0.05, mag:100, reserveMax:400,
    beamTick:0.05, beamDps:57, beamHeadMult:2.0, beamRange:60 },
  // 11 — melee upgrade from the party box; replaces the fists in slot 0.
  // Swinging costs stamina: with an arc, knockback and no ammo it otherwise kept every guest
  // permanently out of reach for free. Run dry and it still cuts, but nothing gets pushed —
  // and you can't sprint away either.
  { name:'ESPADA DE TARTA', type:'melee', dmg:72, fireRate:0.5, mag:1, reserveMax:0,
    meleeRange:3.2, meleeArc:85, noAmmo:true, windDmg:0.45, windSpeed:26, windRange:14,
    staminaCost:0.3 },
];
// Weapons that live in the melee slot (slot 0) rather than the three carry slots.
const MELEE_INDICES = [0, 11];
const FISTS_INDEX = 0;
const STARTER_INDEX = 1;
const SPECIAL_INDICES = [4,5,6,7,8,9,10,11];  // party-box pool (11 is the melee upgrade)
// The confetti cannon was here too, but it has no `cost`, so the station priced it as NaN and
// buying it turned the player's money into NaN — which then compared as "enough" for anything.
const STATION_INDICES = [2,3];                 // wall-buy stock: the cousin's rifle, the BB gun

// Stat icons live in Stats/ alongside the weapon icons; `icon` is the filename without the
// extension. Names are Spanish to match the art.
const STATS_DIR = './Stats/';
// =================================================================
// STAT EVOLUTIONS
// A stat at its top level can be evolved once, from the level-up screen, the same way a
// weapon can. Each adds a perk rather than more of the same number. Names and descriptions
// are in i18n.js under se.<key> and sed.<key>; the numbers live here.
// =================================================================
const STAT_EVOLUTIONS = {
  damage:        { icon:'DañoIcon' },              // Pura Inquina
  fireRate:      { icon:'CadenciaIcon' },          // Disparador Precoz
  moveSpeed:     { icon:'VelocidadMovimientoIcon' },// Petardo en el Culo
  maxHealth:     { icon:'VitalidadIcon' },         // Vitamina B12
  reloadSpeed:   { icon:'VelocidadRecargaIcon' },  // Dedillos Rápidos
  ammoCapacity:  { icon:'CapacidadMunicionIcon' }, // Cartuchos Catalanes
  armor:         { icon:'CodiciaIcon' },           // Pecholata
  xpMult:        { icon:'InteligenciaIcon' },      // Sabas
  critChance:    { icon:'PrecisionIcon' },         // Ojo de Halcón
  enemyIntensity:{ icon:'SedSangreIcon' },         // Pacto con Satán
};
// Pura Inquina: a damage multiplier per combo stage, ON TOP of the combo's own bonus (which
// already gives x1 / x1.15 / x1.30 / x1.45). Stacked, Loco ends up at about x2.2 and Demonio
// at x3.2 in total.
const PURA_INQUINA_MULT = [1, 1.15, 1.3, 1.5, 2];
const DISPARADOR_PRECOZ_CHANCE = 0.20;   // chance a shot fires twice (the second is free)
const PETARDO_SPRINT_DAMAGE = 0.8;       // damage taken while sprinting
const B12_REGEN_PER_MINUTE = 0.10;       // fraction of max health regained per minute
const DEDILLOS_DAMAGE = 1.25;            // after reloading an EMPTY magazine...
const DEDILLOS_TIME = 3;                 // ...for this many seconds
const CARTUCHOS_FREE_CHANCE = 0.15;      // chance a shot costs no ammo
const PECHOLATA_FRACTION = 0.25;         // shield, as a fraction of max health; refills each wave
const SABAS_DOUBLE_CHANCE = 0.20;        // chance a level-up is two levels
// Ojo de Halcón has no number of its own: a crit rolls the crit chance again, and if it
// succeeds the crit multiplier applies a second time.

const STATS = [
  { key:'damage',        name:'DAÑO',                   icon:'DañoIcon',                desc:'Daño de las armas',                     perLevel:0.10 },
  { key:'fireRate',      name:'CADENCIA',               icon:'CadenciaIcon',            desc:'Velocidad de disparo',                  perLevel:0.08 },
  { key:'moveSpeed',     name:'VELOCIDAD',              icon:'VelocidadMovimientoIcon', desc:'Velocidad de movimiento',               perLevel:0.06 },
  { key:'maxHealth',     name:'VITALIDAD',              icon:'VitalidadIcon',           desc:'Salud máxima (cura al elegirla)',       perLevel:20 },
  { key:'reloadSpeed',   name:'RECARGA',                icon:'VelocidadRecargaIcon',    desc:'Tiempo de recarga',                     perLevel:0.06 },
  { key:'ammoCapacity',  name:'MUNICIÓN',               icon:'CapacidadMunicionIcon',   desc:'Cargador y reserva (solo el tope)',     perLevel:0.15 },
  // Flat damage reduction. Still using the Codicia art until it has its own.
  { key:'armor',         name:'ARMADURA',               icon:'CodiciaIcon',             desc:'Reduce el daño recibido',               perLevel:0.06 },
  { key:'xpMult',        name:'INTELIGENCIA',           icon:'InteligenciaIcon',        desc:'XP por muerte',                         perLevel:0.12 },
  { key:'critChance',    name:'PRECISIÓN',              icon:'PrecisionIcon',           desc:'Probabilidad de crítico',               perLevel:0.05 },
  { key:'enemyIntensity',name:'SED DE SANGRE',          icon:'SedSangreIcon',           desc:'Más y más duros — mayor recompensa',    perLevel:1 },
];
// Skill rarity. Every stat card rolls one; it multiplies what that pick adds. Weights are
// relative chances. A colour of null means no frame.
const SKILL_RARITIES = [
  { key:'normal',    mult:1.00, weight:55, color:null },
  { key:'uncommon',  mult:1.25, weight:25, color:'#3fbf4a' },
  { key:'rare',      mult:1.50, weight:12, color:'#3a7bea' },
  { key:'epic',      mult:1.75, weight:6,  color:'#a24be0' },
  { key:'legendary', mult:2.00, weight:2,  color:'#e0302f' },
];
// Skills have no level cap, but a run only gets this many different ones: once you've picked
// four, the others stop being offered.
const SKILL_SLOT_LIMIT = 4;
// Times a skill must be picked before its evolution (STAT_EVOLUTIONS) is offered.
const STAT_EVOLVE_AT = 5;
// Killing a boss guest grants a special level-up: this many LEGENDARY cards, drawn from every
// skill rather than only the four you've chosen. Taking one doesn't use up a skill slot.
const SPECIAL_LEVELUP_CHOICES = 3;

// MYSTERY BOXES — one appears every MYSTERY_BOX_EVERY seconds somewhere on the map, to reward
// exploring. Walk into it for a random skill at a random rarity (better odds than a level-up;
// like the boss reward, any skill, and no slot used). Gone after MYSTERY_BOX_LIFETIME.
const MYSTERY_BOX_EVERY = 60;          // seconds
const MYSTERY_BOX_LIFETIME = 60;       // seconds before it vanishes
const MYSTERY_BOX_WARN = 15;           // seconds of blinking on the minimap before it goes
const MYSTERY_BOX_WALL_CLEARANCE = 1.5;// metres it keeps from any wall or drop
const MYSTERY_BOX_SCATTER = 6;         // metres it may wander from the nearest valid spot
const MYSTERY_BOX_MIN_DIST = 30;       // never this close to the player when it appears
// ...nor further than this, in a straight line: the streets make the walk a good deal longer,
// and it has to be reachable within its lifetime (walking is 7.5 m/s).
const MYSTERY_BOX_MAX_DIST = 200;
const MINIMAP_BOX_BLINK_MAX = 6;       // flashes a second at the very end (from 1.5)
const MYSTERY_BOX_PICKUP_RADIUS = 1.6; // metres
// Rarity odds for a box's skill: no normals, and much more of the good stuff.
const MYSTERY_BOX_RARITY_WEIGHTS = { normal:0, uncommon:45, rare:32, epic:16, legendary:7 };

// Critical hits are a flat multiplier now: the old BRUTALITY stat only paid off once
// PRECISIÓN had been taken, which made it a trap pick most of the time.
const CRIT_MULTIPLIER = 1.5;

const BASE_LEVEL_TABLES = {
  // Index 0 (fists) has no table: it never levels.
  // Pistol and rifle can't hit crowds, so they scale harder on damage than anything else.
  1: [ {stat:'damage',amount:0.25,label:'+25% damage'}, {stat:'damage',amount:0.25,label:'+25% damage'},
       {stat:'ammo',amount:0.25,label:'+25% ammo capacity'}, {stat:'damage',amount:0.25,label:'+25% damage'} ],
  2: [ {stat:'damage',amount:0.25,label:'+25% damage'}, {stat:'fireRate',amount:0.10,label:'+10% fire rate'},
       {stat:'ammo',amount:0.25,label:'+25% ammo capacity'}, {stat:'damage',amount:0.25,label:'+25% damage'} ],
  3: [ {stat:'fireRate',amount:0.10,label:'+10% fire rate'}, {stat:'bounce',amount:1,label:'+1 ricochet'},
       {stat:'ammo',amount:0.30,label:'+30% ammo capacity'}, {stat:'damage',amount:0.15,label:'+15% damage'} ],
  4: [ {stat:'damage',amount:0.10,label:'+10% bubble damage'}, {stat:'duration',amount:0.20,label:'+20% bubble life'},
       {stat:'ammo',amount:0.25,label:'+25% soap'}, {stat:'radius',amount:0.15,label:'+15% bubble size'} ],
  5: [ {stat:'duration',amount:0.20,label:'+20% jamón (more seconds)'}, {stat:'radius',amount:0.15,label:'+15% lure radius'},
       {stat:'ammo',amount:0.25,label:'+1 tray capacity'}, {stat:'duration',amount:0.20,label:'+20% jamón' } ],
  6: [ {stat:'damage',amount:0.20,label:'+20% damage'}, {stat:'radius',amount:0.15,label:'+15% blast radius'},
       {stat:'damage',amount:0.20,label:'+20% damage'}, {stat:'radius',amount:0.15,label:'+15% blast radius'} ],
  7: [ {stat:'dot',amount:0.20,label:'+20% puddle damage'}, {stat:'radius',amount:0.15,label:'+15% puddle radius'},
       {stat:'duration',amount:0.20,label:'+20% puddle duration'}, {stat:'dot',amount:0.20,label:'+20% puddle damage'} ],
  8: [ {stat:'radius',amount:0.14,label:'+14% cone range'}, {stat:'knockback',amount:0.25,label:'+25% knockback'},
       {stat:'ammo',amount:0.25,label:'+25% ammo capacity'}, {stat:'radius',amount:0.14,label:'+14% cone range'} ],
  9: [ {stat:'dot',amount:0.20,label:'+20% stream damage'}, {stat:'radius',amount:0.15,label:'+15% cone width'},
       {stat:'duration',amount:0.18,label:'+18% reach'}, {stat:'dot',amount:0.20,label:'+20% stream damage'} ],
  10:[ {stat:'dot',amount:0.20,label:'+20% laser damage'}, {stat:'ammo',amount:0.25,label:'+25% charge'},
       {stat:'dot',amount:0.20,label:'+20% laser damage'}, {stat:'ammo',amount:0.25,label:'+25% charge'} ],
  11:[ {stat:'damage',amount:0.18,label:'+18% damage'}, {stat:'fireRate',amount:0.12,label:'+12% swing speed'},
       {stat:'damage',amount:0.18,label:'+18% damage'}, {stat:'radius',amount:0.15,label:'+15% reach'} ],
};

const EVOLUTIONS = {
  // bigDamage is +25% (plain damage is +15%): single-target guns need to keep up late.
  1:  { name:'PISTOLAS GEMELAS', rotation:['bigDamage','fireRate','bigDamage','ammo'] },   // dual wield
  2:  { name:'RIFLE PERFORANTE',  rotation:['bigDamage','pierceCount','bigDamage','ammo'] },
  3:  { name:'METRALLETA AUTOMÁTICA', rotation:['damage','bounce','fireRate','ammo'] },
  4:  { name:'PACIENTE CERO',     rotation:['infectChance','coughDamage','coughSpread'] },
  5:  { name:'JAMÓN EXPLOSIVO',   rotation:['radius','damage','duration'] },
  6:  { name:'TRACA',             rotation:['subCount','damage','radius'] },
  7:  { name:'GARRAFÓN',          rotation:['dot','radius','duration'] },
  8:  { name:'FIESTA TOTAL',      rotation:['radius','knockback','radius'] },
  9:  { name:'LANZALLAMAS',       rotation:['burnDamage','burnDuration','radius'] },
  10: { name:'LÁSER QUIRÚRGICO',  rotation:['damage','explosionDamage','explosionRadius'] },
  11: { name:'ESPADA DEL BANQUETE', rotation:['damage','windDamage','windRange'] },
};
const EVO_KEY_LABELS = {
  pierceCount:'+1 enemy pierced', bounce:'+1 ricochet', knockback:'+knockback',
  infectChance:'+infection chance', coughDamage:'+cough damage', coughSpread:'+spread chance',
  burnDamage:'+burn damage', burnDuration:'+burn duration',
  windDamage:'+wind slash damage', windRange:'+wind slash range',
  coneDamage:'+cone damage', coneDot:'+cone DoT', coneDuration:'+cone duration', coneRadius:'+cone radius',
  damage:'+damage', ammo:'+ammo capacity', spread:'+spread', fireRate:'+fire rate',
  critBonus:'+headshot crit chance', explosionDamage:'+headshot explosion damage', explosionRadius:'+explosion radius',
  radius:'+radius', subCount:'+1 sub-bomb', initialSpread:'+1 initial branch',
  dot:'+damage', duration:'+duration', incrementPercent:'+per-hit damage bonus',
};

// =================================================================
// STATE
// =================================================================
let scene, camera, renderer, clock;
let renderTarget, quadScene, quadCamera, quadMesh, quadMaterial;
let skyMesh, skyMaterial;
let collisionMeshes = [];
let environmentMeshes = [];
let stationMarkers = []; // { core, group, weaponIndex, pos, spinPhase }
let boxCore = null, boxPos = null;
let trajectoryMarker = null;
let zombies = [];
let projectiles = [];
let puddles = [];
let vortexFields = [];
let blackHoles = [];
let damageNumbers = [];
let drops = [];
let flashLight;
let zombieSpriteTexture = null;
let dropTexture = null;          // TrajeA's sheet; kept for the Guitarrista fallback
const enemyTextures = {};               // enemy type id -> THREE.Texture
const enemyMaskTextures = {};           // enemy type id -> dress mask, where one exists
let guitarristaSpriteTexture = null;
let navGridFine = null, navGridCoarse = null, levelMaxY = 10;
let sunLight = null, ambientLight = null, levelBox = null;
let minimapTransform = null, minimapCanvasEl = null, minimapCtx = null, minimapBgCanvas = null;
// The map is drawn this many times the size of its HUD cell and clipped to it, with the
// player pinned at the centre — raising this zooms in without losing your bearings.
const MINIMAP_ZOOM = 2.5;
// Olive against the map's ochres; the blue used elsewhere disappeared into them.
const MINIMAP_PLAYER_COLOR = '#8fae3a';
const MINIMAP_PLAYER_OUTLINE = '#20180c';
const MINIMAP_PLAYER_RADIUS = 4;     // player dot, in canvas pixels
const MINIMAP_ENEMY_COLOR = '#e8434a';
const MINIMAP_ENEMY_EDGE_COLOR = '#a82f34';   // pinned to the rim: dimmer, so it reads as distant
const MINIMAP_ENEMY_SIZE = 5;        // enemy square, in canvas pixels
// Vision cone: matches the camera's horizontal field of view.
const MINIMAP_CONE_RADIUS = 46;
const MINIMAP_CONE_BLOCK = 3;        // block size of the cone, matching the map's pixel feel
// The player's own green at a flat alpha — same hue as the marker, so the two read as one
// piece of UI rather than a marker plus a separate glow.
const MINIMAP_CONE_COLOR = 'rgba(143,174,58,0.30)';
const MINIMAP_GUITAR_COLOR = '#ffc46b';
// Mystery boxes: bigger than an enemy and in their own colour. They pop in large, blink, and
// settle; in their last seconds they blink faster and faster.
const MINIMAP_BOX_COLOR = '#c58cff';
const MINIMAP_BOX_OUTLINE = '#20180c';
const MINIMAP_BOX_SIZE = 8;
const MINIMAP_BOX_POP_SIZE = 18;
const MINIMAP_BOX_POP_TIME = 1.4;      // seconds the arrival pop lasts
const MINIMAP_V_FLIP = false; // flip if markers end up vertically mirrored vs. the real map
let currentInteractable = null;
let pendingSwapTarget = null;
let boxState = 'idle';
let feetY = 0;
let playerVelY = 0;
let playerAirborne = 0;
// Game time: advances only while actually playing. Pickup lifetimes and buffs are measured
// against this rather than the wall clock, which kept running through pause, level-up and the
// B menu — so a 20s buff could expire while you were reading upgrade cards.
let gameTime = 0;
let playerStamina = 10;      // set from PLAYER_STAMINA_MAX at init
let playerExhausted = false;
let playerStart = null;
let playerJumping = false;    // true from take-off until landing
let playerJumpQueued = false; // Space pressed; consumed by the next movement update
// Where a run starts, and which way you face: PLAYER_SPAWN_TURN_DEG to the right of the
// guitarist, so he's in view just off-centre.
const PLAYER_SPAWN = { x: 80.94, z: 53.08 };
const PLAYER_SPAWN_TURN_DEG = 10;

let audioCtx = null, masterGain = null, muted = false;
let isLocked = false;
let euler = new THREE.Euler(0,0,0,'YXZ');
let gameState = 'loading'; // loading | menu | playing | paused | settings | levelup | swap | gameover
const keys = {};
let mouseDown = false;
const raycaster = new THREE.Raycaster();

// Single source of truth for the look. The panel's controls, the RESET button and the values
// the game boots with all read from here — previously these were duplicated across config,
// the reset handler and the HTML input attributes, which is how they drifted out of sync.
// Largest per-event mouse delta we'll act on, in raw movement units. Normal movement is well
// under this; only coalesced bursts after a stall exceed it.
// First-person weapon shading. One ray toward the sun, this often, decides whether the
// weapon is lit or shaded; the rest is a fade between the scene's ambient and sun colours.
const SHADE_CHECK_INTERVAL = 0.12;   // seconds between rays
const SHADE_RAY_LENGTH = 80;         // metres to look for something blocking the sun
const SHADE_FADE_TIME = 0.25;        // seconds to cross-fade in or out of shade
const SHADE_MIN_BRIGHT = 0.55;       // how dark the weapon gets in full shade

const MOUSE_DELTA_CAP = 120;
// Low-res columns to aim for when pixel size is automatic. ~440 reproduces 6px at 2540 wide
// and gives 4px at 1920, keeping the look consistent between the two.
const PIXEL_TARGET_COLUMNS = 440;

const DEFAULT_SETTINGS = {
  mouseSensitivity:0.0022,   // the slider's midpoint; see SENSITIVITY_RANGE
  faceAnimSpeed:1.0,   // global multiplier for tuning the portrait's animation speed live
  brightness:0, contrast:0, hue:0, saturation:1, tintR:1, tintG:1, tintB:1, pixelSize:6, lutStrength:1,
  autoPixel:true,    // derive pixel size from screen width (see PIXEL_TARGET_COLUMNS)
  colorDepth:8,   // 4 / 8 / 16 / 24 — note the renderer itself is 24-bit, so 24 = no quantisation
  skyColor:'#3a5f8a', horizonColor:'#ccf0ff', horizonSharpness:2.0,
  sunColor:'#fff2df', sunIntensity:1.1, ambientColor:'#4a5a78', ambientIntensity:0.7,
  contactShadowColor:'#000000', contactShadowOpacity:0.45,
};
const settings = Object.assign({}, DEFAULT_SETTINGS);

function createDefaultMods(){
  return {
    dmgMult:1, ammoMult:1, fireRateMult:1, spreadMult:1, bounceBonus:0,
    radiusMult:1, durationMult:1, dpsMult:1, pierceFalloffAdd:0, pelletBonus:0, noReload:false,
    coneDamage:0, coneDot:0, coneDuration:0, coneRadius:0,
    critBonus:0, explosionDamage:0, explosionRadius:0,
    subCount:0, initialSpread:0, evoDamage:0, evolvedBaseDamage:0, incrementPercent:0,
    // wedding roster
    pierceCount:0, knockbackMult:1, infectChance:0, coughDamage:0, coughSpread:0,
    burnDamage:0, burnDuration:0, windDamage:0, windRange:0, novaRadius:0,
  };
}

const player = {
  health: 100, maxHealth: 100, money: 0, kills: 0,
  slots: [FISTS_INDEX, STARTER_INDEX, null, null],   // slot 0 is the melee slot and is never empty
  ammoByWeapon: { 0: {mag:1, reserve:0}, 1: {mag:12, reserve:72} },  // slot 0 is melee: a placeholder record keeps every ammo lookup valid
  currentWeapon: STARTER_INDEX,
  reloading: false, reloadUntil: 0, lastReloadStart: 0, lastShotTime: -999,
  skillSlots: [],       // skills chosen through ordinary level-ups: the run's SKILL_SLOT_LIMIT
  pendingSpecial: 0,    // boss-guest rewards waiting to be shown
  stats: {},            // stat key -> times picked
  statValues: {},       // stat key -> accumulated value (rarity makes each pick worth a different amount)
  level: 1, xp: 0, xpToNext: 0, pendingLevelUps: 0, rerollCost: 50,
  weaponLevel: { 1:1 }, weaponEvolved: { 1:false }, weaponEvoLevel: {}, weaponMods: { 0: createDefaultMods(), 1: createDefaultMods() },
  burstState: {}, doubleUntil: 0, instakillUntil: 0,
  points: 0,   // score: unlike money, never spent, so it stands as a record of the run
  statEvolved: {},       // stat key -> true once evolved
  shield: 0,             // Pecholata's coraza
  quickHandsUntil: 0,    // Dedillos Rápidos' damage window, in game time
  reloadFromEmpty: false,
};


const el = id => document.getElementById(id);
const waveNumEl = el('waveNum'), moneyNumEl = el('moneyNum'), levelNumEl = el('levelNum');
const xpBarInnerEl = el('xpBarInner'), statRowsEl = el('statRows'), waveBannerEl = el('waveBanner');
const damageFlashEl = el('damageFlash'), lowHealthPulseEl = el('lowHealthPulse');
const interactPromptEl = el('interactPrompt'), spreadRingEl = el('spreadRing'), doubleBadgeEl = el('doubleBadge');
const startOverlay = el('startOverlay'), pauseOverlay = el('pauseOverlay'), gameOverOverlay = el('gameOverOverlay');
const loadingFill = el('loadingFill'), loadingLabel = el('loadingLabel'), startBtn = el('startBtn');
const levelUpEl = el('levelUp'), levelUpCardsEl = el('levelUpCards'), rerollBtnEl = el('rerollBtn');
const swapMenuEl = el('swapMenu'), swapCardsEl = el('swapCards'), debugPanelEl = el('debugPanel');

// =================================================================

// =================================================================
// AUDIO / GUITARRISTA
// =================================================================
const AUDIO_EXT = 'ogg';

// The Guitarrista: a hireable NPC musician. Folder layout mirrors the enemies:
//   ./Audio/Guitarrista/Canciones/<file>.ogg      music tracks
//   ./Audio/Guitarrista/Quejas/Guitarrista_Quejas_<N>.ogg      complaints when shot
//   ./Audio/Guitarrista/Quejas/Guitarrista_Quejas_Quiebrodeguitarra.ogg   the broken-chord sting
//   ./Audio/Guitarrista/Felicitaciones/Guitarrista_Felicitaciones_<N>.ogg  after a wave clear
//   ./Audio/Guitarrista/Insultos/Guitarrista_Insultos_<N>.ogg   when dismissed
//
// A browser can't list a directory, so the tracklist has to be declared here rather than
// discovered automatically. Add one line per song: `file` is the filename without extension,
// `title` is what shows in the HUD while it plays.
// `file` must match the filename on disk EXACTLY (minus the extension). These use spaces, not
// underscores — the code percent-encodes them for the URL, so spaces and accents are fine.
// `file` must match the filename on disk EXACTLY (minus the .ogg). Spaces and accents are
// fine — the URL is percent-encoded before the request. `title` is what the HUD shows.
// `file` must match the filename on disk EXACTLY (minus the .ogg). Spaces and accents are
// fine — the URL is percent-encoded before the request. `title` is what the HUD shows.
const GUITARRISTA_TRACKS = [
  { file:'Sombras de Jaén',       title:'Sombras de Jaén' },
  { file:'Tango Down',            title:'Tango Down' },
  { file:'Caricias de Arena',     title:'Caricias de Arena' },
  { file:'Taranta Allegra',       title:'Taranta Allegra' },
  { file:'Novalbos y Nogales',    title:'Novalbos y Nogales' },
  { file:'Bossa en Okinawa',      title:'Bossa en Okinawa' },
  { file:'Y después Japón',       title:'Y después Japón' },
  { file:'Helmántica',            title:'Helmántica' },
  { file:'Tarumba',               title:'Tarumba' },
  { file:'Corazón de Hormigón',   title:'Corazón de Hormigón' },
  { file:'Alhambra Roja',         title:'Alhambra Roja' },
  { file:'Veinticuatro de Abril', title:'Veinticuatro de Abril' },
];
// Folder names are case-sensitive once deployed (Linux servers) even though Windows treats
// them as interchangeable — a folder called 'canciones' will 404 when the code asks for
// 'Canciones'. Set these to match exactly what is on disk.
const GUITARRISTA_FOLDER_CANCIONES = 'Canciones';

// Boss music. When the R rises, the guitarist breaks off whatever he's playing and switches
// to these; when it falls, he goes back to his normal set. To add songs:
//   1. put the .ogg files in   Audio/Guitarrista/Boss/
//   2. list each one below as  { file:'Name_Without_Extension', title:'Shown title' },
// While this list is empty he simply keeps playing his normal songs through the fight.
// A file named with underscores instead of spaces (Erre_que_Erre.ogg) is found too.
const GUITARRISTA_FOLDER_BOSS = 'Boss';
const GUITARRISTA_BOSS_TRACKS = [
  { file:'Ritmo Desgarrado',          title:'Ritmo Desgarrado' },
  { file:'Arrepentimiento Repentino', title:'Arrepentimiento Repentino' },
  { file:'Erre que Erre',             title:'Erre que Erre' },
  { file:'Redneck Rivalry',           title:'Redneck Rivalry' },
  { file:'Rim Fandango',              title:'Rim Fandango' },
  { file:'Ramón Rabioso',             title:'Ramón Rabioso' },
];
const GUITARRISTA_QUEJAS_COUNT = 5;          // numbered complaint files (the sting below is separate)
const GUITARRISTA_BREAK_CLIP = 'Guitarrista_Quejas_Quiebrodeguitarra';
const GUITARRISTA_FELICITACIONES_COUNT = 4;   // four files on disk
const GUITARRISTA_INSULTOS_COUNT = 5;

// Guitarrista spritesheet: 2048x2048, 8 columns x 4 rows, each frame 256x512.
// Unlike TrajeA's one-row-per-animation layout, each of his animations is 16 frames spanning
// TWO rows: rows 0-1 walk toward the camera, rows 2-3 walk away.
const GUITARRISTA_SPRITE_COLS = 8;
const GUITARRISTA_SPRITE_ROWS = 4;
const GUITARRISTA_ANIM_FRAMES = 16;          // frames per animation (two rows of eight)
const GUITARRISTA_ANIM_DURATION = 1.5;       // seconds for one full loop
// The art was squeezed to fit the cell, so widen it back out. A 256x512 frame is 1:2; at 1.1
// this renders it as roughly 1:1.8. (Note 1:2.2 would be *narrower* than the source, not wider.)
const GUITARRISTA_WIDTH_STRETCH = 1.1;
let GUITARRISTA_HIRE_COST = 50;
const GUITARRISTA_FOLLOW_RADIUS = 10;        // metres — hangs back once this close
// Metres at which the music fades to nothing. Wider once he's hired, since he's meant to be
// your travelling companion rather than a landmark you stumble across.
// His speaking voice carries less far than his guitar, which is the point of having him
// follow you at all.
const GUITARRISTA_VOICE_FALLOFF = 35;
const GUITARRISTA_HEAR_RADIUS_IDLE = 60;     // not hired (2x the original 30m)
const GUITARRISTA_HEAR_RADIUS_HIRED = 90;    // hired (3x the original 30m)
// Exponent on the distance falloff. 1 = linear. The previous value was effectively 2, which
// meant half the radius gave only a quarter of the volume — a large part of why he sounded
// audible only up close. Raise it above 1 if you want the fade to bite sooner.
const GUITARRISTA_MUSIC_FALLOFF_EXP = 1.0;
const GUITARRISTA_MUSIC_VOLUME = 0.55;       // gain when standing right next to him
const GUITARRISTA_SKIP_DELAY = 2.0;          // seconds between being shot and the next song
const GUITARRISTA_DISMISS_HITS = 3;          // hits within the window below to send him home
const GUITARRISTA_DISMISS_WINDOW = 2.0;      // seconds
const GUITARRISTA_SPEED = 10.5;              // metres/sec while following (1.5x, so he keeps up)
// Fixed home spot. Leave null to have him placed on a random valid floor point at load; set
// to {x:.., z:..} (use COPY POSITION in the settings panel) to pin him somewhere specific.
const GUITARRISTA_HOME = { x: 106.58, z: 61.34 };

// =================================================================
// FACE HUD
// The sheet is 2048x1664: a 16x13 grid of 128x128 frames, 200 used and 8 spare.
// FACE_LAYOUT is the sheet's contents in order — [name, frameCount, fps]. Start indices are
// derived from it at load, so the numbers below are the only thing to edit when the art
// changes. fps values are first guesses; tune them live with the Face Anim Speed slider in
// the settings panel, then bake the ones you like back in here.
// =================================================================
const FACE_TEXTURE = './SabasHealthy.png';
const FACE_COLS = 16, FACE_ROWS = 13;
const FACE_DEFAULT_FPS = 12;

const FACE_LAYOUT = [
  // name              frames  fps
  ['serious.blink',        2,  10],
  ['serious.idle1',       10,  12],
  ['serious.idle2',       18,  12],
  ['serious.idle3',        4,  10],

  ['hit1',                16,  14],
  ['hit2',                 8,  14],
  ['hit3',                 6,  14],
  ['hit4',                 6,  14],

  ['happy.blink',          2,  10],
  ['happy.idle1',          4,  12],
  ['happy.idle2',         12,  12],

  ['excited.blink',        2,  10],
  ['excited.idle1',       24,  15],
  ['excited.idle2',       12,  15],

  ['mad.blink',            2,  10],
  ['mad.idle1',           46,  18],
  ['mad.idle2',           26,  18],
];
const FACE_HIT_ANIMS = ['hit1','hit2','hit3','hit4'];

// Blink pacing, in seconds. Humans blink roughly every 2-8 seconds.
const FACE_BLINK_MIN = 2.5, FACE_BLINK_MAX = 6.0;
// Idle pacing, in seconds — averages the ~20s asked for.
const FACE_IDLE_MIN = 12, FACE_IDLE_MAX = 28;
// Breathing rate per mood, in cycles per second. 0.25Hz is 15 breaths a minute, i.e. resting.
const FACE_BOB_HZ = { serious:0.25, happy:0.40, excited:0.70, mad:0.95 };
const FACE_BOB_PIXELS = 5;   // vertical travel of the portrait, in canvas pixels
// Edge treatment for the portrait sheet. 'outline' turns the feathered band into a solid dark
// edge; 'cut' simply discards it. Either removes the white halo that partial alpha produces.
const FACE_EDGE_MODE = 'cut';
const FACE_ALPHA_CUTOFF = 0.6;      // at or above this, a pixel is fully opaque
const FACE_OUTLINE_MIN = 0.15;      // below this, a pixel is discarded entirely
const FACE_OUTLINE_COLOR = [42, 26, 14];   // dark brown

// =================================================================
// DRAFT MODE PATCH
// Applied over the tables above rather than written into them, so turning DRAFT_MODE off
// restores the original game exactly.
// =================================================================
if(DRAFT_MODE){
  // --- the fists become a real build path, evolving into the cake sword ---
  delete ALL_WEAPONS[FISTS_INDEX].noLevel;
  // What the fists become once evolved. No wind slash: the sword itself is already the payoff.
  // Fixed reach (no radius scaling), a 12% stamina bite per swing and only a nudge on hit:
  // it's a crowd tool, so it trades hitting power and shove for the sweep.
  ALL_WEAPONS[FISTS_INDEX].evolvedMelee = { meleeRange:3.2, meleeArc:85, singleTarget:false, fixedReach:true,
    staminaCost:SWORD_STAMINA_FRACTION*PLAYER_STAMINA_MAX, knockDist:SWORD_KNOCK_DIST, staggerTime:SWORD_STAGGER_TIME };
  BASE_LEVEL_TABLES[FISTS_INDEX] = [
    {stat:'damage',  amount:0.18, label:'+18% damage'},
    {stat:'fireRate',amount:0.10, label:'+10% swing speed'},
    {stat:'damage',  amount:0.18, label:'+18% damage'},
    {stat:'radius',  amount:0.12, label:'+12% reach'},
  ];
  EVOLUTIONS[FISTS_INDEX] = { name:'ESPADA DE TARTA', rotation:['damage','fireRate'] };

  // --- start with nothing but your hands; everything else is drafted ---
  player.slots = [FISTS_INDEX, null, null, null];
  player.weaponLevel = { [FISTS_INDEX]:1 };
  player.weaponEvolved = { [FISTS_INDEX]:false };
  player.weaponMods = { [FISTS_INDEX]: createDefaultMods() };
  player.ammoByWeapon = { [FISTS_INDEX]: {mag:1, reserve:0} };
  player.currentWeapon = FISTS_INDEX;

  // --- the guitarist plays for free; gold has little else to do now ---
  GUITARRISTA_HIRE_COST = 0;

  // The stations stay as ammo resupply (a real gold sink); the party box no longer hands out
  // weapons, so it isn't placed.
  DRAFT_STATION_AMMO_ONLY = true;
  DRAFT_DISABLE_BOX = true;
}

// =================================================================
// STARTING SNAPSHOT
// Taken once at load, after every patch above has been applied, so restarting a run can put
// the player back exactly as they began — no reload, and no risk of a field
// being missed because it was added later and nobody remembered to reset it.
// =================================================================
const INITIAL_PLAYER = JSON.parse(JSON.stringify(player));

// =================================================================
// RUN STATS AND SCORE
// =================================================================
// Score per kill is the enemy's worth times a combo multiplier that's much steeper than the
// gold one: killing fast and keeping the combo alive is what scores. The final score then
// multiplies by your pace (kills per minute of combat), so letting a wave gather to wipe it
// in one blast costs you: the clock runs the whole time they're alive.
const SCORE_PER_KILL = 10;
const SCORE_HEADSHOT_BONUS = 0.8;            // +80% for a headshot kill
const SCORE_COMBO_MULT = [1, 1.5, 2, 3, 4];  // by combo stage: serio, contento, eufórico, loco, demonio
const SCORE_PACE_REFERENCE = 10;             // kills per minute that counts as x1.00

// Which weapon gets the credit for damage being dealt right now. Set while a weapon fires,
// and stamped onto anything it leaves behind (puddles, bubbles, burns...) so damage dealt
// later still goes to the right weapon, even after you've switched.
let damageCredit = null;
function withCredit(source, fn){
  return function(){
    const prev = damageCredit; damageCredit = source;
    try{ return fn.apply(this, arguments); } finally { damageCredit = prev; }
  };
}

const runStats = { damageByWeapon:{}, combatTime:0, runTime:0 };
function resetRunStats(){
  runStats.damageByWeapon = {};
  runStats.combatTime = 0;
  runStats.runTime = 0;
}
