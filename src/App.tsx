import { useCallback, useEffect, useState } from 'react';
import {
  applyColorScheme,
  getColorSchemeOverride,
  subscribeStorageChanges,
  type ColorSchemePreference,
} from './lib/colorScheme';
import { Header } from './components/Header';
import { ProjectHero } from './components/ProjectHero';
import { Footer } from './components/Footer';
import { StochasticEvaluator } from './components/StochasticEvaluator';

export function App() {
  const [exploreDemoNonce, setExploreDemoNonce] = useState(0);
  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>(() =>
    getColorSchemeOverride(),
  );

  useEffect(() => {
    applyColorScheme(colorScheme);
  }, [colorScheme]);

  useEffect(() => {
    return subscribeStorageChanges(() => {
      setColorScheme(getColorSchemeOverride());
    });
  }, []);

  const handleToggleColorScheme = useCallback(() => {
    const currentlyDark =
      colorScheme === 'dark' ||
      (colorScheme === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    const next: ColorSchemePreference = currentlyDark ? 'light' : 'dark';
    applyColorScheme(next);
    setColorScheme(next);
  }, [colorScheme]);

  const handleExploreDemo = useCallback(() => {
    setExploreDemoNonce((n) => n + 1);
  }, []);

  return (
    <div
      id="top"
      className="flex min-h-screen flex-col bg-[var(--sq-surface-primary)] text-[var(--sq-content-primary)]"
    >
      <Header colorScheme={colorScheme} onToggleColorScheme={handleToggleColorScheme} />

      <main className="mx-auto w-full max-w-7xl flex-1 min-w-0 px-4 py-6 sm:px-6">
        <ProjectHero onExploreDemo={handleExploreDemo} />
        <StochasticEvaluator exploreDemoNonce={exploreDemoNonce} />
      </main>

      <Footer />
    </div>
  );
}

export default App;
