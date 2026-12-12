# AGENTS.md — Guidelines for AI Agents

## Project Overview
**DuoMacro** (`duo-quiz-template`) is a zero-dependency, 100% offline, static web application modeled after Duolingo's mobile UX. It is designed to be hosted directly on GitHub Pages without a build step.

## Architecture & Tech Stack
- **Pure HTML5 / CSS3 / Vanilla ES Modules** (`index.html`, `styles.css`, `app.js`, `audio.js`, `storage.js`).
- **No build tools, no bundlers, no backend/server calls.** Everything must work as static files served from root (`./`).
- **Data source**: `./question.json` fetched relative to the page root.
- **Persistence**: `localStorage` via `storage.js`, with JSON export/import support.
- **Audio**: Synthesized client-side via Web Audio API in `audio.js` (no external audio assets).
- **Offline support**: `manifest.json` + `sw.js` (network-first for `question.json`, cache-first for static shell).

## UI / UX Rules
1. **Mobile-first always**: Layout is constrained to a mobile-app frame (`max-width: 480px`, centered on desktop viewports, full-width on mobile). Touch targets must be at least `44px` tall.
2. **Duolingo visual language**:
   - Feather Green `#58CC02` (shadow `#58A700`) for primary/correct actions.
   - Macaw Blue `#1CB0F6` (shadow `#1899D6`) for active selection states.
   - Cardinal Red `#FF4B4B` (shadow `#EA2B2B`) for wrong feedback.
   - Bee Yellow `#FFC800` (shadow `#E5A400`) for hints/streaks/XP.
   - Tactile 3D buttons using bottom borders/box-shadows that depress on `:active`.
3. **Hints**: Never shown automatically. Must require an explicit button tap per question.
4. **Question Status Filtering**: Must support all 7 non-empty combinations of `{unanswered, wrong, correct}` via independent toggles, combined with multi-chapter selection.

## Question Schema (`question.json`)
Supported `type` values:
- `true_false`: `answer` is boolean (`true` | `false`).
- `single_choice`: `options` is `string[]`, `answer` is 0-based index (`number`).
- `multiple_choice`: `options` is `string[]`, `answers` is sorted `number[]` of 0-based indices.
- `matching`: `pairs` is `Array<{ left: string, right: string }>`. Right-side options are shuffled per question and selected via dropdowns.

## Development & Git Workflow
- Test every new feature in a real browser (mobile viewport) before committing.
- **Commit locally only (`git commit`)** after each verified feature. **Do NOT run `git push` automatically** — wait for the user to explicitly ask to push/deploy.
- Keep code modular, strictly typed (TypeScript + Vite), and free of external runtime dependencies.
