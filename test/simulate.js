// Full-game simulation test: host + 2 teams (4 players) play Battle Link Up.
// Checks: typer claim, non-typer guess rejection, secret team chat privacy,
// wrong-guess privacy, R1/R2/R3 scoring (x1/x2/x3), timer expiry, restart.
// Run:  PORT=3000 node server.js  (one terminal) + npm test (another),
// or just `npm test` — the test starts its own server if none is running.
const { io } = require('socket.io-client');
const { fork } = require('child_process');
const path = require('path');

const PORT = process.env.PORT || 3000;
const URL = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ack = (sock, ev, data) => new Promise((res) => sock.emit(ev, data, res));

const results = [];
function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond });
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name + (extra ? ' | ' + extra : ''));
}

async function healthOk() {
  try {
    const r = await fetch(URL + '/health');
    const j = await r.json();
    return r.ok && j.ok === true && j.game === 'battle-link-up';
  } catch { return false; }
}

const CHAINS18 = [
  'HIGH SCHOOL LUNCH TIME', 'SUN FLOWER BED ROOM', 'FOOT BALL GAME NIGHT',
  'BOOK SHELF LIFE BOAT', 'WATER FALL DOWN STAIRS', 'KEY BOARD WALK WAY',
  'FIRE WORK SHOP TALK', 'MOON LIGHT HOUSE BOAT', 'STAR FISH BOWL CUT',
  'SAND BOX OFFICE PARTY', 'HOME WORK SHOP TALK', 'SEA SHORE LINE DANCE',
  'NOTE BOOK MARK DOWN', 'GRAND MOTHER BOARD WALK', 'SPIDER WEB SITE MAP',
  'POP CORN BALL GAME', 'ICE BOX OFFICE PARTY', 'TEA CUP CAKE WALK',
];

