import { createApp } from './app.js';
import { ensureDemoProjectIfEmpty } from './services/demoProjectService.js';

const PORT = Number(process.env.PORT ?? 3001);

async function main() {
  try {
    const seeded = await ensureDemoProjectIfEmpty();
    if (seeded) {
      console.log(`[Kladde] Beispielprojekt angelegt: ${seeded.title} (${seeded.id})`);
    }
  } catch (err) {
    console.warn('[Kladde] Konnte Beispielprojekt nicht anlegen:', err);
  }

  const app = createApp();
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`[Kladde] Lokales Backend läuft auf http://127.0.0.1:${PORT}`);
  });
}

main();
