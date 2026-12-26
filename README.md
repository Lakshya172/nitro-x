# NITRO-X

An original browser-based 3D arcade racing project. Phase 0 is a WebGL 2 showroom and engineering foundation. There is no playable race yet.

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
| `npm run measure`  | Sample auto-rotation in installed Chrome on port 4189 after building                                          |

Stop any preview on 4173 before running browser tests. On Linux use `npm run browsers -- --with-deps`. Browser binaries stay in the ignored project-local `.playwright/` folder. No backend, environment file or API key is required.

## Delivery

[GitHub](https://github.com/Lakshya172/nitro-x) uses a protected `main` and one PR per phase. The [CI and Pages workflow](.github/workflows/ci.yml) verifies PRs. Only verified pushes to main may deploy to [the production target](https://lakshya172.github.io/nitro-x/). The URL will be available after the first approved merge and deployment. No service worker or server-side rewrite is required.

## Engineering guide

- [Working agreement](AGENTS.md) and [phase gates](docs/roadmap.md)
- [Architecture and dependency decisions](docs/architecture.md) and [online design](docs/networking.md)
- [Performance budgets and procedure](docs/performance.md)
- [Assets, credits and licenses](docs/assets.md)
- [Checkpoint, known issues, risks and handoff](docs/handoff.md)
