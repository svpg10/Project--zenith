import { Body, Observer, Equator, Horizon, Illumination, SearchRiseSet } from 'astronomy-engine';
import { DEFAULT_STAR_CATALOG } from './starCatalog';

export interface SkyPoint { id: string; name: string; alt: number; az: number; mag: number; color?: string }

const BODIES: { body: Body; id: string; name: string; color: string }[] = [
  { body: Body.Sun, id: 'sun', name: 'Sun', color: '#ffc23d' },
  { body: Body.Moon, id: 'moon', name: 'Moon', color: '#f4eedf' },
  { body: Body.Mercury, id: 'mercury', name: 'Mercury', color: '#c9b8a6' },
  { body: Body.Venus, id: 'venus', name: 'Venus', color: '#ffe3a3' },
  { body: Body.Mars, id: 'mars', name: 'Mars', color: '#ff6f59' },
  { body: Body.Jupiter, id: 'jupiter', name: 'Jupiter', color: '#e8b77a' },
  { body: Body.Saturn, id: 'saturn', name: 'Saturn', color: '#f2d892' },
];

/** Real alt/az for the Sun, Moon, naked-eye planets and the catalog's bright stars. */
export function computeSky(lat: number, lng: number, elevationM: number, date: Date) {
  const obs = new Observer(lat, lng, elevationM);
  const bodies: SkyPoint[] = BODIES.map(({ body, id, name, color }) => {
    const eq = Equator(body, date, obs, true, true);
    const hor = Horizon(date, obs, eq.ra, eq.dec, 'normal');
    return { id, name, color, alt: hor.altitude, az: hor.azimuth, mag: Illumination(body, date).mag };
  });
  // shortcut: catalog RA/Dec are J2000, so stars sit up to ~0.4° off today's position; fine for a chart
  const stars: SkyPoint[] = DEFAULT_STAR_CATALOG.stars.map((s) => {
    const hor = Horizon(date, obs, s.ra, s.dec, 'normal');
    return { id: s.id, name: s.name, alt: hor.altitude, az: hor.azimuth, mag: s.magnitude };
  });
  const moonLit = Math.round(Illumination(Body.Moon, date).phase_fraction * 100);
  const next = (dir: 1 | -1) => SearchRiseSet(Body.Sun, obs, dir, date, 1)?.date ?? null;
  return { bodies, stars, moonLit, nextSunrise: next(1), nextSunset: next(-1) };
}

/** Planisphere projection: zenith at the centre, horizon at radius r, north up, east right (matches the app's sky chart). */
export function project(alt: number, az: number, r: number) {
  const rr = (r * (90 - alt)) / 90;
  const a = (az * Math.PI) / 180;
  return { x: rr * Math.sin(a), y: -rr * Math.cos(a) };
}
