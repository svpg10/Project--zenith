<div align="center">

# Zenith

**A live 3D sky map that shows what is over your head right now, for anyone who looks up and wonders what that light is.**

<p><img src="https://img.shields.io/badge/React-1f2937?style=flat-square" alt="React"> <img src="https://img.shields.io/badge/TypeScript-1f2937?style=flat-square" alt="TypeScript"> <img src="https://img.shields.io/badge/Three.js-1f2937?style=flat-square" alt="Three.js"> <img src="https://img.shields.io/badge/Express-1f2937?style=flat-square" alt="Express"></p>

<p><a href="#why-it-exists">Why it exists</a> · <a href="#what-you-can-do">What you can do</a> · <a href="#quick-start">Quick start</a> · <a href="#status-and-limits">Status and limits</a> · <a href="#contributing">Contributing</a></p>

</div>

<p align="center"><img src="docs/screenshot.png" alt="Zenith home page" width="100%"></p>

Zenith puts the International Space Station, the planets, the bright stars and the constellations on a 3D Earth and a sky chart for the exact spot where you are standing. It works out what is above your horizon at this minute and tells you whether tonight is worth going outside for. Built with React 19, Vite, TypeScript, Tailwind CSS, three.js, astronomy-engine and satellite.js, with a small Express server for the API routes. No database, no accounts, no tracking.

> **Only the ISS position is live.** The other satellites move along modelled orbits, and the ISS is propagated from fixed orbital elements that drift over time. Use Zenith to learn the sky, not to point a telescope at a satellite.

## Why it exists

Most sky apps show either a flat star map or a wall of orbital numbers. Zenith starts from the question people actually ask when they look up: what is that, and can I see it tonight? It answers on a globe you can spin, in plain words instead of jargon.

## What you can do

| Page | What it answers |
|---|---|
| Home (`/`) | Where is the space station right now? |
| 3D globe | Where is the object I follow, and what does its orbit look like? Click the Earth to stand anywhere |
| Sunlight on/off | Where is it day and night right now, or show the whole Earth evenly lit |
| Time travel | What will the sky look like up to 12 hours ahead, or what did it look like 12 hours ago? |
| Selected object | Which way do I look, how high, how fast is it going, and when does it pass next? |
| Everything in the sky | Which planets, constellations and satellites are up, and where? |
| Sky chart | What does my whole sky look like, and how much does light pollution hide? |
| About this object | What is it? The key facts first, the rest one click away |
| Tonight's seeing | Is tonight steady and dark enough to bother going out? |
| Where you're standing | How do I move to a city, coordinates or a famous observatory? |

![The sky map](docs/screenshot-map.png)

## Quick start

Requires Node.js 20 or newer.

```bash
git clone https://github.com/svpg10/Project--zenith.git
cd Project--zenith
npm install
npm run dev
# open http://localhost:3000
```

Other commands:

| Command | What it does |
|---|---|
| `npm run lint` | Type-checks the project |
| `npm run build` | Builds the site and bundles the server into `dist/` |
| `npm start` | Runs the built server |

All settings are optional. Copy `.env.example` to `.env` to set a Wikipedia contact (`WIKI_CONTACT`), an OpenWeatherMap key, a Gemini key for AI notes, or the port.

## How the sky stays accurate

<details>
<summary>Show details</summary>

- Sun, Moon and planet positions, and rise and set times, come from [astronomy-engine](https://github.com/cosinekitty/astronomy).
- The ISS is propagated with SGP4 through [satellite.js](https://github.com/shashwatak/satellite-js).
- The day and night line on the globe uses the real subsolar point for the current time.
- The seeing forecast uses live temperature, humidity and cloud cover from [Open-Meteo](https://open-meteo.com), or OpenWeatherMap when a key is set.
- Object summaries come from the Wikipedia REST API. When Wikipedia has nothing, Zenith shows its own built-in facts.
- Earth imagery is NASA Blue Marble and Black Marble, with terrain and water maps from the [three-globe](https://github.com/vasturiano/three-globe) examples.

</details>

## Project structure

<details>
<summary>Show details</summary>

```
server.ts              Express server: API routes, plus Vite in development
api/                   Serverless versions of the intel and weather routes
lib/                   Server-side astronomy and satellite maths
public/textures/       Earth day, night, terrain and water maps
docs/                  Screenshots for this README
src/
  main.tsx             Routing: home at /, the sky map at /app
  Landing.tsx          Home page with the live 3D Earth
  App.tsx              The sky map: globe, panels and clock
  components/          Globe3D, SkyView, ObjectCard, ObjectPanel, FunFactPanel,
                       AtmosphericSuitability, SearchBar
  lib/                 Client-side sky maths and catalogs
  index.css            Colours, type and motion
```

</details>

## Status and limits

- Satellites other than the ISS follow modelled orbits, not live tracking data.
- The ISS orbital elements are fixed in the code and need refreshing to stay accurate.
- The API routes have no rate limiting, and the AI notes endpoint is open to anyone who can reach the server. Protect both before hosting it publicly.
- The flat map (`src/components/Globe.tsx`) and the challenge panel (`src/components/ObservationControlHub.tsx`) are no longer used.

## Contributing

Issues and pull requests are welcome. Run `npm run lint` before opening a pull request, and check the page at phone width as well as on desktop.

## License

No license has been chosen yet, so all rights are reserved until one is added.

Made by [SVPG](https://github.com/svpg10).

---

<div align="center">
<p>Built with Naidu Reshmanth for a hackathon.</p>
<sub>Built by <a href="https://github.com/svpg10">SVPG</a> · <a href="https://svpg.vercel.app">Portfolio</a> · <a href="https://www.linkedin.com/in/svpg-vlsi">LinkedIn</a></sub>
</div>
