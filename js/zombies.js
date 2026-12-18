"use strict";
// ZOMBIES
// =================================================================
let billboardGeometry = null;
let blobShadowGeometry = null;
function getBillboardGeometry(){
  if(!billboardGeometry) billboardGeometry = new THREE.PlaneGeometry(1,1);
  return billboardGeometry;
}
function getBlobShadowGeometry(){
  if(!blobShadowGeometry) blobShadowGeometry = new THREE.CircleGeometry(0.5,16);
  return blobShadowGeometry;
}

// A flat plane manually rotated to face the camera around the vertical axis only (unlike
// THREE.Sprite, which always fully faces the camera on all axes and therefore could never
// show a side/back view). This is also what makes shadow casting/receiving possible at all —
// Sprite objects are excluded from three.js's shadow map pass entirely.
// The sprite sheet a definition draws from: its own, or another type's for a stand-in skin.
function enemyTexOf(def){ return enemyTextures[def.texKey || def.id]; }

function createZombieVisual(def, heightWorld, widthWorld){
  const group = new THREE.Group();
  // Each zombie needs its own Texture instance (not the shared source) since offset/repeat
  // drive its individual animation frame — cloning is cheap, it references the same
  // already-uploaded image data rather than duplicating it.
  const tex = enemyTexOf(def).clone();
  tex.needsUpdate = true;
  tex.repeat.set(1/def.cols, 1/def.rows);
  const first = def.anims.walkToward;
  tex.offset.set(0, 1-(first.startRow+1)/def.rows);
  // `tint` multiplies the sheet's colours, so several enemies can share one sprite sheet
  // until each has its own art. Leaving it white is a no-op.
  const mat = new THREE.MeshLambertMaterial({ map: tex, transparent:true, alphaTest:0.5,
    color: def.tint !== undefined ? def.tint : 0xffffff, side:THREE.DoubleSide });
  applyDressVariation(mat, def);
  const billboard = new THREE.Mesh(getBillboardGeometry(), mat);
  billboard.scale.set(widthWorld, heightWorld, 1);
  billboard.position.y = heightWorld/2; // group.position tracks feet; billboard is centered above it
  billboard.castShadow = true;
  billboard.frustumCulled = false;
  billboard.receiveShadow = true;
  group.add(billboard);

  const shadowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(settings.contactShadowColor), transparent:true,
    opacity: settings.contactShadowOpacity, depthWrite:false,
  });
  const blob = new THREE.Mesh(getBlobShadowGeometry(), shadowMat);
  blob.rotation.x = -Math.PI/2;
  blob.renderOrder = 1;
  group.add(blob);

  return { group, billboard, blob };
}

function isSpawnPointHidden(x,z){
  const camPos = camera.position;
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y=0; forward.normalize();
  const toPoint = new THREE.Vector3(x-camPos.x,0,z-camPos.z);
  const dist = toPoint.length();
  toPoint.normalize();
  const dot = THREE.MathUtils.clamp(forward.dot(toPoint),-1,1);
  const angle = Math.acos(dot);
  if(angle > THREE.MathUtils.degToRad(55)) return true;
  raycaster.set(camPos, toPoint);
  raycaster.far = dist-0.5;
  return raycaster.intersectObjects(environmentMeshes,false).length>0;
}

// Allowed spawn area: within SPAWN_MAX_DIST of where the player was SPAWN_ANCHOR_DELAY
// seconds ago, and never within SPAWN_MIN_DIST of where they are now. Moving into a corridor,
// the anchor lags behind, so new enemies keep arriving from the way you came rather than
// appearing ahead of you.
function spawnPointAllowed(x, z, anchor){
  const camPos = camera.position;
  if(Math.hypot(x-camPos.x, z-camPos.z) < SPAWN_MIN_DIST) return false;
  return Math.hypot(x-anchor.x, z-anchor.z) <= SPAWN_MAX_DIST;
}

function findSpawnPosition(){
  const camPos = camera.position;
  const anchor = (typeof spawnAnchor === 'function') ? spawnAnchor() : { x: camPos.x, z: camPos.z };

  // Preferred path: pick from the hand-authored spawn zones, restricted to the allowed area
  // and, where possible, out of the player's line of sight.
  if(spawnPoints && spawnPoints.length>0){
    const candidates = [];
    for(let i=0;i<spawnPoints.length;i++){
      const p = spawnPoints[i];
      if(spawnPointAllowed(p.x, p.z, anchor) && !isPositionBlocked(p.x,p.z)) candidates.push(p);
    }
    if(candidates.length>0){
      let fallback = null;
      for(let t=0;t<12;t++){
        const p = candidates[Math.floor(Math.random()*candidates.length)];
        if(fallback===null) fallback = p;
        if(isSpawnPointHidden(p.x,p.z)){
          const fy = getFloorY(p.x,p.z, levelMaxY);
          return new THREE.Vector3(p.x, fy!==null?fy:p.y, p.z);
        }
      }
      // Nothing hidden came up in a reasonable number of tries — use whatever we found.
      const fy = getFloorY(fallback.x, fallback.z, levelMaxY);
      return new THREE.Vector3(fallback.x, fy!==null?fy:fallback.y, fallback.z);
    }
    // No zone point in range (player far from any alleyway) — fall through to rings below.
  }

  // Fallback: sample around the anchor, honouring the same rules.
  for(let i=0;i<32;i++){
    const angle = Math.random()*Math.PI*2;
    const r = Math.sqrt(Math.random())*SPAWN_MAX_DIST;
    const x = anchor.x+Math.cos(angle)*r, z = anchor.z+Math.sin(angle)*r;
    if(!spawnPointAllowed(x, z, anchor)) continue;
    const fy = getFloorY(x,z, levelMaxY);
    if(fy===null) continue;
    if(isSpawnPointHidden(x,z)) return new THREE.Vector3(x,fy,z);
  }
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward); forward.y=0; forward.normalize();
  const x = camPos.x-forward.x*SPAWN_MIN_DIST, z = camPos.z-forward.z*SPAWN_MIN_DIST;
  const fy = getFloorY(x,z, levelMaxY);
  return new THREE.Vector3(x, fy!==null?fy:camPos.y-EYE_HEIGHT, z);
}

// Spawns one enemy, or a pack for types that arrive in groups. The director (director.js)
// decides what and how many.
// Counts the "fell out of the world" warnings so the console isn't flooded. It was used below
// without ever being declared, which would have thrown the first time an enemy was rescued.
let fellThroughWarnings = 0;

function spawnZombie(def, count){
  def = def || ENEMY_TYPES[DEFAULT_ENEMY_TYPE];
  if(!enemyTextures[def.id]) return;
  if(def.swarmSize){
    // One anchor for the whole pack, then each member scattered a short way from it — a swarm
    // should arrive as a group, not as a handful of strays from opposite ends of the map.
    const [lo,hi] = def.swarmSize;
    const n = count || (lo + Math.floor(Math.random()*(hi-lo+1)));
    const anchor = findSpawnPosition();
    for(let i=0;i<n;i++) spawnOneEnemy(def, clusterPointNear(anchor, SWARM_SPREAD));
    return;
  }
  spawnOneEnemy(def);
}

// A walkable spot within `spread` metres of the anchor, falling back to the anchor itself.
function clusterPointNear(anchor, spread){
  for(let tries=0; tries<10; tries++){
    const a = Math.random()*Math.PI*2, r = Math.sqrt(Math.random())*spread;
    const x = anchor.x + Math.cos(a)*r, z = anchor.z + Math.sin(a)*r;
    if(isPositionBlocked(x, z)) continue;
    const fy = getFloorY(x, z, anchor.y + 3);
    if(fy === null || Math.abs(fy - anchor.y) > 1.5) continue;   // not across a ledge
    return new THREE.Vector3(x, fy, z);
  }
  return anchor.clone();
}

function spawnOneEnemy(def, forcedPos, opts){
  def = enemySkinFor(def);       // children in suits when Infanticide is off
  if(!enemyTexOf(def)) return null;
  const pos = forcedPos || findSpawnPosition();

  const heightMult = 1 + (Math.random()-0.5)*ZOMBIE_HEIGHT_VARIATION;
  const zHeight = AVG_ZOMBIE_HEIGHT*def.heightMult*heightMult;
  const img = enemyTexOf(def).image;
  const frameAspect = img ? (img.width/def.cols)/(img.height/def.rows) : 0.5;
  // Width is based on the type's average height, not this individual's, so only height varies.
  const zWidth = AVG_ZOMBIE_HEIGHT*def.heightMult*frameAspect*def.widthStretch;
  // The hitbox fraction refers to the artwork, so it must not include the extra render stretch.
  const collisionRadius = (zWidth/def.widthStretch*def.hitboxWidthFraction)/2;

  const { group, billboard, blob } = createZombieVisual(def, zHeight, zWidth);
  group.position.copy(pos);
  scene.add(group);
  const blobRadius = collisionRadius*1.6;
  blob.scale.set(blobRadius, blobRadius, 1);
  blob.position.set(0, 0.02, 0);

  const intensity = statValue('enemyIntensity');
  // Difficulty climbs with the run clock (difficultyLevel, director.js), in the units the wave
  // number used to be.
  const lvl = difficultyLevel();
  const hpBase = (ENEMY_HP_BASE+lvl*ENEMY_HP_PER_WAVE)*(1+intensity*0.06)*def.hpMult;
  const speed = (1.5+Math.min(lvl*ENEMY_SPEED_PER_WAVE,ENEMY_SPEED_CAP)+Math.random()*0.35)*(1+intensity*0.06)*ZOMBIE_SPEED_MULT*def.speedMult;
  const firstAnim = def.anims.walkToward;
  const z = {
    def,
    group, billboard, blob, hp:hpBase, maxHp:hpBase, speed,
    dmg:(8+Math.min(lvl,10))*def.damageMult,
    spawnCost: def.spawnCost || 0,   // what it counts for against the director's cap
    lastAttack:-999, groanTimer:1+Math.random()*3,
    losTimer:Math.random()*0.3, hasLOS:false, unstickUntil:-999, unstickSign:1,
    flashTimer:0, flashActive:false, staggerTimer:0, dot:null, stain:null, periodicTickTimer:0,
    feetY: pos.y, velY: 0, airborne: 0, height:zHeight, width:zWidth, collisionRadius, facingAngle:0,
    animKey: ANIM_WALK_TOWARD, animFrame: 0,
    animTimer: Math.random()*(firstAnim.duration/firstAnim.frames),
    attacking: false, attackHitsDone: 0, movingToward: true, dying: false, deathAnimDone: false,
    explosionDone: false,
    calloutLastTime: -999, wasInCalloutRange: false,
    infected:false, immune:false, coughTimer:0, luredBy:null, damageTakenMult:1,
    slowUntil:-999, slowMult:1, streamUntil:-999, streamDps:0,
    burnUntil:-999, burnDps:0, drunkUntil:-999, pukeTimer:0,
    stuckCheckTimer: 1.5+Math.random()*0.4, stuckCheckPos: { x: pos.x, z: pos.z },
    wanderPhase: Math.random()*6.28, wanderSeed: Math.random(),
    glyphTipDir: Math.random() < 0.5 ? -1 : 1,
  };
  billboard.userData.zombieRef=z;
  zombies.push(z);
  return z;
}

