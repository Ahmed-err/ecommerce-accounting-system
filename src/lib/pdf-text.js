import bidiFactory from "bidi-js";

// pdfkit draws words in the order they are stored, which scrambles Arabic lines and any
// line that mixes Arabic with Latin letters or numbers. This lays each line out the way a
// browser would (Unicode bidi) and hands pdfkit small pieces it can draw as they are.

const bidi = bidiFactory();
const ARABIC_WORDS = /[\u0600-\u065f\u066e-\u06ef\u06fa-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]+|[\s\S]/g;
const DIRECTION_MARKS = /[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const ARABIC_DIGIT = /[\u0660-\u0669\u06f0-\u06f9]/;

/** One line of text as pieces in the order they appear on paper, left to right. */
export function visualPieces(line, dir) {
  const { levels } = bidi.getEmbeddingLevels(line, dir);
  let runs = [];
  for (let i = 0; i < line.length; i++) {
    const last = runs[runs.length - 1];
    if (last && last.level === levels[i]) last.text += line[i];
    else runs.push({ level: levels[i], text: line[i] });
  }

  // Unicode rule L2: from the highest level down to 1, flip every stretch at that level or above.
  const top = Math.max(0, ...runs.map((r) => r.level));
  for (let level = top; level > 0; level--) {
    const next = [];
    let stretch = [];
    for (const run of runs) {
      if (run.level >= level) stretch.unshift(run);
      else {
        next.push(...stretch, run);
        stretch = [];
      }
    }
    runs = [...next, ...stretch];
  }

  return runs.flatMap(({ level, text: raw }) => {
    // Direction marks (dates carry them) have done their job; the font would print a box.
    const text = raw.replace(DIRECTION_MARKS, "");
    if (!text) return [];
    // Left to right. Arabic-script digits go one by one: the font engine would flip them.
    if (level % 2 === 0) return ARABIC_DIGIT.test(text) ? [...text] : [text];
    // Right to left. The font engine shapes and flips whole Arabic words itself.
    return text
      .match(ARABIC_WORDS)
      .reverse()
      .map((piece) => (piece.length === 1 && bidi.getMirroredCharacter(piece)) || piece);
  });
}

/** Splits text into lines that fit `width`; `measure` gives a string's width. */
export function wrapLines(text, width, measure) {
  const lines = [];
  for (const paragraph of String(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && measure(longer) > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    lines.push(line);
  }
  return lines;
}

/** Draws text at doc.y in the current font and moves doc.y below it. */
export function drawText(doc, text, { x, width, align, dir }) {
  const measure = (s) => visualPieces(s, dir).reduce((sum, piece) => sum + doc.widthOfString(piece), 0);
  const lineHeight = doc.currentLineHeight(true);
  let y = doc.y;
  for (const line of wrapLines(text, width, measure)) {
    const spare = width - measure(line);
    let at = align === "right" ? x + spare : align === "center" ? x + spare / 2 : x;
    for (const piece of visualPieces(line, dir)) {
      if (piece.trim()) doc.text(piece, at, y, { lineBreak: false });
      at += doc.widthOfString(piece);
    }
    y += lineHeight;
  }
  doc.x = x;
  doc.y = y;
}
