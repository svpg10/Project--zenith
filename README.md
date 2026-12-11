# Zenith

**See what is over your head right now: the space station, satellites, planets and bright stars, from anywhere on Earth.**

Zenith puts a live 3D Earth in your browser with the International Space Station on it, works out what is above your horizon at this minute, and tells you whether tonight is worth going outside for. Pick a spot on the globe and the sky chart, the passes and the seeing forecast all follow you there.

**Live site: [svpg10.github.io/Project--zenith](https://svpg10.github.io/Project--zenith/)**

> **Only the ISS position is live.** The other satellites move along modelled orbits, and the ISS itself is propagated from fixed orbital elements that drift over time. Use Zenith to learn the sky, not to point a telescope at a satellite.

## Contents

- [Why it exists](#why-it-exists)
- [What you can do](#what-you-can-do)
- [Quick start](#quick-start)
- [How the sky stays accurate](#how-the-sky-stays-accurate)
- [Project structure](#project-structure)
- [Status and limits](#status-and-limits)
- [Contributing](#contributing)

## Why it exists

Most sky apps either show a flat star map or a wall of orbital numbers. Zenith starts from the question people actually ask when they look up, *what is that, and can I see it tonight?*, and answers it on a globe you can spin, with plain words instead of jargon.

## What you can do

| Part | What it answers |
|---|---|
| Landing page | Where the ISS is right now, on an evenly lit 3D Earth you can drag |
| 3D globe | The selected object and its orbit; click the Earth to stand anywhere |
| Sunlight on/off | Real day and night with city lights, or the whole Earth evenly lit |
| Time travel | The sky up to 12 hours back or ahead, plus pause, 10× and warp speeds |
| Selected object | Bearing, elevation, ground track, speed, passes and facts for what you follow |
| Everything in the sky | Every planet, constellation and satellite, with its altitude and bearing |
| Sky chart | A planisphere of your sky, with light-pollution (Bortle) and display controls |
| About this object | A short summary from Wikipedia, with the key facts first |
| Tonight's seeing | Seeing, limiting magnitude and twinkle, from live temperature and humidity |
| Where you're standing | Search by coordinates, use your location or jump to a famous observatory |
| Night vision | Turns the screen red to keep your eyes adjusted to the dark |

## Quick start

Needs Node.js 20 or newer.

```bash
git clone https://github.com/svpg10/Project--zenith.git
cd Project--zenith
npm install
cp .env.example .env    # optional: add a Wikipedia contact and API keys
npm run dev             # open http://localhost:3000
```

Set `PORT` to run on another port, for example `PORT=4321 npm run dev`.

Other commands:

| Command | What it does |
|---|---|
| `npm run lint` | Type-checks the project with `tsc --noEmit` |
| `npm run build` | Builds the site into `dist/` and bundles the server to `dist/server.cjs` |
| `npm start` | Runs the built server |

Settings in `.env` (all optional):

| Variable | Used for |
|---|---|
| `WIKI_CONTACT` | A contact Wikipedia asks API clients to send in the User-Agent |
| `OPENWEATHER_API_KEY` | OpenWeatherMap; without it Zenith uses the free Open-Meteo API |
| `GEMINI_API_KEY` | AI observation notes; the app works without it |
| `PORT` | Server port, default 3000 |

### Deploying

Every push to `main` builds the site and publishes it to GitHub Pages through `.github/workflows/deploy.yml`. Pages has no server, so that build calls Open-Meteo and Wikipedia straight from the browser and works out positions in the page. To run the full version with the API routes, use `npm run build` and `npm start` on any Node host.

## How the sky stays accurate

- Planet, Sun and Moon positions, rise and set times come from [astronomy-engine](https://github.com/cosinekitty/astronomy).
- The ISS is propagated with SGP4 through [satellite.js](https://github.com/shashwatak/satellite-js).
- The day and night line on the globe uses the real subsolar point for the current time, checked against astronomy-engine.
- Weather for the seeing forecast comes from [Open-Meteo](https://open-meteo.com) unless an OpenWeatherMap key is set.
- Object summaries come from the Wikipedia REST API; when it has nothing, Zenith shows its own built-in facts.
- Earth imagery is NASA Blue Marble and Black Marble, with terrain and water maps from the [three-globe](https://github.com/vasturiano/three-globe) examples.

## Project structure

```
server.ts                Express server: API routes plus Vite in development
api/                     Serverless versions of the intel and weather routes
lib/                     Server-side astronomy and satellite maths
public/textures/         Earth day, night, terrain and water maps
src/
  main.tsx               Routing: landing page at /, the sky map at /app
  Landing.tsx            Landing page with the live 3D Earth
  App.tsx                The sky map: globe stage, panels and clock
  components/
    Globe3D.tsx          three.js Earth, stars, selected orbit, sunlight switch
    SkyView.tsx          Planisphere sky chart
    ObjectCard.tsx       Details for the selected object
    ObjectPanel.tsx      Everything in the sky
    FunFactPanel.tsx     About this object
    AtmosphericSuitability.tsx   Tonight's seeing
    SearchBar.tsx        Where you're standing
  lib/                   Client-side sky maths and catalogs
  index.css              Palette, type and motion
```

## Status and limits

- Satellites other than the ISS follow modelled orbits, not live tracking data.
- The ISS orbital elements are fixed in the code and need refreshing to stay accurate.
- The 3D globe is about 150 KB gzipped and loads only when it is shown.
- Before putting this online: the API routes have no rate limiting, and the AI notes endpoint can be called by anyone, so it needs protecting first.
- The flat Leaflet map (`src/components/Globe.tsx`) is no longer used and can be removed.

## Contributing

Issues and pull requests are welcome. Run `npm run lint` before opening a pull request, and check the page at phone width as well as desktop.

Made by [SVPG](https://github.com/svpg10).
