import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { computeSky } from './lib/sky';
import { getIssPositionAtTime, getIssFuturePath } from './lib/satellite';
import ZenithMark from './components/ZenithMark';
import type { GlobeSat } from './components/Globe3D';

const Globe3D = lazy(() => import('./components/Globe3D'));

const MAUNA_KEA = { name: 'Mauna Kea', lat: 19.8206, lng: -155.4681, elevationM: 4207 };
const utc = (d: Date | null) => (d ? d.toUTCString().slice(17, 22) + ' UTC' : 'not today');
const listNames = (n: string[]) => (n.length <= 1 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]);

const FEATURES = [
  { title: 'A sky chart for your exact spot', body: 'Planets, bright stars and constellations placed where you would see them from where you stand, with the satellites passing overhead.' },
  { title: 'The ISS on a 3D Earth', body: 'Spin the planet, follow the space station around its orbit and watch day turn to night along the real terminator. Click anywhere to stand there instead.' },
  { title: 'An answer about tonight', body: 'Cloud cover, temperature and humidity from a live weather feed, turned into a plain score for how good tonight is for looking up.' },
  { title: 'Time travel, twelve hours each way', body: 'Drag the sky back or ahead to find out when Jupiter clears the horizon or when the Sun goes down.' },
  { title: 'Notes on anything you pick', body: 'A short write-up from Wikipedia for every object, or a logbook-style note from Gemini when the server has a key.' },
  { title: 'A game for learning constellations', body: 'The sky challenge names one, you find it on the chart and collect the points.' },
];