// Infanticide toggled mid-run: the children already out there change clothes on the spot (the
// ones already dying finish as they are). Same height; the width, hitbox and sheet follow the
// new skin, and the animation restarts on the new sheet.
function reskinChildren(){
  for(const z of zombies){
    if(z.dying || !ENEMY_TYPES[z.def.id] || !KID_SUIT_SKINS[z.def.id]) continue;
    const def = enemySkinFor(ENEMY_TYPES[z.def.id]);
    if(def === z.def) continue;
    const src = enemyTexOf(def);
    if(!src) continue;
    const old = z.billboard.material.map;
    const tex = src.clone(); tex.needsUpdate = true;
    tex.repeat.set(1/def.cols, 1/def.rows);
    z.billboard.material.map = tex;
    z.billboard.material.needsUpdate = true;
    if(old) old.dispose();
    const img = src.image;
    const frameAspect = img ? (img.width/def.cols)/(img.height/def.rows) : 0.5;
    z.width = AVG_ZOMBIE_HEIGHT*def.heightMult*frameAspect*def.widthStretch;
    z.collisionRadius = (z.width/def.widthStretch*def.hitboxWidthFraction)/2;
    z.billboard.scale.x = z.width;
    const blobRadius = z.collisionRadius*1.6;
    z.blob.scale.set(blobRadius, blobRadius, 1);
    z.def = def;
    z.attacking = false;
    z.animKey = null;            // the animation driver starts again on the new sheet
    z.animFrame = 0;
  }
}

// Strongest slow field the player is standing in, as a speed multiplier (1 = unaffected).
// Fields don't stack: the worst one wins, so a crowd can't multiply the player to a standstill.
let playerSlowMult = 1;

function updateZombies(delta, elapsed){
  updateFlowField();
  playerSlowMult = 1; // one shared solve per frame at most, reused by every zombie below
  for(let i=zombies.length-1;i>=0;i--){
    const z = zombies[i];
    if(z.flashActive){
      z.flashTimer -= delta;
      if(z.flashTimer<=0){ z.flashActive=false; z.billboard.material.emissive.setHex(0x000000); }
    }
    if(z.dying) continue;
    if(z.staggerTimer>0){ z.staggerTimer -= delta; continue; }

    let pulled=false;
    for(const v of vortexFields){
      const vd = Math.hypot(z.group.position.x-v.pos.x, z.group.position.z-v.pos.z);
      if(vd<v.radius && vd>0.05){
        const nx=(v.pos.x-z.group.position.x)/vd, nz=(v.pos.z-z.group.position.z)/vd;
        z.group.position.x += nx*v.pull*delta; z.group.position.z += nz*v.pull*delta;
        z.facingAngle = Math.atan2(nx,nz); // stored for future facing-based texture selection; billboard rotation is independent
        z.attacking = false; z.movingToward = true;
        pulled=true; break;
      }
    }
    if(!pulled){
      for(const b of blackHoles){
        if(b.phase!=='active') continue;
        const dx=b.pos.x-z.group.position.x, dz=b.pos.z-z.group.position.z;
        const dist=Math.hypot(dx,dz);
        if(dist<0.05) continue;
        const dir=new THREE.Vector3(dx,0,dz).normalize();
        raycaster.set(z.group.position.clone().setY(z.feetY+0.9), dir); raycaster.far=dist;
        const blocked = raycaster.intersectObjects(environmentMeshes,false).length>0;
        if(!blocked){
          const nx=dx/dist, nz=dz/dist;
          z.group.position.x += nx*(z.speed*1.3)*delta; z.group.position.z += nz*(z.speed*1.3)*delta;
          z.facingAngle = Math.atan2(nx,nz); // stored for future facing-based texture selection; billboard rotation is independent
          z.attacking = false; z.movingToward = true;
          pulled=true; break;
        }
      }
    }
    if(pulled) continue;

    const distToPlayer = Math.hypot(camera.position.x-z.group.position.x, camera.position.z-z.group.position.z);
    // Melee needs vertical proximity too. Measuring range on the horizontal plane alone meant
    // anything directly below or above the player could still land hits from any depth.
    const sf = z.def.slowField;
    if(sf && !z.dying){
      // Full speed at `radius`, easing down to `minMult` at `innerRadius` and no worse inside.
      const t = THREE.MathUtils.clamp((sf.radius - distToPlayer)/(sf.radius - sf.innerRadius), 0, 1);
      const mult = 1 - (1-sf.minMult)*t;
      if(mult < playerSlowMult) playerSlowMult = mult;
    }

    const vertGap = Math.abs(z.feetY - feetY);
    // Ranged types engage from much further out; melee types keep the old close range.
    const engageRange = z.def.attackRange || 1.0;
    const inMeleeRange = !z.luredBy && distToPlayer <= engageRange && vertGap < 2.0;

    // Direct approach whenever there's a clear straight line to the player. This is what
    // makes the last stretch look natural: the flow field steps cell-to-cell, which reads as
    // slightly indirect up close, and it also means a zombie never walks "past" the player to
    // reach a cell centre. Throttled per zombie since it costs a raycast.
    z.losTimer -= delta;
    if(z.losTimer<=0){
      z.losTimer = 0.3+Math.random()*0.2;
      z.hasLOS = distToPlayer < 30 && canMoveToRadius(
        z.group.position.x, z.group.position.z,
        camera.position.x, camera.position.z,
        z.feetY+0.9, z.collisionRadius||ZOMBIE_RADIUS);
    }

    let targetX, targetZ;
    if(z.luredBy){
      // Ham beats the player: while lured, the guest heads for the plate instead.
      targetX = z.luredBy.pos.x; targetZ = z.luredBy.pos.z;
    } else if(z.hasLOS){
      targetX = camera.position.x; targetZ = camera.position.z;
    } else {
      const step = flowFieldTarget(z.group.position.x, z.group.position.z);
      if(step){ targetX = step.x; targetZ = step.z; }
      else { targetX = camera.position.x; targetZ = camera.position.z; }
    }

    if(!inMeleeRange){
      const slowMult = (elapsed < z.slowUntil) ? z.slowMult : 1;
      const moveSpeed = z.speed * (z.attacking ? (z.def.attackSpeedMult!==undefined ? z.def.attackSpeedMult : 1) : 1) * slowMult;
      const dx=targetX-z.group.position.x, dz=targetZ-z.group.position.z;
      const d=Math.hypot(dx,dz);
      if(d>0.0001){
        let nx=dx/d, nz=dz/d;
        // While unsticking, veer ~60 degrees off the intended heading so the zombie slides
        // out along the surface it's caught on instead of pressing straight into it.
        if(elapsed < z.unstickUntil){
          const a = z.unstickSign * Math.PI/3;
          const ca = Math.cos(a), sa = Math.sin(a);
          const rx = nx*ca - nz*sa, rz = nx*sa + nz*ca;
          nx = rx; nz = rz;
        }
        const chestY = z.feetY+0.9;
        const resolved = resolveSlide(z.group.position.x, z.group.position.z, nx*moveSpeed*delta, nz*moveSpeed*delta, chestY, z.collisionRadius||ZOMBIE_RADIUS, z.feetY);
        let px = resolved.x, pz = resolved.z;
        // Floor resolution with fall-through protection. The raycast only looks 2.2m above
        // the zombie's feet, so a single frame where it finds nothing used to begin an
        // unrecoverable fall: once it dropped past that reach, the floor was permanently out
        // of range and it fell forever — invisible beneath the map, yet still chasing and
        // attacking, because range is measured horizontally. The nav grid holds a verified
        // floor height per open cell, so it stands in whenever the ray comes up empty.
        let fy = getFloorY(px,pz, z.feetY+2.2);
        if(fy===null) fy = navFloorAt(px,pz);
        if(fy!==null && (z.feetY-fy) <= STEP_SMOOTH_MAX){
          z.feetY += (fy-z.feetY)*((fy > z.feetY) ? Math.min(1,delta*40) : Math.min(1,delta*10));
          z.velY = 0; z.airborne = 0;
        } else {
          z.velY = (z.velY||0) - GRAVITY*delta;
          z.feetY += z.velY*delta;
          if(fy!==null && z.feetY<=fy){ z.feetY = fy; z.velY = 0; z.airborne = 0; }
          else {
            // Legitimate ledge drops land well inside this window (a 4m fall takes ~0.6s),
            // so exceeding it means it has left the world rather than jumped down something.
            z.airborne = (z.airborne||0) + delta;
            if(z.airborne > 1.5){
              const rescue = nearestNavFloor(z.group.position.x, z.group.position.z);
              if(rescue){
                px = rescue.x; pz = rescue.z;
                z.feetY = rescue.y; z.velY = 0; z.airborne = 0;
                if(fellThroughWarnings < 5){
                  fellThroughWarnings++;
                  console.warn('Zombie fell out of the world and was returned to the nav mesh.');
                }
              }
            }
          }
        }
        z.group.position.set(px, z.feetY, pz);
        z.facingAngle = Math.atan2(nx,nz); // stored for future facing-based texture selection; billboard rotation is independent
        // Row selection compares actual movement direction against the direction to the
        // player — a positive dot product means this step is carrying it toward the player
        // (even while routing around an obstacle it's still usually net-toward), negative
        // means it's momentarily moving away.
        const toPlayerX = camera.position.x-z.group.position.x, toPlayerZ = camera.position.z-z.group.position.z;
        const toPlayerLen = Math.hypot(toPlayerX,toPlayerZ);
        if(toPlayerLen>0.0001){
          const dot = nx*(toPlayerX/toPlayerLen) + nz*(toPlayerZ/toPlayerLen);
          z.movingToward = dot>=0;
        }
      }

      // Stuck detection. There's no per-zombie route to rebuild any more, so a zombie that
      // isn't progressing is wedged on local geometry rather than mis-routed. Nudge it
      // sideways for a moment to break the symmetry that's holding it against the surface;
      // the flow field will resume steering it normally straight afterwards.
      z.stuckCheckTimer -= delta;
      if(z.stuckCheckTimer<=0){
        const progressed = Math.hypot(z.group.position.x-z.stuckCheckPos.x, z.group.position.z-z.stuckCheckPos.z);
        if(progressed < 0.5){
          z.unstickUntil = elapsed + 0.5;
          z.unstickSign = Math.random()<0.5 ? -1 : 1;
        }
        z.stuckCheckPos.x = z.group.position.x; z.stuckCheckPos.z = z.group.position.z;
        z.stuckCheckTimer = 1.5+Math.random()*0.4;
      }
    }

    // Attacks are committed: once the swing starts it plays to completion, and the damage
    // lands on a specific frame rather than on a timer. Backing away mid-swing no longer
    // cancels the hit, so how often an enemy can hurt the player is governed by the length of
    // its attack animation — which is what makes a slow, heavy attacker meaningfully
    // different from a fast one rather than just a numbers change.
    // Letter behaviours, by font.
    if(z.def.hops && !z.attacking && !inMeleeRange) updateHop(z, delta, elapsed);
    if(z.def.kamikaze) updateKamikaze(z, distToPlayer, elapsed);
    if(z.def.spawner) updateSpawner(z, delta);

    // The kamikaze never swings — getting close is how it attacks.
    if(!z.attacking && inMeleeRange && !z.def.kamikaze){
      z.attacking = true;
      z.attackHitsDone = 0;
      scheduleTimedAttackVoice(z);
      z.animKey = null; // force the animation driver to restart the attack cycle from frame 0
    }

    z.groanTimer -= delta;
    if(z.groanTimer<=0 && distToPlayer<24){ playEnemyClip('passive', z.group.position, 0.4, z.def.id); z.groanTimer=4+Math.random()*5; }

    if(distToPlayer < CALLOUT_RANGE){
      if(!z.wasInCalloutRange){
        if(elapsed - z.calloutLastTime >= CALLOUT_COOLDOWN && calloutSoundLimiter(elapsed)){
          playEnemyClip('callout', z.group.position, 0.45, z.def.id);
          z.calloutLastTime = elapsed;
        }
        z.wasInCalloutRange = true;
      }
    } else {
      z.wasInCalloutRange = false;
    }
  }

  // Unlike normal movement, this push had no wall awareness at all — in a crowded corner or
  // doorway (exactly where stragglers were getting stuck) it could shove a zombie straight
  // into geometry, and once embedded, ordinary collision-checked movement often couldn't work
  // its way back out. Validated via the precomputed nav grid (a cheap array lookup) rather
  // than a live raycast — a raycast per pair here scales as O(n^2) with zombie count and was
  // very likely the actual cause of movement feeling more sluggish the more enemies were alive.
  for(let i=0;i<zombies.length;i++){
    for(let j=i+1;j<zombies.length;j++){
      const a=zombies[i], b=zombies[j];
      if(a.dying || b.dying) continue;
      const dx=b.group.position.x-a.group.position.x, dz=b.group.position.z-a.group.position.z;
      const dist=Math.hypot(dx,dz);
      const minDist=(a.collisionRadius||ZOMBIE_RADIUS)+(b.collisionRadius||ZOMBIE_RADIUS);
      if(dist<minDist && dist>0.0001){
        const overlap=(minDist-dist)/2, nx=dx/dist, nz=dz/dist;
        const aNewX=a.group.position.x-nx*overlap, aNewZ=a.group.position.z-nz*overlap;
        const bNewX=b.group.position.x+nx*overlap, bNewZ=b.group.position.z+nz*overlap;
        if(!isPositionBlocked(aNewX,aNewZ)){ a.group.position.x=aNewX; a.group.position.z=aNewZ; }
        if(!isPositionBlocked(bNewX,bNewZ)){ b.group.position.x=bNewX; b.group.position.z=bNewZ; }
      }
    }
  }
}

