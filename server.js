// ============================================================================
// Battle Link Up — Join PulseVR live word-chain race
// Real-time server: Express + Socket.IO. One Node process hosts many rooms.
// Modelled exactly on Bid or Bust: host screen, phone player view, broadcast
// view, one 4-letter room code, in-memory state, no database.
// ============================================================================
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, game: 'battle-link-up' }));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 3000;
const TEAMS = [
  { id: 'red',    name: 'Red',    label: 'Team Red',    color: '#e5383b', dark: '#8f1020' },
  { id: 'blue',   name: 'Blue',   label: 'Team Blue',   color: '#3a86ff', dark: '#123a8f' },
  { id: 'gold',   name: 'Gold',   label: 'Team Gold',   color: '#d4af37', dark: '#8a6d1a' },
  { id: 'purple', name: 'Purple', label: 'Team Purple', color: '#9b5de5', dark: '#4c1d95' },
];
const TEAM_IDS = TEAMS.map(t => t.id);
const MAX_PER_TEAM = 4;
const MAX_PLAYERS = 16;
const ROUNDS = 3;
const CHAINS_PER_ROUND = 6;
const CHAINS_PER_GAME = ROUNDS * CHAINS_PER_ROUND; // 18
const CHAIN_SECONDS = 60;
const WORD_POINTS = 10;   // per correct word, before multiplier
const BONUS_POINTS = 10;  // for typing the final word, before multiplier
// Round multipliers: Round 1 x1, Round 2 x2, Round 3 x3.
const MULTIPLIER = [1, 2, 3];

