import '@mantine/core/styles.css';
import './global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { HashRouter, Route, Routes } from 'react-router';
import { theme } from './theme';
import { HomePage } from './pages/HomePage';
import { GamePage } from './pages/GamePage';
import { ArchivePage } from './pages/ArchivePage';
import { StatsPage } from './pages/StatsPage';
import { AboutPage } from './pages/AboutPage';
import { LearnRedirect, MuseumPage } from './pages/MuseumPage';
import { registerServiceWorker } from './serviceWorker';

// HashRouter keeps deep links working on any static host without rewrite rules. Navigations
// render synchronously (no startTransition), so a painting can zoom into a viewer (see morph.ts).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <HashRouter useTransitions={false}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/play" element={<GamePage />} />
          <Route path="/play/:date" element={<GamePage />} />
          <Route path="/archive" element={<ArchivePage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/museum" element={<MuseumPage />} />
          <Route path="/museum/:room" element={<MuseumPage />} />
          <Route path="/museum/:room/:slug" element={<MuseumPage />} />
          {/* The museum used to be the Learn page. */}
          <Route path="/learn" element={<LearnRedirect />} />
          <Route path="/learn/:slug" element={<LearnRedirect />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </HashRouter>
    </MantineProvider>
  </StrictMode>,
);

registerServiceWorker();
