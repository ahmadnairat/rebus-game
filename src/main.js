import { initDesigner } from "./designer.js";
import { readLibrary } from "./games.js";
import { answersMatch, buildRound, categoryForQuestion, listCategories, normalizeAnswer } from "./logic.js";

const ADVANCE_DELAY = 1200;
const STORAGE_KEY = "rebus.lastRound";

const startScreen = document.querySelector("#start-screen");
const gamesScreen = document.querySelector("#games-screen");
const designScreen = document.querySelector("#design-screen");
const playScreen = document.querySelector("#play-screen");
const endScreen = document.querySelector("#end-screen");
const screens = {
  start: startScreen,
  games: gamesScreen,
  design: designScreen,
  play: playScreen,
  end: endScreen,
};
const setupForm = document.querySelector("#setup-form");
const categoryOptions = document.querySelector("#category-options");
const sizeAllCount = document.querySelector("#size-all-count");
const shuffleInput = document.querySelector("#shuffle");
const roundSummary = document.querySelector("#round-summary");
const playButton = document.querySelector("#play");
const openGamesButton = document.querySelector("#open-games");
const playBrand = document.querySelector("#play-brand");
const nextGameRound = document.querySelector("#next-game-round");
const playAgain = document.querySelector("#play-again");
const newRoundButton = document.querySelector("#new-round");
const roundScores = document.querySelector("#round-scores");
const loadStatus = document.querySelector("#load-status");
const lastScore = document.querySelector("#last-score");
const progress = document.querySelector("#progress");
const scoreNode = document.querySelector("#score");
const question = document.querySelector("#question");
const puzzleCard = document.querySelector(".puzzle-card");
const puzzleImage = document.querySelector("#puzzle-image");
const hintWell = document.querySelector("#hint-well");
const hintPlaceholder = document.querySelector("#hint-placeholder");
const hintNodes = {
  1: document.querySelector("#hint-1"),
  2: document.querySelector("#hint-2"),
};
const hintButtons = {
  1: document.querySelector("#hint-1-button"),
  2: document.querySelector("#hint-2-button"),
};
const feedback = document.querySelector("#feedback");
const guessForm = document.querySelector("#guess-form");
const guessInput = document.querySelector("#guess");
const guessButton = document.querySelector("#guess-button");
const revealButton = document.querySelector("#reveal-button");
const skipButton = document.querySelector("#skip-button");
const nextButton = document.querySelector("#next-button");
const endEyebrow = document.querySelector("#end-eyebrow");
const endTitle = document.querySelector("#end-title");
const endKicker = document.querySelector("#end-kicker");
const endScore = document.querySelector("#end-score");
const statHints = document.querySelector("#stat-hints");
const statRevealed = document.querySelector("#stat-revealed");
const statSkipped = document.querySelector("#stat-skipped");
const review = document.querySelector("#review");

let puzzles = [];
let round = [];
let index = 0;
let score = 0;
let roundLabel = "All puzzles";
let advanceTimer = 0;
let session = { kind: "quick", gameId: null, roundIndex: 0, roundScores: [] };

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (playButton.disabled) return;
  startRound();
});
setupForm.addEventListener("change", syncSetup);
guessForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const entry = current();
  if (!entry) return;
  if (entry.outcome) {
    goNext();
    return;
  }
  submitGuess();
});
guessInput.addEventListener("input", () => {
  guessInput.removeAttribute("aria-invalid");
  guessInput.classList.remove("shake");
});
hintButtons[1].addEventListener("click", () => showHint(1));
hintButtons[2].addEventListener("click", () => showHint(2));
revealButton.addEventListener("click", () => finishPuzzle("revealed"));
skipButton.addEventListener("click", () => finishPuzzle("skipped"));
nextButton.addEventListener("click", goNext);
playAgain.addEventListener("click", replay);
nextGameRound.addEventListener("click", () => {
  if (session.kind !== "game") return;
  startDesignedRound(session.gameId, session.roundIndex + 1);
});
newRoundButton.addEventListener("click", () => {
  if (session.kind === "game") {
    designer.renderGameList();
    showScreen("games");
    return;
  }
  showScreen("start");
  showLastScore();
  playButton.focus();
});

