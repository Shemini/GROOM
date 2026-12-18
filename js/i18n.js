"use strict";
// =================================================================
// LOCALISATION — Spanish and English.
//
// Game data (ALL_WEAPONS, STATS, ...) keeps its original `name` fields untouched: some logic
// still compares against them, so changing the data would quietly break behaviour. Display
// code asks the helpers below for the localised string instead, and falls back to the data
// value when a key is missing — so an untranslated string shows something rather than nothing.
//
// Strings take {placeholders}, filled by t(key, {name:value}).
// =================================================================

const I18N = {
  es: {
    // --- title screen ---
    'ui.play':'JUGAR', 'ui.settings':'AJUSTES', 'ui.language':'IDIOMA: ESPAÑOL',
    'ui.pressEnter':'PULSA ENTER', 'ui.ready':'LISTO', 'ui.loading':'CARGANDO',
    'ui.soundOn':'♪ SÍ', 'ui.soundOff':'♪ NO',
    'ui.pixelOn':'PÍXEL SÍ', 'ui.pixelOff':'PÍXEL NO',
    'ui.depthOn':'8-BIT SÍ', 'ui.depthOff':'8-BIT NO',

    // --- HUD ---
    'hud.ammo':'MUNICIÓN', 'hud.health':'SALUD', 'hud.stam':'VIGOR',
    'hud.down':'CAÍDOS', 'hud.pts':'PTS', 'hud.reloading':'RECARGANDO…',
    'hud.nowPlaying':'SONANDO', 'hud.empty':'VACÍO',
    'hud.level':'NV {n}', 'hud.wave':'OLEADA {n}', 'hud.money':'$ {n}',
    'hud.paused':'EN PAUSA', 'hud.lvSuffix':' NV{n}',
    'hud.double':'2x $/XP — {s}s', 'hud.vermut':'VERMUT x{m} — {s}s', 'hud.quick':'DEDILLOS x{m} — {s}s',

    // --- level up ---
    'lvl.title':'NUEVO NIVEL', 'lvl.funds':'FONDOS ${n}',
    'lvl.instruction':'ELIGE UNA MEJORA', 'lvl.keys':'1 · 2 · 3   R CAMBIAR',
    'lvl.reroll':'CAMBIAR (${n})', 'lvl.rerollNote':'EL PRECIO SUBE $50 CADA VEZ',
    'lvl.broke':'FONDOS INSUFICIENTES',
    'lvl.kindStat':'ATRIBUTO', 'lvl.kindWeapon':'ARMA', 'lvl.kindEvolve':'EVOLUCIÓN',
    'lvl.kindNew':'ARMA NUEVA', 'lvl.newWeaponDesc':'Se queda contigo toda la partida',
    'lvl.evolveTo':'EVOLUCIÓN: {w}', 'lvl.next':'Siguiente: {s}', 'lvl.step':'Nv{n}: {s}',

    // --- pause ---
    'pause.title':'PAUSA', 'pause.resume':'CONTINUAR', 'pause.settings':'AJUSTES',
    'pause.controls':'CONTROLES', 'pause.statsBtn':'ATRIBUTOS',
    'pause.stats':'ATRIBUTOS', 'pause.weapons':'ARMAS', 'pause.noWeapons':'SIN ARMAS',
    'pause.base':'BASE', 'pause.evolved':'EVOLUCIONADA +{n}', 'pause.level':'NV {n}/5',
    'pause.summary':'NV {lv} · {w} · {p} PTS',

    // --- controls ---
    'ctl.move':'Moverse', 'ctl.sprint':'Esprintar (gasta vigor)', 'ctl.look':'Mirar',
    'ctl.jump':'Saltar', 'key.space':'ESPACIO',
    'ctl.fire':'Disparar / golpear', 'ctl.reload':'Recargar', 'ctl.interact':'Comprar / usar / contratar',
    'ctl.slots':'Elegir ranura de arma', 'ctl.wheel':'Cambiar de arma', 'ctl.mute':'Silenciar',
    'ctl.cursor':'Liberar cursor y panel de ajustes', 'ctl.pause':'Pausa',
    'key.mouse':'RATÓN', 'key.click':'CLIC', 'key.wheel':'RUEDA', 'key.shift':'MAYÚS', 'key.esc':'ESC',

    // --- weapon stat labels (pause) ---
    'ws.DAMAGE':'DAÑO', 'ws.DPS':'DPS', 'ws.RATE':'CADENCIA', 'ws.MAGAZINE':'CARGADOR', 'ws.AMMO':'MUNICIÓN',
    'ws.RICOCHETS':'REBOTES', 'ws.BLAST':'EXPLOSIÓN', 'ws.PUDDLE':'CHARCO', 'ws.RANGE':'ALCANCE',
    'ws.BUBBLE':'BURBUJA', 'ws.LURE':'CEBO', 'ws.WIDTH':'ANCHO', 'ws.REACH':'ALCANCE',
    'ws.LASTS':'DURA', 'ws.FEAST':'FESTÍN', 'ws.SHOVE':'EMPUJE', 'ws.PIERCES':'PERFORA',
    'ws.INFECT':'CONTAGIO', 'ws.COUGH':'TOS', 'ws.SPREAD':'PROPAGA', 'ws.BURN':'QUEMA',
    'ws.BURNS':'ARDE', 'ws.SLASH':'TAJO', 'ws.SLASH RNG':'ALC. TAJO', 'ws.BLASTS':'ESTALLIDOS',
    'ws.BOOM':'DAÑO EXPL.', 'ws.BOOM RNG':'RADIO EXPL.',

    // --- banners ---
    'bn.horde':'¡OLEADA!', 'bn.hordeSub':'Llega una avalancha de invitados',
    'bn.hordeEnd':'OLEADA SUPERADA', 'bn.hordeEndSub':'Respira, que vienen más',
    'bn.miniBoss':'¡INVITADO DE HONOR!', 'bn.miniBossSub':'Uno enorme viene a por ti',
    'mb.name':'{n} DE HONOR',
    'hype.text':'¡{s}!', 'hype.sub':'+{d}% DAÑO · x{p} PTS',
    'lvl.kindNewSkill':'NUEVA · QUEDAN {n}', 'lvl.skillLevel':'NV {n}',
    'lvl.kindReward':'RECOMPENSA', 'lvl.rewardTitle':'RECOMPENSA DE HONOR', 'lvl.rewardInstruction':'ELIGE UNA HABILIDAD LEGENDARIA',
    'box.opened':'¡CAJA SORPRESA!',
    'lb.title':'CLASIFICACIÓN', 'lb.loading':'Cargando la clasificación…', 'lb.unavailable':'La clasificación no está disponible ahora mismo.',
    'lb.empty':'Aún no hay puntuaciones. ¡Sé el primero!', 'lb.wouldPlace':'Esta partida quedaría en el puesto {n}',
    'lb.checking':'Comprobando tu cuenta…', 'lb.saving':'Guardando tu puntuación…',
    'lb.saved':'Puntuación guardada en tu cuenta ({u}).', 'lb.newBest':'¡Nuevo récord personal! Guardado en tu cuenta ({u}).',
    'lb.saveError':'No se pudo guardar la puntuación.',
    'lb.login':'Inicia sesión para guardar tu puntuación. Esta partida se guardará en cuanto entres.', 'lb.loginBtn':'INICIAR SESIÓN',
    'lb.accountBtn':'MI CUENTA',
    'lb.pending':'Tu cuenta está pendiente de aprobación: esta puntuación no se guarda.',
    'lb.verify':'Confirma tu email para guardar tus puntuaciones.', 'lb.profile':'Completa tu perfil para guardar tus puntuaciones.',
    'lb.rejected':'Esta cuenta no puede guardar puntuaciones.',
    'rar.normal':'NORMAL', 'rar.uncommon':'POCO COMÚN', 'rar.rare':'RARO', 'rar.epic':'ÉPICO', 'rar.legendary':'LEGENDARIO',
    'fx.health':'salud máx.', 'fx.reloadTime':'tiempo de recarga', 'fx.intensity':'intensidad', 'fx.crit':'crítico',
    'en.TrajeA':'TRAJE', 'en.TrajeB':'TRAJE GORDO', 'en.MujerA':'INVITADA',
    'en.NinoA':'NIÑO', 'en.NinaA':'NIÑA',
    'bn.box':'CAJA DE FIESTA', 'bn.boxAll':'¡Ya las tienes todas!',
    'bn.boxGot':'¡{w}!', 'bn.boxSwap':'{w} — elige cuál reemplazar',
    'bn.evolved':'ARMA EVOLUCIONADA', 'bn.evolvedSub':'{a} → {b}',
    'bn.combo':'+{n}% daño y botín',
    'bn.guitar':'GUITARRISTA', 'bn.guitarLeaves':'Se marcha ofendido',
    'bn.drafted':'Arma conseguida — para toda la partida',
    'bn.statEvolved':'Atributo evolucionado', 'bn.sabas':'¡DOBLE NIVEL!', 'bn.sabasSub':'Sabas lo sabe todo',
    'boss.name':'LA R',
    'bn.bossRise':'¡SE LEVANTA LA R!', 'bn.bossRiseSub':'Nadie la pronuncia bien',
    'bn.bossFall':'LA R HA CAÍDO', 'bn.bossFallSub':'...por ahora',
    'bn.ammo':'PLATO FUERTE', 'bn.ammoSub':'Munición recargada',
    'bn.health':'ENSALADA', 'bn.healthSub':'Salud restaurada',
    'bn.double':'POSTRE', 'bn.doubleSub':'2x dinero y XP — 20s',
    'bn.vermut':'VERMUT', 'bn.vermutSub':'x{m} daño — {s}s',

    // --- prompts ---
    'pr.buy':'[E] COMPRAR {w} — ${c}', 'pr.equip':'[E] EQUIPAR {w}',
    'pr.ammoFull':'{w} — MUNICIÓN LLENA', 'pr.buyAmmo':'[E] COMPRAR MUNICIÓN — ${c}',
    'pr.boxOpening':'ABRIENDO...', 'pr.boxOpen':'[E] ABRIR CAJA DE FIESTA — ${c}',
    'pr.boxPrice':'CAJA DE FIESTA — ${c}',
    'pr.guitarWith':'GUITARRISTA — ya te acompaña', 'pr.guitarHire':'[E] CONTRATAR GUITARRISTA — ${c}',
    'pr.guitarFree':'[E] CONTRATAR GUITARRISTA — GRATIS', 'pr.notCarried':'{w} — no la llevas',

    // --- swap / game over ---
    'sw.title':'INVENTARIO LLENO', 'sw.sub':'Elige un arma para cambiarla por {w}',
    'go.title':'HAS MUERTO', 'go.restart':'REINTENTAR',
    'go.stats':'{w} · Nivel {l} · {k} caídos · {p} puntos',
    'go.summary':'{w} · NV {l}', 'go.score':'PUNTUACIÓN FINAL',
    'go.points':'PUNTOS', 'go.pace':'RITMO', 'go.kpmShort':'bajas/min',
    'go.statsTitle':'ESTADÍSTICAS', 'go.kills':'Enemigos abatidos', 'go.kpm':'Bajas por minuto',
    'go.level':'Nivel', 'go.time':'Tiempo',
    'go.damage':'DAÑO POR ARMA', 'go.noDamage':'SIN DAÑO REGISTRADO',
    'set.title':'AJUSTES', 'set.sens':'Sensibilidad del ratón', 'set.volume':'Volumen',
    'set.lang':'Idioma', 'set.langName':'ESPAÑOL', 'set.back':'VOLVER',
    'set.kids':'Infanticidio', 'set.on':'SÍ', 'set.off':'NO',

    // --- combo stages ---
    'combo.0':'SERIO', 'combo.1':'CONTENTO', 'combo.2':'EUFÓRICO', 'combo.3':'LOCO', 'combo.4':'DEMONIO',

    // --- weapons (by index) ---
    'w.0':'PUÑOS', 'w.1':'PISTOLA DE PLOMOS', 'w.2':'ESCOPETILLA DE PLOMOS',
    'w.3':'METRALLETA DE BALINES', 'w.4':'VARITA DE BURBUJAS', 'w.5':'JAMÓN IBÉRICO',
    'w.6':'PETARDOS', 'w.7':'TEQUIFRESA', 'w.8':'CAÑÓN DE CONFETTI',
    'w.9':'CAÑÓN DE CO2', 'w.10':'PUNTERO LÁSER', 'w.11':'ESPADA DE TARTA',
    'e.0':'ESPADA DE TARTA', 'e.1':'PISTOLAS GEMELAS', 'e.2':'RIFLE PERFORANTE', 'e.3':'METRALLETA AUTOMÁTICA',
    'e.4':'PACIENTE CERO', 'e.5':'JAMÓN EXPLOSIVO', 'e.6':'TRACA', 'e.7':'GARRAFÓN',
    'e.8':'FIESTA TOTAL', 'e.9':'LANZALLAMAS', 'e.10':'LÁSER QUIRÚRGICO', 'e.11':'ESPADA DEL BANQUETE',

    // --- stats ---
    's.damage':'DAÑO', 's.fireRate':'CADENCIA', 's.moveSpeed':'VELOCIDAD', 's.maxHealth':'VITALIDAD',
    's.reloadSpeed':'RECARGA', 's.ammoCapacity':'MUNICIÓN', 's.armor':'ARMADURA',
    's.xpMult':'INTELIGENCIA', 's.critChance':'PRECISIÓN', 's.enemyIntensity':'SED DE SANGRE',
    'sd.damage':'Daño de las armas', 'sd.fireRate':'Velocidad de disparo',
    'sd.moveSpeed':'Velocidad de movimiento', 'sd.maxHealth':'Salud máxima (cura al elegirla)',
    'sd.reloadSpeed':'Tiempo de recarga', 'sd.ammoCapacity':'Cargador y reserva (solo el tope)',
    'sd.armor':'Reduce el daño recibido', 'sd.xpMult':'XP por muerte',
    'sd.critChance':'Probabilidad de crítico', 'sd.enemyIntensity':'Más y más duros — mayor recompensa',
    // Stat evolutions
    'se.damage':'PURA INQUINA', 'sed.damage':'El combo multiplica aún más tu daño: hasta x2 extra en Demonio',
    'se.fireRate':'DISPARADOR PRECOZ', 'sed.fireRate':'20% de probabilidad de disparar dos veces',
    'se.moveSpeed':'PETARDO EN EL CULO', 'sed.moveSpeed':'Recibes un 20% menos de daño mientras esprintas',
    'se.maxHealth':'VITAMINA B12', 'sed.maxHealth':'Recuperas un 10% de salud por minuto',
    'se.reloadSpeed':'DEDILLOS RÁPIDOS', 'sed.reloadSpeed':'+25% de daño durante 3s tras recargar con el cargador vacío',
    'se.ammoCapacity':'CARTUCHOS CATALANES', 'sed.ammoCapacity':'15% de los disparos no gastan munición',
    'se.armor':'PECHOLATA', 'sed.armor':'Una coraza que absorbe golpes y se recarga cada minuto',
    'se.xpMult':'SABAS', 'sed.xpMult':'20% de probabilidad de subir dos niveles a la vez',
    'se.critChance':'OJO DE HALCÓN', 'sed.critChance':'Los críticos pueden volver a ser críticos',
    'se.enemyIntensity':'PACTO CON SATÁN', 'sed.enemyIntensity':'Desbloquea un quinto nivel de combo: DEMONIO',

    // --- level-up step labels, built from the stat and amount ---
    'lv.damage':'+{n}% daño', 'lv.fireRate':'+{n}% cadencia', 'lv.ammo':'+{n}% munición',
    'lv.bounce':'+{n} rebote', 'lv.dot':'+{n}% daño continuo', 'lv.knockback':'+{n}% empuje',
    'lv.radius':'+{n}% radio', 'lv.duration':'+{n}% duración',
    'lv.radius.grenade':'+{n}% radio de explosión', 'lv.radius.puddle':'+{n}% radio del charco',
    'lv.radius.cone':'+{n}% alcance del cono', 'lv.radius.bubble':'+{n}% tamaño de burbuja',
    'lv.radius.bait':'+{n}% radio del cebo', 'lv.radius.stream':'+{n}% anchura del chorro',
    'lv.radius.melee':'+{n}% alcance',
    'lv.duration.puddle':'+{n}% duración del charco', 'lv.duration.bubble':'+{n}% vida de burbuja',
    'lv.duration.bait':'+{n}% jamón (más segundos)', 'lv.duration.stream':'+{n}% alcance del chorro',

    // --- evolution steps ---
    'ev.pierceCount':'+1 enemigo perforado', 'ev.bounce':'+1 rebote', 'ev.knockback':'+empuje',
    'ev.infectChance':'+probabilidad de contagio', 'ev.coughDamage':'+daño de la tos',
    'ev.coughSpread':'+probabilidad de propagación', 'ev.burnDamage':'+daño por quemadura',
    'ev.burnDuration':'+duración de quemadura', 'ev.windDamage':'+daño del tajo',
    'ev.windRange':'+alcance del tajo', 'ev.damage':'+daño', 'ev.bigDamage':'+25% daño', 'ev.ammo':'+munición',
    'ev.spread':'+dispersión', 'ev.fireRate':'+cadencia', 'ev.explosionDamage':'+daño de explosión',
    'ev.explosionRadius':'+radio de explosión', 'ev.radius':'+radio', 'ev.subCount':'+1 petardo',
    'ev.dot':'+daño continuo', 'ev.duration':'+duración',
  },

  en: {
    'ui.play':'PLAY', 'ui.settings':'SETTINGS', 'ui.language':'LANGUAGE: ENGLISH',
    'ui.pressEnter':'PRESS ENTER', 'ui.ready':'READY', 'ui.loading':'LOADING',
    'ui.soundOn':'♪ ON', 'ui.soundOff':'♪ OFF',
    'ui.pixelOn':'PIXEL ON', 'ui.pixelOff':'PIXEL OFF',
    'ui.depthOn':'8-BIT ON', 'ui.depthOff':'8-BIT OFF',

    'hud.ammo':'AMMO', 'hud.health':'HEALTH', 'hud.stam':'STAM',
    'hud.down':'DOWN', 'hud.pts':'PTS', 'hud.reloading':'RELOADING…',
    'hud.nowPlaying':'NOW PLAYING', 'hud.empty':'EMPTY',
    'hud.level':'LV {n}', 'hud.wave':'WAVE {n}', 'hud.money':'$ {n}',
    'hud.paused':'PAUSED', 'hud.lvSuffix':' LV{n}',
    'hud.double':'2x $/XP — {s}s', 'hud.vermut':'VERMOUTH x{m} — {s}s', 'hud.quick':'QUICK FINGERS x{m} — {s}s',

    'lvl.title':'LEVEL UP', 'lvl.funds':'FUNDS ${n}',
    'lvl.instruction':'CHOOSE ONE UPGRADE', 'lvl.keys':'1 · 2 · 3   R REROLL',
    'lvl.reroll':'REROLL (${n})', 'lvl.rerollNote':'COST RISES $50 EACH TIME',
    'lvl.broke':'NOT ENOUGH FUNDS',
    'lvl.kindStat':'STAT', 'lvl.kindWeapon':'WEAPON', 'lvl.kindEvolve':'EVOLVE',
    'lvl.kindNew':'NEW WEAPON', 'lvl.newWeaponDesc':'Yours for the rest of the run',
    'lvl.evolveTo':'EVOLVE: {w}', 'lvl.next':'Next: {s}', 'lvl.step':'Lv{n}: {s}',

    'pause.title':'PAUSED', 'pause.resume':'RESUME', 'pause.settings':'SETTINGS',
    'pause.controls':'CONTROLS', 'pause.statsBtn':'STATS',
    'pause.stats':'STATS', 'pause.weapons':'WEAPONS', 'pause.noWeapons':'NO WEAPONS',
    'pause.base':'BASE', 'pause.evolved':'EVOLVED +{n}', 'pause.level':'LV {n}/5',
    'pause.summary':'LV {lv} · {w} · {p} PTS',

    'ctl.move':'Move', 'ctl.sprint':'Sprint (uses stamina)', 'ctl.look':'Look',
    'ctl.jump':'Jump', 'key.space':'SPACE',
    'ctl.fire':'Fire / swing', 'ctl.reload':'Reload', 'ctl.interact':'Buy / interact / hire',
    'ctl.slots':'Select weapon slot', 'ctl.wheel':'Cycle weapons', 'ctl.mute':'Mute',
    'ctl.cursor':'Release cursor & tuning panel', 'ctl.pause':'Pause',
    'key.mouse':'MOUSE', 'key.click':'CLICK', 'key.wheel':'WHEEL', 'key.shift':'SHIFT', 'key.esc':'ESC',

    'ws.DAMAGE':'DAMAGE', 'ws.DPS':'DPS', 'ws.RATE':'RATE', 'ws.MAGAZINE':'MAGAZINE', 'ws.AMMO':'AMMO',
    'ws.RICOCHETS':'RICOCHETS', 'ws.BLAST':'BLAST', 'ws.PUDDLE':'PUDDLE', 'ws.RANGE':'RANGE',
    'ws.BUBBLE':'BUBBLE', 'ws.LURE':'LURE', 'ws.WIDTH':'WIDTH', 'ws.REACH':'REACH',
    'ws.LASTS':'LASTS', 'ws.FEAST':'FEAST', 'ws.SHOVE':'SHOVE', 'ws.PIERCES':'PIERCES',
    'ws.INFECT':'INFECT', 'ws.COUGH':'COUGH', 'ws.SPREAD':'SPREAD', 'ws.BURN':'BURN',
    'ws.BURNS':'BURNS', 'ws.SLASH':'SLASH', 'ws.SLASH RNG':'SLASH RNG', 'ws.BLASTS':'BLASTS',
    'ws.BOOM':'BOOM', 'ws.BOOM RNG':'BOOM RNG',

    'bn.horde':'HORDE!', 'bn.hordeSub':'A flood of guests is coming',
    'bn.hordeEnd':'HORDE SURVIVED', 'bn.hordeEndSub':'Catch your breath, more are coming',
    'bn.miniBoss':'GUEST OF HONOUR!', 'bn.miniBossSub':'A huge one is coming for you',
    'mb.name':'{n} OF HONOUR',
    'hype.text':'{s}!', 'hype.sub':'+{d}% DMG · x{p} PTS',
    'lvl.kindNewSkill':'NEW · {n} LEFT', 'lvl.skillLevel':'LV {n}',
    'lvl.kindReward':'REWARD', 'lvl.rewardTitle':'HONOUR REWARD', 'lvl.rewardInstruction':'CHOOSE A LEGENDARY SKILL',
    'box.opened':'MYSTERY BOX!',
    'lb.title':'LEADERBOARD', 'lb.loading':'Loading the leaderboard…', 'lb.unavailable':'The leaderboard isn\'t available right now.',
    'lb.empty':'No scores yet. Be the first!', 'lb.wouldPlace':'This run would place {n}',
    'lb.checking':'Checking your account…', 'lb.saving':'Saving your score…',
    'lb.saved':'Score saved to your account ({u}).', 'lb.newBest':'New personal best! Saved to your account ({u}).',
    'lb.saveError':'The score couldn\'t be saved.',
    'lb.login':'Log in to store your score. This run will be saved as soon as you do.', 'lb.loginBtn':'LOG IN',
    'lb.accountBtn':'MY ACCOUNT',
    'lb.pending':'Your account is waiting for approval: this score isn\'t saved.',
    'lb.verify':'Confirm your email to save your scores.', 'lb.profile':'Finish your profile to save your scores.',
    'lb.rejected':'This account can\'t save scores.',
    'rar.normal':'NORMAL', 'rar.uncommon':'UNCOMMON', 'rar.rare':'RARE', 'rar.epic':'EPIC', 'rar.legendary':'LEGENDARY',
    'fx.health':'max health', 'fx.reloadTime':'reload time', 'fx.intensity':'intensity', 'fx.crit':'crit chance',
    'en.TrajeA':'SUIT', 'en.TrajeB':'BIG SUIT', 'en.MujerA':'GUEST',
    'en.NinoA':'BOY', 'en.NinaA':'GIRL',
    'bn.box':'PARTY BOX', 'bn.boxAll':'You already own them all!',
    'bn.boxGot':'{w}!', 'bn.boxSwap':'{w} — choose one to replace',
    'bn.evolved':'WEAPON EVOLVED', 'bn.evolvedSub':'{a} → {b}',
    'bn.combo':'+{n}% damage & loot',
    'bn.guitar':'GUITARIST', 'bn.guitarLeaves':'Storms off, offended',
    'bn.drafted':'Weapon acquired — yours for the run',
    'bn.statEvolved':'Stat evolved', 'bn.sabas':'DOUBLE LEVEL!', 'bn.sabasSub':'Sabas knows everything',
    'boss.name':'THE R',
    'bn.bossRise':'THE R RISES!', 'bn.bossRiseSub':'Nobody pronounces it right',
    'bn.bossFall':'THE R HAS FALLEN', 'bn.bossFallSub':'...for now',
    'bn.ammo':'MAIN COURSE', 'bn.ammoSub':'Ammo refilled',
    'bn.health':'SALAD', 'bn.healthSub':'Health restored',
    'bn.double':'DESSERT', 'bn.doubleSub':'2x money & XP — 20s',
    'bn.vermut':'VERMOUTH', 'bn.vermutSub':'x{m} damage — {s}s',

    'pr.buy':'[E] BUY {w} — ${c}', 'pr.equip':'[E] EQUIP {w}',
    'pr.ammoFull':'{w} — AMMO FULL', 'pr.buyAmmo':'[E] BUY AMMO — ${c}',
    'pr.boxOpening':'OPENING...', 'pr.boxOpen':'[E] OPEN PARTY BOX — ${c}',
    'pr.boxPrice':'PARTY BOX — ${c}',
    'pr.guitarWith':'GUITARIST — already with you', 'pr.guitarHire':'[E] HIRE GUITARIST — ${c}',
    'pr.guitarFree':'[E] HIRE GUITARIST — FREE', 'pr.notCarried':'{w} — not carried',

    'sw.title':'INVENTORY FULL', 'sw.sub':'Choose a weapon to replace with {w}',
    'go.title':'YOU DIED', 'go.restart':'RESTART',
    'go.stats':'{w} · Level {l} · {k} down · {p} points',
    'go.summary':'{w} · LV {l}', 'go.score':'FINAL SCORE',
    'go.points':'POINTS', 'go.pace':'PACE', 'go.kpmShort':'kills/min',
    'go.statsTitle':'STATS', 'go.kills':'Enemies killed', 'go.kpm':'Kills per minute',
    'go.level':'Level', 'go.time':'Time',
    'go.damage':'DAMAGE BY WEAPON', 'go.noDamage':'NO DAMAGE RECORDED',
    'set.title':'SETTINGS', 'set.sens':'Mouse sensitivity', 'set.volume':'Volume',
    'set.lang':'Language', 'set.langName':'ENGLISH', 'set.back':'BACK',
    'set.kids':'Infanticide', 'set.on':'ON', 'set.off':'OFF',

    'combo.0':'SERIOUS', 'combo.1':'HAPPY', 'combo.2':'ECSTATIC', 'combo.3':'CRAZY', 'combo.4':'DEMON',

    'w.0':'FISTS', 'w.1':'PELLET PISTOL', 'w.2':'PELLET RIFLE',
    'w.3':'BB SUBMACHINE GUN', 'w.4':'BUBBLE WAND', 'w.5':'IBÉRICO HAM',
    'w.6':'FIRECRACKERS', 'w.7':'TEQUIFRESA', 'w.8':'CONFETTI CANNON',
    'w.9':'CO2 CANNON', 'w.10':'LASER POINTER', 'w.11':'CAKE SWORD',
    'e.0':'CAKE SWORD', 'e.1':'TWIN PISTOLS', 'e.2':'PIERCING RIFLE', 'e.3':'AUTOMATIC BB GUN',
    'e.4':'PATIENT ZERO', 'e.5':'EXPLOSIVE HAM', 'e.6':'FIRECRACKER CHAIN', 'e.7':'BOOTLEG BOOZE',
    'e.8':'TOTAL FIESTA', 'e.9':'FLAMETHROWER', 'e.10':'SURGICAL LASER', 'e.11':'BANQUET BLADE',

    's.damage':'DAMAGE', 's.fireRate':'FIRE RATE', 's.moveSpeed':'SPEED', 's.maxHealth':'VITALITY',
    's.reloadSpeed':'RELOAD', 's.ammoCapacity':'AMMO', 's.armor':'ARMOUR',
    's.xpMult':'INTELLECT', 's.critChance':'PRECISION', 's.enemyIntensity':'BLOODLUST',
    'sd.damage':'Weapon damage', 'sd.fireRate':'Firing speed',
    'sd.moveSpeed':'Movement speed', 'sd.maxHealth':'Max health (heals when taken)',
    'sd.reloadSpeed':'Reload time', 'sd.ammoCapacity':'Magazine and reserve (cap only)',
    'sd.armor':'Reduces damage taken', 'sd.xpMult':'XP per kill',
    'sd.critChance':'Critical hit chance', 'sd.enemyIntensity':'More and tougher — bigger rewards',
    'se.damage':'PURE SPITE', 'sed.damage':'Your combo multiplies damage further: up to x2 extra at Demon',
    'se.fireRate':'PREMATURE TRIGGER', 'sed.fireRate':'20% chance to fire twice',
    'se.moveSpeed':'FIRECRACKER IN THE BUM', 'sed.moveSpeed':'Take 20% less damage while sprinting',
    'se.maxHealth':'VITAMIN B12', 'sed.maxHealth':'Regenerate 10% of your health per minute',
    'se.reloadSpeed':'QUICK FINGERS', 'sed.reloadSpeed':'+25% damage for 3s after reloading an empty magazine',
    'se.ammoCapacity':'CATALAN CARTRIDGES', 'sed.ammoCapacity':'15% of shots cost no ammo',
    'se.armor':'TIN CHEST', 'sed.armor':'A shield that soaks up hits and refills every minute',
    'se.xpMult':'SABAS', 'sed.xpMult':'20% chance to gain two levels at once',
    'se.critChance':'HAWKEYE', 'sed.critChance':'Critical hits can crit again',
    'se.enemyIntensity':'PACT WITH SATAN', 'sed.enemyIntensity':'Unlocks a fifth combo stage: DEMON',

    'lv.damage':'+{n}% damage', 'lv.fireRate':'+{n}% fire rate', 'lv.ammo':'+{n}% ammo',
    'lv.bounce':'+{n} ricochet', 'lv.dot':'+{n}% damage over time', 'lv.knockback':'+{n}% knockback',
    'lv.radius':'+{n}% radius', 'lv.duration':'+{n}% duration',
    'lv.radius.grenade':'+{n}% blast radius', 'lv.radius.puddle':'+{n}% puddle radius',
    'lv.radius.cone':'+{n}% cone range', 'lv.radius.bubble':'+{n}% bubble size',
    'lv.radius.bait':'+{n}% lure radius', 'lv.radius.stream':'+{n}% stream width',
    'lv.radius.melee':'+{n}% reach',
    'lv.duration.puddle':'+{n}% puddle duration', 'lv.duration.bubble':'+{n}% bubble life',
    'lv.duration.bait':'+{n}% ham (more seconds)', 'lv.duration.stream':'+{n}% stream reach',

    'ev.pierceCount':'+1 enemy pierced', 'ev.bounce':'+1 ricochet', 'ev.knockback':'+knockback',
    'ev.infectChance':'+infection chance', 'ev.coughDamage':'+cough damage',
    'ev.coughSpread':'+spread chance', 'ev.burnDamage':'+burn damage',
    'ev.burnDuration':'+burn duration', 'ev.windDamage':'+slash damage',
    'ev.windRange':'+slash range', 'ev.damage':'+damage', 'ev.bigDamage':'+25% damage', 'ev.ammo':'+ammo capacity',
    'ev.spread':'+spread', 'ev.fireRate':'+fire rate', 'ev.explosionDamage':'+explosion damage',
    'ev.explosionRadius':'+explosion radius', 'ev.radius':'+radius', 'ev.subCount':'+1 firecracker',
    'ev.dot':'+damage over time', 'ev.duration':'+duration',
  },
};

