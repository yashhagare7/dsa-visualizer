# Project Guidelines

## UI Rules
- Never render a runtime, framework, version, OS, or architecture badge/pill (for example `Tauri v2.0.0 · WINDOWS x86_64`, `Tauri v2 · TypeScript`, or `Tauri v2 · Web Preview`) anywhere in the application UI or header.
- Keep `src-tauri/src/lib.rs` free of runtime-info exposure commands (`get_runtime_info` / `RuntimeInfo`) used solely for UI chrome badges.
