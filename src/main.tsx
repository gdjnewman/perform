import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { App } from './App';
import { ensureSeed, requestPersistentStorage } from './db/db';

// Register the service worker. Updates are applied only when you tap "Reload",
// so an update can never interrupt a workout in progress.
const updateSW = registerSW({
  onNeedRefresh() {
    window.dispatchEvent(new Event('perform:update'));
  },
});

async function boot() {
  try {
    await ensureSeed();
  } catch (e) {
    console.error('Seed failed', e);
  }
  void requestPersistentStorage();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App updateSW={updateSW} />
    </StrictMode>,
  );
}
void boot();