// Advances each zombie's current animation frame and picks which row to show:
// dying > attacking (punch, overrides movement) > walking toward/away from the player.
// Once the (non-looping) death row finishes playing, this performs the actual scene removal —
// killZombie() only marks a zombie as dying, it doesn't remove it, so the death animation
// always gets to play out fully first.
// Sets the texture window for a given frame of a given animation. Frames run along a row and
// continue onto the next, so a 16-frame animation on an 8-wide sheet covers two rows.
// z.group never rotates (only its position tracks feet), so this world-space angle can be
// assigned directly to the billboard's local rotation with no parent-rotation compensation —
// movement facing is tracked separately via z.facingAngle, decoupled from this entirely.
function updateBillboards(){
  for(const z of zombies){
    const dx = camera.position.x - z.group.position.x;
    const dz = camera.position.z - z.group.position.z;
    z.billboard.rotation.y = Math.atan2(dx, dz);
  }
}

// Is the player still close enough for a follow-up hit to connect? Uses the same reach and
// height rules as the check that started the swing.
function playerWithinReach(z){
  const feet = camera.position.y - EYE_HEIGHT;
  const d = Math.hypot(camera.position.x-z.group.position.x, camera.position.z-z.group.position.z);
  return d <= (z.def.attackRange || 1.0) && Math.abs(z.feetY - feet) < 2.0;
}

// Headshot test. The raycast's uv is the quad's own 0..1 coordinate (unaffected by the
// texture offset that selects the animation frame), so the top slice of the sprite is the head
// regardless of which frame is showing. The fraction is per-type.
function isHeadshotHit(hit){
  if(!hit || !hit.uv) return false;
  const ref = hit.object.userData.zombieRef;
  const frac = (ref && ref.def) ? ref.def.headHeightFraction : HEAD_HEIGHT_FRACTION;
  return hit.uv.y > (1-frac);
}

function setEnemyFrame(z, anim, frame){
  const def = z.def;
  if(def.static) return;   // letter enemies have a single still image; frames only mean timing
  const row = anim.startRow + Math.floor(frame/def.cols);
  const col = frame % def.cols;
  z.billboard.material.map.offset.set(col/def.cols, 1-(row+1)/def.rows);
}

function updateZombieAnimations(delta){
  const elapsed = clock.getElapsedTime();
  for(let i=zombies.length-1;i>=0;i--){
    const z = zombies[i];
    const def = z.def;
    applyStatusTint(z, elapsed);
    if(def.static) updateGlyphMotion(z);
    const targetKey = z.dying ? ANIM_DEATH
                    : (z.attacking ? ANIM_ATTACK
                    : (z.movingToward ? ANIM_WALK_TOWARD : ANIM_WALK_AWAY));
    const anim = def.anims[targetKey] || def.anims.walkToward;

    if(targetKey !== z.animKey){
      z.animKey = targetKey;
      z.animFrame = 0;
      // Frame 0 is given its full duration. Starting the timer at zero meant the very next
      // update advanced straight past it, so every animation lost its opening frame and every
      // frame event fired one step early.
      z.animTimer = enemyFrameDur(z, anim, targetKey, 0);
      setEnemyFrame(z, anim, 0);
      // Frame 0 can itself be the trigger frame, so check it on entry rather than only when
      // advancing — otherwise an event scheduled on frame 1 would never fire.
      fireFrameEvents(z, targetKey, 0);
    }

    z.animTimer -= delta;
    while(z.animTimer<=0){
      // Timed for the frame about to be shown.
      z.animTimer += enemyFrameDur(z, anim, targetKey, z.animFrame + 1);
      if(targetKey === ANIM_DEATH){
        if(z.animFrame < anim.frames-1) z.animFrame++;
        else {
          // Safety net: if the configured explosion frame sits beyond the animation's length
          // it would otherwise never fire, so make sure it still happens before removal.
          if(def.deathExplosion && !z.explosionDone){
            z.explosionDone = true;
            detonateEnemy(z, def.deathExplosion);
          }
          z.deathAnimDone = true; break;
        }
      } else if(targetKey === ANIM_ATTACK){
        if(z.animFrame < anim.frames-1){
          z.animFrame++;
        } else {
          // Swing finished. Releasing the commitment here lets it start another one next
          // frame if the player is still in range, so attacks chain at the animation's pace.
          z.attacking = false;
          z.animKey = null;
          break;
        }
      } else {
        z.animFrame = (z.animFrame+1) % anim.frames;
      }
      setEnemyFrame(z, anim, z.animFrame);
      fireFrameEvents(z, targetKey, z.animFrame);
    }

    if(z.dying && z.deathAnimDone){
      scene.remove(z.group);
      zombies.splice(i,1);
    }
  }
}

