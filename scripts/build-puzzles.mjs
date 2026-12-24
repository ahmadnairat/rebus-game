import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const workbookPath = join(root, "rebus_cards.xlsx");
const cardsDir = join(root, "public", "cards");
const outputPath = join(root, "public", "puzzles.json");
const cardFile = /^card_\d+\.png$/;

const HEADER_FIELDS = {
  "Image Path": "image",
  Question: "question",
  Answer: "answer",
  "Hint 1": "hint1",
  "Hint 2": "hint2",
};

if (!existsSync(workbookPath)) {
  throw new Error(`Could not find ${workbookPath}`);
}

const files = unzip(readFileSync(workbookPath));
const sheetName = Object.keys(files).find((name) => /xl\/worksheets\/sheet\d+\.xml$/.test(name));
if (!sheetName) throw new Error("The workbook has no worksheet.");

const shared = readSharedStrings(files["xl/sharedStrings.xml"]);
const rows = readRows(files[sheetName].toString("utf8"), shared);
if (rows.length < 2) throw new Error("The workbook has no puzzle rows.");

const header = rows[0];
const columns = new Map();
for (const [column, value] of header) {
  const field = HEADER_FIELDS[value.trim()];
  if (field) columns.set(column, field);
}

const missingHeaders = Object.keys(HEADER_FIELDS).filter(
  (name) => ![...columns.values()].includes(HEADER_FIELDS[name]),
);
if (missingHeaders.length) {
  throw new Error(`Missing spreadsheet columns: ${missingHeaders.join(", ")}`);
}

const puzzles = [];
rows.slice(1).forEach((row, index) => {
  const record = {};
  for (const [column, field] of columns) {
    record[field] = collapseSpace(row.get(column) ?? "");
  }
  if (!record.image && !record.question && !record.answer) return;

  const imageName = record.image.replace(/^.*[\\/]/, "");
  const number = Number((imageName.match(/(\d+)/) || [])[1]);
  const puzzle = {
    id: Number.isInteger(number) && number > 0 ? number : index + 1,
    image: `cards/${imageName}`,
    question: record.question,
    answer: record.answer,
    hint1: record.hint1,
    hint2: record.hint2,
  };

  const blanks = ["image", "question", "answer", "hint1", "hint2"].filter((key) => !puzzle[key]);
  if (blanks.length) {
    throw new Error(`Row ${index + 2} is missing ${blanks.join(", ")}`);
  }
  if (!cardFile.test(imageName) || !existsSync(join(cardsDir, imageName))) {
    throw new Error(`Row ${index + 2} points at a missing image: ${record.image}`);
  }
  puzzles.push(puzzle);
});

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(puzzles, null, 2)}\n`);
console.log(`Wrote ${puzzles.length} puzzles to public/puzzles.json`);

function collapseSpace(value) {
  return String(value).replace(/\s+/g, " ").trim();
}

function unzip(buffer) {
  const files = {};
  let offset = 0;
  while (offset + 4 <= buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature !== 0x04034b50) break;
    const method = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = buffer.slice(nameStart, nameStart + nameLength).toString("utf8");
    const dataStart = nameStart + nameLength + extraLength;
    const compressed = buffer.slice(dataStart, dataStart + compressedSize);
    if (method === 0) files[name] = compressed;
    else if (method === 8) files[name] = inflateRawSync(compressed);
    else throw new Error(`Unsupported zip method ${method} for ${name}`);
    offset = dataStart + compressedSize;
  }
  return files;
}

function readSharedStrings(buffer) {
  if (!buffer) return [];
  const xml = buffer.toString("utf8");
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    decodeXml(
      [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => part[1]).join(""),
    ),
  );
}

function readRows(xml, shared) {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const row = new Map();
    for (const cell of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = attribute(cell[1], "r");
      const column = (ref.match(/[A-Z]+/) || [])[0];
      if (column) row.set(column, cellValue(cell[1], cell[2], shared));
    }
    return row;
  });
}

function cellValue(attrs, inner, shared) {
  const type = attribute(attrs, "t");
  if (type === "inlineStr") {
    return decodeXml(
      [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => part[1]).join(""),
    );
  }
  const value = inner.match(/<v>([\s\S]*?)<\/v>/);
  if (!value) return "";
  const raw = decodeXml(value[1]);
  if (type === "s") return shared[Number(raw)] ?? "";
  return raw;
}

function attribute(source, name) {
  return (source.match(new RegExp(`${name}="([^"]*)"`)) || [])[1] ?? "";
}

function decodeXml(value) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, digits) => String.fromCodePoint(Number(digits)))
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}