const LANGUAGES = ['es','en'];
const LANG_STORAGE_KEY = 'groom.lang';

// Remembered between visits; otherwise taken from the browser, defaulting to Spanish.
function detectLanguage(){
  try{
    const saved = window.localStorage && localStorage.getItem(LANG_STORAGE_KEY);
    if(saved && I18N[saved]) return saved;
  }catch(e){}
  const nav = (navigator.language || navigator.userLanguage || 'es').toLowerCase();
  return nav.startsWith('en') ? 'en' : 'es';
}

let currentLang = detectLanguage();

// Missing in the current language -> try the other one -> fall back to the key itself, so a
// gap is visible during testing rather than rendering as a blank.
function t(key, params){
  let s = (I18N[currentLang] && I18N[currentLang][key]);
  if(s === undefined){
    for(const l of LANGUAGES){ if(I18N[l][key] !== undefined){ s = I18N[l][key]; break; } }
  }
  if(s === undefined) return key;
  if(params) s = s.replace(/\{(\w+)\}/g, (m, k)=> (params[k] !== undefined ? params[k] : m));
  return s;
}

// --- display helpers: localised name, falling back to the data value ---
function weaponName(wIdx){
  const k = 'w.'+wIdx;
  const v = t(k);
  return v === k ? ((ALL_WEAPONS[wIdx] && ALL_WEAPONS[wIdx].name) || '') : v;
}
function evolutionName(wIdx){
  const k = 'e.'+wIdx;
  const v = t(k);
  return v === k ? ((EVOLUTIONS[wIdx] && EVOLUTIONS[wIdx].name) || '') : v;
}
function statName(stat){ const k='s.'+stat.key, v=t(k); return v===k ? stat.name : v; }
function statDesc(stat){ const k='sd.'+stat.key, v=t(k); return v===k ? stat.desc : v; }
function statEvolutionName(key){ return t('se.'+key); }
function statEvolutionDesc(key){ return t('sed.'+key); }
function comboLabel(stage){ return t('combo.'+stage); }