// Events tied to a specific frame of an animation. Frame numbers in ENEMY_TYPES are 1-based
// (as an artist counts them); animFrame is 0-based, hence the -1.
function fireFrameEvents(z, key, frame){
  const def = z.def;

  if(key === ANIM_ATTACK){
    // A swing can land more than once — the children's punch loops and connects twice per
    // cycle. Each listed frame fires at most once per animation.
    const frames = def.attackDamageFrames || [def.attackDamageFrame || 1];
    const done = z.attackHitsDone || 0;
    if(done < frames.length && frame >= frames[done]-1){
      z.attackHitsDone = done + 1;
      z.lastAttack = clock.getElapsedTime();
      // The first hit is committed the moment the swing starts, so backing away can't undo
      // it. Later hits in the same swing are only earned if the player is still there —
      // otherwise a single punch would follow someone across the room.
      const landed = (done === 0) || playerWithinReach(z);
      if(landed){
        if(def.rangedMine){
          throwFloatingR(z);
        } else if(def.rangedAttack){
          // Thrown at where the player IS RIGHT NOW, landing a moment later — so unlike a
          // melee swing, this one genuinely can be side-stepped once it's in the air.
          throwRice(z, def.rangedAttack);
        } else {
          takeDamage(z.dmg);
        }
        const vt = def.voiceTiming && def.voiceTiming.attack;
        if(vt && z.attackVoiceTimed){
          // The shout was scheduled when the swing began; the blow itself is its own sound.
          playEnemyBuffer(z.def.id+'/Attack/'+vt.impact, z.group.position, 0.7);
        } else if(attackSoundLimiter(clock.getElapsedTime())){
          playEnemyClip('attack', z.group.position, 0.6, z.def.id);
        }
      }
    }
  }

  // Footsteps fire on the frames each type lists, and only while it's actually walking —
  // the frame numbers differ per sheet because the foot doesn't land at the same point in
  // every animation.
  if((key === ANIM_WALK_TOWARD || key === ANIM_WALK_AWAY) && def.footstepFrames){
    if(def.footstepFrames.indexOf(frame + 1) !== -1){
      playEnemyFootstep(z.group.position, def.footstepVolume);
    }
  }

  const vtd = def.voiceTiming && def.voiceTiming.dying;
  if(key === ANIM_DEATH && vtd && !z.deathBoomPlayed && frame >= vtd.endFrame - 1){
    z.deathBoomPlayed = true;
    playEnemyBuffer(def.id+'/Dying/'+vtd.explosion, z.group.position, 0.85);
  }

  if(key === ANIM_DEATH && def.deathExplosion && !z.explosionDone){
    const boom = def.deathExplosion;
    const boomFrame = (boom.frame || 1) - 1;
    if(frame >= boomFrame){
      z.explosionDone = true;
      detonateEnemy(z, boom);
    }
  }
}

// Damages every OTHER enemy nearby for a share of this one's maximum health. Never the player.
function detonateEnemy(z, boom){
  const dmg = z.maxHp*boom.healthFraction;
  const pos = z.group.position.clone();
  spawnExplosionVisual(pos, boom.radius);
  soundExplosion(computePan(pos));
  for(let i=zombies.length-1;i>=0;i--){
    const other = zombies[i];
    if(other===z || other.dying) continue;
    const d = Math.hypot(other.group.position.x-pos.x, other.group.position.z-pos.z);
    if(d<=boom.radius) damageZombie(other, dmg, {stagger:true, knockFrom:pos, source:-1});
  }
}


function updateStatusEffects(delta, elapsed){
  for(let i=zombies.length-1;i>=0;i--){
    const z = zombies[i];
    if(z.dot && elapsed>=z.dot.endTime) z.dot=null;
    if(z.stain && elapsed>=z.stain.endTime) z.stain=null;
    if(elapsed < z.drunkUntil){
      z.pukeTimer -= delta;
      if(z.pukeTimer <= 0){
        z.pukeTimer = 1.4 + Math.random()*0.8;
        withCredit(z.drunkSource, spawnPuddle)(z.group.position, 1.1, z.drunkPukeDps||9, 3.0, false, 0, 0, 'puke');
        playEnemyClip('vomit', z.group.position, 0.55, z.def.id);
      }
    }
    if(z.stain){
      z.stain.trailTimer -= delta;
      if(z.stain.trailTimer<=0){ withCredit(z.stain.source, spawnPuddle)(z.group.position, 1.2, z.stain.dps, 2, false, 0, 0, 'stain'); z.stain.trailTimer=0.3; }
    }
    z.periodicTickTimer -= delta;
    if(z.periodicTickTimer>0) continue;
    // Strongest puddle *per kind*, then summed: alcohol and vomit stack with each other, but
    // two pools of vomit don't stack with themselves.
    let bestDps=0, bestPuddle=null, source=null;
    const byKind = {};
    for(const pd of puddles){
      const d = Math.hypot(z.group.position.x-pd.pos.x, z.group.position.z-pd.pos.z);
      if(d<pd.radius){
        const k = pd.kind||'default';
        if(!byKind[k] || pd.dps>byKind[k].dps) byKind[k] = pd;
      }
    }
    for(const k in byKind){
      bestDps += byKind[k].dps;
      if(!bestPuddle || byKind[k].dps > bestPuddle.dps) bestPuddle = byKind[k];
      // Some liquids are slippery: standing in them costs speed as well as health, which
      // also means more time spent taking the damage.
      const s = byKind[k].slow || 1;
      if(s < 1){ z.slowUntil = elapsed + 0.3; z.slowMult = Math.min(z.slowMult || 1, s); }
    }
    if(bestDps>0) source='puddle';
    if(z.dot && z.dot.dps>bestDps){ bestDps=z.dot.dps; source='dot'; }
    if(z.stain && z.stain.dps>bestDps){ bestDps=z.stain.dps; source='stain'; }
    // The CO2 stream and its flame upgrade run through the same gate as puddles, so a dense
    // spray can't multiply its damage by the number of particles touching a guest.
    if(elapsed < z.streamUntil && z.streamDps>bestDps){ bestDps=z.streamDps; source='stream'; }
    if(elapsed < z.burnUntil && z.burnDps>bestDps){ bestDps=z.burnDps; source='burn'; }
    if(bestDps>0){
      const src = source==='puddle' ? bestPuddle.source : source==='dot' ? z.dot.source
                : source==='stain' ? z.stain.source : source==='stream' ? z.streamSource
                : source==='burn' ? z.burnSource : null;
      damageCredit = (src === undefined) ? null : src;   // a stain spawned below inherits it
      const killed = damageZombie(z, bestDps*0.25, {dot:true});
      z.periodicTickTimer=0.25;
      if(source==='puddle' && bestPuddle.stains && !killed){
        z.stain = { dps:bestPuddle.stainDps, endTime:elapsed+bestPuddle.stainDuration, trailTimer:(z.stain?z.stain.trailTimer:0.3), source:bestPuddle.source };
      }
    }
  }
}