(async () => {
  // Start a server if one is not already running.
  let child = null;
  if (!(await healthOk())) {
    child = fork(path.join(__dirname, '..', 'server.js'), [], {
      env: { ...process.env, PORT: String(PORT) }, silent: true,
    });
    for (let i = 0; i < 40; i++) {
      if (await healthOk()) break;
      await sleep(250);
    }
  }
  check('/health returns battle-link-up', await healthOk());

  const sockets = [];
  const connect = async () => {
    const s = io(URL);
    await new Promise((r) => s.on('connect', r));
    sockets.push(s);
    return s;
  };

  // ---------- Room 1: scoring, typer, privacy ----------
  const host = await connect();
  let hostState = null;
  host.on('hostState', (s) => { hostState = s; });

  const created = await ack(host, 'host:create', { settings: { chainSeconds: 60, chains: CHAINS18 } });
  check('room created', created.ok && !!created.code, created.code || created.error);
  const code = created.code;

  // Spectator (broadcast view) — must never see suggestions or wrong guesses.
  const spectator = await connect();
  let spectatorState = null;
  spectator.on('state', (s) => { spectatorState = s; });
  const spec = await ack(spectator, 'spectate', { code });
  check('spectator can join broadcast', spec.ok, spec.error || '');

  async function joinPlayer(name, team) {
    const s = await connect();
    const r = await ack(s, 'player:join', { code, name, team });
    check(`player joined: ${name} (${team})`, r.ok, r.error || '');
    return { sock: s, name, team, playerId: r.playerId, suggestions: [], feedback: [] };
  }
  const alice = await joinPlayer('Alice', 'red');    // Red typer
  const bob = await joinPlayer('Bob', 'red');        // Red suggester
  const carol = await joinPlayer('Carol', 'blue');   // Blue typer
  const dave = await joinPlayer('Dave', 'blue');     // Blue suggester
  for (const p of [alice, bob, carol, dave]) {
    p.sock.on('teamSuggestion', (e) => p.suggestions.push(e));
    p.sock.on('teamFeedback', (e) => p.feedback.push(e));
  }

  // Team full check: 5th red player rejected (max 4 per team — add 2 more red, then a 5th).
  const red3 = await joinPlayer('Red3', 'red');
  const red4 = await joinPlayer('Red4', 'red');
  const red5sock = await connect();
  const red5 = await ack(red5sock, 'player:join', { code, name: 'Red5', team: 'red' });
  check('5th player on a team rejected', !red5.ok, red5.error || '');

  const claimA = await ack(alice.sock, 'player:claimTyper', {});
  check('first Red player claims Typer', claimA.ok, claimA.error || '');
  const claimB = await ack(bob.sock, 'player:claimTyper', {});
  check('second Red claim rejected (one typer per team)', !claimB.ok, claimB.error || '');
  const claimC = await ack(carol.sock, 'player:claimTyper', {});
  check('Blue typer claimed separately', claimC.ok, claimC.error || '');
  await sleep(200);
  check('hostState never carries suggestions',
    !JSON.stringify(hostState).includes('WHISPERX'));

  const started = await ack(host, 'host:startGame', {});
  await sleep(200);
  check('game started', started.ok && hostState.phase === 'between', hostState && hostState.phase);
  check('18 chains shuffled for the game', hostState.hostView.chains.length === 18,
    String(hostState.hostView && hostState.hostView.chains.length));

  const chainWords = () => hostState.hostView.currentChain;
  const scoreOf = (team) => hostState.scores.find((s) => s.team === team).points;
  let expRed = 0, expBlue = 0;

  // --- Round 1, Chain 1 (manual, with privacy checks) ---
  let r = await ack(host, 'host:startChain', {});
  await sleep(200);
  check('chain 1 started (R1, x1)', r.ok && hostState.phase === 'chain' && hostState.multiplier === 1,
    hostState && hostState.phase);
  const w1 = chainWords();
  check('starter word is shown, rest hidden',
    hostState.revealedWords.length === 1 && hostState.revealedWords[0] === w1[0],
    hostState.revealedWords.join(','));

  const nonTyperGuess = await ack(bob.sock, 'player:guess', { word: w1[1] });
  check('non-typer guess REJECTED', !nonTyperGuess.ok, nonTyperGuess.error || '');

  // Secret team chat: Bob whispers; only Red hears it.
  alice.suggestions = []; bob.suggestions = []; carol.suggestions = []; dave.suggestions = [];
  const sug = await ack(bob.sock, 'player:suggest', { word: 'WHISPERX' });
  await sleep(300);
  check('suggestion accepted', sug.ok, sug.error || '');
  check('suggestion received by Red typer', alice.suggestions.some((e) => e.word === 'WHISPERX'));
  check('suggestion received by Red suggester (self)', bob.suggestions.some((e) => e.word === 'WHISPERX'));
  check('suggestion NOT received by Blue', !carol.suggestions.some((e) => e.word === 'WHISPERX') && !dave.suggestions.some((e) => e.word === 'WHISPERX'));
  check('suggestion NOT in spectator/broadcast state',
    !JSON.stringify(spectatorState || {}).includes('WHISPERX'));
  check('suggestion NOT in hostState',
    !JSON.stringify(hostState).includes('WHISPERX'));

  // Wrong guess: private to Red only.
  alice.feedback = []; bob.feedback = []; carol.feedback = []; dave.feedback = [];
  const wrong = await ack(alice.sock, 'player:guess', { word: 'WRONGGUESS' });
  await sleep(300);
  check('wrong guess rejected', !wrong.ok);
  check('wrong-guess feedback seen by guessing team', alice.feedback.length > 0 && bob.feedback.length > 0);
  check('wrong-guess feedback NOT seen by Blue', carol.feedback.length === 0 && dave.feedback.length === 0);
  check('wrong guess NOT in spectator state',
    !JSON.stringify(spectatorState || {}).includes('WRONGGUESS'));
  check('no points for a wrong guess', scoreOf('red') === 0 && scoreOf('blue') === 0);

  // Correct guesses: Alice w1 (+10), Carol w2 (+10), Alice w3 final (+10 +10 bonus).
  let g = await ack(alice.sock, 'player:guess', { word: w1[1] });
  check('R1 correct word 1: +10', g.ok && g.points === 10, JSON.stringify(g));
  expRed += 10;
  g = await ack(carol.sock, 'player:guess', { word: w1[2] });
  check('R1 correct word 2 (Blue): +10', g.ok && g.points === 10, JSON.stringify(g));
  expBlue += 10;
  g = await ack(alice.sock, 'player:guess', { word: w1[3] });
  check('R1 final word: +10 word +10 bonus = 20', g.ok && g.points === 20 && g.isFinal, JSON.stringify(g));
  expRed += 20;
  await sleep(200);
  check('R1 chain 1 scores match (Red 30, Blue 10)',
    scoreOf('red') === expRed && scoreOf('blue') === expBlue,
    `red=${scoreOf('red')} vs ${expRed}, blue=${scoreOf('blue')} vs ${expBlue}`);
  check('chain completed after final word', hostState.phase === 'chainDone');

  // Helper: sweep a whole chain with one typer. Advances from the previous
  // chain first (host: Next Chain), then starts the new chain.
  async function sweepChain(typer, team, mult) {
    if (hostState.phase === 'chainDone') {
      const adv = await advance();
      if (!adv) { check('advance to next chain', false); return false; }
    }
    const st = await ack(host, 'host:startChain', {});
    if (!st.ok) { check('start chain', false, st.error); return false; }
    await sleep(150);
    const words = chainWords();
    for (let i = 1; i < 4; i++) {
      const isFinal = i === 3;
      const want = (10 + (isFinal ? 10 : 0)) * mult;
      const res = await ack(typer.sock, 'player:guess', { word: words[i] });
      if (!res.ok || res.points !== want) {
        check(`sweep guess ${words[i]} (+${want})`, false, JSON.stringify(res));
        return false;
      }
      if (team === 'red') expRed += want; else expBlue += want;
    }
    await sleep(150);
    return true;
  }
  async function advance() {
    const nx = await ack(host, 'host:nextChain', {});
    await sleep(150);
    return nx.ok;
  }

  // Finish Round 1 (chains 2–6, Red sweeps: 40 each).
  for (let c = 2; c <= 6; c++) {
    check(`R1 chain ${c} swept by Red (+40)`, await sweepChain(alice, 'red', 1));
    check(`R1 chain ${c} scores match`, scoreOf('red') === expRed && scoreOf('blue') === expBlue,
      `red=${scoreOf('red')} vs ${expRed}`);
  }
  check('after R1 chain 6, next advances to Round 2', await advance());
  await sleep(200);
  check('round 2 reached (roundDone, x2)', hostState.phase === 'roundDone' && hostState.round === 2 && hostState.multiplier === 2,
    `${hostState.phase} round=${hostState.round} x${hostState.multiplier}`);

  // --- Round 2, Chain 1: doubling ---
  r = await ack(host, 'host:startChain', {});
  await sleep(200);
  const w2 = chainWords();
  g = await ack(alice.sock, 'player:guess', { word: w2[1] });
  check('R2 correct word 1: +20 (doubled)', g.ok && g.points === 20, JSON.stringify(g));
  expRed += 20;
  g = await ack(carol.sock, 'player:guess', { word: w2[2] });
  check('R2 correct word 2 (Blue): +20', g.ok && g.points === 20, JSON.stringify(g));
  expBlue += 20;
  g = await ack(alice.sock, 'player:guess', { word: w2[3] });
  check('R2 final word: +20 +20 bonus = 40', g.ok && g.points === 40 && g.isFinal, JSON.stringify(g));
  expRed += 40;
  await sleep(150);
  check('R2 chain 1 scores match', scoreOf('red') === expRed && scoreOf('blue') === expBlue,
    `red=${scoreOf('red')} vs ${expRed}, blue=${scoreOf('blue')} vs ${expBlue}`);
  for (let c = 2; c <= 6; c++) {
    check(`R2 chain ${c} swept by Red (+80)`, await sweepChain(alice, 'red', 2));
  }
  check('after R2 chain 6, next advances to Round 3', await advance());
  await sleep(200);
  check('round 3 reached (roundDone, x3)', hostState.phase === 'roundDone' && hostState.round === 3 && hostState.multiplier === 3,
    `${hostState.phase} round=${hostState.round} x${hostState.multiplier}`);

  // --- Round 3, Chain 1: tripling ---
  r = await ack(host, 'host:startChain', {});
  await sleep(200);
  const w3 = chainWords();
  g = await ack(alice.sock, 'player:guess', { word: w3[1].toLowerCase() }); // case-insensitive
  check('R3 correct word 1 (lowercase guess): +30 (tripled)', g.ok && g.points === 30, JSON.stringify(g));
  expRed += 30;
  g = await ack(carol.sock, 'player:guess', { word: '  ' + w3[2] + ' ' }); // trimmed
  check('R3 correct word 2 (padded guess): +30', g.ok && g.points === 30, JSON.stringify(g));
  expBlue += 30;
  g = await ack(alice.sock, 'player:guess', { word: w3[3] });
  check('R3 final word: +30 +30 bonus = 60', g.ok && g.points === 60 && g.isFinal, JSON.stringify(g));
  expRed += 60;
  await sleep(150);
  check('R3 chain 1 scores match', scoreOf('red') === expRed && scoreOf('blue') === expBlue,
    `red=${scoreOf('red')} vs ${expRed}, blue=${scoreOf('blue')} vs ${expBlue}`);

  // Typer frees on disconnect: Alice disconnects, Bob can claim.
  alice.sock.disconnect();
  await sleep(300);
  const reClaim = await ack(bob.sock, 'player:claimTyper', {});
  check('typer frees when typer disconnects', reClaim.ok, reClaim.error || '');
  const release = await ack(bob.sock, 'player:releaseTyper', {});
  check('typer can release', release.ok);

  const end = await ack(host, 'host:endGame', {});
  await sleep(200);
  check('host can end game', end.ok && hostState.phase === 'done', hostState && hostState.phase);
  check('Red leads at the end', scoreOf('red') > scoreOf('blue'),
    `red=${scoreOf('red')} blue=${scoreOf('blue')}`);

  const rs = await ack(host, 'host:restart', {});
  await sleep(200);
  check('host restart returns to lobby, scores reset',
    rs.ok && hostState.phase === 'lobby' && scoreOf('red') === 0 && scoreOf('blue') === 0,
    hostState && hostState.phase);

  // ---------- Room 2: strict timer expiry ----------
  // NOTE: the server clamps chainSeconds to a minimum of 15, so the timer
  // test uses 15s and waits past it.
  const host2 = await connect();
  let hostState2 = null;
  host2.on('hostState', (s) => { hostState2 = s; });
  const created2 = await ack(host2, 'host:create', { settings: { chainSeconds: 15, chains: CHAINS18 } });
  check('timer room created', created2.ok, created2.error || '');
  const code2 = created2.code;
  const solo = await connect();
  const jr = await ack(solo, 'player:join', { code: code2, name: 'Solo', team: 'gold' });
  check('solo player joined timer room', jr.ok, jr.error || '');
  const soloTyper = await ack(solo, 'player:claimTyper', {});
  check('solo player claims Typer', soloTyper.ok, soloTyper.error || '');
  await ack(host2, 'host:startGame', {});
  await sleep(150);
  const sc = await ack(host2, 'host:startChain', {});
  check('timer chain started (15s)', sc.ok && hostState2.phase === 'chain');
  await sleep(16500); // past the 15s deadline — no guesses made
  check('timer expiry ends the chain (strict, no extension)',
    hostState2.phase === 'chainDone' && hostState2.lastChain && hostState2.lastChain.how === 'timeout',
    hostState2 && hostState2.phase + ' / ' + (hostState2.lastChain && hostState2.lastChain.how));
  check('expired chain is fully revealed',
    hostState2.revealedWords.length === 4, (hostState2.revealedWords || []).join(','));
  const lateGuess = await ack(solo, 'player:guess', { word: hostState2.hostView.currentChain[1] });
  check('guess after expiry rejected', !lateGuess.ok, lateGuess.error || '');

  const passed = results.filter((x) => x.ok).length;
  console.log(`\n==== ${passed}/${results.length} checks passed ====`);
  for (const s of sockets) { try { s.disconnect(); } catch {} }
  if (child) child.kill();
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error('TEST CRASH:', e); process.exit(1); });
