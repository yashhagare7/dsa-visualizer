/// <reference types="vite/client" />

import { describe, expect, it } from "vitest";
import releaseWorkflow from "../../.github/workflows/release.yaml?raw";
import stageScript from "../../.github/scripts/stage-release-assets.ps1?raw";
import readme from "../../README.md?raw";
import tauriConfig from "../../src-tauri/tauri.conf.json";

describe("Release Asset Naming", () => {
  it("delegates artifact staging to stage-release-assets.ps1 with RELEASE_TAG", () => {
    expect(releaseWorkflow).toMatch(/RELEASE_TAG:\s*\$\{\{\s*inputs\.tag_name \|\| github\.ref_name\s*\}\}/);
    expect(releaseWorkflow).toMatch(/stage-release-assets\.ps1/);
    expect(releaseWorkflow).not.toMatch(/LinkStructure_DSA_Visualizer\.exe/);
    expect(readme).not.toMatch(/LinkStructure_DSA_Visualizer\.exe/);
  });

  it("formats setup and portable executables consistently with hyphenated product name, version, and arch", () => {
    const productSlug = tauriConfig.productName.trim().replace(/\s+/g, "-");
    expect(productSlug).toBe("LinkStructure-DSA-Visualizer");

    expect(stageScript).toMatch(/\$\{productSlug\}_\$\{version\}_\$\{instArch\}-setup\.exe/);
    expect(stageScript).toMatch(/\$\{productSlug\}_\$\{version\}_\$\{archForPortable\}-portable\.exe/);
    expect(stageScript).toMatch(/\$ReleaseTag\.Trim\(\)\s*-replace\s*'\^v',\s*''/);
  });
});