function triggerZombieFlash(z){
  // The hit flash is ADDED light, on the emissive channel, rather than a replacement colour.
  // That keeps it entirely separate from the status tint underneath: the two can't fight over
  // the same value, so there's nothing to restore when the flash ends — the tint was never
  // touched. It also reads the same on every status, where a red flash was invisible on a
  // burning (red) enemy.
  z.billboard.material.emissive.setHex(HIT_FLASH_COLOR);
  z.flashTimer=HIT_FLASH_TIME; z.flashActive=true;
}
function damageZombie(z, amount, opts){
  opts = opts||{};
  if(!z || z.dying) return true; // already dead/dying — treat as handled, no further effects
  if(amount<=0) return false;
  // Vermut multiplies damage rather than killing outright: an instant kill ignored how much
  // a weapon actually hit for, which made area and rapid-tick weapons trivially strong.
  const vermut = (player.instakillUntil && gameTime < player.instakillUntil) ? VERMUT_DAMAGE_MULT : 1;
  // Applied here rather than at each weapon, so damage-over-time and chained effects benefit
  // from the combo too instead of only direct hits.
  const credit = (opts.source !== undefined) ? opts.source : damageCredit;
  // The player's own perks only boost the player's own damage, not enemies blowing each other up.
  const byPlayer = credit !== -1;
  const perks = byPlayer
    ? comboPerkDamageMult() * (gameTime < (player.quickHandsUntil||0) ? DEDILLOS_DAMAGE : 1)
    : 1;
  const dealt = amount * (z.damageTakenMult||1) * vermut * comboDamageDealtMult() * perks;
  // Credited to a weapon for the end-of-run stats. Only what the enemy actually had left
  // counts, so a 500-damage blast on a nearly dead guest doesn't inflate the total.
  if(typeof credit === 'number' && credit >= 0){
    runStats.damageByWeapon[credit] = (runStats.damageByWeapon[credit]||0) + Math.max(0, Math.min(dealt, z.hp));
  }
  z.hp -= dealt;
  // Only discrete hits flash. Damage over time already has its own colour, and flashing on
  // every tick buried it under a near-constant red.
  if(!(opts && opts.dot)) triggerZombieFlash(z);
  spawnDamageNumber(z.group.position.clone().add(new THREE.Vector3(0,(z.height||1.7)*0.9,0)), Math.round(amount*(z.damageTakenMult||1)), !!opts.crit);
  if(opts.stagger){
    z.staggerTimer = opts.staggerTime !== undefined ? opts.staggerTime : STAGGER_DURATION;
    const knock = opts.knockDist !== undefined ? opts.knockDist : KNOCKBACK_DIST;
    if(opts.knockFrom && knock > 0){
      const dx=z.group.position.x-opts.knockFrom.x, dz=z.group.position.z-opts.knockFrom.z;
      const d=Math.hypot(dx,dz);
      if(d>0.001){
        const nx=dx/d, nz=dz/d;
        const radius = z.collisionRadius||ZOMBIE_RADIUS;
        if(canMoveToRadius(z.group.position.x,z.group.position.z,z.group.position.x+nx*knock,z.group.position.z+nz*knock,z.feetY+0.9,radius)){
          z.group.position.x += nx*knock; z.group.position.z += nz*knock;
        }
      }
    }
  }
  if(z.hp<=0){ killZombie(z, !!opts.headshot); return true; }
  return false;
}
// Rewards (money/XP/drops) still fire the instant a kill is confirmed, same as before — only
// the actual removal from the scene is deferred, until the death animation has played through.
// updateZombieAnimations() performs the real cleanup once z.deathAnimDone is set.
function killZombie(z, headshot){
  if(z.dying) return; // guard against a second damage source killing the same corpse
  z.dying = true;
  // After the guard, not before: two hits finishing the same R in one frame used to credit
  // the boss twice, draining its health faster than its rules allow.
  if(typeof bossOnEnemyKilled === 'function') bossOnEnemyKilled(z);
  stopKamikazeFuse(z);
  if(typeof removeMiniBossBar === 'function') removeMiniBossBar(z);
  // A boss guest always leaves something behind; an elite R only sometimes.
  const anyDrop = ()=>['ammo','health','double','instakill'][Math.floor(Math.random()*4)];
  if(z.miniBoss) spawnDropPickup(z.group.position.clone(), anyDrop());
  else if(z.elite && Math.random() < R_ELITE_DROP_CHANCE) spawnDropPickup(z.group.position.clone(), anyDrop());
  // A kamikaze that blew itself up still has to count as gone, but it isn't the player's kill.
  if(z.noReward) return;
  z.deathAnimDone = false;
  soundDeath(computePan(z.group.position));
  // Types with a timed death always cry out — it leads into their explosion, so it isn't
  // left to chance like an ordinary death groan.
  if(!startTimedDeathVoice(z)){
    if(Math.random()<0.6 && dyingSoundLimiter(clock.getElapsedTime())){
      playEnemyClip('dying', z.group.position, 0.55, z.def.id);
    }
  }
  // The combo advances before the payout is worked out, so the kill that raises a stage is
  // itself paid at the new rate.
  comboOnKill();
  const rewardMult = (1+statValue('enemyIntensity')*0.15) * z.def.rewardMult * comboRewardMult();
  addMoney((BASE_MONEY_REWARD+Math.floor(Math.random()*8)+(headshot?BASE_MONEY_HEADSHOT_BONUS:0))*rewardMult);
  // A boss guest's special level-up is queued before its XP is paid, so the reward screen
  // comes first and any ordinary level-ups the XP brings follow it.
  if(z.miniBoss) player.pendingSpecial = (player.pendingSpecial||0) + 1;
  addXP((BASE_XP_REWARD+difficultyLevel()*1.4)*rewardMult*(z.miniBoss ? MINIBOSS_XP : 1));
  if(z.miniBoss) maybeShowLevelUp();   // in case the XP alone didn't level you
  // Score is its own thing: the enemy's worth and the risk you took (Bloodlust), times a
  // combo multiplier far steeper than the gold one.
  const scoreWorth = (1+statValue('enemyIntensity')*0.15) * z.def.rewardMult * (z.elite ? R_ELITE_HP : 1) * (z.miniBoss ? MINIBOSS_HP : 1);
  player.points += Math.round(SCORE_PER_KILL * scoreWorth * (headshot ? 1+SCORE_HEADSHOT_BONUS : 1) *
                              (SCORE_COMBO_MULT[combo.stage] || 1));
  player.kills++;
  // Ordinary pickups: a flat chance per kill (boss guests and elites drop their own, above).
  if(!z.miniBoss && !z.elite && Math.random() < DROP_CHANCE_PER_KILL){
    spawnDropPickup(z.group.position.clone(), DROP_TYPES[Math.floor(Math.random()*DROP_TYPES.length)]);
  }
}

// =================================================================
// ENEMY DROPS
// =================================================================
function spawnDropPickup(pos, type){
  const def = DROP_DEFS[type] || DROP_DEFS.ammo;
  const lightColor = def.light;
  const group = new THREE.Group();
  let billboard = null, tex = null;

  if(dropTexture){
    // Each pickup gets its own cloned texture, since the offset drives its animation frame.
    tex = dropTexture.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1/DROP_SHEET_COLS, 1/DROP_SHEET_ROWS);
    tex.offset.set(0, 1-(def.startRow+1)/DROP_SHEET_ROWS);
    // alphaTest alone would hard-clip the soft edges of these renders, so blend instead and
    // keep depthWrite off so the transparent border can't punch a hole in what's behind it.
    const mat = new THREE.MeshBasicMaterial({
      map:tex, transparent:true, alphaTest:0.05, depthWrite:false,
      side:THREE.DoubleSide, toneMapped:false,
    });
    billboard = new THREE.Mesh(getBillboardGeometry(), mat);
    billboard.scale.set(DROP_SPRITE_SIZE, DROP_SPRITE_SIZE, 1);
    billboard.frustumCulled = false;
    billboard.renderOrder = 2;
    group.add(billboard);
  } else {
    const geo = new THREE.OctahedronGeometry(0.3,0);
    const mat = new THREE.MeshStandardMaterial({ color:lightColor, emissive:lightColor, emissiveIntensity:1 });
    group.add(new THREE.Mesh(geo, mat));
  }

  const light = new THREE.PointLight(lightColor, 1.6, 7, 2);
  group.add(light);
  group.position.set(pos.x, pos.y+0.9, pos.z);
  scene.add(group);

  drops.push({
    mesh:group, billboard, tex, light, type, startRow:def.startRow,
    pos:{x:pos.x,z:pos.z}, baseY:pos.y+0.9, phase:Math.random()*10,
    animFrame:0, animTimer:Math.random()/DROP_ANIM_FPS,
    expiresAt:gameTime+DROP_LIFETIME,
  });
}

function applyDrop(type){
  switch(type){
    case 'ammo':
      player.slots.forEach(wIdx=>{
        if(wIdx===null) return;
        const w = ALL_WEAPONS[wIdx];
        if(w.noAmmo) return;                       // melee has no magazine to refill
        const mods = player.weaponMods[wIdx];
        if(mods.noReload) player.ammoByWeapon[wIdx].mag = effectiveMag(wIdx);
        else player.ammoByWeapon[wIdx] = { mag:effectiveMag(wIdx), reserve:effectiveReserve(wIdx) };
      });
      showWaveBanner(t('bn.ammo'),t('bn.ammoSub')); break;
    case 'health':
      player.health = player.maxHealth;
      showWaveBanner(t('bn.health'),t('bn.healthSub')); break;
    case 'double':
      player.doubleUntil = gameTime+20;
      showWaveBanner(t('bn.double'),t('bn.doubleSub')); break;
    case 'instakill':
      // No longer a board wipe: for a while, any damage at all is lethal.
      player.instakillUntil = gameTime+VERMUT_DURATION;
      showWaveBanner(t('bn.vermut'),t('bn.vermutSub',{m:VERMUT_DAMAGE_MULT, s:VERMUT_DURATION})); break;
  }
  updateHUD();
}

function updateDrops(delta, elapsed){
  for(let i=drops.length-1;i>=0;i--){
    const d = drops[i];

    // 16 frames spanning two rows: along the first, then continuing onto the second.
    if(d.tex){
      d.animTimer -= delta;
      while(d.animTimer <= 0){
        d.animTimer += 1/DROP_ANIM_FPS;
        d.animFrame = (d.animFrame+1) % DROP_ANIM_FRAMES;
        const row = d.startRow + Math.floor(d.animFrame/DROP_SHEET_COLS);
        const col = d.animFrame % DROP_SHEET_COLS;
        d.tex.offset.set(col/DROP_SHEET_COLS, 1-(row+1)/DROP_SHEET_ROWS);
      }
      // Face the camera on the vertical axis only, like the enemy billboards.
      if(d.billboard){
        d.billboard.rotation.y = Math.atan2(camera.position.x-d.mesh.position.x,
                                            camera.position.z-d.mesh.position.z);
      }
    } else {
      d.mesh.rotation.y += delta*2;
    }

    d.mesh.position.y = d.baseY + Math.sin(elapsed*3+d.phase)*0.15;
    if(d.light) d.light.intensity = 1.3 + Math.sin(elapsed*4+d.phase)*0.45;

    const timeLeft = d.expiresAt-elapsed;
    d.mesh.visible = timeLeft>3 || Math.floor(elapsed*8)%2===0;
    if(timeLeft<=0){ scene.remove(d.mesh); drops.splice(i,1); continue; }
    const dist = Math.hypot(camera.position.x-d.pos.x, camera.position.z-d.pos.z);
    if(dist<1.3){ applyDrop(d.type); soundDropPickup(); scene.remove(d.mesh); drops.splice(i,1); }
  }
}