const designer = initDesigner({
  getPuzzles: () => puzzles,
  imageUrl,
  showScreen,
  onPlay(game) {
    startDesignedRound(game.id, 0);
  },
});

showLastScore();
loadPuzzles();

async function loadPuzzles() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}puzzles.json`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error("empty");
    puzzles = data;
    renderCategories();
    loadStatus.hidden = true;
    openGamesButton.disabled = false;
    syncSetup();
  } catch (error) {
    console.error(error);
    loadStatus.textContent = "Could not load puzzles. Run npm run dev so puzzles.json can be built.";
  }
}

function renderCategories() {
  categoryOptions.replaceChildren();
  listCategories(puzzles).forEach((category, itemIndex) => {
    const label = document.createElement("label");
    label.className = "option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "category";
    input.value = category.id;
    input.checked = itemIndex === 0;
    const text = document.createElement("span");
    text.textContent = `${category.label} · ${category.count}`;
    label.append(input, text);
    categoryOptions.append(label);
  });
}

function syncSetup() {
  if (!puzzles.length) return;
  const category = selectedCategory();
  const pool =
    category === "all"
      ? puzzles.length
      : puzzles.filter((puzzle) => categoryForQuestion(puzzle.question) === category).length;
  sizeAllCount.textContent = String(pool);
  for (const input of setupForm.elements.size) {
    if (input.value !== "all") input.disabled = pool < Number(input.value);
  }
  const selectedSize = [...setupForm.elements.size].find((input) => input.checked);
  if (!selectedSize || selectedSize.disabled) {
    setupForm.elements.size.value = "all";
  }
  const size = setupForm.elements.size.value;
  const count = size === "all" ? pool : Math.min(pool, Number(size));
  roundSummary.textContent = count === 1 ? "This round: 1 puzzle" : `This round: ${count} puzzles`;
  playButton.disabled = count === 0;
}

function startRound() {
  const category = selectedCategory();
  const label = category === "all" ? "All puzzles" : category;
  const selected = buildRound(puzzles, {
    category,
    size: setupForm.elements.size.value,
    shuffle: shuffleInput.checked,
  });
  session = { kind: "quick", gameId: null, roundIndex: 0, roundScores: [] };
  beginPlay(selected, label);
}

function startDesignedRound(gameId, roundIndex) {
  const game = designerGame(gameId);
  const designed = game?.rounds[roundIndex];
  if (!game || !designed) {
    designer.renderGameList();
    showScreen("games");
    return;
  }
  const selected = designed.cardIds
    .map((id) => puzzles.find((puzzle) => puzzle.id === id))
    .filter(Boolean);
  if (session.kind !== "game" || session.gameId !== gameId || roundIndex === 0) {
    session = { kind: "game", gameId, roundIndex, roundScores: [] };
  } else {
    session.roundIndex = roundIndex;
  }
  beginPlay(selected, game.name.trim() || "Untitled game");
}

function replay() {
  if (session.kind === "game") {
    const restartGame = playAgain.dataset.mode === "game";
    startDesignedRound(session.gameId, restartGame ? 0 : session.roundIndex);
    return;
  }
  startRound();
}

function beginPlay(selected, label) {
  if (!selected.length) return;
  roundLabel = label;
  round = selected.map((puzzle) => ({
    puzzle,
    guess: "",
    hintsOpened: 0,
    outcome: null,
  }));
  index = 0;
  score = 0;
  showScreen("play");
  renderPuzzle();
}

function designerGame(gameId) {
  return readLibrary().games.find((game) => game.id === gameId) || null;
}

function renderPuzzle() {
  window.clearTimeout(advanceTimer);
  const entry = current();
  const { puzzle } = entry;
  progress.textContent = `${index + 1} / ${round.length}`;
  scoreNode.textContent = `Score ${score}`;
  const designedGame = session.kind === "game" ? designerGame(session.gameId) : null;
  playBrand.textContent = designedGame
    ? `Round ${session.roundIndex + 1}/${designedGame.rounds.length}`
    : "Rebus";
  question.textContent = puzzle.question;
  puzzleImage.src = imageUrl(puzzle.image);
  puzzleImage.alt = `Rebus puzzle ${puzzle.id}`;
  puzzleCard.classList.remove("is-correct", "is-revealed");
  hintPlaceholder.hidden = false;
  hintWell.classList.remove("has-hint");
  for (const number of [1, 2]) {
    hintNodes[number].hidden = true;
    hintNodes[number].textContent = "";
    hintButtons[number].disabled = !puzzle[`hint${number}`];
    hintButtons[number].setAttribute("aria-expanded", "false");
  }
  setFeedback("");
  guessInput.value = "";
  guessInput.removeAttribute("aria-invalid");
  guessInput.classList.remove("shake");
  setLocked(false);
  window.scrollTo(0, 0);
  if (!window.matchMedia("(pointer: coarse)").matches) {
    guessInput.focus({ preventScroll: true });
  }
}

function submitGuess() {
  const entry = current();
  if (!entry || entry.outcome) return;
  const value = guessInput.value;
  if (!normalizeAnswer(value)) {
    setFeedback("Type a guess first", "");
    guessInput.focus({ preventScroll: true });
    return;
  }
  entry.guess = value.trim();
  if (answersMatch(value, entry.puzzle.answer)) {
    entry.outcome = "correct";
    score += 1;
    scoreNode.textContent = `Score ${score}`;
    setFeedback("Correct!", "is-correct");
    puzzleCard.classList.add("is-correct");
    setLocked(true);
    advanceTimer = window.setTimeout(() => {
      if (current()?.outcome === "correct") goNext();
    }, ADVANCE_DELAY);
    return;
  }
  setFeedback("Try again", "is-wrong");
  guessInput.setAttribute("aria-invalid", "true");
  guessInput.classList.remove("shake");
  void guessInput.offsetWidth;
  guessInput.classList.add("shake");
  guessInput.select();
}

function showHint(number) {
  const entry = current();
  if (!entry || entry.outcome) return;
  const key = `hint${number}`;
  if (hintButtons[number].getAttribute("aria-expanded") === "true") return;
  const text = entry.puzzle[key];
  if (!text) return;
  hintNodes[number].textContent = text;
  hintNodes[number].hidden = false;
  hintButtons[number].setAttribute("aria-expanded", "true");
  hintButtons[number].disabled = true;
  hintPlaceholder.hidden = true;
  hintWell.classList.add("has-hint");
  entry.hintsOpened += 1;
}

function finishPuzzle(outcome) {
  const entry = current();
  if (!entry || entry.outcome) return;
  entry.outcome = outcome;
  const prefix = outcome === "skipped" ? "Skipped. " : "";
  setFeedback(`${prefix}Answer: ${entry.puzzle.answer}`, "is-answer");
  puzzleCard.classList.add("is-revealed");
  setLocked(true);
  nextButton.focus({ preventScroll: true });
}

function setLocked(locked) {
  guessInput.disabled = locked;
  guessButton.disabled = locked;
  revealButton.disabled = locked;
  skipButton.disabled = locked;
  if (locked) {
    hintButtons[1].disabled = true;
    hintButtons[2].disabled = true;
  }
  nextButton.disabled = !locked;
}

function goNext() {
  const entry = current();
  if (!entry?.outcome) return;
  window.clearTimeout(advanceTimer);
  if (index + 1 >= round.length) {
    showResults();
    return;
  }
  index += 1;
  renderPuzzle();
}

function showResults() {
  window.clearTimeout(advanceTimer);
  const hints = round.reduce((sum, entry) => sum + entry.hintsOpened, 0);
  const revealed = round.filter((entry) => entry.outcome === "revealed").length;
  const skipped = round.filter((entry) => entry.outcome === "skipped").length;
  const ratio = round.length ? score / round.length : 0;
  const designedGame = session.kind === "game" ? designerGame(session.gameId) : null;
  const lastRound = Boolean(designedGame) && session.roundIndex >= designedGame.rounds.length - 1;
  if (designedGame) session.roundScores[session.roundIndex] = { score, total: round.length };
  const perfectGame =
    lastRound &&
    session.roundScores.length === designedGame.rounds.length &&
    session.roundScores.every((item) => item && item.score === item.total);
  endTitle.textContent = perfectGame
    ? "Perfect game"
    : lastRound
      ? "Game complete"
      : ratio === 1
        ? "Perfect round"
        : ratio >= 0.7
          ? "Sharp eye"
          : "Round complete";
  endEyebrow.textContent = designedGame ? roundLabel : "This round";
  const puzzleCount = round.length === 1 ? "1 puzzle" : `${round.length} puzzles`;
  endKicker.textContent = designedGame
    ? `${roundLabel} · Round ${session.roundIndex + 1} of ${designedGame.rounds.length} · ${puzzleCount}`
    : `${roundLabel} · ${puzzleCount}`;
  if (designedGame) {
    roundScores.hidden = false;
    roundScores.textContent = session.roundScores
      .map((item, itemIndex) => (item ? `Round ${itemIndex + 1}: ${item.score}/${item.total}` : ""))
      .filter(Boolean)
      .join(" · ");
  } else {
    roundScores.hidden = true;
    roundScores.textContent = "";
  }
  nextGameRound.hidden = !designedGame || lastRound;
  playAgain.textContent = designedGame && !lastRound ? "Replay round" : "Play again";
  playAgain.dataset.mode = designedGame && lastRound ? "game" : "round";
  newRoundButton.textContent = designedGame ? "All games" : "New round";
  endScore.replaceChildren(document.createTextNode(String(score)));
  const total = document.createElement("span");
  total.textContent = ` / ${round.length}`;
  endScore.append(total);
  statHints.textContent = String(hints);
  statRevealed.textContent = String(revealed);
  statSkipped.textContent = String(skipped);
  renderReview();
  saveLastScore({ score, total: round.length });
  showScreen("end");
}

function renderReview() {
  review.replaceChildren();
  for (const entry of round) {
    const item = document.createElement("li");
    item.className = "review-item";

    const image = document.createElement("img");
    image.src = imageUrl(entry.puzzle.image);
    image.alt = `Rebus puzzle ${entry.puzzle.id}`;
    image.width = 160;
    image.height = 90;

    const body = document.createElement("div");
    const kicker = document.createElement("p");
    kicker.className = "review-kicker";
    kicker.textContent = `#${entry.puzzle.id}`;
    const prompt = document.createElement("p");
    prompt.className = "review-question";
    prompt.textContent = entry.puzzle.question;
    const lines = document.createElement("p");
    lines.className = "review-lines";
    lines.append(labeledLine("Your guess", entry.guess || "No guess"));
    lines.append(document.createElement("br"));
    lines.append(labeledLine("Answer", entry.puzzle.answer));
    const badge = document.createElement("span");
    badge.className = `badge ${entry.outcome}`;
    badge.textContent = outcomeLabel(entry.outcome);

    body.append(kicker, prompt, lines, badge);
    item.append(image, body);
    review.append(item);
  }
}

