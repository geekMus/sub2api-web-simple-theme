<div align="center">

# sub2api-web-simple-theme

**A minimalist, design-forward frontend theme built on top of the [sub2api](https://github.com/Wei-Shaw/sub2api) backend contract.**

[![Live Demo](https://img.shields.io/badge/live%20demo-online-2ea44f?style=flat-square)](https://geekmus.github.io/sub2api-web-simple-theme/)
[![License](https://img.shields.io/badge/license-LGPL--3.0--or--later-blue?style=flat-square)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/geekMus/sub2api-web-simple-theme?style=flat-square&label=release)](https://github.com/geekMus/sub2api-web-simple-theme/releases)
[![Upstream](https://img.shields.io/badge/upstream-sub2api%20v0.2.28-6b7280?style=flat-square)](https://github.com/Wei-Shaw/sub2api)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vue.js)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript)](https://www.typescriptlang.org)

Tech stack: Vue 3 + TypeScript + Vite 7 + Pinia + Tailwind CSS + Reka UI + Bun 1.3

[中文](README.md) | **English**

</div>

---

## Features

- **Admin console untouched**: end users see the Simple Theme implemented by this project; the admin console stays
  pixel-identical to upstream, with nothing trimmed.
- **Frontend only**: no backend business logic, no proxying, no database — it only consumes `/api/v1`.
- **Independently deployable**: the build output is static files; any static server plus a reverse proxy is enough.
- **Traceable upstream**: versions look like `0.2.28-2026.12.08`, so you can tell at a glance which sub2api release it is based on.
- **Accounts & keys**: one key calls every model the gateway exposes; keys support card / table views, groups,
  status filters, batch actions and quick import (Magpie / CC Switch); shareable usage-query links per key.
- **Usage & observability**: dashboard (balance, today / total usage, model distribution, token trend, recent calls,
  channel status); usage records (trends, model / group / endpoint distribution, filters, CSV export, failed requests);
  available channels and V1/V2 channel status.
- **Billing & growth**: top-up, subscriptions, orders, redemption, referral rebates, model plaza pricing.
- **Extras**: batch image generation, MCP config & OAuth authorization, admin-configured custom pages;
  light / dark themes with three accent colors (blue, lime, iris); full mobile support, no frosted glass or
  background blur in the user-facing UI.

---

## Screenshots

Follows the system theme by default (light when the system is light); you can also toggle light / dark in the top bar.

| Desktop · light (default) | Desktop · dark |
| --- | --- |
| ![Home · light](docs/screenshots/home-light.png) | ![Home · dark](docs/screenshots/home-dark.png) |

| Mobile · light | Mobile · dark |
| --- | --- |
| ![Home · mobile light](docs/screenshots/home-mobile-light.png) | ![Home · mobile dark](docs/screenshots/home-mobile-dark.png) |

| Dashboard | API keys |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![API keys](docs/screenshots/keys.png) |

| Usage records | Login |
| --- | --- |
| ![Usage records](docs/screenshots/usage.png) | ![Login](docs/screenshots/login.png) |

> Contact details, domains, keys and accounts in the screenshots are all fictitious.

---

## Quick start

Requires **Bun 1.3+**; the frontend also needs **Node.js 22.18+** on `PATH` (Vite's child process runs on it).

```bash
bun install
bun run dev      # terminal 1: backend stack
bun run server   # terminal 2: frontend
```

Frontend at http://localhost:3000 , backend at http://127.0.0.1:8891 .
The first start downloads the dev-stack components (PostgreSQL, Redis, backend binary) and creates dev accounts:

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| Super admin | `admin@local.com` | `pw000000` | `/admin/**` |
| Regular user | `user@local.com` | `pw000000` | User console, $100 balance |
| USD demo user | `usd@local.com` | `pw000000` | User console, $888 balance, demo data on every page |

> These three accounts **only exist in the local dev stack**, created by `scripts/devstack/seed-users.ts`.
> Replace them with a real account system in production.

Just want to look at the UI without a backend — run the local demo, or open the [live demo](https://geekmus.github.io/sub2api-web-simple-theme/) directly:

```bash
bun run server:demo     # in-browser memory data, resets on refresh
```

For the full dev environment, commands and gates see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md);
for production deployment see [docs/DEPLOY.md](docs/DEPLOY.md).

---

## Browser support

Production builds target Vite 7's default `baseline-widely-available` baseline:

| Browser | Minimum version |
| --- | --- |
| Chrome / Edge | 107 |
| Firefox | 104 |
| Safari | 16 |

Internet Explorer is not supported.

---

## Documentation

> Other docs are currently Chinese-only. English translations are welcome via PR.
> The full list of every document is in [docs/README.md](docs/README.md).

**Usage & deployment**

| Document | Contents |
| --- | --- |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Production deployment: build, static hosting, reverse proxy, upgrades |
| [docs/DEMO.md](docs/DEMO.md) | Live demo (GitHub Pages, in-browser memory data) |
| [docs/CONTACT-INFO.md](docs/CONTACT-INFO.md) | `contact_info` format for support channels |

**Development**

| Document | Contents |
| --- | --- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Developer entry: environment, commands, gates, layout, where to change things |
| [AGENTS.md](AGENTS.md) | Hard rules: editable scope, branch and commit conventions |
| [agents/README.md](agents/README.md) | AI collaboration manual and workflow |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, five-zone layering, data flow, routes |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contributor guide |

Design system, dependency list, performance baseline, kernel patches, UI requests and other topic docs
are all indexed in [docs/README.md](docs/README.md).

---

## Contributing

Contributions are welcome — read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

- Bug reports and feature requests: use the [issue templates](.github/ISSUE_TEMPLATE).
- Pull requests: target the `dev` branch; all CI gates must pass.
- Security issues: report privately as described in [SECURITY.md](SECURITY.md); never open a public issue.
- Accessibility barriers: see [ACCESSIBILITY.md](ACCESSIBILITY.md) for what we test and how to report.
- All participants are expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

---

## Disclaimer

This project is an **unofficial frontend theme** for sub2api. It only implements the UI layer and does not
include any backend service. It is not affiliated with, or endorsed by, the
[sub2api](https://github.com/Wei-Shaw/sub2api) authors.

- **Compliance**: use this project only in compliance with the laws and regulations of your country or region.
  Any illegal use is strictly prohibited.
- **At your own risk**: this project is for technical study and research only. The authors accept no liability for
  account bans, service interruptions, data loss, or any other direct or indirect damages caused by using it.
- **No commercial authorization**: the developers have never authorized any individual or organization to operate
  commercially on the basis of this project. Commercial activities carried out in the name of, or based on, this
  project are unrelated to the project and its developers; all disputes, losses and legal liabilities arising
  from them are borne by the parties involved.
- **Upstream copyright**: copyright of the upstream UI and kernel belongs to its authors;
  licensing and attribution follow [NOTICE](NOTICE).

---

## Version & License

- Versions are "**upstream version + date**": `0.2.28-2026.12.08` means "based on upstream sub2api v0.2.28,
  released on 2026-12-08"; a second release on the same day becomes `0.2.28-2026.12.08.1`, and dev builds
  are `0.2.28-2026.12.08+dev`.
- Merging into `main` triggers an automatic release via
  [.github/workflows/release.yml](.github/workflows/release.yml); commit titles containing `[no-release]`
  are built but not released. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for details.
- Licensed under [LGPL-3.0-or-later](LICENSE); upstream copyright in [NOTICE](NOTICE).
- See [CHANGELOG.md](CHANGELOG.md) for changes; for security issues follow [SECURITY.md](SECURITY.md)
  and report privately instead of opening a public issue.

---

## Star History

<a href="https://star-history.com/#geekMus/sub2api-web-simple-theme&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date" />
 </picture>
</a>

---

<div align="center">

**If you find this project useful, please give it a star!**

</div>