// =================================================================

// Rice thrown at the player's position at the moment of release. Small, slow, falling
// straight down — and the damage only lands when it does, so moving out of the ring works.
function throwRice(z, cfg){
  const target = { x: camera.position.x, z: camera.position.z };
  const groundY = getFloorY(target.x, target.z, camera.position.y+2);
  const y = (groundY !== null) ? groundY : feetY;

  // A ring on the floor so the danger is readable before it lands.
  const geo = new THREE.RingGeometry(cfg.aoeRadius-0.12, cfg.aoeRadius, 24);
  const mat = new THREE.MeshBasicMaterial({ color:0xffe9c0, transparent:true, opacity:0.5, side:THREE.DoubleSide });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI/2;
  ring.position.set(target.x, y+0.05, target.z);
  scene.add(ring);

  // Dropped from above rather than thrown outward: it should read as rain, not a shotgun.
  if(typeof spawnParticles === 'function'){
    spawnParticles(new THREE.Vector3(target.x, y+3.2, target.z), {
      count: cfg.particles || 30,
      dir: new THREE.Vector3(0,-1,0), spread: 0.45,
      speed:[1.4, 2.6], colors:[0xfff6e2, 0xf2e6cc, 0xffffff],
      size:[0.05,0.05], drag:0.9, gravity:6, life:1.4, groundY:y,
    });
  }

  const dmg = z.dmg;
  const t0 = clock.getElapsedTime();
  const fall = cfg.fallTime || 0.45;
  const tick = ()=>{
    const k = (clock.getElapsedTime()-t0)/fall;
    if(k < 1){
      mat.opacity = 0.5 + 0.3*Math.sin(k*Math.PI*4);
      requestAnimationFrame(tick);
      return;
    }
    const d = Math.hypot(camera.position.x-target.x, camera.position.z-target.z);
    if(d <= cfg.aoeRadius) takeDamage(dmg);
    scene.remove(ring); geo.dispose(); mat.dispose();
  };
  tick();
}

// Colours the sprite by whatever is currently afflicting it, falling back to the enemy type's
// own tint. Several effects at once alternate on a fixed period: mixing green, red and yellow
// would just produce mud, whereas cycling keeps each one identifiable.
function applyStatusTint(z, elapsed){
  const active = [];
  if(z.infected) active.push(STATUS_TINT_INFECTED);
  if(elapsed < z.burnUntil) active.push(STATUS_TINT_BURNING);
  if(elapsed < z.drunkUntil) active.push(STATUS_TINT_DRUNK);

  let want;
  if(active.length === 0) want = (z.baseTint !== undefined) ? z.baseTint : ((z.def.tint !== undefined) ? z.def.tint : 0xffffff);
  else if(active.length === 1) want = active[0];
  else active.length && (want = active[Math.floor(elapsed/STATUS_FLICKER_PERIOD) % active.length]);

  // Only touch the material when the colour actually changes.
  if(z.tintShown !== want){
    z.tintShown = want;
    z.billboard.material.color.setHex(want);
  }
}

