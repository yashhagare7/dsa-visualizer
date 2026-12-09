import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Normalizes a Git tag or version string (e.g. "v0.5.0" or "refs/tags/v0.5.0")
 * into a bare semver string acceptable by npm, Cargo, and Tauri.
 */
export function normalizeVersion(rawTag) {
  if (typeof rawTag !== "string") {
    throw new Error("Release tag must be a non-empty string.");
  }

  const trimmed = rawTag.trim().replace(/^refs\/tags\//, "").replace(/^[vV]/, "");
  if (!SEMVER_PATTERN.test(trimmed)) {
    throw new Error(
      `Invalid release version "${rawTag}". Expected a semver tag like "v0.5.0" or "0.5.0".`,
    );
  }

  return trimmed;
}

/**
 * Updates the [package] version inside a Cargo.toml string without touching
 * dependency versions in other sections.
 */
export function updateCargoTomlVersion(content, version) {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);

  let inPackageSection = false;
  let foundPackageSection = false;
  let updated = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^\[.*\]$/.test(trimmed)) {
      inPackageSection = trimmed === "[package]";
      if (inPackageSection) {
        foundPackageSection = true;
      }
      continue;
    }

    if (inPackageSection) {
      const match = line.match(/^(\s*version\s*=\s*")([^"]*)(".*)$/);
      if (match) {
        lines[i] = `${match[1]}${version}${match[3]}`;
        updated = true;
        break;
      }
    }
  }

  if (!foundPackageSection || !updated) {
    throw new Error("Could not find a [package] version field in src-tauri/Cargo.toml.");
  }

  return lines.join(eol);
}

function updateJsonVersion(filePath, version, { includeRootPackage = false } = {}) {
  const raw = fs.readFileSync(filePath, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";

  if (!includeRootPackage) {
    const replaced = raw.replace(/^(\s*"version"\s*:\s*")([^"]*)(")/m, `$1${version}$3`);
    if (replaced !== raw && JSON.parse(replaced).version === version) {
      fs.writeFileSync(filePath, replaced, "utf8");
      return;
    }
  }

  const data = JSON.parse(raw);
  data.version = version;
  if (includeRootPackage && data.packages && data.packages[""]) {
    data.packages[""].version = version;
  }
  const serialized = `${JSON.stringify(data, null, 2)}\n`.replace(/\n/g, eol);
  fs.writeFileSync(filePath, serialized, "utf8");
}

/**
 * Syncs the normalized release version across package.json, package-lock.json
 * (if present), src-tauri/tauri.conf.json, and src-tauri/Cargo.toml.
 */
export function syncProjectVersion(rawTag, rootDir = process.cwd()) {
  const version = normalizeVersion(rawTag);
  const updatedFiles = [];

  const packageJsonPath = path.join(rootDir, "package.json");
  updateJsonVersion(packageJsonPath, version);
  updatedFiles.push("package.json");

  const packageLockPath = path.join(rootDir, "package-lock.json");
  if (fs.existsSync(packageLockPath)) {
    updateJsonVersion(packageLockPath, version, { includeRootPackage: true });
    updatedFiles.push("package-lock.json");
  }

  const tauriConfPath = path.join(rootDir, "src-tauri", "tauri.conf.json");
  updateJsonVersion(tauriConfPath, version);
  updatedFiles.push("src-tauri/tauri.conf.json");

  const cargoTomlPath = path.join(rootDir, "src-tauri", "Cargo.toml");
  const cargoRaw = fs.readFileSync(cargoTomlPath, "utf8");
  fs.writeFileSync(cargoTomlPath, updateCargoTomlVersion(cargoRaw, version), "utf8");
  updatedFiles.push("src-tauri/Cargo.toml");

  return { version, updatedFiles };
}

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
}

if (isMainModule()) {
  const rawTag = process.argv[2] ?? process.env.RELEASE_TAG ?? process.env.GITHUB_REF_NAME;
  try {
    const { version, updatedFiles } = syncProjectVersion(rawTag);
    console.log(`Synced app version to ${version} in: ${updatedFiles.join(", ")}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
