export const GAMES_KEY = "rebus.games";
export const MAX_ROUNDS = 20;

export function createId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `game-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createGame({ id = createId(), name = "", now = Date.now() } = {}) {
  return {
    id,
    name: cleanName(name),
    rounds: [],
    draftStep: "structure",
    draftRound: 0,
    updatedAt: now,
  };
}

export function displayName(game) {
  const name = cleanName(game?.name);
  return name || "Untitled game";
}

export function isPlayable(game) {
  return (
    Array.isArray(game?.rounds) &&
    game.rounds.length > 0 &&
    game.rounds.every((round) => round.size > 0 && round.cardIds.length === round.size)
  );
}

export function cardsPlanned(game) {
  return game.rounds.reduce((sum, round) => sum + (round.size || 0), 0);
}

export function cardsChosen(game) {
  return game.rounds.reduce((sum, round) => sum + round.cardIds.length, 0);
}

export function maxSizeForRound(game, roundIndex, maxCards) {
  const usedElsewhere = game.rounds.reduce((sum, round, index) => {
    if (index === roundIndex) return sum;
    return sum + (round.size || 0);
  }, 0);
  return Math.max(0, maxCards - usedElsewhere);
}

export function setName(game, name, now = Date.now()) {
  return touch({ ...game, name: cleanName(name) }, now);
}

export function setRoundCount(game, count, now = Date.now()) {
  const nextCount = clamp(count, 1, MAX_ROUNDS);
  const rounds = game.rounds.slice(0, nextCount).map(cloneRound);
  while (rounds.length < nextCount) rounds.push({ size: 0, cardIds: [] });
  const draftRound = Math.min(game.draftRound || 0, rounds.length - 1);
  return touch({ ...game, rounds, draftRound }, now);
}

export function setRoundSize(game, roundIndex, size, maxCards, now = Date.now()) {
  if (!game.rounds[roundIndex]) return { game, error: "That round does not exist." };
  const requested = clamp(size, 1, maxCards);
  const allowed = maxSizeForRound(game, roundIndex, maxCards);
  if (requested > allowed) {
    const left = Math.max(0, maxCards - cardsPlanned(game) + (game.rounds[roundIndex].size || 0));
    return {
      game,
      error: left > 0 ? `This round can use at most ${left} cards.` : "Every card is already assigned to another round.",
    };
  }
  const rounds = game.rounds.map(cloneRound);
  rounds[roundIndex] = {
    size: requested,
    cardIds: rounds[roundIndex].cardIds.slice(0, requested),
  };
  return { game: touch({ ...game, rounds }, now), error: "" };
}

export function clearRoundSize(game, roundIndex, now = Date.now()) {
  if (!game.rounds[roundIndex]) return game;
  const rounds = game.rounds.map(cloneRound);
  rounds[roundIndex] = { size: 0, cardIds: [] };
  return touch({ ...game, rounds, draftStep: "structure" }, now);
}

export function toggleCard(game, roundIndex, cardId, now = Date.now()) {
  const rounds = game.rounds.map(cloneRound);
  const round = rounds[roundIndex];
  if (!round || round.size < 1) return { game, error: "Set how many cards this round uses first." };
  const existing = round.cardIds.indexOf(cardId);
  if (existing >= 0) {
    round.cardIds.splice(existing, 1);
    return { game: touch({ ...game, rounds }, now), error: "" };
  }
  const owner = rounds.findIndex((item, index) => index !== roundIndex && item.cardIds.includes(cardId));
  if (owner >= 0) return { game, error: `Card ${cardId} is already in round ${owner + 1}.` };
  if (round.cardIds.length >= round.size) {
    return { game, error: "This round is full. Remove a card to choose a different one." };
  }
  round.cardIds.push(cardId);
  return { game: touch({ ...game, rounds }, now), error: "" };
}

export function removeCard(game, roundIndex, cardId, now = Date.now()) {
  const rounds = game.rounds.map(cloneRound);
  const round = rounds[roundIndex];
  if (!round) return game;
  round.cardIds = round.cardIds.filter((id) => id !== cardId);
  return touch({ ...game, rounds }, now);
}

export function setDraft(game, draft, now = Date.now()) {
  const step = draft.step === "pick" ? "pick" : "structure";
  const roundIndex = clamp(draft.roundIndex ?? game.draftRound ?? 0, 0, Math.max(0, game.rounds.length - 1));
  return touch({ ...game, draftStep: step, draftRound: roundIndex }, now);
}

export function normalizeLibrary(value) {
  const source = Array.isArray(value?.games) ? value.games : [];
  const games = source.map(normalizeGame).filter(Boolean);
  games.sort((a, b) => b.updatedAt - a.updatedAt);
  return { games };
}

export function readLibrary(storage = globalThis.localStorage) {
  try {
    return normalizeLibrary(JSON.parse(storage.getItem(GAMES_KEY) || "null"));
  } catch {
    return { games: [] };
  }
}

export function writeLibrary(library, storage = globalThis.localStorage) {
  storage.setItem(GAMES_KEY, JSON.stringify(normalizeLibrary(library)));
}

export function saveGame(game, storage = globalThis.localStorage) {
  const library = readLibrary(storage);
  const games = library.games.filter((item) => item.id !== game.id);
  games.push(normalizeGame(game));
  writeLibrary({ games }, storage);
  return readLibrary(storage);
}

export function deleteGame(id, storage = globalThis.localStorage) {
  const library = readLibrary(storage);
  writeLibrary({ games: library.games.filter((game) => game.id !== id) }, storage);
  return readLibrary(storage);
}

function normalizeGame(game) {
  if (!game || typeof game.id !== "string" || !game.id) return null;
  const seen = new Set();
  const rounds = (Array.isArray(game.rounds) ? game.rounds : []).slice(0, MAX_ROUNDS).map((round) => {
    const size = clamp(round?.size, 0, 500);
    const cardIds = [];
    for (const value of Array.isArray(round?.cardIds) ? round.cardIds : []) {
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
      if (size < 1 || cardIds.length >= size) continue;
      seen.add(id);
      cardIds.push(id);
    }
    return { size, cardIds };
  });
  const draftRound = clamp(game.draftRound, 0, Math.max(0, rounds.length - 1));
  return {
    id: game.id,
    name: cleanName(game.name),
    rounds,
    draftStep: game.draftStep === "pick" && rounds.every((round) => round.size > 0) ? "pick" : "structure",
    draftRound,
    updatedAt: Number.isFinite(Number(game.updatedAt)) ? Number(game.updatedAt) : 0,
  };
}

function cloneRound(round) {
  return { size: round.size, cardIds: round.cardIds.slice() };
}

function touch(game, now) {
  return { ...game, updatedAt: now };
}

function cleanName(name) {
  return String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function clamp(value, min, max) {
  const number = Math.trunc(Number(value));
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}