function labeledLine(label, value) {
  const fragment = document.createDocumentFragment();
  const name = document.createElement("span");
  name.textContent = `${label}: `;
  fragment.append(name, document.createTextNode(value));
  return fragment;
}

function outcomeLabel(outcome) {
  if (outcome === "correct") return "Correct";
  if (outcome === "revealed") return "Revealed";
  if (outcome === "skipped") return "Skipped";
  return "Unanswered";
}

function selectedCategory() {
  return setupForm.elements.category?.value || "all";
}

function current() {
  return round[index] ?? null;
}

function setFeedback(message, kind) {
  feedback.textContent = message;
  feedback.className = kind ? `feedback ${kind}` : "feedback";
}

function imageUrl(path) {
  return `${import.meta.env.BASE_URL}${encodeURI(path)}`;
}

function showScreen(name) {
  for (const [key, element] of Object.entries(screens)) {
    element.hidden = key !== name;
  }
  document.body.dataset.screen = name;
  window.scrollTo(0, 0);
}

function saveLastScore(result) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    /* Storage can be unavailable in private browsing. The round still ends. */
  }
}

function showLastScore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved.score !== "number" || typeof saved.total !== "number") return;
    lastScore.hidden = false;
    lastScore.textContent = `Last round: ${saved.score} / ${saved.total}`;
  } catch {
    lastScore.hidden = true;
  }
}
