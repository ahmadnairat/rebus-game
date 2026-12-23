# Rebus

A single-page picture-puzzle game. It runs locally in the browser and reads every card from `rebus_cards.xlsx`. There is no backend.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5174. Dev and preview both stay on that port. If something else is already using it, Vite stops instead of moving to another port.

To make a static build and preview it:

```bash
npm run build
npm run preview
```

`npm run dev` and `npm run build` both convert the spreadsheet into `public/puzzles.json` before the page starts. Check that every row has a matching image with:

```bash
npm run check
```

## How a round works

On the start screen, pick a category, a round size (10, 20, or all), and whether to shuffle. Categories come from the Question column:

| Question | Category |
| --- | --- |
| What does this say? | Phrases |
| What country is this? | Countries |
| What store is this? | Stores |
| What car brand is this? | Car brands |
| What food is this? | Food |

Any other question becomes its own category, and it is always included in All puzzles. If a category has fewer puzzles than the size you picked, the round uses every puzzle in that category.

Guesses ignore case, punctuation, extra spaces, and a leading "the", "a", or "an". `and` and `&` count as the same word. A correct guess before Reveal scores 1 point. Hints are free. Reveal and Skip show the answer and score 0. The last score is remembered in this browser.

## Design a game

My games stores every game in this browser. Nothing is sent to a server.

1. Name the game.
2. Set how many rounds it has (up to 20).
3. Set how many cards each round uses. Rounds can be different lengths.
4. Pick the exact cards for each round. They play in the order you add them, and a card can only be used once in that game.

The game is saved as you go, including a game you have not finished. Reload the page and it is still under My games. Play starts at round 1 and continues through the rounds you designed. Delete removes that game from this browser only.

## Add more puzzles

1. Drop the new image in this folder, next to `rebus_cards.xlsx`. Name it to match the Image Path cell, for example `card_137.png`.
2. Add a row to `rebus_cards.xlsx` with these columns:

   - **Image Path** — the file name, such as `card_137.png`
   - **Question** — use a question from the table above to join that category, or write a new question to create one
   - **Answer**
   - **Hint 1**
   - **Hint 2**

3. Run `npm run dev` or `npm run build` again. The prep script rewrites `public/puzzles.json` and will stop if an image path does not match a file.
