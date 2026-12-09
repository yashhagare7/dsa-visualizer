/// <reference types="vite/client" />

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import appSource from "../App.tsx?raw";
import themeSource from "../styles/theme.css?raw";
import tauriLibSource from "../../src-tauri/src/lib.rs?raw";

describe("UI Chrome Guards", () => {
  it("never renders a Tauri/OS/arch runtime pill badge in App", () => {
    const html = renderToStaticMarkup(createElement(App));

    expect(html).not.toMatch(/pill-badge/);
    expect(html).not.toMatch(/Tauri v/i);
    expect(html).not.toMatch(/x86_64|aarch64|WINDOWS|Web Preview/);
  });

  it("keeps runtime-badge plumbing removed from source, styles, and Tauri backend", () => {
    expect(appSource).not.toMatch(/pill-badge/);
    expect(appSource).not.toMatch(/runtimeLabel/);
    expect(appSource).not.toMatch(/get_runtime_info/);
    expect(appSource).not.toMatch(/RuntimeInfo/);

    expect(themeSource).not.toMatch(/\.pill-badge\b/);

    expect(tauriLibSource).not.toMatch(/get_runtime_info/);
    expect(tauriLibSource).not.toMatch(/RuntimeInfo/);
  });
});
