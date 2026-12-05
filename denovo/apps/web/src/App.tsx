import { UiProvider } from '@denovo/ui';
import { RouterProvider } from '@tanstack/react-router';
import { router } from './router';
import { usePrefs } from './state/prefs';

export function App() {
  const theme = usePrefs((s) => s.theme);
  const density = usePrefs((s) => s.density);
  return (
    <UiProvider theme={theme} density={density}>
      <RouterProvider router={router} />
    </UiProvider>
  );
}