// ---------------------------------------------------------------------------
// Word bank: 62 four-word chains. EVERY adjacent pair forms a real common
// compound word or phrase (HIGH SCHOOL, SCHOOL LUNCH, LUNCH TIME, ...).
// Shuffled fresh every game; 18 are used per game, so no chain repeats
// within a game.
// ---------------------------------------------------------------------------
const CHAINS = [
  ['HIGH', 'SCHOOL', 'LUNCH', 'TIME'],
  ['SUN', 'FLOWER', 'BED', 'ROOM'],
  ['FOOT', 'BALL', 'GAME', 'NIGHT'],
  ['BOOK', 'SHELF', 'LIFE', 'BOAT'],
  ['WATER', 'FALL', 'DOWN', 'STAIRS'],
  ['KEY', 'BOARD', 'WALK', 'WAY'],
  ['FIRE', 'WORK', 'SHOP', 'TALK'],
  ['MOON', 'LIGHT', 'HOUSE', 'BOAT'],
  ['STAR', 'FISH', 'BOWL', 'CUT'],
  ['SAND', 'BOX', 'OFFICE', 'PARTY'],
  ['HOME', 'WORK', 'SHOP', 'TALK'],
  ['SEA', 'SHORE', 'LINE', 'DANCE'],
  ['NOTE', 'BOOK', 'MARK', 'DOWN'],
  ['GRAND', 'MOTHER', 'BOARD', 'WALK'],
  ['SPIDER', 'WEB', 'SITE', 'MAP'],
  ['POP', 'CORN', 'BALL', 'GAME'],
  ['ICE', 'BOX', 'OFFICE', 'PARTY'],
  ['TEA', 'CUP', 'CAKE', 'WALK'],
  ['BASKET', 'BALL', 'GAME', 'NIGHT'],
  ['BASE', 'BALL', 'FIELD', 'DAY'],
  ['SNOW', 'BALL', 'FIGHT', 'NIGHT'],
  ['PAN', 'CAKE', 'WALK', 'WAY'],
  ['CUP', 'CAKE', 'SHOP', 'TALK'],
  ['DOOR', 'BELL', 'RING', 'TONE'],
  ['PLAY', 'GROUND', 'WORK', 'OUT'],
  ['DAY', 'DREAM', 'BOAT', 'RIDE'],
  ['NIGHT', 'LIGHT', 'HOUSE', 'BOAT'],
  ['HAND', 'BAG', 'LADY', 'BUG'],
  ['JELLY', 'BEAN', 'BAG', 'LADY'],
  ['STRAW', 'BERRY', 'FIELD', 'DAY'],
  ['BLACK', 'BERRY', 'PIE', 'CRUST'],
  ['BLUE', 'BERRY', 'MUFFIN', 'TOP'],
  ['PEANUT', 'BUTTER', 'CUP', 'CAKE'],
  ['BUTTER', 'CUP', 'CAKE', 'WALK'],
  ['SWEET', 'HEART', 'BEAT', 'BOX'],
  ['HEART', 'BEAT', 'BOX', 'OFFICE'],
  ['MAIL', 'BOX', 'OFFICE', 'PARTY'],
  ['MAN', 'POWER', 'HOUSE', 'BOAT'],
  ['POWER', 'HOUSE', 'BOAT', 'RIDE'],
  ['LIGHT', 'HOUSE', 'BOAT', 'RIDE'],
  ['CAR', 'SEAT', 'BELT', 'WAY'],
  ['KEY', 'CHAIN', 'LINK', 'UP'],
  ['GOLD', 'FISH', 'BOWL', 'CUT'],
  ['CAT', 'FISH', 'BOWL', 'CUT'],
  ['CLUB', 'HOUSE', 'PARTY', 'TIME'],
  ['HOUSE', 'PARTY', 'TIME', 'CAPSULE'],
  ['TIME', 'LINE', 'DANCE', 'PARTY'],
  ['LINE', 'DANCE', 'PARTY', 'TIME'],
  ['WIND', 'MILL', 'STONE', 'WALL'],
  ['PAPER', 'BACK', 'PACK', 'RAT'],
  ['BACK', 'PACK', 'RAT', 'TRAP'],
  ['RAT', 'TRAP', 'DOOR', 'BELL'],
  ['TRAP', 'DOOR', 'BELL', 'PEPPER'],
  ['BELL', 'PEPPER', 'SPRAY', 'CAN'],
  ['PAINT', 'BRUSH', 'FIRE', 'FLY'],
  ['TOOTH', 'BRUSH', 'FIRE', 'FLY'],
  ['TOOTH', 'PICK', 'UP', 'LINE'],
  ['PICK', 'UP', 'LINE', 'DANCE'],
  // Extra bank (same adjacency rule) so the shuffle has real variety:
  ['RAIN', 'BOW', 'TIE', 'BREAKER'],
  ['SUN', 'SHINE', 'BRIGHT', 'LIGHT'],
  ['MOON', 'SHINE', 'BRIGHT', 'LIGHT'],
  ['STAR', 'LIGHT', 'HOUSE', 'PARTY'],
  ['FOOT', 'BALL', 'FIELD', 'DAY'],
  ['BASKET', 'BALL', 'FIELD', 'DAY'],
];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Host-supplied chain list (from the host screen's chain editor, one chain
// per line, 4 words each). Returns a cleaned list, or null when invalid.
function sanitizeChains(input) {
  if (!Array.isArray(input) || input.length < CHAINS_PER_GAME || input.length > 60) return null;
  const out = [];
  for (const row of input) {
    const words = String(row || '').trim().toUpperCase().split(/[\s,]+/).filter(Boolean);
    if (words.length !== 4) return null;
    if (words.some(w => !/^[A-Z]+$/.test(w) || w.length > 14)) return null;
    out.push(words);
  }
  return out;
}

function clampInt(v, min, max, fallback) {
  v = parseInt(v, 10);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------
const rooms = new Map();

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function teamRoom(code, team) { return code + ':' + team; }

function newRoom(settings, customChains) {
  const code = makeCode();
  const room = {
    code,
    hostToken: crypto.randomBytes(16).toString('hex'),
    hostSocketId: null,
    settings: {
      chainSeconds: clampInt(settings && settings.chainSeconds, 15, 180, CHAIN_SECONDS),
      chains: customChains || null, // null = default word bank
    },
    players: new Map(), // playerId -> player {id,name,team,online,socketId}
    teams: {},          // teamId -> { typerId }
    scores: { red: 0, blue: 0, gold: 0, purple: 0 },
    phase: 'lobby',     // lobby | between | chain | chainDone | roundDone | done
    chains: [],         // 18 chains for this game (arrays of 4 words)
    roundIndex: 0,      // 0-based
    chainIndex: 0,      // 0-based within the round
    revealed: 0,        // words revealed in the current chain (1 = starter shown)
    endsAt: null,
    timer: null,
    lastChain: null,    // public result of the last finished chain
    suggestions: { red: [], blue: [], gold: [], purple: [] }, // current chain only, team-private
    createdAt: Date.now(),
  };
  for (const t of TEAM_IDS) room.teams[t] = { typerId: null };
  rooms.set(code, room);
  return room;
}

function multiplierFor(room) { return MULTIPLIER[room.roundIndex] || 1; }
function currentChain(room) {
  const idx = room.roundIndex * CHAINS_PER_ROUND + room.chainIndex;
  return room.chains[idx] || null;
}
function teamOf(room, teamId) {
  return [...room.players.values()].filter(p => p.team === teamId);
}
function typerOf(room, teamId) {
  const id = room.teams[teamId] && room.teams[teamId].typerId;
  return id ? room.players.get(id) || null : null;
}

function publicPlayer(p, room) {
  return {
    id: p.id, name: p.name, team: p.team, online: p.online,
    isTyper: room.teams[p.team] && room.teams[p.team].typerId === p.id,
  };
}

function publicState(room) {
  const chain = currentChain(room);
  return {
    code: room.code,
    phase: room.phase,
    round: room.roundIndex + 1,
    roundIndex: room.roundIndex,
    totalRounds: ROUNDS,
    multiplier: multiplierFor(room),
    chainInRound: room.chainIndex + 1,
    chainIndex: room.chainIndex,
    chainsPerRound: CHAINS_PER_ROUND,
    totalChains: CHAINS_PER_GAME,
    chainSeconds: room.settings.chainSeconds,
    // Only revealed words go public. Unrevealed words are never sent.
    revealedWords: chain ? chain.slice(0, room.revealed) : [],
    chainLength: 4,
    chainComplete: chain ? room.revealed >= chain.length : false,
    endsAt: room.endsAt,
    scores: TEAMS.map(t => ({
      team: t.id, name: t.name, label: t.label, color: t.color,
      points: room.scores[t.id],
      players: teamOf(room, t.id).length,
      typerName: (typerOf(room, t.id) || {}).name || null,
    })),
    players: [...room.players.values()].map(p => publicPlayer(p, room)),
    lastChain: room.lastChain,
    settings: { chainSeconds: room.settings.chainSeconds },
  };
}

// Host sees the full current chain and the full game list — but NEVER team
// suggestions. Suggestions are not in hostState at all, by design.
function hostState(room) {
  const s = publicState(room);
  const chain = currentChain(room);
  s.hostView = {
    currentChain: chain ? [...chain] : null,
    chains: room.chains.map((c, i) => ({
      words: [...c],
      round: Math.floor(i / CHAINS_PER_ROUND) + 1,
      inRound: (i % CHAINS_PER_ROUND) + 1,
      done: i < room.roundIndex * CHAINS_PER_ROUND + room.chainIndex ||
        (i === room.roundIndex * CHAINS_PER_ROUND + room.chainIndex && room.phase !== 'chain' && room.phase !== 'between' && room.phase !== 'roundDone'),
      current: i === room.roundIndex * CHAINS_PER_ROUND + room.chainIndex,
    })),
  };
  return s;
}

function emitState(room) {
  io.to(room.code).emit('state', publicState(room));
  if (room.hostSocketId) io.to(room.hostSocketId).emit('hostState', hostState(room));
}

function clearTimer(room) {
  if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  room.endsAt = null;
}

function scheduleExpiry(room) {
  // NOTE: do NOT call clearTimer() here — it nulls room.endsAt, and the
  // delay below is computed from endsAt. Just clear the old timeout.
  if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  const ms = Math.max(0, room.endsAt - Date.now());
  room.timer = setTimeout(() => expireChain(room), ms);
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function startGame(room) {
  if (room.phase !== 'lobby') return { ok: false, error: 'Game already started.' };
  if (room.players.size === 0) return { ok: false, error: 'No players have joined yet.' };
  room.chains = shuffle(room.settings.chains || CHAINS).slice(0, CHAINS_PER_GAME);
  room.scores = { red: 0, blue: 0, gold: 0, purple: 0 };
  room.roundIndex = 0;
  room.chainIndex = 0;
  room.revealed = 0;
  room.lastChain = null;
  room.phase = 'between';
  emitState(room);
  return { ok: true };
}

function startChain(room) {
  if (!['between', 'chainDone', 'roundDone'].includes(room.phase))
    return { ok: false, error: 'Not ready to start a chain.' };
  const chain = currentChain(room);
  if (!chain) return { ok: false, error: 'No chain for this round.' };
  room.revealed = 1; // starter word is shown
  room.suggestions = { red: [], blue: [], gold: [], purple: [] };
  room.lastChain = null;
  room.phase = 'chain';
  room.endsAt = Date.now() + room.settings.chainSeconds * 1000;
  scheduleExpiry(room);
  emitState(room);
  return { ok: true };
}

function finishChain(room, how) {
  // how: 'complete' | 'timeout' | 'revealed' | 'skipped'
  clearTimer(room);
  const chain = currentChain(room);
  room.lastChain = {
    words: chain ? [...chain] : [],
    round: room.roundIndex + 1,
    chainInRound: room.chainIndex + 1,
    how,
    revealed: room.revealed,
  };
  room.revealed = chain ? chain.length : 0;
  room.phase = 'chainDone';
  emitState(room);
  io.to(room.code).emit('chainDone', room.lastChain);
  return { ok: true };
}

// Strict timer: the chain ends the moment the clock hits zero. A guess in
// the last second counts only if it lands before this fires — it never
// buys extra time.
function expireChain(room) {
  if (room.phase !== 'chain') return;
  finishChain(room, 'timeout');
}

function nextChain(room) {
  if (room.phase !== 'chainDone') return { ok: false, error: 'Finish the chain first.' };
  if (room.chainIndex + 1 < CHAINS_PER_ROUND) {
    room.chainIndex += 1;
    room.phase = 'between';
  } else if (room.roundIndex + 1 < ROUNDS) {
    room.roundIndex += 1;
    room.chainIndex = 0;
    room.phase = 'roundDone';
  } else {
    room.phase = 'done';
  }
  room.revealed = 0;
  room.lastChain = null;
  emitState(room);
  return { ok: true };
}

function restartSession(room) {
  clearTimer(room);
  room.phase = 'lobby';
  room.chains = [];
  room.roundIndex = 0;
  room.chainIndex = 0;
  room.revealed = 0;
  room.lastChain = null;
  room.scores = { red: 0, blue: 0, gold: 0, purple: 0 };
  room.suggestions = { red: [], blue: [], gold: [], purple: [] };
  for (const t of TEAM_IDS) room.teams[t].typerId = null;
  emitState(room);
  return { ok: true };
}

function freeTyperIf(room, playerId) {
  for (const t of TEAM_IDS) {
    if (room.teams[t].typerId === playerId) room.teams[t].typerId = null;
  }
}

function removePlayerFromRoom(room, playerId, by) {
  const p = room.players.get(playerId);
  if (!p) return { ok: false, error: 'Player not found.' };
  freeTyperIf(room, playerId);
  room.players.delete(playerId);
  const sock = p.socketId && io.sockets.sockets.get(p.socketId);
  if (sock) {
    sock.leave(room.code);
    sock.leave(teamRoom(room.code, p.team));
    if (sock.playerRef && sock.playerRef.playerId === playerId) sock.playerRef = null;
    sock.emit('removed', { by });
  }
  emitState(room);
  return { ok: true, name: p.name };
}

// ---------------------------------------------------------------------------
// Socket protocol
// ---------------------------------------------------------------------------
io.on('connection', (socket) => {
  // ---- host ----
  socket.on('host:create', ({ settings } = {}, cb) => {
    let customChains = null;
    if (settings && settings.chains !== undefined) {
      customChains = sanitizeChains(settings.chains);
      if (!customChains) {
        if (cb) cb({ ok: false, error: 'Chain list is invalid — need 18–60 chains, 4 words each, one per line.' });
        return;
      }
    }
    const room = newRoom(settings, customChains);
    room.hostSocketId = socket.id;
    socket.hostRef = { code: room.code };
    socket.join(room.code);
    emitState(room);
    if (cb) cb({ ok: true, code: room.code, hostToken: room.hostToken });
  });

  socket.on('host:claim', ({ code, hostToken } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase().trim());
    if (!room || room.hostToken !== hostToken) {
      if (cb) cb({ ok: false, error: 'Could not reclaim the host session.' });
      return;
    }
    room.hostSocketId = socket.id;
    socket.hostRef = { code: room.code };
    socket.join(room.code);
    emitState(room);
    if (cb) cb({ ok: true });
  });

  const requireHost = (cb) => {
    const ref = socket.hostRef;
    const room = ref && rooms.get(ref.code);
    if (!room) { if (cb) cb({ ok: false, error: 'Host session lost.' }); return null; }
    return room;
  };

  socket.on('host:startGame', (_d, cb) => { const r = requireHost(cb); if (r && cb) cb(startGame(r)); });
  socket.on('host:startChain', (_d, cb) => { const r = requireHost(cb); if (r && cb) cb(startChain(r)); });
  socket.on('host:nextChain', (_d, cb) => { const r = requireHost(cb); if (r && cb) cb(nextChain(r)); });
  socket.on('host:revealChain', (_d, cb) => {
    const room = requireHost(cb); if (!room) return;
    if (room.phase !== 'chain') { if (cb) cb({ ok: false, error: 'No chain is active.' }); return; }
    if (cb) cb(finishChain(room, 'revealed'));
  });
  socket.on('host:skipChain', (_d, cb) => {
    const room = requireHost(cb); if (!room) return;
    if (!['chain', 'between'].includes(room.phase)) { if (cb) cb({ ok: false, error: 'Nothing to skip.' }); return; }
    if (cb) cb(finishChain(room, 'skipped'));
  });
  socket.on('host:endGame', (_d, cb) => {
    const room = requireHost(cb); if (!room) return;
    clearTimer(room);
    room.phase = 'done';
    emitState(room);
    if (cb) cb({ ok: true });
  });
  socket.on('host:restart', (_d, cb) => { const r = requireHost(cb); if (r && cb) cb(restartSession(r)); });
  socket.on('host:removePlayer', ({ playerId } = {}, cb) => {
    const room = requireHost(cb); if (!room) return;
    if (cb) cb(removePlayerFromRoom(room, playerId, 'host'));
  });
  socket.on('host:clearTyper', ({ team } = {}, cb) => {
    const room = requireHost(cb); if (!room) return;
    if (!TEAM_IDS.includes(team)) { if (cb) cb({ ok: false, error: 'Unknown team.' }); return; }
    room.teams[team].typerId = null;
    emitState(room);
    if (cb) cb({ ok: true });
  });

  // ---- players ----
  socket.on('player:join', ({ code, name, team, playerId } = {}, cb) => {
    const done = (r) => { if (cb) cb(r); };
    code = String(code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return done({ ok: false, error: 'Room not found. Check the code.' });
    name = String(name || '').trim().slice(0, 24);
    if (!name) return done({ ok: false, error: 'Enter your display name.' });
    team = String(team || '').toLowerCase().trim();
    if (!TEAM_IDS.includes(team)) return done({ ok: false, error: 'Pick a team.' });

    let p = playerId && room.players.get(playerId);
    if (p) { // rejoin (phone refresh / dropped connection)
      p.online = true;
      p.socketId = socket.id;
      if (name) p.name = name;
      // team is fixed on rejoin — a player cannot switch teams mid-game
    } else {
      if (room.phase !== 'lobby') return done({ ok: false, error: 'This game already started — catch the next one!' });
      if (room.players.size >= MAX_PLAYERS) return done({ ok: false, error: 'Room is full (16 players).' });
      if (teamOf(room, team).length >= MAX_PER_TEAM)
        return done({ ok: false, error: 'That team is full (4 players). Pick another team.' });
      const taken = [...room.players.values()].some(q => q.name.toLowerCase() === name.toLowerCase());
      if (taken) return done({ ok: false, error: 'That name is taken — pick another.' });
      const id = crypto.randomUUID();
      p = { id, name, team, online: true, socketId: socket.id, joinedAt: Date.now() };
      room.players.set(id, p);
    }
    socket.playerRef = { code, playerId: p.id, team: p.team };
    socket.join(code);
    socket.join(teamRoom(code, p.team));
    emitState(room);
    // Send this player their own team's suggestion history for the current
    // chain — to this socket only, never to the room.
    socket.emit('teamSuggestions', { team: p.team, suggestions: room.suggestions[p.team] || [] });
    done({ ok: true, playerId: p.id, team: p.team });
  });

  const requirePlayer = (cb) => {
    const ref = socket.playerRef;
    const room = ref && rooms.get(ref.code);
    const p = room && room.players.get(ref.playerId);
    if (!room || !p) { if (cb) cb({ ok: false, error: 'You are not in this room.' }); return null; }
    return { room, p };
  };

  // One typer per team. First player to claim it gets it.
  socket.on('player:claimTyper', (_d, cb) => {
    const ctx = requirePlayer(cb); if (!ctx) return;
    const { room, p } = ctx;
    const current = room.teams[p.team].typerId;
    if (current && current !== p.id) {
      const holder = room.players.get(current);
      if (cb) cb({ ok: false, error: (holder ? holder.name : 'Someone') + ' is already the typer for your team.' });
      return;
    }
    room.teams[p.team].typerId = p.id;
    emitState(room);
    if (cb) cb({ ok: true });
  });

  socket.on('player:releaseTyper', (_d, cb) => {
    const ctx = requirePlayer(cb); if (!ctx) return;
    const { room, p } = ctx;
    if (room.teams[p.team].typerId === p.id) room.teams[p.team].typerId = null;
    emitState(room);
    if (cb) cb({ ok: true });
  });

  // SECRET TEAM CHAT — suggestions go ONLY to sockets in the same team room.
  // Never to the public room, never to broadcast, never to the host.
  socket.on('player:suggest', ({ word } = {}, cb) => {
    const ctx = requirePlayer(cb); if (!ctx) return;
    const { room, p } = ctx;
    const fail = (error) => cb({ ok: false, error });
    if (room.phase !== 'chain') return fail('Suggestions only count while a chain is live.');
    word = String(word || '').trim().toUpperCase().slice(0, 14);
    if (!word || !/^[A-Z]+$/.test(word)) return fail('Type one word to suggest.');
    const entry = { name: p.name, word, at: Date.now() };
    room.suggestions[p.team].push(entry);
    if (room.suggestions[p.team].length > 50) room.suggestions[p.team].shift();
    io.to(teamRoom(room.code, p.team)).emit('teamSuggestion', entry);
    cb({ ok: true });
  });

  // Official guess — server-side validation only. Must be the team's typer,
  // while a chain is active, exact match (case-insensitive, trimmed) to the
  // NEXT word only. No penalty for wrong guesses.
  socket.on('player:guess', ({ word } = {}, cb) => {
    const ctx = requirePlayer(cb); if (!ctx) return;
    const { room, p } = ctx;
    const fail = (error) => cb({ ok: false, error });
    if (room.phase !== 'chain') return fail('No chain is live right now.');
    if (room.teams[p.team].typerId !== p.id) return fail('Only your team typer can submit guesses.');
    const chain = currentChain(room);
    if (!chain) return fail('No chain is live right now.');
    word = String(word || '').trim().toUpperCase();
    if (!word) return fail('Type a word.');
    const next = chain[room.revealed];
    if (!next) return fail('This chain is already complete.');
    if (word !== next) {
      // Wrong guess: private to the guessing team ONLY. Opponents get no
      // hint — nothing is emitted to the public room or broadcast.
      io.to(teamRoom(room.code, p.team)).emit('teamFeedback', {
        ok: false, word, by: p.name, message: 'Not it — try again',
      });
      return fail('Not it — try again.');
    }
    const mult = multiplierFor(room);
    const isFinal = room.revealed === chain.length - 1;
    const points = WORD_POINTS * mult + (isFinal ? BONUS_POINTS * mult : 0);
    room.scores[p.team] += points;
    room.revealed += 1;
    const correctWord = next;
    // Correct guesses are public — everyone sees the word lock in.
    io.to(room.code).emit('correctGuess', {
      team: p.team, by: p.name, word: correctWord,
      points, total: room.scores[p.team], isFinal, multiplier: mult,
    });
    if (room.revealed >= chain.length) {
      finishChain(room, 'complete');
    } else {
      emitState(room);
    }
    cb({ ok: true, word: correctWord, points, isFinal });
  });

  socket.on('player:leave', (_d, cb) => {
    const ctx = requirePlayer(cb); if (!ctx) return;
    const { room, p } = ctx;
    if (cb) cb(removePlayerFromRoom(room, p.id, 'you'));
  });

  // ---- spectators (broadcast view) ----
  socket.on('spectate', ({ code } = {}, cb) => {
    code = String(code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) { if (cb) cb({ ok: false, error: 'Room not found.' }); return; }
    socket.join(code);
    if (cb) cb({ ok: true });
    socket.emit('state', publicState(room));
  });

  socket.on('disconnect', () => {
    const ref = socket.playerRef;
    if (ref) {
      const room = rooms.get(ref.code);
      const p = room && room.players.get(ref.playerId);
      if (p) {
        p.online = false;
        // Typer frees automatically on disconnect so a teammate can claim it.
        freeTyperIf(room, p.id);
        emitState(room);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`Battle Link Up live on port ${PORT}`);
});
