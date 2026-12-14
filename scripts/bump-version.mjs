#!/usr/bin/env node
/**
 * Syncs a new semver version across package.json, src-tauri/tauri.conf.json, and src-tauri/Cargo.toml.
 * Usage: npm run release:bump -- 0.1.1
 */
import fs from "node:fs";
import path from "node:path";

const next = process.argv[2]?.trim().replace(/^v/, "");
if (!next || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(next)) {
  console.error("Usage: npm run release:bump -- <semver> (e.g. 0.1.1)");
  process.exit(1);
}

const root = process.cwd();

function updateJson(relPath) {
  const full = path.join(root, relPath);
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  const prev = data.version;
  data.version = next;
  fs.writeFileSync(full, JSON.stringify(data, null, 2) + "\n");
  console.log(`${relPath}: ${prev} -> ${next}`);
}

updateJson("package.json");
updateJson("src-tauri/tauri.conf.json");

const cargoPath = path.join(root, "src-tauri/Cargo.toml");
const cargo = fs.readFileSync(cargoPath, "utf8");
const updatedCargo = cargo.replace(
  /^(version\s*=\s*")[^"]+(")/m,
  `$1${next}$2`,
);
fs.writeFileSync(cargoPath, updatedCargo);
console.log(`src-tauri/Cargo.toml -> ${next}`);
