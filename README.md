# NITRO-X

An original browser-based 3D arcade racing project. Phase 1 adds a playable APEX GT Test Drive to the WebGL 2 showroom. Choose a paint color and graphics profile, then select **Test Drive** to enter the proving ground.

![Driving the Apex GT on the sunset straight](docs/screenshots/corner.jpg)

[Starting grid](docs/screenshots/drive-desktop.jpg) · [Touch controls](docs/screenshots/drive-landscape.jpg) · [Portrait](docs/screenshots/drive-phone.jpg)

## Drive

| Action              | Keyboard       | Touch                 |
| ------------------- | -------------- | --------------------- |
| Accelerate          | W or ↑         | Tall green pedal      |
| Brake, then reverse | Hold S or ↓    | Hold the short pedal  |
| Steer               | A / D or ← / → | Left and right arrows |
| Reset at the grid   | R              | Circular arrow        |
| Pause or resume     | Escape         | Pause, then Resume    |

Follow the straight, avoid the striped impact blocks, brake at the transverse lines and turn right at the chevrons. Release the accelerator before the bend. Simultaneous steering and throttle work on both input types. The pause menu returns to the showroom. Focus loss and context interruptions require manual resume. F3 toggles the development HUD. Space is reserved for Phase 3. This prototype has no scoring, opponents, audio or networking.

## Showroom

![The Apex GT in the NITRO-X WebGL showroom](docs/screenshots/desktop.jpg)

[Portrait preview](docs/screenshots/phone.jpg) · [Landscape preview](docs/screenshots/landscape.jpg) · [Third-party notices](public/THIRD-PARTY-NOTICES.txt)

## Run locally

Use Node 26.4.0 and npm 11 (the tested toolchain). From the repository root run

```sh
npm ci
npm run browsers
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the showroom](http://127.0.0.1:5173/nitro-x/). Drag, swipe or focus the canvas and press the arrow keys to rotate the Apex GT. Home resets the view. Choose one of five paint finishes. Display settings control rotation and quality. The fullscreen control appears on supported browsers. The intro respects reduced motion.

## Verify

| Command            | Result                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| `npm run verify`   | Lint, format check, unit and integration tests, strict type check, production build, size gate and Playwright |
| `npm run format`   | Format tracked source and docs                                                                                |
| `npm run build`    | Generate static assets in `dist/`                                                                             |
| `npm run preview`  | Serve the build at [the Pages subpath](http://localhost:4173/nitro-x/)                                        |
| `npm run test:e2e` | Launch a fresh preview on port 4173 against an existing build                                                 |
| `npm run measure`  | Measure the showroom, driving and three mode switches in installed Chrome on port 4189 after building         |

Stop any preview on 4173 before running browser tests. On Linux use `npm run browsers -- --with-deps`. Browser binaries stay in the ignored project-local `.playwright/` folder. No backend, environment file or API key is required.

## Delivery

[GitHub](https://github.com/Lakshya172/nitro-x) uses a protected `main` and one PR per phase. The [CI and Pages workflow](.github/workflows/ci.yml) verifies PRs. Only verified pushes to main may deploy to [the production target](https://lakshya172.github.io/nitro-x/). Feature branches stay local or in review until approved. No service worker or server-side rewrite is required.

## Engineering guide

- [Working agreement](AGENTS.md) and [phase gates](docs/roadmap.md)
- [Architecture and dependency decisions](docs/architecture.md) and [online design](docs/networking.md)
- [Performance budgets and procedure](docs/performance.md)
- [Assets, credits and licenses](docs/assets.md)
- [Checkpoint, known issues, risks and handoff](docs/handoff.md)
