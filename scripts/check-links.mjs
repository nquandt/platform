import { readdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rootPrefix = `${root}${sep}`;

async function markdownFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".git" || entry.name === "node_modules" || relative(root, path) === "repos") continue;
      files.push(...(await markdownFiles(path)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(path);
    }
  }
  return files.sort();
}

function markdownLines(contents) {
  let fence = null;
  return contents.split(/\r?\n/).map((line) => {
    if (fence) {
      const closing = line.match(/^ {0,3}(`+|~+)\s*$/);
      if (closing && closing[1][0] === fence[0] && closing[1].length >= fence.length) fence = null;
      return "";
    }
    const opening = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (opening) {
      fence = opening[1];
      return "";
    }
    return line;
  });
}

function markdownLinks(lines) {
  const links = [];
  const inline = /!?\[[^\]]*\]\(\s*(?:<([^>]*)>|((?:\\.|[^)\s])*))/g;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].replace(/(`+).*?\1/g, "");
    const definition = line.match(/^ {0,3}\[[^\]]+\]:\s*(?:<([^>]*)>|(\S+))/);
    if (definition) links.push({ destination: definition[1] ?? definition[2], line: index + 1 });
    for (const match of line.matchAll(inline)) {
      links.push({ destination: match[1] ?? match[2], line: index + 1 });
    }
  }
  return links;
}

function headingAnchors(contents) {
  const lines = markdownLines(contents);
  const anchors = new Set();
  const used = new Set();
  const add = (text) => {
    const base = text
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]*>/g, "")
      .replace(/&amp;/gi, "&")
      .replace(/[`*_~]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, "")
      .trim()
      .replace(/\s+/gu, "-");
    let slug = base;
    for (let suffix = 1; used.has(slug); suffix += 1) slug = `${base}-${suffix}`;
    used.add(slug);
    anchors.add(slug);
  };

  for (let index = 0; index < lines.length; index += 1) {
    const atx = lines[index].match(/^ {0,3}#{1,6}\s+(.+?)\s*$/);
    if (atx) add(atx[1].replace(/\s+#+\s*$/, ""));
    else if (lines[index].trim() && /^ {0,3}(=+|-+)\s*$/.test(lines[index + 1] ?? "")) add(lines[index]);
  }
  return anchors;
}

async function checkLink(source, link, anchorCache) {
  const destination = link.destination.trim().replace(/\\(.)/g, "$1");
  if (!destination || /^[a-z][a-z\d+.-]*:/i.test(destination) || destination.startsWith("//") || destination.startsWith("/")) return null;

  const [pathAndQuery, rawFragment = ""] = destination.split("#", 2);
  let target;
  let fragment;
  try {
    target = resolve(dirname(source), decodeURIComponent(pathAndQuery.split("?", 1)[0]) || basename(source));
    fragment = decodeURIComponent(rawFragment);
  } catch {
    return `invalid percent-encoding in "${link.destination}"`;
  }
  if (target !== root && !target.startsWith(rootPrefix)) return `target escapes the repository: "${link.destination}"`;

  let targetStat;
  try {
    targetStat = await stat(target);
  } catch {
    return `target does not exist: "${link.destination}"`;
  }
  if (!fragment) return null;

  let headingFile = target;
  if (targetStat.isDirectory()) {
    headingFile = null;
    for (const name of ["README.md", "index.md"]) {
      const candidate = resolve(target, name);
      try {
        if ((await stat(candidate)).isFile()) {
          headingFile = candidate;
          break;
        }
      } catch {
        // Check the next conventional Markdown index.
      }
    }
  }
  if (!headingFile || extname(headingFile).toLowerCase() !== ".md") return `anchor "#${fragment}" has no Markdown heading target`;

  let anchors = anchorCache.get(headingFile);
  if (!anchors) {
    anchors = headingAnchors(await readFile(headingFile, "utf8"));
    anchorCache.set(headingFile, anchors);
  }
  if (!anchors.has(fragment)) return `anchor "#${fragment}" does not exist in ${relative(root, headingFile)}`;
  return null;
}

const anchorCache = new Map();
const failures = [];
const files = await markdownFiles(root);
for (const source of files) {
  for (const link of markdownLinks(markdownLines(await readFile(source, "utf8")))) {
    const problem = await checkLink(source, link, anchorCache);
    if (problem) failures.push(`${relative(root, source)}:${link.line}: ${problem}`);
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Checked ${files.length} Markdown files; no broken relative links.`);
}
