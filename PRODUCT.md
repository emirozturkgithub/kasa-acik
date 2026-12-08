# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Beginners and students learning PC hardware concepts and computer assembly in Turkish, practicing both hands-on physical assembly steps and component compatibility/budgeting decisions.

## Product Purpose

**Kasa Açık!** teaches PC hardware architecture, physical assembly mechanics, and build optimization through an interactive Turkish 3D assembly trainer and PC repair-shop simulation. Success means learners can correctly assemble, wire, power on, diagnose, and optimize a compatible PC within customer budget, thermal, power, and performance constraints.

## Positioning

Combines realistic hardware mechanics and diagnostic causality inside a Turkish PC shop simulation:
- **Dual-Channel RAM geometry**: Models individual `A1`, `A2 ★`, `B1`, and `B2 ★` DIMM slots (`A2 + B2` yields `+25%` RAM and `+6%` CPU bonus, while same-channel placement remains single-channel).
- **Power vs. POST vs. UEFI BIOS separation**: Distinguishes unpowered state, electrical power without POST, successful POST, and BIOS inspection.
- **Thermal, wattage, and bottleneck physics**: Enforces thermal paste application before cooler mounting (missing paste causes `+22 °C` temperature rise and `12%` thermal throttling), total TDP vs. PSU wattage validation, and deterministic CPU/GPU bottleneck telemetry in `UstaBench`.
- **Hands-on 3D Assembly Training (`3D Montaj Eğitimi`)**: Enforces screwdrivers and screws, CPU/RAM notch alignment, thermal paste syringe application, PSU fan orientation, front-panel/power/drive/fan header wiring with polarity, and side-panel rules.

## Operating Context

- **Modes**:
  - **Kariyer (Career)**: Fulfill customer orders (`Siparişler`) with budgets, minimum `UstaBench` score targets, and specific hardware rules; buy or return parts in `Mağaza`, assemble in `Atölye` / `3D Tezgâh`, validate in `UstaBench`, and grow shop balance and reputation (`Sv.`).
  - **Sandbox (Sınırsız Mod)**: Unlimited budget with all 27 catalog parts free for unrestricted experimentation and testing.
  - **3D Montaj Eğitimi**: Step-by-step 3D bench assembly with an in-app manual (`TrainingManual`), BIOS overlay (`BiosOverlay`), screw/cable drawers, and diagnostic feedback.
- **Distribution & Runtime**: Runs in modern WebGL 2 browsers via local dev server (`npm run dev` on `http://127.0.0.1:5177/`) or offline as a self-contained single-file HTML bundle (`Kasa-Acik.html`, launchable via `Oyunu-Baslat.bat`).
- **Keyboard & Persistence**: Supports `3D Tezgâh` shortcuts (`R` reset camera, `P` paste/power, `Esc` clear selection) and automatic browser `localStorage` persistence with JSON export/import and reset controls.

## Capabilities and Constraints

- **Offline single-file build**: `npm run build:single` (`vite.single.config.ts`) must continue to output a working, self-contained `Kasa-Acik.html` with zero external CDN, font, or network dependencies at runtime.
- **Technical hardware rules**: Enforces socket compatibility (`AM4`, `LGA1700`, `AM5`), memory generation (`DDR4`, `DDR5`), 11 build slots (`case`, `board`, `cpu`, `ramA1`, `ramA2`, `ramB1`, `ramB2`, `gpu`, `cooler`, `ssd`, `psu`), 27 hardware parts, order constraints (`requireDualChannel`, `minRamGb`, `gpuBrand`, `minStorageGb`, `requireLiquidCooling`), and return/refund economy guards.
- **Performance & Hardware Adaptation**: Demand-driven 3D rendering (0 FPS when idle or in background tabs), lazy-loaded 3D/Shop/Training modules, and 3 user-selectable graphics quality tiers (`low`, `medium`, `high`).
- **Save & Theme Settings**: Maintains `localStorage` save format (`kasa-acik.game.v2`, `kasa-acik.sandbox.v2`, `kasa-acik.settings.v2`) with backward-compatible migration from `kasa-acik.game.v1`, plus 3 user-selectable theme presets (`workshop`, `cyber`, `industrial`) and WebAudio sound toggle.
- **Open Decisions**:
  - Multi-language (`i18n`) support beyond Turkish (`tr`) is undecided (currently Turkish-only).
  - Mobile/touchscreen layout parity beyond desktop WebGL 2 browsers is undecided.

## Brand Commitments

- **Name**: `Kasa Açık!` (v3.0)
- **Language & Terminology**: Turkish (`tr`) product voice using authentic Turkish PC hardware terminology (`Atölye`, `3D Tezgâh`, `UstaBench`, `Mağaza`, `Siparişler`, `Çift Kanal`, `Termal Macun`).
- **Assets**: `src/assets/intro-bg.gif` (intro background animation) and inline SVG brand chip favicon/icons (`src/components/Icons.tsx`).

## Evidence on Hand

- `README.md`: Feature overview and npm scripts (`dev`, `build`, `build:single`, `test`, `preview`).
- `src/catalog.ts`, `src/game.ts`, `src/storage.ts`, `src/training/trainingData.ts`, `src/training/trainingEngine.ts`: Complete catalog (27 parts), simulation logic, benchmark/bottleneck/RAM rules, and 3D training state machine.
- `src/game.test.ts`, `src/storage.test.ts`, `src/training.test.ts` (`npm test` via `scripts/run-tests.mjs`): Automated regression test suites for economy, compatibility, storage migration, and training mechanics.
- `Kasa-Acik.html` & `Oyunu-Baslat.bat`: Generated offline standalone HTML build and Windows launcher.
- `Kasa-Acik-Web-Programlama-Rapor.pdf` & `Kasa-Acik-Web-Programlama-Sunum.html`: Academic project report and presentation artifacts in the workspace root.
- **Absences**: No external user testimonials, telemetry backend, or cloud accounts exist; future UI work must not fabricate user quotes, external reviews, or online-only claims.

## Product Principles

1. **Mechanical and diagnostic accuracy first**: Visuals and UX must faithfully reflect real PC building rules (slot topology, compatibility, thermals, power, wiring polarity, POST/BIOS) rather than simplifying them into generic progress bars.
2. **Learn by doing, verify with telemetry**: Pair hands-on 3D assembly and part placement with immediate, explainable feedback (`UstaBench`, bottleneck readout, diagnostic messages).
3. **Zero-friction offline portability**: Every feature and asset must bundle cleanly into the standalone `Kasa-Acik.html` with no external network requests.
4. **Accessible across low-end hardware**: Keep initial load lightweight and preserve demand-driven rendering plus `low`/`medium`/`high` 3D quality tiers so students on modest laptops can run it smoothly.

## Accessibility & Inclusion

- Semantic dialogs (`role="dialog"`, `aria-modal="true"`), `Escape`-to-close modal behavior, `aria-live="polite"` status fallbacks, and keyboard shortcuts (`R`, `P`, `Esc`) are present in existing components; no formal WCAG conformance level has been mandated yet (open decision).
