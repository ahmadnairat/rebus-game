import { categoryForQuestion, listCategories } from "./logic.js";
import {
  MAX_ROUNDS,
  cardsChosen,
  cardsPlanned,
  clearRoundSize,
  createGame,
  deleteGame,
  displayName,
  isPlayable,
  maxSizeForRound,
  readLibrary,
  removeCard,
  saveGame,
  setDraft,
  setName,
  setRoundCount,
  setRoundSize,
  toggleCard,
} from "./games.js";

export function initDesigner({ getPuzzles, imageUrl, showScreen, onPlay }) {
  const gamesScreen = document.querySelector("#games-screen");
  const designScreen = document.querySelector("#design-screen");
  const gameList = document.querySelector("#game-list");
  const gamesEmpty = document.querySelector("#games-empty");
  const structure = document.querySelector("#design-structure");
  const picker = document.querySelector("#design-picker");
  const nameInput = document.querySelector("#game-name");
  const roundCountInput = document.querySelector("#round-count");
  const sizeRows = document.querySelector("#round-sizes");
  const planSummary = document.querySelector("#plan-summary");
  const designMessage = document.querySelector("#design-message");
  const saveStatus = document.querySelector("#save-status");
  const pickButton = document.querySelector("#start-picking");
  const designHeading = document.querySelector("#design-heading");
  const stepLabel = document.querySelector("#design-step");
  const roundPosition = document.querySelector("#round-position");
  const pickProgress = document.querySelector("#pick-progress");
  const slots = document.querySelector("#picked-slots");
  const filters = document.querySelector("#pick-filters");
  const cardFilter = document.querySelector("#card-filter");
  const cardGrid = document.querySelector("#card-grid");
  const prevRound = document.querySelector("#prev-round");
  const nextRound = document.querySelector("#next-round");

  let gameId = null;
  let pendingDeleteId = null;
  let pickCategory = "all";
  let storageWarning = "";

  document.querySelector("#open-games").addEventListener("click", openLibrary);
  document.querySelector("#games-back").addEventListener("click", () => showScreen("start"));
  document.querySelector("#new-game").addEventListener("click", () => editGame(persist(createGame()).id));
  document.querySelector("#design-back").addEventListener("click", openLibrary);
  document.querySelector("#rounds-dec").addEventListener("click", () => shiftRoundCount(-1));
  document.querySelector("#rounds-inc").addEventListener("click", () => shiftRoundCount(1));
  roundCountInput.addEventListener("change", () => commitRoundCount(roundCountInput.value));
  nameInput.addEventListener("input", () => {
    const game = current();
    if (!game) return;
    persist(setName(game, nameInput.value));
    designHeading.textContent = displayName(current());
  });
  pickButton.addEventListener("click", () => {
    const game = current();
    if (!game || pickButton.disabled) return;
    persist(setDraft(game, { step: "pick", roundIndex: firstOpenRound(game) }));
    render();
  });
  document.querySelector("#back-to-structure").addEventListener("click", () => {
    const game = current();
    if (!game) return;
    persist(setDraft(game, { step: "structure", roundIndex: game.draftRound }));
    render();
  });
  prevRound.addEventListener("click", () => shiftDraftRound(-1));
  nextRound.addEventListener("click", () => shiftDraftRound(1));
  cardFilter.addEventListener("input", renderGrid);

  function openLibrary() {
    pendingDeleteId = null;
    renderGameList();
    showScreen("games");
  }

  function editGame(id) {
    gameId = id;
    pickCategory = "all";
    cardFilter.value = "";
    storageWarning = "";
    const allCards = filters.querySelector('input[value="all"]');
    if (allCards) allCards.checked = true;
    render();
    showScreen("design");
    if (current()?.draftStep === "structure") nameInput.focus();
  }

  function renderGameList() {
    const games = readLibrary().games;
    gamesEmpty.hidden = games.length > 0;
    gameList.replaceChildren();
    for (const game of games) {
      const item = document.createElement("li");
      item.className = "game-card";
      const title = document.createElement("h2");
      title.textContent = displayName(game);
      const meta = document.createElement("p");
      meta.className = "game-meta";
      meta.textContent = gameSummary(game);
      const actions = document.createElement("div");
      actions.className = "game-actions";
      const playable = isPlayable(game);
      actions.append(
        actionButton(playable ? "Play" : "Finish", playable ? "primary" : "", () => {
          if (playable) onPlay(game);
          else editGame(game.id);
        }),
        actionButton("Edit", "", () => editGame(game.id)),
        actionButton(pendingDeleteId === game.id ? "Delete?" : "Delete", pendingDeleteId === game.id ? "danger" : "", () => {
          if (pendingDeleteId !== game.id) {
            pendingDeleteId = game.id;
            renderGameList();
            return;
          }
          deleteGame(game.id);
          pendingDeleteId = null;
          renderGameList();
        }),
      );
      item.append(title, meta, actions);
      gameList.append(item);
    }
  }

  function render() {
    const game = current();
    if (!game) {
      openLibrary();
      return;
    }
    const keepScroll = document.body.dataset.screen === "design";
    const scrollY = window.scrollY;
    const picking = game.draftStep === "pick";
    structure.hidden = picking;
    picker.hidden = !picking;
    stepLabel.textContent = picking ? "Step 2 of 2" : "Step 1 of 2";
    designHeading.textContent = displayName(game);
    saveStatus.textContent = storageWarning || "Saved on this device";
    if (!picking) renderStructure(game);
    else renderPicker(game);
    if (keepScroll) window.scrollTo(0, scrollY);
  }

  function renderStructure(game) {
    if (document.activeElement !== nameInput) nameInput.value = game.name;
    roundCountInput.value = game.rounds.length ? String(game.rounds.length) : "";
    document.querySelector("#rounds-dec").disabled = game.rounds.length <= 1;
    document.querySelector("#rounds-inc").disabled = game.rounds.length >= MAX_ROUNDS;
    const maxCards = deckSize();
    const planned = cardsPlanned(game);
    planSummary.textContent = game.rounds.length
      ? `${planned} of ${maxCards} cards planned`
      : "Choose how many rounds first.";
    const ready = game.rounds.length > 0 && game.rounds.every((round) => round.size > 0) && planned <= maxCards;
    pickButton.disabled = !ready;
    sizeRows.replaceChildren();
    game.rounds.forEach((round, index) => {
      const row = document.createElement("div");
      row.className = "size-row";
      const label = document.createElement("label");
      label.setAttribute("for", `round-size-${index}`);
      label.textContent = `Round ${index + 1}`;
      const stepper = document.createElement("div");
      stepper.className = "stepper";
      const input = document.createElement("input");
      input.id = `round-size-${index}`;
      input.type = "number";
      input.min = "1";
      input.max = String(maxSizeForRound(game, index, maxCards) || 1);
      input.inputMode = "numeric";
      input.value = round.size > 0 ? String(round.size) : "";
      input.setAttribute("aria-label", `Cards in round ${index + 1}`);
      const allowed = maxSizeForRound(game, index, maxCards);
      stepper.append(
        iconButton("Fewer cards", "−", () => shiftSize(index, -1), round.size <= 1),
        input,
        iconButton("More cards", "+", () => shiftSize(index, 1), allowed <= round.size),
      );
      input.addEventListener("change", () => commitSize(index, input.value));
      row.append(label, stepper);
      sizeRows.append(row);
    });
  }

  function renderPicker(game) {
    const index = Math.min(game.draftRound, game.rounds.length - 1);
    const round = game.rounds[index];
    roundPosition.textContent = `Round ${index + 1} of ${game.rounds.length}`;
    pickProgress.textContent = `${round.cardIds.length} of ${round.size} cards`;
    prevRound.disabled = index === 0;
    nextRound.disabled = index >= game.rounds.length - 1;
    renderSlots(game, index);
    renderFilters();
    renderGrid();
  }

  function renderSlots(game, roundIndex) {
    const round = game.rounds[roundIndex];
    slots.replaceChildren();
    for (let index = 0; index < round.size; index += 1) {
      const cardId = round.cardIds[index];
      if (!cardId) {
        const empty = document.createElement("div");
        empty.className = "slot";
        empty.textContent = String(index + 1);
        slots.append(empty);
        continue;
      }
      const puzzle = getPuzzles().find((item) => item.id === cardId);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "slot is-filled";
      button.setAttribute(
        "aria-label",
        puzzle
          ? `Remove card ${cardId}, ${puzzle.answer}, from this round`
          : `Remove card ${cardId} from this round`,
      );
      if (puzzle) {
        const image = document.createElement("img");
        image.src = imageUrl(puzzle.image);
        image.alt = "";
        image.width = 160;
        image.height = 90;
        button.append(image);
      }
      const caption = document.createElement("span");
      caption.className = "card-id";
      caption.textContent = puzzle ? `#${cardId}` : "Missing";
      button.append(caption);
      if (puzzle) button.append(answerLine(puzzle.answer));
      button.addEventListener("click", () => {
        persist(removeCard(current(), roundIndex, cardId));
        clearMessage();
        render();
      });
      slots.append(button);
    }
  }

  function renderFilters() {
    if (filters.childElementCount) return;
    for (const category of listCategories(getPuzzles())) {
      const label = document.createElement("label");
      label.className = "option";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = "pick-category";
      input.value = category.id;
      input.checked = category.id === "all";
      input.addEventListener("change", () => {
        pickCategory = category.id;
        renderGrid();
      });
      const text = document.createElement("span");
      text.textContent = category.label;
      label.append(input, text);
      filters.append(label);
    }
  }

  function renderGrid() {
    const game = current();
    if (!game || game.draftStep !== "pick") return;
    const roundIndex = Math.min(game.draftRound, game.rounds.length - 1);
    const round = game.rounds[roundIndex];
    const query = cardFilter.value.trim();
    const owners = new Map();
    game.rounds.forEach((item, index) => {
      for (const id of item.cardIds) owners.set(id, index);
    });
    cardGrid.replaceChildren();
    for (const puzzle of getPuzzles()) {
      if (pickCategory !== "all" && categoryForQuestion(puzzle.question) !== pickCategory) continue;
      if (query && !String(puzzle.id).includes(query)) continue;
      const owner = owners.get(puzzle.id);
      const selected = owner === roundIndex;
      const usedElsewhere = owner != null && owner !== roundIndex;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pick-card";
      if (selected) button.classList.add("is-selected");
      if (usedElsewhere) button.classList.add("is-used");
      button.setAttribute("aria-pressed", selected ? "true" : "false");
      const where = usedElsewhere ? `, used in round ${owner + 1}` : selected ? ", selected" : "";
      button.setAttribute("aria-label", `Rebus puzzle ${puzzle.id}, ${puzzle.answer}${where}`);
      const image = document.createElement("img");
      image.src = imageUrl(puzzle.image);
      image.alt = "";
      image.width = 160;
      image.height = 90;
      image.loading = "lazy";
      image.decoding = "async";
      const caption = document.createElement("span");
      caption.className = "card-id";
      caption.textContent = usedElsewhere ? `#${puzzle.id} · round ${owner + 1}` : `#${puzzle.id}`;
      button.append(image, caption, answerLine(puzzle.answer));
      button.addEventListener("click", () => chooseCard(roundIndex, puzzle.id));
      cardGrid.append(button);
    }
  }

  function chooseCard(roundIndex, cardId) {
    const result = toggleCard(current(), roundIndex, cardId);
    if (result.error) {
      showError(result.error);
      return;
    }
    clearMessage();
    persist(result.game);
    render();
  }

  function shiftRoundCount(direction) {
    const game = current();
    if (!game) return;
    const currentCount = game.rounds.length;
    if (currentCount === 0 && direction > 0) {
      commitRoundCount("1");
      return;
    }
    commitRoundCount(String(currentCount + direction));
  }

  function commitRoundCount(raw) {
    const game = current();
    if (!game) return;
    if (raw === "") {
      roundCountInput.value = game.rounds.length ? String(game.rounds.length) : "";
      return;
    }
    const count = Number(raw);
    if (!Number.isInteger(count) || count < 1 || count > MAX_ROUNDS) {
      roundCountInput.value = game.rounds.length ? String(game.rounds.length) : "";
      showError(`Use 1 to ${MAX_ROUNDS} rounds.`);
      return;
    }
    clearMessage();
    persist(setRoundCount(game, count));
    render();
  }

  function shiftSize(index, direction) {
    const game = current();
    const round = game?.rounds[index];
    if (!round) return;
    if (round.size < 1 && direction > 0) {
      commitSize(index, "1");
      return;
    }
    commitSize(index, String(round.size + direction));
  }

  function commitSize(index, raw) {
    const game = current();
    if (!game) return;
    if (raw === "") {
      persist(clearRoundSize(game, index));
      clearMessage();
      render();
      return;
    }
    const size = Number(raw);
    if (!Number.isInteger(size) || size < 1) {
      showError("Each round needs at least 1 card.");
      render();
      return;
    }
    const result = setRoundSize(game, index, size, deckSize());
    if (result.error) {
      showError(result.error);
      render();
      return;
    }
    clearMessage();
    persist(result.game);
    render();
  }

  function shiftDraftRound(direction) {
    const game = current();
    if (!game) return;
    const roundIndex = Math.min(Math.max(game.draftRound + direction, 0), game.rounds.length - 1);
    persist(setDraft(game, { step: "pick", roundIndex }));
    render();
  }

  function current() {
    return readLibrary().games.find((item) => item.id === gameId) || null;
  }

  function persist(next) {
    try {
      saveGame(next);
      storageWarning = "";
    } catch {
      storageWarning = "Could not save on this browser.";
    }
    return next;
  }

  function deckSize() {
    return getPuzzles().length || 1;
  }

  function showError(message) {
    designMessage.textContent = message;
  }

  function clearMessage() {
    designMessage.textContent = "";
  }

  return { renderGameList, openLibrary };
}

function gameSummary(game) {
  const rounds = game.rounds.length;
  const roundLabel = rounds === 1 ? "1 round" : `${rounds} rounds`;
  if (!rounds) return "No rounds yet";
  if (isPlayable(game)) {
    const cards = cardsChosen(game);
    return `${roundLabel} · ${cards} ${cards === 1 ? "card" : "cards"}`;
  }
  return `${roundLabel} · ${cardsChosen(game)} of ${cardsPlanned(game)} cards chosen`;
}

function firstOpenRound(game) {
  const index = game.rounds.findIndex((round) => round.cardIds.length < round.size);
  return index === -1 ? 0 : index;
}

function actionButton(label, kind, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (kind) button.classList.add(kind);
  button.addEventListener("click", onClick);
  return button;
}

function answerLine(answer) {
  const line = document.createElement("span");
  line.className = "card-answer";
  line.textContent = answer;
  return line;
}

function iconButton(label, text, onClick, disabled) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "stepper-button";
  button.setAttribute("aria-label", label);
  button.textContent = text;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}
