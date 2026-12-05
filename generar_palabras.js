const https = require("https");
const path = require("path");
const { writeFile } = require("fs/promises");
const { randomInt } = require("crypto");

const DICTIONARY_URL =
  "https://raw.githubusercontent.com/doozan/spanish_data/master/frequency.csv";
const SHEET_COUNT = 50;
const WORDS_PER_SHEET = 70;
const EXCLUDED_WORDS = new Set(["ANDY", "HARRY", "LUCY"]);
const SHORT_CHALLENGE_WORDS = new Set(["AXIOMA", "ENIGMA", "FENIX"]);
const EXCLUDED_SUFFIXES =
  /(?:ME|TE|SE|NOS|OS|LO|LA|LE|LOS|LAS|LES|ANDO|IENDO|ADO|IDO|ODA|OCA|ORRA|ONNA)$/;

function download(url, redirectsRemaining = 5) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      const { statusCode, headers } = response;

      if ([301, 302, 303, 307, 308].includes(statusCode)) {
        response.resume();
        if (!headers.location || redirectsRemaining === 0) {
          reject(new Error("La descarga excedió el límite de redirecciones."));
          return;
        }

        download(new URL(headers.location, url), redirectsRemaining - 1)
          .then(resolve, reject);
        return;
      }

      if (statusCode !== 200) {
        response.resume();
        reject(new Error(`La descarga del diccionario falló (HTTP ${statusCode}).`));
        return;
      }

      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      response.on("error", reject);
    });

    request.setTimeout(30000, () => {
      request.destroy(new Error("La descarga del diccionario excedió el tiempo límite."));
    });
    request.on("error", reject);
  });
}

function cleanWord(value) {
  // Keep Ñ intact while decomposing accented vowels.
  return value
    .toUpperCase()
    .replace(/Ñ/g, "\u0000")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0000/g, "Ñ")
    .replace(/[^A-ZÑ]/g, "");
}

function isDifficultWord(word) {
  const isLongWord = word.length >= 9 && word.length <= 14;
  const isShortChallengeWord =
    word.length >= 5 && word.length <= 7 && /[KQWXYZ]/.test(word);
  const isExampleWord = SHORT_CHALLENGE_WORDS.has(word);

  return (isLongWord || isShortChallengeWord || isExampleWord) &&
    !EXCLUDED_WORDS.has(word) &&
    !EXCLUDED_SUFFIXES.test(word);
}

function getSpanishNounAndAdjectiveLemmas(dictionary) {
  const words = [];

  for (const line of dictionary.split(/\r?\n/).slice(1)) {
    const [, lemma, partOfSpeech] = line.split(",", 3);
    if (!lemma) continue;

    const word = cleanWord(lemma);
    const isNounOrAdjective = partOfSpeech === "n" || partOfSpeech === "adj";
    const isExplicitShortExample = SHORT_CHALLENGE_WORDS.has(word);
    const isSpanishFenixNoun = word === "FENIX" && partOfSpeech === "prop";
    if ((isNounOrAdjective || isExplicitShortExample || isSpanishFenixNoun) &&
        isDifficultWord(word)) {
      words.push(word);
    }
  }

  return [...new Set(words)];
}

function shuffle(words) {
  for (let index = words.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [words[index], words[swapIndex]] = [words[swapIndex], words[index]];
  }
  return words;
}

async function main() {
  const dictionary = await download(DICTIONARY_URL);
  const words = getSpanishNounAndAdjectiveLemmas(dictionary);
  const requiredWordCount = SHEET_COUNT * WORDS_PER_SHEET;

  if (words.length < requiredWordCount) {
    throw new Error(
      `El diccionario solo contiene ${words.length} palabras válidas; se necesitan ${requiredWordCount}.`
    );
  }

  shuffle(words);
  const sheets = [];

  for (let sheetIndex = 0; sheetIndex < SHEET_COUNT; sheetIndex += 1) {
    const sheetWords = words.slice(
      sheetIndex * WORDS_PER_SHEET,
      (sheetIndex + 1) * WORDS_PER_SHEET
    );
    sheets.push(
      `  hoja${sheetIndex + 1}: [\n    ${sheetWords.map((word) => JSON.stringify(word)).join(", ")}\n  ]`
    );
  }

  const output =
    `// Spanish noun/adjective lemmas from the source frequency dataset (CC BY-SA 3.0).\n` +
    `window.sopaWordPools = {\n${sheets.join(",\n")}\n};\n`;
  const outputPath = path.join(__dirname, "palabras.js");
  await writeFile(outputPath, output, "utf8");
  console.log(`Se guardaron ${requiredWordCount} palabras en ${outputPath}.`);
}

main().catch((error) => {
  console.error(`No se pudo generar el archivo de palabras: ${error.message}`);
  process.exitCode = 1;
});
