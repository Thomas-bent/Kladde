import type { LanguageToolMatch } from '@kladde/shared';
import { loadSettings } from './settingsService.js';

export async function checkWithLanguageTool(
  text: string,
  languageOverride?: string
): Promise<LanguageToolMatch[]> {
  const settings = await loadSettings();

  if (!settings.languageTool.enabled) {
    throw Object.assign(
      new Error('LanguageTool ist in den Programmeinstellungen deaktiviert.'),
      { status: 403 }
    );
  }

  if (!settings.languageTool.apiUrl) {
    throw Object.assign(
      new Error('Keine LanguageTool-URL in den Programmeinstellungen hinterlegt.'),
      { status: 400 }
    );
  }

  const params = new URLSearchParams();
  params.set('text', text);
  params.set('language', languageOverride || settings.languageTool.language || 'de-DE');

  let response: Response;
  try {
    response = await fetch(settings.languageTool.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
      signal: AbortSignal.timeout(12000)
    });
  } catch (err) {
    throw Object.assign(
      new Error(
        `LanguageTool-Server nicht erreichbar (${settings.languageTool.apiUrl}): ${err instanceof Error ? err.message : String(err)}`
      ),
      { status: 502 }
    );
  }

  if (!response.ok) {
    throw Object.assign(
      new Error(`LanguageTool-Antwortfehler (HTTP ${response.status}).`),
      { status: 502 }
    );
  }

  const data = (await response.json()) as {
    matches?: {
      offset: number;
      length: number;
      message: string;
      shortMessage?: string;
      replacements?: { value: string }[];
      rule?: { id?: string; category?: { name?: string } };
    }[];
  };

  return (data.matches ?? []).map((m) => ({
    offset: m.offset,
    length: m.length,
    message: m.message,
    shortMessage: m.shortMessage ?? '',
    replacements: (m.replacements ?? []).slice(0, 5).map((r) => r.value),
    ruleId: m.rule?.id ?? 'unknown',
    category: m.rule?.category?.name ?? 'Grammatik'
  }));
}
