import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  normalizeVersion,
  syncProjectVersion,
  updateCargoTomlVersion,
} from "./sync-version.mjs";

const tempDirs = [];

function createFixtureRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsa-sync-version-"));
  tempDirs.push(dir);

  fs.mkdirSync(path.join(dir, "src-tauri"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    '{\n  "name": "linkstructure-dsa-visualizer",\n  "version": "2.0.0"\n}\n',
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "package-lock.json"),
    JSON.stringify(
      {
        name: "linkstructure-dsa-visualizer",
        version: "2.0.0",
        lockfileVersion: 3,
        packages: {
          "": {
            name: "linkstructure-dsa-visualizer",
            version: "2.0.0",
          },
        },
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "src-tauri", "tauri.conf.json"),
    '{\n  "productName": "LinkStructure DSA Visualizer",\n  "version": "2.0.0",\n  "bundle": { "targets": ["nsis"] }\n}\n',
    "utf8",
  );
  fs.writeFileSync(
    path.join(dir, "src-tauri", "Cargo.toml"),
    [
      "[package]",
      'name = "linkstructure-dsa-visualizer"',
      'version = "2.0.0"',
      'edition = "2021"',
      "",
      "[dependencies]",
      'tauri = { version = "2", features = [] }',
      "[dependencies.serde]",
      'version = "1.0.0"',
      "",
    ].join("\n"),
    "utf8",
  );

  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("normalizeVersion", () => {
  it("strips leading v or refs/tags/v prefixes", () => {
    expect(normalizeVersion("v0.5.0")).toBe("0.5.0");
    expect(normalizeVersion("V1.2.3")).toBe("1.2.3");
    expect(normalizeVersion("refs/tags/v0.5.1")).toBe("0.5.1");
    expect(normalizeVersion(" 0.6.0-rc.1 ")).toBe("0.6.0-rc.1");
  });

  it("rejects empty or non-semver tags", () => {
    expect(() => normalizeVersion("")).toThrow(/Invalid release version/);
    expect(() => normalizeVersion("vnext")).toThrow(/Invalid release version/);
    expect(() => normalizeVersion(undefined)).toThrow(/non-empty string/);
  });
});

describe("updateCargoTomlVersion", () => {
  it("updates only the [package] version and preserves dependency versions", () => {
    const input = [
      "[package]",
      'name = "app"',
      'version = "2.0.0"',
      "",
      "[dependencies.serde]",
      'version = "1.0.0"',
    ].join("\n");

    const updated = updateCargoTomlVersion(input, "0.5.0");
    expect(updated).toContain('[package]\nname = "app"\nversion = "0.5.0"');
    expect(updated).toContain('[dependencies.serde]\nversion = "1.0.0"');
  });
});

describe("syncProjectVersion", () => {
  it("syncs version across package.json, package-lock.json, tauri.conf.json, and Cargo.toml", () => {
    const dir = createFixtureRepo();

    const result = syncProjectVersion("v0.5.0", dir);
    expect(result.version).toBe("0.5.0");

    expect(JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version).toBe(
      "0.5.0",
    );

    const lock = JSON.parse(fs.readFileSync(path.join(dir, "package-lock.json"), "utf8"));
    expect(lock.version).toBe("0.5.0");
    expect(lock.packages[""].version).toBe("0.5.0");

    const tauriConfRawUpdated = fs.readFileSync(
      path.join(dir, "src-tauri", "tauri.conf.json"),
      "utf8",
    );
    expect(JSON.parse(tauriConfRawUpdated).version).toBe("0.5.0");
    expect(tauriConfRawUpdated).toContain('"targets": ["nsis"]');

    const cargoUpdated = fs.readFileSync(path.join(dir, "src-tauri", "Cargo.toml"), "utf8");
    expect(cargoUpdated).toContain('version = "0.5.0"');
    expect(cargoUpdated).toContain('version = "1.0.0"');
  });

  it("works when invoked as a CLI script using RELEASE_TAG", () => {
    const dir = createFixtureRepo();
    const scriptPath = path.resolve(process.cwd(), "scripts", "sync-version.mjs");

    const output = execFileSync(process.execPath, [scriptPath], {
      cwd: dir,
      env: { ...process.env, RELEASE_TAG: "v0.7.2" },
      encoding: "utf8",
    });

    expect(output).toContain("Synced app version to 0.7.2");
    expect(
      JSON.parse(fs.readFileSync(path.join(dir, "src-tauri", "tauri.conf.json"), "utf8")).version,
    ).toBe("0.7.2");
  });
});