// Recolours the dress on a per-spawn basis, using the type's black-and-white mask: white is
// dress, everything else is left alone.
//
// Done by injecting into the standard lambert shader rather than writing a replacement, so
// the sprite keeps its lighting and shadows — a custom material would have meant
// reimplementing both. The mask is sampled with the same vUv as the sheet, which three.js has
// already offset to the current animation frame, so no second set of coordinates is needed.
function applyDressVariation(mat, def){
  const mask = enemyMaskTextures[def.id];
  if(!mask) return;

  const hue = Math.random()*Math.PI*2;
  const sat = DRESS_SATURATION_MIN + Math.random()*(1-DRESS_SATURATION_MIN);
  const bright = DRESS_BRIGHT_MIN + Math.random()*(DRESS_BRIGHT_MAX-DRESS_BRIGHT_MIN);

  // Recorded so the values can be inspected (and asserted on) without digging into the
  // compiled shader.
  mat.userData.dress = { hue, sat, bright };
  mat.onBeforeCompile = (shader)=>{
    shader.uniforms.dressMask = { value: mask };
    shader.uniforms.dressHue = { value: hue };
    shader.uniforms.dressSat = { value: sat };
    shader.uniforms.dressBright = { value: bright };
    shader.fragmentShader =
      'uniform sampler2D dressMask;\n' +
      'uniform float dressHue;\n' +
      'uniform float dressSat;\n' +
      'uniform float dressBright;\n' +
      // Rotation about the grey axis: a hue shift without converting to HSV and back.
      'vec3 rotateHue(vec3 c, float a){\n' +
      '  const vec3 k = vec3(0.57735);\n' +
      '  float ca = cos(a);\n' +
      '  return c*ca + cross(k, c)*sin(a) + k*dot(k, c)*(1.0-ca);\n' +
      '}\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        float dressAmount = texture2D( dressMask, vUv ).r;
        if ( dressAmount > 0.5 ) {
          vec3 dressCol = rotateHue( diffuseColor.rgb, dressHue );
          float dressLum = dot( dressCol, vec3( 0.2126, 0.7152, 0.0722 ) );
          dressCol = mix( vec3( dressLum ), dressCol, dressSat );
          diffuseColor.rgb = clamp( dressCol * dressBright, 0.0, 1.0 );
        }
      }`);
  };
  // Every dress shares one compiled program and differs only by uniforms, so they can all use
  // the same cache entry rather than compiling a shader per enemy.
  mat.customProgramCacheKey = ()=>'dressVariation';
}

// =================================================================
// LETTER ENEMIES
// =================================================================

// Waits for a font so canvas text uses it. Canvas drawing doesn't wait for web fonts: without
// this a slow connection would silently bake a fallback face in for the whole run. Resolves to
// the CSS font string to draw with — the requested face, or a generic one if it never arrived.
function awaitGlyphFont(g, px, sample){
  const spec = g.style + ' ' + g.weight + ' ' + px + 'px "' + g.family + '"';
  const timeout = new Promise(res=>setTimeout(res, GLYPH_FONT_TIMEOUT_MS));
  const ready = (document.fonts && document.fonts.load) ? document.fonts.load(spec, sample) : Promise.resolve();
  return Promise.race([ready, timeout]).catch(()=>{}).then(()=>{
    const ok = document.fonts && document.fonts.check ? document.fonts.check(spec, sample) : true;
    if(!ok) console.warn('Font "' + g.family + '" did not load in time — using a fallback face.');
    return ok ? spec : (g.style + ' ' + g.weight + ' ' + px + 'px serif');
  });
}

// White glyph with a soft vertical shade, so the material's colour supplies the hue. That's
// what lets a status effect turn the whole letter green or red, rather than tinting on top of
// a colour that's already there.
function shadeGlyph(ctx, w, h){
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
}

function glyphCanvasTexture(cv){
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

// An enemy's letter, cropped tight to the ink so the billboard is exactly the letter's size.
function buildGlyphTexture(def){
  const g = def.glyph;
  return awaitGlyphFont(g, GLYPH_FONT_PX, g.char).then(face=>{
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = face;
    const m = probe.measureText(g.char);
    const pad = 6 + Math.ceil(GLYPH_FONT_PX*(g.boost||0));
    const inkL = m.actualBoundingBoxLeft  || 0;
    const inkR = m.actualBoundingBoxRight || m.width;
    const inkA = m.actualBoundingBoxAscent  || GLYPH_FONT_PX*0.75;
    const inkD = m.actualBoundingBoxDescent || 0;
    const w = Math.ceil(inkL + inkR) + pad*2, h = Math.ceil(inkA + inkD) + pad*2;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.font = face; ctx.textBaseline = 'alphabetic';
    // Fonts drawn as thin sketchy outlines vanish through the pixel filter at a distance, so
    // their strokes are thickened — in the letter's own colour, a heavier pen rather than a
    // contrasting border.
    if(g.boost){ ctx.lineJoin='round'; ctx.lineWidth = GLYPH_FONT_PX*g.boost; ctx.strokeStyle='#ffffff'; ctx.strokeText(g.char, pad + inkL, pad + inkA); }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(g.char, pad + inkL, pad + inkA);
    shadeGlyph(ctx, w, h);
    return glyphCanvasTexture(cv);
  });
}

// A letter for the boss's sentences. Unlike an enemy's, these are NOT cropped to their ink:
// every letter sits on the same fixed baseline in a canvas of the same height, so a line of
// mixed fonts still reads as one line of text rather than letters bobbing up and down. The
// advance width comes back too, for spacing them along the flight path.
const sentenceGlyphCache = {};
// `body` is the letter's colour and `halo` how strongly it glows (0 = none). Both are baked
// into the texture rather than tinted by the material: a tint multiplies everything, which
// would drag a pale halo down to the same colour as the letter and make it pointless.
// `pixel` styles it like the HUD's pixel text: a hard one-pixel drop shadow, no blur, and
// nearest-neighbour sampling so the font's square pixels stay square.
function buildSentenceLetter(g, ch, body, halo, pixel){
  const key = g.family + '|' + g.style + g.weight + '|' + ch + '|' + body + '|' + halo + '|' + (pixel?1:0);
  if(sentenceGlyphCache[key]) return sentenceGlyphCache[key];
  const px = SENTENCE_FONT_PX;
  sentenceGlyphCache[key] = awaitGlyphFont(g, px, ch).then(face=>{
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = face;
    const m = probe.measureText(ch);
    // Generous side padding: swashes and italics reach well past their advance width.
    const pad = Math.round(px*0.34);
    const H = Math.round(px*1.5), base = Math.round(px*1.1);
    const W = Math.max(8, Math.ceil(m.width)) + pad*2;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.font = face; ctx.textBaseline = 'alphabetic';
    if(halo > 0){
      // A soft pale glow behind the letter: keeps dark ink legible over dark stone, and
      // makes the highlighted Rs stand out against anything. Blurred, never a hard edge.
      ctx.shadowColor = SENTENCE_HALO_COLOR;
      ctx.shadowBlur = px*0.22*halo;
      ctx.fillStyle = SENTENCE_HALO_COLOR;
      const passes = halo >= 1 ? 3 : 1;
      for(let i=0;i<passes;i++) ctx.fillText(ch, pad, base);
      ctx.shadowBlur = 0;
    }
    if(pixel){
      // One font-pixel down and right; Press Start 2P draws on an 8x8 grid per em.
      const o = Math.max(1, Math.round(px/8));
      ctx.fillStyle = SENTENCE_TEXT_SHADOW;
      ctx.fillText(ch, pad + o, base + o);
    }
    if(g.boost){ ctx.lineJoin='round'; ctx.lineWidth = px*g.boost; ctx.strokeStyle = body; ctx.strokeText(ch, pad, base); }
    ctx.fillStyle = body;
    ctx.fillText(ch, pad, base);
    const tex = glyphCanvasTexture(cv);
    if(pixel){ tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; }
    return { tex, aspect: W/H, advance: m.width/H, padFrac: pad/H };
  });
  return sentenceGlyphCache[key];
}

// Letters have no animation frames, so their life comes from here: a bob and rock in step
// with their footsteps, a wind-up and snap for the attack, a wobble when hit, and a collapse
// on death. All of it is scale, roll and height on the billboard — the facing code only
// touches yaw, so none of this fights it.
function updateGlyphMotion(z){
  if(!z.def.static) return;
  const def = z.def, anim = def.anims[z.animKey];
  if(!anim) return;
  const frameDur = anim.duration/anim.frames;
  // Progress through the current cycle, 0..1, smooth between the virtual frames.
  const p = Math.min(1, (z.animFrame + (1 - Math.max(0, z.animTimer)/frameDur)) / anim.frames);

  let sx = 1, sy = 1, lift = 0, roll = 0;
  if(z.animKey === ANIM_DEATH){
    // Crushed flat onto its base, tipping as it goes.
    if(!z.glyphBurst){ z.glyphBurst = true; spawnGlyphBurst(z); }
    sy = Math.max(0.02, 1 - p);
    sx = 1 + 0.45*p;
    roll = 0.55*p*(z.glyphTipDir || 1);
  } else if(z.animKey === ANIM_ATTACK){
    // Rear up during the wind-up, then snap down hard on the hit frame.
    const hitP = ((def.attackDamageFrame || 1) - 1)/anim.frames;
    if(p < hitP){ const k = p/hitP; sy = 1 + 0.14*k; sx = 1 - 0.08*k; roll = -0.08*k; }
    else { const k = Math.min(1, (p-hitP)/0.18); sy = 0.84 + 0.16*k; sx = 1.16 - 0.16*k; }
  } else {
    // Two footfalls per cycle, so the bob has two humps; contact is at the bottom of each.
    const step = Math.abs(Math.sin(p*Math.PI*2));
    lift = step*0.07;
    sy = 1 - 0.07*(1-step);
    sx = 1 + 0.05*(1-step);
    roll = Math.sin(p*Math.PI*2)*0.07;
  }
  // A hit sets the letter rattling for as long as the flash lasts.
  if(z.flashActive) roll += Math.sin(clock.getElapsedTime()*55)*0.12*(z.flashTimer/HIT_FLASH_TIME);

  // Kranky's hop: up in an arc, leaning into the direction it's going.
  if(z.hopLift){ lift += z.hopLift*0.32; roll += z.hopLift*0.3*(z.hopX >= 0 ? -1 : 1); sy *= 1 + z.hopLift*0.08; }

  // A lit kamikaze throbs and flickers, faster and harder the closer it is to going off, so
  // the countdown can be read at a glance without any timer on screen.
  if(z.fuseLit && !z.dying){
    const k = Math.max(0, Math.min(1, (gameTime - z.fuseStart)/R_KAMIKAZE_FUSE));
    const freq = 4 + 26*k*k;
    const beat = Math.abs(Math.sin(clock.getElapsedTime()*freq));
    const throb = 1 + (0.05 + 0.15*k)*beat;
    sx *= throb; sy *= throb;
    const on = Math.sin(clock.getElapsedTime()*freq*1.3) > 0;
    const glow = on ? (0.15 + 0.65*k) : 0;
    z.billboard.material.emissive.setRGB(glow, glow*0.92, glow*0.8);
  }

  const hh = z.height, ww = z.width;
  z.billboard.scale.set(ww*sx, hh*sy, 1);
  z.billboard.position.y = hh*sy/2 + lift*hh;
  z.billboard.rotation.z = roll;
}

// Chips of the letter's own colour when it dies.
function spawnGlyphBurst(z){
  if(typeof spawnParticles !== 'function') return;
  const col = z.def.tint !== undefined ? z.def.tint : 0xffffff;
  const origin = z.group.position.clone(); origin.y += z.height*0.5;
  spawnParticles(origin, {
    count: 26, dir: new THREE.Vector3(0,1,0), spread: 1.2,
    speed:[2.5, 5.5], colors:[col, col, 0xffffff],
    size:[0.08, 0.16], drag:1.4, gravity:9, life:1.1, groundY: z.feetY,
  });
}

// =================================================================
// LETTER ENEMY BEHAVIOURS
// =================================================================

// An elite: its font's colour instead of black, a size up, three times the health and
// twice the bite. One is sent per highlighted R in a sentence.
function applyEliteR(z){
  if(!z || z.elite) return;
  z.elite = true;
  z.hp *= R_ELITE_HP; z.maxHp *= R_ELITE_HP;
  z.dmg *= R_ELITE_DAMAGE;
  z.height *= R_ELITE_SCALE; z.width *= R_ELITE_SCALE;
  z.collisionRadius = (z.collisionRadius || ZOMBIE_RADIUS) * R_ELITE_SCALE;
  z.billboard.scale.set(z.width, z.height, 1);
  z.billboard.position.y = z.height/2;
  if(z.blob) z.blob.scale.multiplyScalar(R_ELITE_SCALE);
  z.baseTint = z.def.eliteTint;
  z.tintShown = null;   // force the next tint pass to repaint
}

// --- Kranky: sideways hops ---
// Every so often it springs sideways off its line, which makes it much harder to keep in
// the crosshair than its speed alone would suggest.
function updateHop(z, delta, elapsed){
  if(z.hopT > 0){
    const k = 1 - z.hopT/R_HOP_TIME;
    const step = (z.hopDist/R_HOP_TIME)*delta;
    const nx = z.group.position.x + z.hopX*step, nz = z.group.position.z + z.hopZ*step;
    const fy = getFloorY(nx, nz, z.feetY + 1.2);
    // Never hop into a wall or off a ledge: just cut the hop short.
    if(!isPositionBlocked(nx, nz) && fy !== null && Math.abs(fy - z.feetY) < 1.0){
      z.group.position.x = nx; z.group.position.z = nz; z.feetY = fy;
      z.group.position.y = fy;
    } else { z.hopT = 0; z.hopLift = 0; return; }
    z.hopLift = Math.sin(k*Math.PI);
    z.hopT -= delta;
    if(z.hopT <= 0){ z.hopT = 0; z.hopLift = 0; }
    return;
  }
  z.hopTimer = (z.hopTimer === undefined) ? R_HOP_INTERVAL[0] + Math.random()*(R_HOP_INTERVAL[1]-R_HOP_INTERVAL[0]) : z.hopTimer - delta;
  if(z.hopTimer > 0) return;
  z.hopTimer = R_HOP_INTERVAL[0] + Math.random()*(R_HOP_INTERVAL[1]-R_HOP_INTERVAL[0]);
  // Sideways relative to the line toward the player, left or right at random.
  const dx = camera.position.x - z.group.position.x, dz = camera.position.z - z.group.position.z;
  const d = Math.hypot(dx, dz) || 1, side = Math.random() < 0.5 ? -1 : 1;
  z.hopX = (-dz/d)*side; z.hopZ = (dx/d)*side;
  z.hopDist = R_HOP_DISTANCE * (z.def.upper ? 1 : 0.7);
  z.hopT = R_HOP_TIME;
}

// --- Fascinate Inline: kamikaze ---
// Lights its fuse once it's close and keeps coming. Six seconds later it goes off, hurting
// the player and anything else nearby. Killing it first puts the fuse out.
function updateKamikaze(z, distToPlayer, elapsed){
  if(z.dying) return;
  if(!z.fuseLit){
    if(distToPlayer < R_KAMIKAZE_TRIGGER){
      z.fuseLit = true;
      // Game time, not the wall clock: otherwise pausing for six seconds with a fuse lit
      // would set it off the instant play resumed.
      z.fuseStart = gameTime;
      startKamikazeFuse(z);
    }
    return;
  }
  updateKamikazeFuseSound(z);
  if(gameTime - z.fuseStart >= R_KAMIKAZE_FUSE) detonateKamikaze(z);
}

function detonateKamikaze(z){
  const pos = z.group.position.clone();
  stopKamikazeFuse(z);
  soundExplosion(computePan(pos));
  spawnExplosionVisual(pos, R_KAMIKAZE_RADIUS);
  const dmg = z.dmg * R_KAMIKAZE_DAMAGE;
  // Full force at the centre, easing to 40% at the edge of the blast.
  const pd = Math.hypot(camera.position.x - pos.x, camera.position.z - pos.z);
  if(pd <= R_KAMIKAZE_RADIUS) takeDamage(dmg * (1 - 0.6*pd/R_KAMIKAZE_RADIUS));
  for(const o of zombies){
    if(o === z || o.dying) continue;
    const d = Math.hypot(o.group.position.x - pos.x, o.group.position.z - pos.z);
    if(d <= R_KAMIKAZE_RADIUS) damageZombie(o, dmg * (1 - 0.6*d/R_KAMIKAZE_RADIUS), { knockFrom: pos, source:-1 });
  }
  z.noReward = true;
  killZombie(z, false);
}

// The fuse hiss follows the letter around, getting quieter with distance.
function startKamikazeFuse(z){
  if(!audioCtx || typeof wsndBuffers === 'undefined' || !wsndBuffers[SOUND_FUSE]) return;
  const src = audioCtx.createBufferSource();
  src.buffer = wsndBuffers[SOUND_FUSE]; src.loop = true;
  const gain = audioCtx.createGain(); gain.gain.value = 0;
  const pan = audioCtx.createStereoPanner();
  src.connect(gain).connect(pan).connect(masterGain);
  src.start();
  z.fuseSound = { src, gain, pan };
  updateKamikazeFuseSound(z);
}
function updateKamikazeFuseSound(z){
  const s = z.fuseSound; if(!s) return;
  const d = Math.hypot(camera.position.x - z.group.position.x, camera.position.z - z.group.position.z);
  const a = Math.max(0, 1 - d/30);
  s.gain.gain.value = 0.7*a*a;
  s.pan.pan.value = computePan(z.group.position);
}
function stopKamikazeFuse(z){
  if(!z || !z.fuseSound) return;
  try{ z.fuseSound.src.stop(); }catch(e){}
  try{ z.fuseSound.gain.disconnect(); }catch(e){}
  z.fuseSound = null;
}

// --- Fredericka the Great: spawner ---
// Every so often it buds off a lowercase copy of itself. Those copies aren't part of the
// boss's tally (they'd change what each R is worth mid-round), but the wave still waits
// for them to die.
function updateSpawner(z, delta){
  if(z.dying) return;
  z.spawnTimer = (z.spawnTimer === undefined) ? R_SPAWNER_INTERVAL : z.spawnTimer - delta;
  if(z.spawnTimer > 0) return;
  z.spawnTimer = R_SPAWNER_INTERVAL;
  const alive = zombies.filter(o=>o.spawnParent === z && !o.dying).length;
  if(alive >= R_SPAWNER_MAX_CHILDREN) return;
  const childDef = ENEMY_TYPES[rTypeId(z.def.font, false)];
  if(!childDef || !enemyTextures[childDef.id]) return;
  const at = clusterPointNear(z.group.position, 1.6);
  const child = spawnOneEnemy(childDef, at, { noCount:true });
  if(child){
    child.spawnParent = z;
    if(typeof spawnParticles === 'function'){
      spawnParticles(at.clone().setY(at.y + 0.8), { count:14, dir:new THREE.Vector3(0,1,0), spread:1.3,
        speed:[1.5,3.2], colors:[R_BLACK, 0x5a5560, 0xffffff], size:[0.06,0.12], drag:2, gravity:6, life:0.8, groundY:at.y });
    }
  }
}

// --- Berkshire Swash: hovering rs ---
// It throws small rs of its own font that drift out and hang in the air for a few seconds.
// Walking into one hurts; you can dodge them, or wait for them to fade.
let rMines = [];
function throwFloatingR(z){
  const tex = enemyTextures[rTypeId(z.def.font, false)] || enemyTextures[z.def.id];
  if(!tex) return;
  const from = z.group.position.clone(); from.y += z.height*0.6;
  // Aimed near the player rather than at them, so a stream of them builds a field to weave
  // through instead of every one homing straight in.
  const a = Math.random()*Math.PI*2, r = 0.6 + Math.random()*1.4;
  const to = new THREE.Vector3(camera.position.x + Math.cos(a)*r, camera.position.y - 0.5, camera.position.z + Math.sin(a)*r);
  const img = tex.image, h = 0.62, w = h*(img.width/img.height);
  const mat = new THREE.MeshLambertMaterial({ map:tex, transparent:true, alphaTest:0.4, side:THREE.DoubleSide,
    color: z.baseTint !== undefined ? z.baseTint : z.def.tint });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1), mat);
  mesh.scale.set(w, h, 1);
  mesh.position.copy(from);
  scene.add(mesh);
  rMines.push({ mesh, from, to, t:0, life:R_MINE_LIFE, dmg:z.dmg, w, h, phase:Math.random()*6.28 });
}

function updateRMines(delta){
  for(let i=rMines.length-1; i>=0; i--){
    const m = rMines[i];
    m.t += delta;
    if(m.t < R_MINE_THROW_TIME){
      // Eases out to its spot, then stops dead and hangs there.
      const k = m.t/R_MINE_THROW_TIME, e = 1 - Math.pow(1-k, 3);
      m.mesh.position.lerpVectors(m.from, m.to, e);
    } else {
      m.mesh.position.y = m.to.y + Math.sin((m.t + m.phase)*2.4)*0.12;
    }
    m.mesh.rotation.set(0, Math.atan2(camera.position.x - m.mesh.position.x, camera.position.z - m.mesh.position.z),
                        Math.sin(m.t*1.7 + m.phase)*0.25);
    // Fades over its last half-second.
    const left = R_MINE_THROW_TIME + m.life - m.t;
    m.mesh.material.opacity = Math.min(1, left/0.5);
    const dx = camera.position.x - m.mesh.position.x, dz = camera.position.z - m.mesh.position.z;
    const dy = (camera.position.y - 0.6) - m.mesh.position.y;
    const touched = Math.hypot(dx, dz) < R_MINE_RADIUS && Math.abs(dy) < 1.1;
    if(touched || left <= 0){
      if(touched){
        takeDamage(m.dmg);
        if(typeof spawnParticles === 'function'){
          spawnParticles(m.mesh.position.clone(), { count:12, dir:new THREE.Vector3(0,1,0), spread:1.6,
            speed:[1.2,2.6], colors:[m.mesh.material.color.getHex(), 0xffffff], size:[0.05,0.1], drag:2, gravity:4, life:0.6 });
        }
      }
      scene.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh.material.dispose();
      rMines.splice(i, 1);
    }
  }
}

function clearRMines(){
  rMines.forEach(m=>{ scene.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh.material.dispose(); });
  rMines = [];
}

// =================================================================
// TIMED VOICES
// =================================================================

// How long one frame of an animation shows. Normally an even share of the animation; a
// timed death stretches its opening frames so the cry finishes on the frame it should.
function enemyFrameDur(z, anim, key, frameIdx){
  if(key === ANIM_DEATH && z.deathLeadFrames && frameIdx < z.deathLeadFrames) return z.deathLeadFrameDur;
  return anim.duration/anim.frames;
}

// The shout for a swing, lined up so its last audible moment falls just after the blow:
// shorter shouts start a moment into the swing, longer ones start part-way through the clip.
// The swing itself is never slowed — its timing decides when the player gets hit.
function scheduleTimedAttackVoice(z){
  z.attackVoiceTimed = false;
  const vt = z.def.voiceTiming && z.def.voiceTiming.attack;
  if(!vt || !attackSoundLimiter(clock.getElapsedTime())) return;
  const clip = pickTimedEnemyClip(z.def.id, 'attack');
  if(!clip) return;   // not loaded: the hit frame falls back to the ordinary attack clip
  const anim = z.def.anims.attack;
  const impactAt = ((z.def.attackDamageFrame || 1) - 1) * anim.duration/anim.frames;
  const voiceLen = clip.span.end - clip.span.start;
  const startAt = impactAt + vt.overlap - voiceLen;      // seconds after the swing begins
  const delay = Math.max(0, startAt), skip = Math.max(0, -startAt);
  playEnemyBuffer(clip.name, z.group.position, 0.6, delay, clip.span.start + skip);
  z.attackVoiceTimed = true;
}

// The cry starts with the death, and frames before `endFrame` are slowed so that frame
// arrives exactly as the cry finishes. Returns false if it couldn't (not a timed type, or
// the clips aren't loaded), so the caller can play the ordinary groan instead.
function startTimedDeathVoice(z){
  const vt = z.def.voiceTiming && z.def.voiceTiming.dying;
  if(!vt) return false;
  const clip = pickTimedEnemyClip(z.def.id, 'dying');
  if(!clip) return false;
  const voiceLen = clip.span.end - clip.span.start;
  const lead = Math.max(1, vt.endFrame - 1);
  const normal = z.def.anims.death.duration / z.def.anims.death.frames;
  z.deathLeadFrames = lead;
  // Never faster than the animation was drawn, only slower.
  z.deathLeadFrameDur = Math.max(normal, voiceLen / lead);
  playEnemyBuffer(clip.name, z.group.position, 0.6, 0, clip.span.start);
  return true;
}
