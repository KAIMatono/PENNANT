# Pennant GM Pro 2.0 — Navy & Gold

## Visual update
- Replaced the visual palette with deep navy, champagne gold, warm white and slate neutrals.
- Added a stadium-inspired season setup hero and a restrained square-color logo placeholder. No third-party or team logos are included.
- Added a front-office team overview with live record, league rank, funds and season progress.
- Restyled league standings and game logs.
- Restyled lineup management and added a live defensive-position diamond derived from the existing lineup slots.
- Restyled pitching rotation, bullpen and closer panels.
- Restyled player statistics and team finance/history views.
- Added a six-stage visual offseason progress tracker around the existing offseason stages: FA notice, contract/release, draft, free agency, claims and offseason training.
- Improved responsive behavior for the dashboard, field diagram, navigation and offseason tracker.

## Compatibility / scope
- Existing game logic, simulation calculations, player/team data structures, storage keys, save/load flows and action handlers were not intentionally changed.
- `js/views.js` contains presentation-only markup additions for the overview, field diagram and offseason workflow tracker. It continues to call the existing game functions for all actions.
- The annual history/records already available in the existing club finance view are visually restyled; no new season simulation or financial rules were added.

## Validation
- All JavaScript files passed `node --check` syntax validation.
- ZIP archive integrity was checked after packaging.
- Please test the deployed GitHub Pages/Vercel build with an existing save before replacing your production branch. This package has not undergone a complete interactive browser regression test.