export default function Landing() {
  const [place, setPlace] = useState(MAUNA_KEA);
  const [now, setNow] = useState(() => Date.now());
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  // The globe moves every 2 s; the sentence only needs the minute
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 2000); return () => clearInterval(id); }, []);

  const minute = Math.floor(now / 60000);
  const sky = useMemo(() => computeSky(place.lat, place.lng, place.elevationM, new Date(minute * 60000)), [place, minute]);
  const track = useMemo(() => getIssFuturePath(minute * 60000), [minute]);
  const iss = getIssPositionAtTime(now);
  const sats: GlobeSat[] = useMemo(() => [{ id: 'iss', name: 'ISS', lat: iss.latitude, lng: iss.longitude, altKm: iss.altitude || 420, track }],
    [iss.latitude, iss.longitude, iss.altitude, track]);

  const sun = sky.bodies[0], moon = sky.bodies[1];
  const planetsUp = sky.bodies.filter((b) => b.alt > 0 && b.id !== 'sun' && b.id !== 'moon').map((b) => b.name);

  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocError('This browser cannot share a location.'); return; }
    setLocating(true); setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPlace({ name: 'your spot', lat: p.coords.latitude, lng: p.coords.longitude, elevationM: 0 }); setLocating(false); },
      () => { setLocError('Location was blocked, so this still shows Mauna Kea. You can allow it in the browser’s site settings.'); setLocating(false); },
      { timeout: 8000 },
    );
  };

  return (
    <div className="min-h-screen bg-night text-chalk overflow-x-hidden">
      <section className="relative min-h-[100svh] flex flex-col">
        {/* The live Earth fills the right side and runs off the edge */}
        <div className="absolute inset-x-0 bottom-0 top-[48%] lg:top-0 lg:left-[30%] lg:-right-[12%]" aria-label="Live 3D Earth with the ISS orbit. Drag to spin it." role="img">
          <Suspense fallback={null}>
            <Globe3D
              sunlight={false} time={now} observer={place} sats={sats} selectedId="iss" autoRotate />
          </Suspense>
        </div>

        <header className="relative z-10 px-5 md:px-10 py-5">
          <nav className="max-w-[1320px] mx-auto flex items-center justify-between">
            <a href={import.meta.env.BASE_URL} className="flex items-center gap-2" aria-label="Zenith home">
              <ZenithMark size={34} />
              <span className="font-display text-[26px] font-semibold">zenith</span>
            </a>
            <a href={`${import.meta.env.BASE_URL}app`} className="text-sm font-semibold underline decoration-yolk decoration-2 underline-offset-[6px] hover:text-yolk transition-colors">Open the sky map</a>
          </nav>
        </header>

        <div className="relative z-10 flex-1 flex items-start lg:items-center px-5 md:px-10 pointer-events-none">
          <div className="max-w-[1320px] w-full mx-auto">
            <div className="max-w-[580px] pointer-events-auto pt-6 lg:pt-0">
              <h1 className="font-display font-semibold leading-[0.92] text-[clamp(3.1rem,7.4vw,6.6rem)]" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1, "opsz" 144' }}>
                Look up from anywhere on Earth
              </h1>
              <p className="mt-6 text-lg md:text-xl text-haze max-w-[36ch] leading-relaxed">
                Zenith shows the planets, bright stars and the space station over the spot where you’re standing, and tells you whether tonight is worth going outside for.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <a href={`${import.meta.env.BASE_URL}app`} className="zbtn zbtn-yolk text-base">Open the sky map</a>
                <button onClick={useMyLocation} disabled={locating} className="zbtn zbtn-ghost text-base cursor-pointer disabled:opacity-60">
                  <LocateFixed className="w-4 h-4" />
                  {locating ? 'Finding you…' : 'Fly to my location'}
                </button>
              </div>
              {locError && <p role="alert" className="mt-3 text-sm text-coral max-w-[44ch]">{locError}</p>}
            </div>
          </div>
        </div>

        <p className="relative z-10 px-5 md:px-10 pb-6 text-sm text-haze pointer-events-none">
          <span className="max-w-[1320px] mx-auto block lg:text-right">
            Live at {utc(new Date(now))}. Daylight, city lights and the stars are where they are right now. Drag to spin.
          </span>
        </p>
      </section>

      <section className="px-5 md:px-10 py-20">
        <p className="mx-auto max-w-[1320px] font-display text-3xl md:text-5xl leading-[1.15] text-chalk" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 0' }} aria-live="polite">
          <span className="block max-w-[24ch]">
            Over {place.name} right now,{' '}
            {planetsUp.length ? `${listNames(planetsUp)} ${planetsUp.length === 1 ? 'is' : 'are'} up` : 'no bright planets are up'},
            the Moon is {sky.moonLit}% lit {moon.alt > 0 ? 'and in the sky' : 'and below the horizon'},
            and the Sun {sun.alt > 0 ? `sets at ${utc(sky.nextSunset)}` : `rises at ${utc(sky.nextSunrise)}`}.
          </span>
        </p>
      </section>

      <section className="px-5 md:px-10 pb-24" aria-labelledby="inside">
        <div className="max-w-[1320px] mx-auto">
          <h2 id="inside" className="font-display text-xl text-haze font-medium mb-6">In the sky map</h2>
          <ul className="border-t-2 border-line">
            {FEATURES.map(({ title, body }) => (
              <li key={title} className="grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-2 md:gap-12 py-7 border-b-2 border-line">
                <h3 className="font-display text-2xl md:text-[34px] leading-tight font-semibold">{title}</h3>
                <p className="text-haze text-lg leading-relaxed max-w-[52ch] md:pt-1.5">{body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-5 md:px-10 pb-20">
        <div className="max-w-[1320px] mx-auto rounded-[28px] bg-yolk text-night border-2 border-shade shadow-[6px_6px_0_#000] px-6 md:px-12 py-10 md:py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <h2 className="font-display text-3xl md:text-5xl font-semibold leading-tight max-w-[18ch]">Clear sky tonight? Find out in a second.</h2>
          <a href={`${import.meta.env.BASE_URL}app`} className="zbtn bg-night text-chalk text-base self-start md:self-auto">Open the sky map</a>
        </div>
      </section>

      <footer className="px-5 md:px-10 py-8 border-t-2 border-line text-sm text-haze">
        <div className="max-w-[1320px] mx-auto flex flex-wrap justify-between gap-3">
          <span>© {new Date().getFullYear()} Project Zenith</span>
          <span>Earth imagery: NASA Blue Marble and Black Marble. Positions from astronomy-engine. Weather from Open-Meteo.</span>
        </div>
      </footer>
    </div>
  );
}
