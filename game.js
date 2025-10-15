/* Vikingos - Prototipo mÃ³vil HTML5 Canvas */
(function(){
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  let W = 360, H = 640; // tamaÃ±o lÃ³gico
  function resize(){
    const vw = Math.min(window.innerWidth, 430);
    const vh = Math.min(window.innerHeight, 920);
    W = vw; H = vh;
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  window.addEventListener('resize', resize);
  resize();

  // UI
  const modeEl = document.getElementById('mode');
  const roundEl = document.getElementById('round');
  const scoreEl = document.getElementById('score');
  const timerEl = document.getElementById('timer');
  const resetBtn = document.getElementById('reset');
  const controlsEl = document.getElementById('controls');
  const btnUp = document.getElementById('btnUp');
  const btnDown = document.getElementById('btnDown');
  const aimPad = document.getElementById('aimPad');
  const overlayEl = document.getElementById('overlay');
  const messageEl = document.getElementById('message');
  const moscoImg = document.getElementById('moscoImg');
  const againBtn = document.getElementById('again');
  // Final splash + resultados
  const finalSplashEl = document.getElementById('finalSplash');
  const finalImg = document.getElementById('finalImg');
  const finalTitle = document.getElementById('finalTitle');
  const finalContinue = document.getElementById('finalContinue');
  const finalResultsEl = document.getElementById('finalResults');
  const frName = document.getElementById('frName');
  const frSave = document.getElementById('frSave');
  const frScores = document.getElementById('frScores');
  const frNew = document.getElementById('frNew');
  const teamSelectEl = document.getElementById('teamSelect');
  const teamButtons = teamSelectEl ? teamSelectEl.querySelectorAll('button.team') : [];
  const captainSelectEl = document.getElementById('captainSelect');
  const captainButtons = captainSelectEl ? captainSelectEl.querySelectorAll('button.captain') : [];
  const splashEl = document.getElementById('splash');
  const startBtn = document.getElementById('start');

  // ImÃ¡genes de equipos
  const imgVikingos = new Image(); imgVikingos.src = 'assets/vikingos.svg';
  let imgOpponent = new Image();
  let opponentName = 'Rival';
  const TEAMS = {
    'Rhinos': 'assets/rhinos.svg',
    'Tlacuaches': 'assets/tlacuaches.svg',
    'Plateados': 'assets/plateados.svg',
    'Panteras': 'assets/panteras.svg',
    'Perros': 'assets/perros.svg',
    'Corsarios': 'assets/corsarios.svg',
  };
  function setOpponent(name){
    opponentName = (name && TEAMS[name]) ? name : 'Rival';
    const src = TEAMS[opponentName] || 'assets/rival.svg';
    imgOpponent = new Image();
    imgOpponent.src = src;
  }

  // Preload de imágenes para una experiencia fluida
  const IMG_CACHE = {};
  function preloadImages(urls){
    const unique = Array.from(new Set(urls));
    return Promise.all(unique.map(url=> new Promise(resolve=>{
      const im = new Image();
      im.onload = ()=> resolve(url);
      im.onerror = ()=> resolve(url);
      im.src = url;
      IMG_CACHE[url] = im;
    })));
  }
  function preloadAssets(){
    const base = [
      'assets/vikingos.svg','assets/rival.svg',
      'assets/mosco_serio.svg','assets/mosco_ganador.svg','assets/mosco_perdedor.svg',
      'assets/mosco_enojado.svg','assets/mosco_enojado2.svg','assets/mosco_capitan.svg',
      'assets/coach_belichick.svg','assets/coach_andy.svg','assets/coach_tomlin.svg',
      'assets/arrow_up.svg','assets/arrow_down.svg'
    ];
    const teamImgs = Object.values(TEAMS);
    preloadImages(base.concat(teamImgs)).catch(()=>{});
  }
  // Lanzar el preload en cuanto se carga el script
  try{ preloadAssets(); }catch(e){}

  // Estados
  let mode = 'offense'; // 'offense' | 'defense'
  let state = 'aim';     // 'aim' | 'flying' | 'result'
  let lastTime = 0;

  // Campo
  const field = { left: 16, right: () => W - 16, top: 16, bottom: () => H - 16 };
  function getEndZoneW(){
    const fw = field.right()-field.left;
    return Math.min(56, Math.max(36, fw * 0.12));
  }

  // Entidades
  const qb = { x: 80, y: H/2, r: 18, vy: 0 };
  const receiver = { x: W - 80, y: H/2, r: 18, vy: 90 };
  let defendersAI = [];
  let defendersPlayer = [];
  let moveDir = 0; // -1 arriba, 1 abajo, 0 quieto
  const DEF_MOVE_SPEED = 220;
  const ball = { x: qb.x, y: qb.y, r: 8, vx: 0, vy: 0, flying: false };

  // Control resortera
  const input = { active: false, sx: 0, sy: 0, x: 0, y: 0 };

  // Config
  const PASS_SCALE = 3.0;      // fuerza de pase vs arrastre
  const PASS_MAX = 600;        // velocidad mÃ¡x px/s
  const CATCH_RADIUS = 22;     // radio de atrape
  const INTERCEPT_RADIUS = 22; // radio de intercepciÃ³n
  const ROUND_MAX = 5.0;       // seg (timer visible)
  // Temporizadores y ajustes por equipo
  const DEFENSE_TIMER = 5.0;   // tiempo para interceptar en defensa
  function getOffenseTimeForTeam(team){
    switch(team){
      case 'Rhinos':
      case 'Corsarios':
        return 6.0;
      case 'Perros':
      case 'Tlacuaches':
        return 12.0;
      case 'Panteras':
      case 'Plateados':
        return 18.0;
      default:
        return 10.0; // fallback razonable
    }
  }
  function getDefenseSpeedFactor(team){
    switch(team){
      case 'Rhinos':
      case 'Corsarios':
        return 1.0; // velocidad actual
      case 'Perros':
      case 'Tlacuaches':
        return 0.6; // mÃ¡s drÃ¡stico (bastante mÃ¡s lento)
      case 'Panteras':
      case 'Plateados':
        return 0.4; // muy lento
      default:
        return 1.0;
    }
  }
  let roundTime = ROUND_MAX;
  let timerRunning = false;    // No iniciar hasta seleccionar rival / empezar ronda

  // Defensa: pase aleatorio entre 3 y 10 s
  let defenseThrowScheduled = false;
  let defenseThrowDelay = 0;      // s
  let defenseThrowElapsed = 0;    // s

  // Secuencia de rondas y puntajes
  const roundsPlan = ['defense','offense','defense','offense','defense','offense'];
  let currentRound = 0; // 0..5
  let playerScore = 0;
  let opponentScore = 0;
  let postAction = 'none'; // 'next' | 'restart' | 'none'
  let selectedCaptain = null;
  const removedCaptains = new Set();

  function resetPositions(){
    qb.x = field.left + 64; qb.y = H/2; qb.vy = 0;
    receiver.x = field.right() - getEndZoneW()/2; receiver.y = clamp(H/2 + randRange(-120,120), field.top+60, field.bottom()-60); receiver.vy = 90 * (Math.random() < 0.5 ? -1 : 1);
    ball.x = qb.x; ball.y = qb.y; ball.vx = 0; ball.vy = 0; ball.flying = false;
    state = 'aim';
    // Ajustar tiempo de ronda segÃºn modo/equipo
    if(mode === 'offense'){
      roundTime = getOffenseTimeForTeam(opponentName);
      timerRunning = true;
    } else {
      roundTime = DEFENSE_TIMER; // en defensa el cronÃ³metro arranca tras el lanzamiento
      timerRunning = false;
    }
    hideOverlay();
    defenseThrowScheduled = false;
    defenseThrowElapsed = 0;
    defenseThrowDelay = 0;
    if(mode === 'defense'){
      initDefenseDefenders();
      defenseThrowDelay = randRange(3.0, 10.0);
      defenseThrowElapsed = 0;
      defenseThrowScheduled = true;
      timerRunning = false; // inicia cuando salga el pase
      qb.vy = (Math.random()<0.5?-1:1) * 80;
    } else {
      initOffenseDefenders();
    }
  }

  function initOffenseDefenders(){
    defendersAI = [];
    const laneYs = [
      field.top + (field.bottom()-field.top) * 0.3,
      field.top + (field.bottom()-field.top) * 0.5,
      field.top + (field.bottom()-field.top) * 0.7,
    ];
    const centerX = W * 0.5;
    const aiSpeedFactor = getDefenseSpeedFactor(opponentName); // mismas reglas de velocidad
    for(let i=0;i<3;i++){
      const range = randRange(36, 56);
      const speed = randRange(60, 100) * aiSpeedFactor; // defensivos mÃ¡s lentos segÃºn rival
      defendersAI.push({
        x: centerX + randRange(-20,20),
        y: clamp(laneYs[i], field.top+20, field.bottom()-20),
        r: 16,
        patrolCenterX: centerX + randRange(-20,20),
        patrolRange: range,
        patrolSpeed: speed,
        patrolDir: Math.random() < 0.5 ? -1 : 1,
      });
    }
  }

  function initDefenseDefenders(){
    defendersPlayer = [];
    const laneYs = [
      field.top + (field.bottom()-field.top) * 0.3,
      field.top + (field.bottom()-field.top) * 0.5,
      field.top + (field.bottom()-field.top) * 0.7,
    ];
    const startX = W * 0.5;
    for(let i=0;i<3;i++){
      defendersPlayer.push({ x: startX, y: clamp(laneYs[i], field.top+20, field.bottom()-20), r:16 });
    }
  }

  function setMode(newMode){
    mode = newMode;
    modeEl.textContent = `Modo: ${mode === 'offense' ? 'Ofensiva' : 'Defensa'}`;
    updateControlsVisibility();
  }

  if(resetBtn){ resetBtn.addEventListener('click', ()=> newGame()); }
  if(startBtn){
    const startFn = ()=>{ if(splashEl){ splashEl.classList.add('hidden'); } newGame(); };
    startBtn.addEventListener('click', startFn);
    startBtn.addEventListener('pointerdown', (e)=>{ e.preventDefault(); startFn(); });
  }
  againBtn.addEventListener('click', ()=>{
    if(postAction === 'next'){
      currentRound++;
      if(currentRound < roundsPlan.length){ startRound(); }
    } else if(postAction === 'restart'){
      newGame();
    } else if(postAction === 'captain'){
      hideOverlay();
      if(captainSelectEl){
        if(captainButtons && captainButtons.length){
          captainButtons.forEach(btn=>{
            const cap = btn.getAttribute('data-captain');
            btn.style.display = removedCaptains.has(cap) ? 'none' : '';
          });
        }
        captainSelectEl.classList.remove('hidden');
        if(teamSelectEl){ teamSelectEl.classList.add('hidden'); }
        updateControlsVisibility();
      }
    }
  });

  function showOverlay(text, success){
    let formatted = text;
    try {
      formatted = formatted.replace(/\s+Marcador final:/, '\nMarcador final:');
      formatted = formatted.replace(/\s+Marcador:/, '\nMarcador:');
      // Reparar caracteres extraños comunes
      formatted = formatted
        .replace(/intercepci[^a-zA-Z]*n/gi, 'intercepci\u00F3n')
        .replace(/anotaci[^a-zA-Z]*n/gi, 'anotaci\u00F3n')
        .replace(/acab[^a-zA-Z]* el tiempo/gi, 'acab\u00F3 el tiempo')
        .replace(/(Marcador(?: final)?:\s*)T\S/i, '$1T\u00FA');
    } catch(e) {}
    // Limpia elementos de resultados cuando no es pantalla final del juego
    const isFinalMsg = /Marcador final:/i.test(formatted);
    if(!isFinalMsg && overlayEl){
      const tbl = overlayEl.querySelector('.scores'); if(tbl) tbl.remove();
      const ff = overlayEl.querySelector('.final-form'); if(ff) ff.remove();
      const layer = overlayEl.querySelector('.anim-layer'); if(layer) layer.innerHTML='';
    }
    if(formatted.indexOf('Marcador final:') >= 0 && typeof showFinalSplash === 'function'){
      try{ showFinalSplash(!!success); }catch(e){}
      return;
    }
    messageEl.textContent = formatted;
    overlayEl.classList.remove('hidden');
    if(moscoImg){ moscoImg.src = success ? 'assets/mosco_serio.svg' : 'assets/mosco_enojado.svg'; }
    updateControlsVisibility();
  }
  // Velocidad del balón en OFENSIVA según dificultad del rival
  function getOffensePassFactor(team){
    switch(team){
      case 'Panteras':
      case 'Plateados':
        return 1.4; // fácil → más rápido
      case 'Perros':
      case 'Tlacuaches':
        return 1.0; // intermedio → normal
      case 'Rhinos':
      case 'Corsarios':
        return 0.7; // difícil → más lento
      default:
        return 1.0;
    }
  }

  // Animaciones de fin de juego
  function getAnimLayer(parent){
    const host = parent || overlayEl;
    let layer = host.querySelector('.anim-layer');
    if(!layer){ layer = document.createElement('div'); layer.className='anim-layer'; host.prepend(layer); }
    return layer;
  }
  function clearAnim(parent){ const host = parent || overlayEl; const layer = host.querySelector('.anim-layer'); if(layer) layer.innerHTML=''; }
  function spawnStars(n=40, parent){
    const layer = getAnimLayer(parent); clearAnim(parent);
    for(let i=0;i<n;i++){
      const el = document.createElement('div'); el.className='star rise';
      const size = 6 + Math.random()*10;
      el.style.width = size+'px'; el.style.height = size+'px';
      el.style.left = Math.random()*100 + '%';
      el.style.top = '120%';
      el.style.animationDuration = (1.8 + Math.random()*2.8).toFixed(2)+'s';
      el.style.animationDelay = (Math.random()*0.8).toFixed(2)+'s';
      el.style.setProperty('--spin', (Math.random()<0.5?'-':'') + (10+Math.random()*45)+'deg');
      layer.appendChild(el);
    }
  }
  function spawnPoop(n=24, parent){
    const layer = getAnimLayer(parent); clearAnim(parent);
    const EMOJIS = ['💩','😡','🤬'];
    for(let i=0;i<n;i++){
      const el = document.createElement('div'); el.className='poop'; el.textContent = EMOJIS[Math.floor(Math.random()*EMOJIS.length)];
      el.style.left = Math.random()*100 + '%';
      el.style.top = '-10%';
      el.style.fontSize = (18 + Math.random()*14).toFixed(0)+'px';
      el.style.animationDuration = (2.0 + Math.random()*3.0).toFixed(2)+'s';
      el.style.animationDelay = (Math.random()*0.8).toFixed(2)+'s';
      el.style.setProperty('--spin', (Math.random()<0.5?'-':'') + (8+Math.random()*25)+'deg');
      layer.appendChild(el);
    }
  }

  // Scoreboard local + servidor
  const SCORE_KEY = 'vkg_scores_v1';
  // Usa URL absoluta de tu hosting para evitar rutas relativas en producción
  const SCORE_API = (window.SCORE_API_URL || 'scores.php');
  function loadScores(){ try{ return JSON.parse(localStorage.getItem(SCORE_KEY)||'[]'); } catch(e){ return []; } }
  function saveScores(arr){ try{ localStorage.setItem(SCORE_KEY, JSON.stringify(arr.slice(-10))); } catch(e){} }
  function addScoreEntry(name, win){
    const arr = loadScores();
    arr.push({ name: name||'Anónimo', win: !!win, player: playerScore, rival: opponentScore, rivalName: opponentName, date: new Date().toISOString() });
    saveScores(arr);
    try { addScoreEntryServer(name, win); } catch(e) {}
    return arr;
  }
  async function loadScoresServer(){
    const ts = Date.now();
    const res = await fetch(`${SCORE_API}?action=list&t=${ts}`, { cache: 'no-store', mode: 'cors' });
    if(!res.ok) throw new Error('list failed');
    const data = await res.json();
    return Array.isArray(data.scores) ? data.scores : [];
  }
  async function addScoreEntryServer(name, win){
    const payload = { name: name||'Anónimo', win: !!win, player: playerScore, rival: opponentScore, rivalName: opponentName, date: new Date().toISOString() };
    const controller = new AbortController();
    const to = setTimeout(()=>controller.abort(), 8000);
    try{
      let res = await fetch(SCORE_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), mode: 'cors', signal: controller.signal });
      if(!res.ok){ throw new Error('save json failed: '+res.status); }
      const data = await res.json();
      return !!data.ok;
    }catch(e){
      // Fallback a x-www-form-urlencoded
      try{
        const form = new URLSearchParams();
        Object.entries(payload).forEach(([k,v])=> form.append(k, String(v)));
        const res2 = await fetch(SCORE_API, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), mode: 'cors' });
        if(!res2.ok) throw new Error('save form failed: '+res2.status);
        const data2 = await res2.json();
        return !!data2.ok;
      }catch(e2){
        console.error('Score save failed', e, e2);
        return false;
      }
    } finally {
      clearTimeout(to);
    }
  }
  function drawScores(arr){
    if(!arr || arr.length === 0){ if(frScores){ frScores.innerHTML = ''; } return; }
    const tbl = document.createElement('table');
    tbl.innerHTML = '<thead><tr><th>Jugador</th><th>Rival</th><th>Marcador</th><th>Resultado</th><th>Fecha</th></tr></thead>';
    const tb = document.createElement('tbody');
    arr.forEach(r=>{
      const tr = document.createElement('tr');
      const res = r.win ? 'Ganó' : 'Perdió';
      const ds = new Date(r.date).toLocaleString();
      tr.innerHTML = `<td>${r.name}</td><td>${r.rivalName||''}</td><td>${r.player} - ${r.rival}</td><td>${res}</td><td>${ds}</td>`;
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    if(frScores){ frScores.innerHTML = ''; frScores.appendChild(tbl); }
    else { let box = overlayEl.querySelector('.scores'); if(box) box.remove(); const wrap=document.createElement('div'); wrap.className='scores'; wrap.appendChild(tbl); overlayEl.appendChild(wrap); }
    updateFinalButtons();
  }
  async function renderScores(){
    try {
      const arrServer = await loadScoresServer();
      // Si el servidor aún no refleja la escritura, usa local como respaldo visual
      const arrLocal = loadScores();
      const useLocal = (!arrServer || arrServer.length === 0) && arrLocal && arrLocal.length > 0;
      const arr = (!arrServer || arrServer.length === 0) && arrLocal && arrLocal.length > 0
        ? arrLocal.slice().reverse()
        : (Array.isArray(arrServer) ? arrServer.slice() : []);
      drawScores(arr);
    } catch(e){
      const arr = loadScores().slice().reverse();
      drawScores(arr);
    }
  }

  function ensureFinalUI(won){
    if(!finalResultsEl) return;
    // Estados iniciales: ocultar "Nuevo juego", mostrar "Guardar score"
    if(frNew){ frNew.style.display = 'none'; }
    if(frSave){ frSave.style.display = 'inline-block'; }
    if(frName){ frName.style.display = 'inline-block'; frName.value = ''; try{ frName.focus(); }catch(e){} }
    if(frScores){ frScores.innerHTML = ''; }
    // Asignar handler de guardar
    if(frSave){
      frSave.onclick = async ()=>{
        const name = (frName && frName.value || '').trim() || 'Anónimo';
        const payload = { name, win: !!won, player: playerScore, rival: opponentScore, rivalName: opponentName, date: new Date().toISOString() };
        let ok = false;
        try { ok = await addScoreEntryServer(name, won); } catch(e) { ok = false; }
        if(!ok){
          try{ const arr = addScoreEntry(name, won); }catch(e){}
        }
        await renderScores();
        // Si por caché del servidor aún no aparecen filas, pinta al menos la entrada local y alterna botones
        const hasRowsNow = !!(frScores && frScores.querySelector('tbody tr'));
        if(!hasRowsNow && frScores){ drawScores([payload]); }
        updateFinalButtons();
      };
    }
  }

  function updateFinalButtons(){
    if(!finalResultsEl) return;
    const hasRows = !!(frScores && frScores.querySelector('tbody tr'));
    if(frSave){ frSave.style.display = hasRows ? 'none' : 'inline-block'; }
    if(frNew){ frNew.style.display = hasRows ? 'inline-block' : 'none'; }
    if(frName){ frName.style.display = hasRows ? 'none' : 'inline-block'; }
  }
  function hideOverlay(){ overlayEl.classList.add('hidden'); updateControlsVisibility(); }

  function updateControlsVisibility(){
    if(!controlsEl) return;
    const selectingTeam = teamSelectEl && !teamSelectEl.classList.contains('hidden');
    const selectingCaptain = captainSelectEl && !captainSelectEl.classList.contains('hidden');
    const atFinalSplash = finalSplashEl && !finalSplashEl.classList.contains('hidden');
    const atFinalResults = finalResultsEl && !finalResultsEl.classList.contains('hidden');
    const atSplash = splashEl && !splashEl.classList.contains('hidden');
    const selecting = selectingTeam || selectingCaptain || atFinalSplash || atFinalResults;
    if(!selecting && mode === 'defense' && state !== 'result') controlsEl.classList.remove('hidden');
    else controlsEl.classList.add('hidden');
    if(aimPad){
      if(!selecting && !atSplash && mode === 'offense' && state !== 'result') aimPad.classList.remove('hidden');
      else aimPad.classList.add('hidden');
    }
  }

  

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
  function len(x,y){ return Math.hypot(x,y); }
  function norm(x,y){ const L = Math.hypot(x,y)||1; return {x:x/L, y:y/L}; }
  function randRange(a,b){ return a + Math.random()*(b-a); }

  // Entrada tÃ¡ctil / mouse
  function screenToCanvas(e){
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left), y: (e.clientY - rect.top) };
  }
  canvas.addEventListener('pointerdown', (e)=>{
    const p = screenToCanvas(e);
    if(mode === 'offense'){
      if(state !== 'aim') return;
      if(len(p.x - qb.x, p.y - qb.y) <= qb.r + 28){
        input.active = true; input.sx = p.x; input.sy = p.y; input.x = p.x; input.y = p.y;
      }
    } else {
      // Defensa: solo flechas mueven a los jugadores (sin arrastre tÃ¡ctil)
      return;
    }
  });
  canvas.addEventListener('pointermove', (e)=>{
    if(!input.active) return;
    const p = screenToCanvas(e);
    input.x = p.x; input.y = p.y;
  });
  canvas.addEventListener('pointerup', ()=>{
    if(!input.active) return;
    input.active = false;
    if(mode === 'offense'){
      if(state !== 'aim') return;
      const dx = input.sx - input.x;
      const dy = input.sy - input.y;
      const passFactor = getOffensePassFactor(opponentName);
      let vx = dx * PASS_SCALE * passFactor;
      let vy = dy * PASS_SCALE * passFactor;
      const L = len(vx,vy);
      const maxForTeam = PASS_MAX * passFactor;
      if(L > maxForTeam){ const n = maxForTeam / L; vx *= n; vy *= n; }
      ball.x = qb.x; ball.y = qb.y; ball.vx = vx; ball.vy = vy; ball.flying = true;
      state = 'flying';
    }
  });

  // IA del lanzamiento en modo defensa
  function aiThrow(precise=false){
    // QB usa posiciÃ³n actual
    ball.x = qb.x; ball.y = qb.y;
    // Receptor a la derecha
    receiver.x = field.right() - getEndZoneW()/2; receiver.y = clamp(H/2 + randRange(-140,140), field.top+60, field.bottom()-60);
    receiver.vy = (Math.random()<0.5?-1:1)*90;

    const speedFactor = getDefenseSpeedFactor(opponentName);
    const spd = randRange(PASS_MAX*0.65, PASS_MAX*0.9) * speedFactor;
    let vx = 0, vy = 0;
    if(precise){
      const r0x = receiver.x - qb.x; const r0y = receiver.y - qb.y;
      const ux = 0; const uy = receiver.vy; // receptor vertical
      const A = (ux*ux + uy*uy) - (spd*spd);
      const B = 2*(r0x*ux + r0y*uy);
      const C = (r0x*r0x + r0y*r0y);
      let t = -1;
      if(Math.abs(A) < 1e-6){
        if(Math.abs(B) > 1e-6){ const tlin = -C / B; if(tlin > 0) t = tlin; }
      } else {
        const D = B*B - 4*A*C;
        if(D >= 0){
          const sqrtD = Math.sqrt(D);
          const t1 = (-B - sqrtD) / (2*A);
          const t2 = (-B + sqrtD) / (2*A);
          const candidates = [t1,t2].filter(v=>v>0).sort((a,b)=>a-b);
          if(candidates.length){ t = candidates[0]; }
        }
      }
      if(t > 0){
        const tx = receiver.x + ux * t;
        const ty = receiver.y + uy * t;
        const dir = norm(tx - qb.x, ty - qb.y);
        vx = dir.x * spd; vy = dir.y * spd;
      } else {
        const dir = norm(receiver.x - qb.x, receiver.y - qb.y);
        vx = dir.x * spd; vy = dir.y * spd;
      }
    } else {
      const dir = norm(receiver.x - qb.x, receiver.y - qb.y);
      vx = dir.x * spd; vy = dir.y * spd;
    }
    ball.vx = vx; ball.vy = vy; ball.flying = true; state = 'flying';
    qb.vy = 0; // detener QB al lanzar
    if(mode === 'defense'){
      roundTime = DEFENSE_TIMER;
      timerRunning = true;
    }
  }

  function updateHud(){
    if(roundEl){ roundEl.textContent = `Ronda ${Math.min(currentRound+1, roundsPlan.length)}/${roundsPlan.length}`; }
    if(scoreEl){ scoreEl.textContent = `TÃº ${playerScore} - ${opponentScore} ${opponentName}`; }
    if(timerEl){ timerEl.textContent = `${Math.max(0, roundTime).toFixed(1)}s`; }
    modeEl.textContent = `Modo: ${mode === 'offense' ? 'Ofensiva' : 'Defensa'}`;
    // Corrige marcador con 'Tú' usando escape unicode
    if(scoreEl){ scoreEl.textContent = `T\u00FA ${playerScore} - ${opponentScore} ${opponentName}`; }
  }

  // Normalización de textos: reemplazo seguro de finishRound y marcador 'Tú'
  try {
    const __origFinishRound = finishRound;
    finishRound = function(outcome){
      let success = false;
      let msg = '';
      if(outcome === 'offense_catch'){
        if(mode === 'offense'){ playerScore += 6; success = true; msg = 'Es tu chamba: \u00A1anotaci\u00F3n!'; }
        else { opponentScore += 6; success = false; msg = 'Mosco se enoja: te anotaron.'; }
      } else if(outcome === 'interception'){
        if(mode === 'defense'){ success = true; msg = 'Es tu chamba: \u00A1intercepci\u00F3n!'; }
        else { success = false; msg = 'Mosco se enoja: interceptado.'; }
      } else if(outcome === 'timeout'){
        msg = (mode === 'offense') ? 'Mosco se enoja: se acab\u00F3 el tiempo.' : 'Mosco se enoja: no interceptaste a tiempo.';
      } else if(outcome === 'incomplete' || outcome === 'out_of_bounds'){
        msg = (mode === 'offense') ? 'Mosco se enoja: pase fallido.' : 'Mosco se enoja: pase incompleto (sin intercepci\u00F3n).';
      }
      // Asegura HUD con 'Tú'
      if(scoreEl){ scoreEl.textContent = `T\u00FA ${playerScore} - ${opponentScore} ${opponentName}`; }
      updateHud();
      const last = (currentRound >= roundsPlan.length - 1);
      if(last){
        const won = playerScore > opponentScore;
        const phrases = ['LA CAGASTE','Se te caen los calzones','LOSER','Por no hacerme caso'];
        const loseMsg = phrases[Math.floor(Math.random()*phrases.length)];
        const result = won ? 'FELICIDADES GANASTE' : loseMsg;
        const finalMsg = `${result}\nMarcador final: T\u00FA ${playerScore} - ${opponentScore} ${opponentName}`;
        if(moscoImg){ moscoImg.src = won ? 'assets/mosco_ganador.svg' : 'assets/mosco_perdedor.svg'; }
        showOverlay(finalMsg, won);
        try{ if(won && typeof spawnStars==='function') spawnStars(50); else if(!won && typeof spawnPoop==='function') spawnPoop(28); }catch(e){}
        ensureFinalUI(won);
        postAction = 'restart';
        againBtn.textContent = 'Nuevo juego';
      } else {
        showOverlay(`${msg}\nMarcador: T\u00FA ${playerScore} - ${opponentScore} ${opponentName}`, success);
        postAction = 'next';
        againBtn.textContent = 'Siguiente ronda';
      }
    }
  } catch(e) {}

  function startRound(){
    setMode(roundsPlan[currentRound]);
    resetPositions();
    postAction = 'none';
    updateHud();
  }

  // Pantallas finales
  function showFinalSplash(won){
    try{ overlayEl.classList.add('hidden'); }catch(e){}
    if(finalResultsEl){ finalResultsEl.classList.add('hidden'); }
    if(finalSplashEl){
      finalSplashEl.classList.remove('hidden');
      if(finalImg) finalImg.src = won ? 'assets/mosco_ganador.svg' : 'assets/mosco_perdedor.svg';
      if(finalTitle) finalTitle.textContent = won ? 'FELICIDADES GANASTE' : (['LA CAGASTE','Se te caen los calzones','LOSER','Por no hacerme caso'][Math.floor(Math.random()*4)]);
      if(won) spawnStars(60, finalSplashEl); else spawnPoop(40, finalSplashEl);
    }
    updateControlsVisibility();
    if(finalContinue){ finalContinue.onclick = ()=> showFinalResults(won); }
  }
  function showFinalResults(won){
    if(finalSplashEl){ finalSplashEl.classList.add('hidden'); clearAnim(finalSplashEl); }
    if(finalResultsEl){ finalResultsEl.classList.remove('hidden'); }
    // prepara formulario y difiere la tabla hasta que se guarde
    ensureFinalUI(won);
    if(frSave){ frSave.onclick = ()=>{ const name = (frName && frName.value || '').trim() || 'Anónimo'; addScoreEntry(name, won); renderScores(); }; }
    if(frNew){ frNew.onclick = ()=>{ finalResultsEl.classList.add('hidden'); newGame(); } }
    updateControlsVisibility();
  }

  function newGame(){
    playerScore = 0; opponentScore = 0; currentRound = 0; postAction = 'none';
    hideOverlay();
    if(splashEl){ splashEl.classList.add('hidden'); }
    if(teamSelectEl){ teamSelectEl.classList.add('hidden'); }
    if(captainSelectEl){ removedCaptains.clear(); showCaptainSelect(); }
    // Pausar temporizador hasta que se seleccione el equipo y comience la ronda
    roundTime = DEFENSE_TIMER;
    timerRunning = false;
    updateControlsVisibility();
  }

  function showSplash(){
    if(splashEl){ splashEl.classList.remove('hidden'); }
    if(teamSelectEl){ teamSelectEl.classList.add('hidden'); }
    hideOverlay();
    timerRunning = false;
    updateControlsVisibility();
  }

  function finishRound(outcome){
    let success = false;
    let msg = '';
    if(outcome === 'offense_catch'){
      if(mode === 'offense'){ playerScore += 6; success = true; msg = 'Es tu chamba: Â¡anotaciÃ³n!'; }
      else { opponentScore += 6; success = false; msg = 'Mosco se enoja: te anotaron.'; }
    } else if(outcome === 'interception'){
      if(mode === 'defense'){ success = true; msg = 'Es tu chamba: Â¡intercepciÃ³n!'; }
      else { success = false; msg = 'Mosco se enoja: interceptado.'; }
    } else if(outcome === 'timeout'){
      msg = (mode === 'offense') ? 'Mosco se enoja: se acabÃ³ el tiempo.' : 'Mosco se enoja: no interceptaste a tiempo.';
    } else if(outcome === 'incomplete' || outcome === 'out_of_bounds'){
      msg = (mode === 'offense') ? 'Mosco se enoja: pase fallido.' : 'Mosco se enoja: pase incompleto (sin intercepciÃ³n).';
    }
    // Si es la última ronda, saltar a splash final (ganador/perdedor)
    const __isLastRound = (currentRound >= roundsPlan.length - 1);
    if(__isLastRound){
      const __won = playerScore > opponentScore;
      try{ showFinalSplash(__won); }catch(e){ /* fallback: overlay */ showOverlay(__won ? 'FELICIDADES GANASTE' : 'Perdiste.'); }
      postAction = 'restart';
      if(againBtn) againBtn.textContent = 'Nuevo juego';
      state = 'result';
      timerRunning = false;
      return;
    }
    updateHud();

    const last = (currentRound >= roundsPlan.length - 1);
    if(last){
      const result = (playerScore > opponentScore) ? 'Â¡Ganaste!' : (playerScore < opponentScore ? 'Perdiste.' : 'Empate.');
      const finalMsg = `${result} Marcador final: TÃº ${playerScore} - ${opponentScore} ${opponentName}`;
      showOverlay(finalMsg, playerScore >= opponentScore);
      postAction = 'restart';
      againBtn.textContent = 'Nuevo juego';
    } else {
      showOverlay(`${msg}\nMarcador: TÃº ${playerScore} - ${opponentScore} ${opponentName}`, success);
      postAction = 'next';
      againBtn.textContent = 'Siguiente ronda';
    }
  }

  // Override para mostrar splash final tras la ronda 6
  try{
    const __finishRoundOrig = finishRound;
    finishRound = function(outcome){
      const isLast = (currentRound >= roundsPlan.length - 1);
      if(isLast){
        const won = playerScore > opponentScore;
        showFinalSplash(won);
        postAction = 'restart';
        if(againBtn) againBtn.textContent = 'Nuevo juego';
        state = 'result';
        timerRunning = false;
        return;
      }
      return __finishRoundOrig(outcome);
    };
  }catch(e){}

  function update(dt){
    // Si la ronda terminÃ³, congela todo movimiento
    if(state === 'result'){
      qb.vy = 0;
      receiver.vy = 0;
      moveDir = 0;
      ball.vx = 0; ball.vy = 0; ball.flying = false;
      return;
    }
    if(state !== 'result' && timerRunning){
      roundTime -= dt;
      if(timerEl){ timerEl.textContent = `${Math.max(0, roundTime).toFixed(1)}s`; }
      if(roundTime <= 0){
        state = 'result'; ball.flying = false;
        finishRound(mode === 'defense' ? 'offense_catch' : 'timeout');
        return;
      }
    }
    // ProgramaciÃ³n de lanzamiento en defensa
    if(mode === 'defense' && state === 'aim' && defenseThrowScheduled && !ball.flying){
      defenseThrowElapsed += dt;
      if(defenseThrowElapsed >= defenseThrowDelay){
        defenseThrowScheduled = false;
        aiThrow(true);
      }
    }
    // Mover receptor (rebota vertical en lÃ­mites)
    receiver.y += receiver.vy * dt;
    if(receiver.y < field.top+40){ receiver.y = field.top+40; receiver.vy *= -1; }
    if(receiver.y > field.bottom()-40){ receiver.y = field.bottom()-40; receiver.vy *= -1; }

    if(mode === 'defense'){
      // Mover QB antes del lanzamiento y pegar el balÃ³n
      if(state === 'aim' && !ball.flying){
        qb.y += qb.vy * dt;
        if(qb.y < field.top+60){ qb.y = field.top+60; qb.vy *= -1; }
        if(qb.y > field.bottom()-60){ qb.y = field.bottom()-60; qb.vy *= -1; }
        ball.x = qb.x; ball.y = qb.y;
      }
      // Movimiento vertical con flechas (defensas)
      if(moveDir !== 0){ for(const d of defendersPlayer){ d.y += DEF_MOVE_SPEED * moveDir * dt; } }
      for(const d of defendersPlayer){
        d.x = clamp(d.x, field.left+10, field.right()-10);
        d.y = clamp(d.y, field.top+10, field.bottom()-10);
      }
    } else {
      // Defensores IA: patrulla y ligera persecuciÃ³n
      for(const d of defendersAI){
        d.x += d.patrolDir * d.patrolSpeed * dt;
        if(d.x > d.patrolCenterX + d.patrolRange){ d.x = d.patrolCenterX + d.patrolRange; d.patrolDir = -1; }
        if(d.x < d.patrolCenterX - d.patrolRange){ d.x = d.patrolCenterX - d.patrolRange; d.patrolDir = 1; }
        if(ball.flying){
          const toBall = norm(ball.x - d.x, ball.y - d.y);
          const chaseSpeed = 80 * getDefenseSpeedFactor(opponentName); // mismas reglas de velocidad
          d.x += toBall.x * chaseSpeed * dt * 0.6;
          d.y += toBall.y * chaseSpeed * dt * 0.6;
        }
        d.x = clamp(d.x, field.left+10, field.right()-10);
        d.y = clamp(d.y, field.top+10, field.bottom()-10);
      }
    }

    if(state === 'flying' && ball.flying){
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if(dist(ball, receiver) <= CATCH_RADIUS){
        ball.flying = false; state = 'result';
        finishRound('offense_catch');
      } else {
        let intercepted = false;
        if(mode === 'defense'){
          for(const d of defendersPlayer){ if(dist(ball, d) <= INTERCEPT_RADIUS){ intercepted = true; break; } }
        } else {
          for(const d of defendersAI){ if(dist(ball, d) <= INTERCEPT_RADIUS){ intercepted = true; break; } }
        }
        if(intercepted){
          ball.flying = false; state = 'result';
          finishRound('interception');
        } else if(ball.x < field.left-20 || ball.x > field.right()+20 || ball.y < field.top-20 || ball.y > field.bottom()+20){
          ball.flying = false; state = 'result';
          finishRound(mode === 'defense' ? 'offense_catch' : 'out_of_bounds');
        }
      }
    }
  }

  function dist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }

  function draw(){
    ctx.clearRect(0,0,W,H);
    drawField();
    // Jugadores y balÃ³n (usar imÃ¡genes por equipo)
    if(mode === 'offense'){
      drawSprite(qb.x, qb.y, imgVikingos, '#ffd34d');
      drawSprite(receiver.x, receiver.y, imgVikingos, '#ffd34d');
      for(const d of defendersAI){ drawSprite(d.x, d.y, imgOpponent, '#ff6b6b'); }
    } else {
      for(const d of defendersPlayer){ drawSprite(d.x, d.y, imgVikingos, '#ffd34d'); }
      drawSprite(qb.x, qb.y, imgOpponent, '#ff6b6b');
      drawSprite(receiver.x, receiver.y, imgOpponent, '#ff6b6b');
    }
    drawBall(ball.x, ball.y);

    // Flecha de direcciÃ³n en ofensiva mientras apuntas
    if(mode === 'offense' && state==='aim' && input.active){
      const vxAim = qb.x - input.x;
      const vyAim = qb.y - input.y;
      const L = Math.hypot(vxAim, vyAim);
      const n = L > 0 ? {x: vxAim / L, y: vyAim / L} : {x:1, y:0};
      const rawSpeed = Math.hypot(input.sx - input.x, input.sy - input.y) * PASS_SCALE;
      const maxForTeam = PASS_MAX * getOffensePassFactor(opponentName);
      const factor = Math.max(0, Math.min(1, rawSpeed / maxForTeam));
      const arrowLen = 40 + (120 - 40) * factor;
      drawArrow(qb.x, qb.y, qb.x + n.x * arrowLen, qb.y + n.y * arrowLen);
    }
  }

  function drawField(){
    const fx = field.left;
    const fy = field.top;
    const fw = field.right()-field.left;
    const fh = field.bottom()-field.top;
    ctx.fillStyle = '#11352b';
    ctx.fillRect(fx, fy, fw, fh);
    const endZoneW = getEndZoneW();
    // Solo lado derecho con menos lÃ­neas
    drawDiagonalStripes(fx + fw - endZoneW, fy, endZoneW, fh, '#ffffff', 18);
    // LÃ­neas verticales
    const xEndZone = fx + fw - endZoneW;
    drawVerticalLine(xEndZone, fy, fh, '#ffffff', 2);
    const playersLineX = (defendersPlayer && defendersPlayer.length) ? defendersPlayer[0].x : (fx + fw * 0.5);
    drawVerticalLine(playersLineX, fy, fh, '#ffffff', 2);
    drawVerticalLine(qb.x, fy, fh, '#ffffff', 2);
    // Bordes
    ctx.strokeStyle = '#86ffd8'; ctx.lineWidth = 3;
    ctx.strokeRect(fx, fy, fw, fh);
  }

  function drawPlayer(x,y,color,label){
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x,y,16,0,Math.PI*2); ctx.fill();
    if(label){ ctx.fillStyle = '#0c1320'; ctx.font = '10px system-ui'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(label, x, y); }
  }
  function drawSprite(x,y,img,fallbackColor){
    const size = 42; // jugadores un poco mÃ¡s grandes
    if(img && img.complete){ ctx.drawImage(img, x - size/2, y - size/2, size, size); }
    else { drawPlayer(x,y,fallbackColor); }
  }
  function drawBall(x,y){
    ctx.fillStyle = '#c05a2c'; ctx.beginPath(); ctx.ellipse(x,y,10,6,0,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#ffd3b0'; ctx.lineWidth=1; ctx.beginPath(); ctx.ellipse(x,y,8,4,0,0,Math.PI*2); ctx.stroke();
  }
  function drawDiagonalStripes(x, y, w, h, color = '#fff', spacing = 10){
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([]);
    for(let k = -h; k < w + h; k += spacing){
      ctx.beginPath(); ctx.moveTo(x + k, y);
      ctx.lineTo(x + k + h, y + h);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawVerticalLine(x, y, h, color = '#fff', width = 2){
    const clampedX = clamp(x, field.left, field.right());
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(clampedX, y); ctx.lineTo(clampedX, y + h); ctx.stroke();
  }
  function drawArrow(ax, ay, bx, by){
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const angle = Math.atan2(by - ay, bx - ax);
    const headLen = 12;
    const a1 = angle + Math.PI * 0.85;
    const a2 = angle - Math.PI * 0.85;
    const hx1 = bx + Math.cos(a1) * headLen;
    const hy1 = by + Math.sin(a1) * headLen;
    const hx2 = bx + Math.cos(a2) * headLen;
    const hy2 = by + Math.sin(a2) * headLen;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(hx1, hy1); ctx.moveTo(bx, by); ctx.lineTo(hx2, hy2); ctx.stroke();
  }

  // Controles por flechas (defensa)
  function setMove(dir){ moveDir = dir; }
  if(btnUp){
    btnUp.addEventListener('pointerdown', (e)=>{ e.preventDefault(); if(mode==='defense' && state!=='result') setMove(-1); });
    btnUp.addEventListener('pointerup', (e)=>{ e.preventDefault(); setMove(0); });
    btnUp.addEventListener('pointercancel', ()=> setMove(0));
    btnUp.addEventListener('pointerleave', ()=> setMove(0));
  }
  if(btnDown){
    btnDown.addEventListener('pointerdown', (e)=>{ e.preventDefault(); if(mode==='defense' && state!=='result') setMove(1); });
    btnDown.addEventListener('pointerup', (e)=>{ e.preventDefault(); setMove(0); });
    btnDown.addEventListener('pointercancel', ()=> setMove(0));
    btnDown.addEventListener('pointerleave', ()=> setMove(0));
  }
  window.addEventListener('pointerup', ()=> setMove(0));

  // AimPad (ofensiva): arrastra en el botón inferior para direccionar el pase
  if(aimPad){
    const MAX_PULL = 120; // px, coherente con dibujo de flecha
    function padCenter(){ const r = aimPad.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; }
    function padDelta(e){
      const c = padCenter();
      const dx = e.clientX - c.x; const dy = e.clientY - c.y;
      const L = Math.hypot(dx,dy);
      if(L > MAX_PULL){ const n = MAX_PULL / (L||1); return { x: dx*n, y: dy*n }; }
      return { x: dx, y: dy };
    }
    aimPad.addEventListener('pointerdown', (e)=>{
      if(mode !== 'offense' || state !== 'aim') return;
      e.preventDefault();
      try{ aimPad.setPointerCapture(e.pointerId); }catch(_){}
      const d = padDelta(e);
      input.active = true;
      input.sx = qb.x; input.sy = qb.y;
      input.x = qb.x - d.x; input.y = qb.y - d.y;
    });
    aimPad.addEventListener('pointermove', (e)=>{
      e.preventDefault();
      if(!input.active) return;
      if(mode !== 'offense' || state !== 'aim') return;
      const d = padDelta(e); input.x = qb.x - d.x; input.y = qb.y - d.y;
    });
    function aimPadRelease(){
      if(!input.active) return;
      input.active = false;
      if(mode !== 'offense' || state !== 'aim') return;
      let dx = input.sx - input.x; let dy = input.sy - input.y;
      const passFactor = getOffensePassFactor(opponentName);
      let vx = dx * PASS_SCALE * passFactor; let vy = dy * PASS_SCALE * passFactor;
      const L = Math.hypot(vx,vy);
      const maxForTeam = PASS_MAX * passFactor;
      if(L > maxForTeam){ const n = maxForTeam / L; vx *= n; vy *= n; }
      ball.x = qb.x; ball.y = qb.y; ball.vx = vx; ball.vy = vy; ball.flying = true; state = 'flying';
    }
    aimPad.addEventListener('pointerup', (e)=>{ e.preventDefault(); aimPadRelease(); });
    aimPad.addEventListener('pointercancel', ()=> aimPadRelease());
    window.addEventListener('pointerup', ()=> aimPadRelease());
  }

  // SelecciÃ³n de equipo rival
  if(teamButtons && teamButtons.length){
    teamButtons.forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const name = btn.getAttribute('data-team');
        setOpponent(name);
        if(teamSelectEl){ teamSelectEl.classList.add('hidden'); }
        startRound();
      });
    });
  }

  // SelecciÃ³n de capitÃ¡n
  function showCaptainSelect(){
    selectedCaptain = null;
    if(captainSelectEl){
      captainSelectEl.classList.remove('hidden');
      const h2 = captainSelectEl.querySelector('h2');
      if(h2) h2.textContent = 'Elige a tu capitán';
      const moscoBtn = captainSelectEl.querySelector('button.captain[data-captain="Mosco"]');
      if(moscoBtn){ const img = moscoBtn.querySelector('img'); if(img) img.src = 'assets/mosco_capitan.svg'; }
      if(captainButtons && captainButtons.length){
        captainButtons.forEach(btn=>{
          const cap = btn.getAttribute('data-captain');
          const invalid = removedCaptains.has(cap);
          btn.classList.toggle('invalid', invalid);
          btn.disabled = invalid;
          const existing = btn.querySelector('.invalid-cross');
          if(invalid && !existing){ const cross = document.createElement('div'); cross.className='invalid-cross'; const b1=document.createElement('div'); b1.className='bar b1'; const b2=document.createElement('div'); b2.className='bar b2'; cross.appendChild(b1); cross.appendChild(b2); btn.appendChild(cross); }
          if(!invalid && existing){ existing.remove(); }
        });
      }
    }
    if(teamSelectEl){ teamSelectEl.classList.add('hidden'); }
    updateControlsVisibility();
  }
  if(captainButtons && captainButtons.length){
    captainButtons.forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const cap = btn.getAttribute('data-captain');
        if(cap === 'Mosco'){
          selectedCaptain = 'Mosco';
          if(captainSelectEl){ captainSelectEl.classList.add('hidden'); }
          if(teamSelectEl){ teamSelectEl.classList.remove('hidden'); }
          updateControlsVisibility();
        } else {
          removedCaptains.add(cap);
          // Marca visualmente el capitÃ¡n invÃ¡lido con cruz roja
          btn.classList.add('invalid');
          btn.disabled = true;
          if(!btn.querySelector('.invalid-cross')){ const cross = document.createElement('div'); cross.className='invalid-cross'; const b1=document.createElement('div'); b1.className='bar b1'; const b2=document.createElement('div'); b2.className='bar b2'; cross.appendChild(b1); cross.appendChild(b2); btn.appendChild(cross); }
          showOverlay('Imposible. Elige otro capitÃ¡n.', false);
          postAction = 'captain';
          if(againBtn){ againBtn.textContent = 'Elegir de nuevo'; }
        }
      });
    });
  }

  // SelecciÃ³n de capitÃ¡n
  // Bucle principal
  function loop(t){
    const time = t/1000;
    const dt = Math.min(0.033, time - lastTime || 0.016);
    lastTime = time;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Inicio + Previews por querystring
  const params = new URLSearchParams(window.location.search||'');
  const preview = params.get('preview'); // win | lose | overlay-win | overlay-lose | results-win | results-lose
  if(preview){
    try{ if(splashEl){ splashEl.classList.add('hidden'); } if(overlayEl){ overlayEl.classList.add('hidden'); } if(finalResultsEl){ finalResultsEl.classList.add('hidden'); } }catch(e){}
    const isWin = /win$/i.test(preview) || preview === 'win' || preview === 'overlay-win' || preview === 'results-win';
    if(preview === 'win' || preview === 'lose'){
      try{ showFinalSplash(preview === 'win'); }catch(e){}
    } else if(preview === 'overlay-win' || preview === 'overlay-lose'){
      const msg = isWin ? 'FELICIDADES GANASTE' : 'Se te caen los calzones';
      try{ showOverlay(msg, isWin); if(isWin) spawnStars(50); else spawnPoop(28); }catch(e){}
      if(againBtn){ againBtn.textContent = 'Cerrar'; againBtn.onclick = ()=> overlayEl.classList.add('hidden'); }
    } else if(preview === 'results-win' || preview === 'results-lose'){
      if(finalSplashEl){ finalSplashEl.classList.add('hidden'); }
      if(finalResultsEl){ finalResultsEl.classList.remove('hidden'); }
      ensureFinalUI(isWin);
      try{ renderScores(); }catch(e){}
    }
  } else {
    if(splashEl && startBtn){
      showSplash();
    } else {
      newGame();
    }
  }
  requestAnimationFrame(loop);
})();