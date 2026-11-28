import '@mantine/core/styles.css';
import './global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { HashRouter, Route, Routes } from 'react-router';
import { theme } from './theme';
import { HomePage } from './pages/HomePage';
import { GamePage } from './pages/GamePage';

// HashRouter keeps deep links working on any static host without rewrite rules.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <HashRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/play" element={<GamePage />} />
          <Route path="/play/:date" element={<GamePage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </HashRouter>
    </MantineProvider>
  </StrictMode>,
);
