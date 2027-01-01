# Snippbot Cities

Five living 3D cities for the browser, and the one interface they share. Go into their houses floor by floor, and meet the
people who live there: most have a name, a trade, a home and a day of their own. Learn one city and you can use them all.

| City | What it is |
|---|---|
| **High Skerry** | A silver city of elves, humans and fairies on a rock in the sky, under a force field like clear glass |
| **Lavahold** | A dwarven city in a cavern, lit and driven by its lava |
| **Northhold** | A mountain hold in the snow, with mines, forges and a castle |
| **Zionnel** | A canyon city of rock and tents round a great skull, with dragons, fog and the Burning |
| **Labyrinth** | A jungle city grown round the Tree of Life, lit by what glows in it |

The cities are drawn by code with [three.js](https://threejs.org): there are no model or picture files. Their rules (people,
trade, weather, days) are plain Python with nothing to install, and the same city always gives the same answer.

## Start a city

You need [Node 22 or newer](https://nodejs.org), [pnpm 9 or newer](https://pnpm.io) and [Python 3.12 or newer](https://python.org).

```bash
git clone https://github.com/saixiong/snippbot-cities
cd snippbot-cities
pnpm install
pnpm city labyrinth      # or high-skerry, lavahold, northhold, zionnel
```

Then open the address it shows. The cities are large: a computer with a graphics card of its own, or a recent Mac, shows them
best. The city lives in `run/` and goes on from where it was. It answers this computer only. Ctrl-C ends it.

**The Chat tab** needs somebody who answers. Northhold and Labyrinth come with a simple pretend guide. Zionnel, Northhold and
Labyrinth take a language model that runs on your computer (`pnpm city zionnel 5201 --model-url http://127.0.0.1:8080/v1`), and High
Skerry and Lavahold a [Snippbot](https://snippbot.com) of your own (`--snippbot`). Without one there is no chat, and everything else
works.

## Find your way

Drag to the side to turn the city, drag up or down to move up or down, turn the wheel to go nearer, and click a building to go
in. To move the picture any way, drag with the right button. Everything else is the same in every city, too: [docs/SPEC_CITY_INTERFACE.md](docs/SPEC_CITY_INTERFACE.md) describes each control, each panel and each button.

## What is where

| Folder | What |
|---|---|
| `src/city/`, `src/controls.ts` | The shared interface: the page, its panel, mouse, keys and fingers |
| `src/sky`, `src/deep`, `src/hold`, `src/zion`, `src/laby` | High Skerry, Lavahold, Northhold, Zionnel, Labyrinth: each city's drawing, its content (`content.tsx`), its colors (`theme.css`) and what joins it to the interface (`plug.tsx`) |
| `server/` | A small server for each city, and the rules in `server/cities/`. Standard library only |
| `dev/city/` | The five pages. The other files in `dev/` make data that is worked out ahead of time |
| `docs/` | The interface, how it behaves and why, and High Skerry's design |

## Build your own city on it

[Section 7 of the interface's description](docs/SPEC_CITY_INTERFACE.md#7-a-new-city-step-by-step) goes through it step by step. In
short: a drawing that answers a few questions, the content in words, one file that joins them, and a theme. The page is one line:

```tsx
<CityView city={yourCity(client)} />
```

## Check it

```bash
pnpm typecheck
pnpm test                # the page and the drawings; about half an hour for all of them
pnpm check:start         # every city starts from an empty folder

python3 -m venv .venv    # on Windows: py -m venv .venv
.venv/bin/pip install pytest pytest-asyncio      # on Windows: .venv\Scripts\pip
.venv/bin/pytest         # the rules and the servers; on Windows: .venv\Scripts\pytest
```

With a city running, `node scripts/check-city-controls.mjs labyrinth http://127.0.0.1:5201/ pictures` goes through all of
its interface in a real browser (`pnpm exec playwright install chromium` first).

Some comments name measuring tools in `dev/` that aren't part of this repository.

## Use it

Free for personal and other noncommercial use. **For a business you need a commercial license**:
[COMMERCIAL.md](COMMERCIAL.md) says who needs one and how to get it. The full terms are in [LICENSE.md](LICENSE.md).
