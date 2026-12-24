import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  cardsPlanned,
  createGame,
  isPlayable,
  normalizeLibrary,
  setName,
  setRoundCount,
  setRoundSize,
  toggleCard,
} from "../src/games.js";
import { answersMatch, buildRound, categoryForQuestion, listCategories } from "../src/logic.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const puzzles = JSON.parse(readFileSync(join(root, "public", "puzzles.json"), "utf8"));
const failures = [];

function expect(condition, message) {
  if (!condition) failures.push(message);
}

expect(puzzles.length === 136, `expected 136 puzzles, found ${puzzles.length}`);

const images = new Set();
const ids = new Set();
for (const puzzle of puzzles) {
  expect(!images.has(puzzle.image), `duplicate image ${puzzle.image}`);
  expect(!ids.has(puzzle.id), `duplicate id ${puzzle.id}`);
  images.add(puzzle.image);
  ids.add(puzzle.id);
  const file = join(root, "public", puzzle.image);
  expect(existsSync(file), `missing image file ${puzzle.image}`);
  expect(puzzle.image === `cards/card_${String(puzzle.id).padStart(2, "0")}.png`, `id/image mismatch for ${puzzle.image}`);
  for (const key of ["question", "answer", "hint1", "hint2"]) {
    expect(typeof puzzle[key] === "string" && puzzle[key].trim(), `${puzzle.image} missing ${key}`);
  }
}

const counts = Object.fromEntries(listCategories(puzzles).map((item) => [item.label, item.count]));
expect(counts["All puzzles"] === 136, "all-puzzles count");
expect(counts.Phrases === 83, `phrases ${counts.Phrases}`);
expect(counts.Countries === 15, `countries ${counts.Countries}`);
expect(counts.Stores === 15, `stores ${counts.Stores}`);
expect(counts["Car brands"] === 14, `cars ${counts["Car brands"]}`);
expect(counts.Food === 9, `food ${counts.Food}`);
expect(categoryForQuestion("What does this say?") === "Phrases", "phrase category");
expect(categoryForQuestion("What is new?") === "What is new?", "unknown questions stay addressable");

const cases = [
  ["multiple choice", "Multiple choice", true],
  ["MULTIPLE CHOICE", "Multiple choice", true],
  ["  Multiple   choice!!! ", "Multiple choice", true],
  ["the multiple choice", "Multiple choice", true],
  ["a big deal", "Big deal", true],
  ["an attorney general", "Attorney general", true],
  ["sell high buy low", "Sell high, buy low", true],
  ["two & a half men", "Two and a Half Men", true],
  ["two and a half men", "Two and a Half Men", true],
  ["two&a half men", "Two and a Half Men", true],
  ["trader joes", "Trader Joe's", true],
  ["rolls royce", "Rolls-Royce", true],
  ["rolls-royce", "Rolls-Royce", true],
  ["247", "24/7", true],
  ["24 / 7", "24/7", true],
  ["paradise (pair of dice)", "Paradise (pair of dice)", true],
  ["noel no l", "Noel (No L)", true],
  ["choice", "Multiple choice", false],
  ["", "Multiple choice", false],
  ["   ", "Multiple choice", false],
  ["the", "Multiple choice", false],
];

for (const [guess, answer, expected] of cases) {
  expect(answersMatch(guess, answer) === expected, `match ${JSON.stringify(guess)} -> ${answer}`);
}

const phrases = buildRound(puzzles, { category: "Phrases", size: "10", shuffle: false });
expect(phrases.length === 10 && phrases[0].image === "cards/card_01.png", "ordered phrase round");
const foods = buildRound(puzzles, { category: "Food", size: "20", shuffle: false });
expect(foods.length === 9, "food round is capped at the category size");
const all = buildRound(puzzles, { category: "all", size: "all", shuffle: false });
expect(all.length === 136 && all[0].image === "cards/card_01.png" && all.at(-1).image === "cards/card_136.png", "full ordered round");

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const shuffled = buildRound(puzzles, { category: "all", size: "all", shuffle: true, random });
expect(shuffled.length === 136, "shuffle keeps every puzzle");
expect(shuffled.map((puzzle) => puzzle.id).join() !== all.map((puzzle) => puzzle.id).join(), "shuffle changes order");

let designed = setName(createGame({ id: "g1", now: 1 }), "Friday", 2);
designed = setRoundCount(designed, 2, 3);
let sized = setRoundSize(designed, 0, 2, 136, 4);
expect(!sized.error && sized.game.rounds[0].size === 2, "first round size");
sized = setRoundSize(sized.game, 1, 1, 136, 5);
expect(!sized.error && sized.game.rounds[1].size === 1, "second round can differ");
let picked = toggleCard(sized.game, 0, 12, 6);
picked = toggleCard(picked.game, 0, 4, 7);
expect(picked.game.rounds[0].cardIds.join() === "12,4", "cards stay in pick order");
const blocked = toggleCard(picked.game, 1, 12, 8);
expect(blocked.error.includes("round 1"), "a card cannot be used twice");
picked = toggleCard(picked.game, 1, 77, 9);
expect(isPlayable(picked.game), "a filled game is playable");
expect(cardsPlanned(picked.game) === 3, "planned cards");
const tooBig = setRoundSize(picked.game, 1, 136, 136, 10);
expect(tooBig.error && tooBig.game.rounds[1].size === 1, "a round cannot claim more cards than remain");
const stored = normalizeLibrary({ games: [picked.game, { id: "", name: "nope" }, null] });
expect(stored.games.length === 1 && stored.games[0].name === "Friday", "library keeps valid games");
expect(stored.games[0].rounds[0].cardIds[1] === 4, "saved card order survives reload");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

console.log("Checked 136 puzzles, image paths, categories, guess matching, and designed games.");