// Level-up step labels are built from the step itself (stat + amount) rather than stored as
// finished sentences, so they translate without a copy per weapon. Radius and duration pick a
// weapon-specific wording where one exists — "blast radius" rather than a bare "radius".
function levelStepLabel(wIdx, step){
  if(!step) return '';
  const w = ALL_WEAPONS[wIdx] || {};
  const n = (step.stat === 'bounce') ? step.amount : Math.round(step.amount*100);
  if(step.stat === 'radius' || step.stat === 'duration'){
    const specific = 'lv.'+step.stat+'.'+w.type;
    const v = t(specific, {n});
    if(v !== specific) return v;
  }
  const generic = 'lv.'+step.stat;
  const g = t(generic, {n});
  return g === generic ? (step.label || '') : g;
}
function evolutionStepLabel(key){
  const k = 'ev.'+key, v = t(k);
  return v === k ? ((EVO_KEY_LABELS && EVO_KEY_LABELS[key]) || key) : v;
}

// --- static markup ---
// Anything tagged data-i18n="key" in the HTML gets its text replaced on a language change.
function applyStaticTranslations(){
  document.querySelectorAll('[data-i18n]').forEach(node=>{
    node.textContent = t(node.getAttribute('data-i18n'));
  });
  document.documentElement.lang = currentLang;
}

function setLanguage(lang){
  if(!I18N[lang]) return;
  currentLang = lang;
  try{ localStorage.setItem(LANG_STORAGE_KEY, lang); }catch(e){}
  applyStaticTranslations();
  // Dynamic pieces redraw themselves next frame; a few need an explicit nudge.
  if(typeof hudLast !== 'undefined'){ for(const k in hudLast) delete hudLast[k]; }
  if(typeof buildArsenalSlots === 'function' && typeof hudRefs !== 'undefined' && hudRefs) buildArsenalSlots();
  if(typeof refreshLandingText === 'function') refreshLandingText();
  if(typeof updateHUD === 'function') { try{ updateHUD(); }catch(e){} }
}

function cycleLanguage(){
  const i = LANGUAGES.indexOf(currentLang);
  setLanguage(LANGUAGES[(i+1) % LANGUAGES.length]);
}
