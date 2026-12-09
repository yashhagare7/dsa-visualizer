/// <reference types="vite/client" />

import { describe, expect, it } from "vitest";
import packageJsonRaw from "../../package.json?raw";
import packageLockRaw from "../../package-lock.json?raw";
import tauriConfRaw from "../../src-tauri/tauri.conf.json?raw";
import cargoTomlRaw from "../../src-tauri/Cargo.toml?raw";
import releaseWorkflowRaw from "../../.github/workflows/release.yaml?raw";

describe("repository release configuration", () => {
  it("keeps package, lockfile, Tauri, and Cargo versions aligned", () => {
    const pkgVersion = JSON.parse(packageJsonRaw).version;
    const lock = JSON.parse(packageLockRaw);
    const tauriVersion = JSON.parse(tauriConfRaw).version;
    const cargoMatch = cargoTomlRaw.match(/^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m);

    expect(pkgVersion).not.toBe("2.0.0");
    expect(lock.version).toBe(pkgVersion);
    expect(lock.packages[""].version).toBe(pkgVersion);
    expect(tauriVersion).toBe(pkgVersion);
    expect(cargoMatch?.[1]).toBe(pkgVersion);
  });

  it("syncs the app version from the release tag before building in release.yaml", () => {
    const syncIdx = releaseWorkflowRaw.indexOf("scripts/sync-version.mjs");
    const buildIdx = releaseWorkflowRaw.indexOf("npx tauri build");

    expect(syncIdx).toBeGreaterThan(-1);
    expect(buildIdx).toBeGreaterThan(syncIdx);
  });
});
