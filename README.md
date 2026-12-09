<p align="center">
  <img src="assets/logo.png" alt="LinkStructure DSA Visualizer Logo" width="120" />
</p>

# LinkStructure — LinkedIn System Architecture & DSA Visualizer (Tauri v2 + TypeScript)

A native desktop Data Structures & Algorithms (DSA) simulator modeling real-world LinkedIn systems, rebuilt in **TypeScript + React + High-DPI HTML5 Canvas + Tauri v2 (Rust)**.

---

## Architecture: Split-Screen Product + Cybernetic Engine

- **Left Panel (LinkedIn Product UI)**: Clean card-based interface with Framer Motion tab transitions, inline controls, live priority queue table, chat transcript, and educational Big-O cards.
- **Right Panel (Dark Cybernetic Visualizer Engine)**: 60fps high-DPI Canvas 2D renderer featuring dot-grid spatial web, radial bloom glows, comet laser beams, shockwave ripples, pan & zoom (`wheel` + drag + double-click fit), animation speed control (`0.5x | 1x | 2x`), and interactive hover tooltips.

---

## Implemented Data Structures & Algorithms

| Module | Data Structure | Operations & Complexities | Visual Engine Highlights |
|---|---|---|---|
| **Network** | Undirected Graph (`Map<string, Set<string>>`) | Add/Remove Vertex & Edge `O(1)`, Mutuals `O(min(deg(u), deg(v)))`, BFS Path `O(V + E)` | 3-phase hash-set intersection lasers, golden shared edges, BFS wavefront & shortest-path trace |
| **Feed** | Max-Heap Priority Queue (`treeNodes[]`) | Insert / Boost (Heapify-Up) `O(log N)`, Extract-Max (Heapify-Down) `O(log N)`, Peek `O(1)` | Orbital arc swaps with motion trails, synchronized array backing strip, live `+150` engagement boost |
| **Messaging** | FIFO Doubly-Linked Deque (`head`/`tail` pointers) | Enqueue Tail `O(1)`, Dequeue Head `O(1)` | Animated conveyor rails, elastic spring card docking, bidirectional `next`/`prev` pointer severing |
| **Search** | Prefix Tree / Trie (`Map<char, TrieNode>`) | Prefix Lookup `O(L)` independent of dictionary size `N` | Bottom-up tidy tree layout with zero overlap, incremental keystroke laser cascade, dead-branch shake |

---

## Quick Start & Commands

### Prerequisites
- **Node.js 20+** and **npm**
- **Rust (stable)** + **Microsoft Visual Studio C++ Build Tools** + **WebView2** (for Tauri desktop builds)

### Run Tests & Frontend Build
```bash
npm install
npm test
npm run build
```

### Run Tauri v2 Desktop App (Dev)
```bash
npm run tauri dev
```

### Compile Windows `.exe` Release Bundle
```bash
npm run tauri build -- --bundles nsis
```

---

## Automated GitHub Actions `.exe` Releases

- `.github/workflows/ci.yaml` compiles and verifies unit tests, TypeScript build, and the Windows `.exe` on every push to `main`.
- `.github/workflows/release.yaml` builds both the portable (`LinkStructure-DSA-Visualizer_<version>_x64-portable.exe`) and NSIS installer (`LinkStructure-DSA-Visualizer_<version>_x64-setup.exe`) binaries on tag pushes (`v*`) or manual `workflow_dispatch`, and publishes them as GitHub Release assets.
