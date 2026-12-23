const QUESTION_CATEGORIES = {
  "What does this say?": "Phrases",
  "What country is this?": "Countries",
  "What store is this?": "Stores",
  "What car brand is this?": "Car brands",
  "What food is this?": "Food",
};

const PREFERRED_CATEGORIES = [
  "Phrases",
  "Countries",
  "Stores",
  "Car brands",
  "Food",
];

const LEADING_ARTICLE = /^(?:the|a|an)\s+/;

export function categoryForQuestion(question) {
  return QUESTION_CATEGORIES[question] ?? question;
}

export function listCategories(puzzles) {
  const counts = new Map();
  for (const puzzle of puzzles) {
    const name = categoryForQuestion(puzzle.question);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  const names = [...counts.keys()].sort((a, b) => {
    const ai = PREFERRED_CATEGORIES.indexOf(a);
    const bi = PREFERRED_CATEGORIES.indexOf(b);
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });

  return [
    { id: "all", label: "All puzzles", count: puzzles.length },
    ...names.map((name) => ({ id: name, label: name, count: counts.get(name) })),
  ];
}

export function normalizeAnswer(value) {
  let text = String(value ?? "").toLowerCase();
  text = text.replace(/&/g, " and ");
  text = text.replace(/[^\p{L}\p{N}\s]/gu, "");
  text = text.replace(/\s+/g, " ").trim();
  while (LEADING_ARTICLE.test(text)) {
    text = text.replace(LEADING_ARTICLE, "");
  }
  return text.trim();
}

export function answersMatch(guess, answer) {
  const left = normalizeAnswer(guess);
  const right = normalizeAnswer(answer);
  if (!left || !right) return false;
  if (left === right) return true;
  return left.replace(/\s+/g, "") === right.replace(/\s+/g, "");
}

export function buildRound(puzzles, options = {}) {
  const category = options.category ?? "all";
  const random = options.random ?? Math.random;
  let pool =
    category === "all"
      ? puzzles.slice()
      : puzzles.filter((puzzle) => categoryForQuestion(puzzle.question) === category);

  if (options.shuffle) pool = shuffle(pool, random);

  const requested =
    options.size == null || options.size === "all" ? pool.length : Number(options.size);
  const count = Number.isFinite(requested) ? Math.max(0, Math.min(pool.length, requested)) : 0;
  return pool.slice(0, count);
}

function shuffle(items, random) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}
