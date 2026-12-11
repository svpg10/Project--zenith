import {StrictMode, lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import Landing from './Landing.tsx';
import { ObserverProvider } from './context/ObserverContext.tsx';
import './index.css';

// The dashboard (Leaflet, the sky chart) loads only when someone opens it
const App = lazy(() => import('./App.tsx'));

function NotFound() {
  return (
    <main className="min-h-screen grid place-items-center px-6 text-center">
      <div>
        <h1 className="font-display text-5xl font-semibold">Nothing up here</h1>
        <p className="mt-3 text-haze">That page doesn’t exist.</p>
        <a href={BASE} className="zbtn zbtn-yolk mt-6">Back to Zenith</a>
      </div>
    </main>
  );
}

const BASE = import.meta.env.BASE_URL; // '/' locally, '/Project--zenith/' on GitHub Pages
const path = ('/' + window.location.pathname.slice(BASE.length)).replace(/\/+$/, '') || '/';

// Every new visit starts on the landing page; once there, the map stays open across reloads in this tab
if (path === '/') sessionStorage.setItem('zenith-entered', '1');
if (path === '/app' && !sessionStorage.getItem('zenith-entered')) window.location.replace(BASE);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {path === '/' ? (
      <Landing />
    ) : path === '/app' ? (
      <ObserverProvider>
        <Suspense fallback={<div className="min-h-screen grid place-items-center text-haze">Loading the sky…</div>}>
          <App />
        </Suspense>
      </ObserverProvider>
    ) : (
      <NotFound />
    )}
  </StrictMode>,
);
