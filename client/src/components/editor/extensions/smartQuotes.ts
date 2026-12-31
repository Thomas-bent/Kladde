import { Extension, InputRule, textInputRule } from '@tiptap/core';

export type SmartQuoteStyle = 'german' | 'guillemets';

export const SMART_QUOTE_PAIRS: Record<SmartQuoteStyle, { open: string; close: string }> = {
  german: { open: '„', close: '“' },
  guillemets: { open: '»', close: '«' }
};

export interface SmartQuotesOptions {
  enabled: boolean;
  style: SmartQuoteStyle;
}

export interface SmartQuotesStorage {
  enabled: boolean;
  style: SmartQuoteStyle;
}

function guardedTextInputRule(
  find: RegExp,
  getReplace: () => string,
  isEnabled: () => boolean
): InputRule {
  return new InputRule({
    find,
    handler: (props) => {
      if (!isEnabled()) return null;
      return textInputRule({ find, replace: getReplace() }).handler(props);
    }
  });
}

/**
 * TipTap-Erweiterung für deutsche typografische Anführungszeichen („…“ / »…«),
 * Gedankenstriche (-- → –) und Auslassungspunkte (... → …).
 *
 * Nutzt TipTaps InputRule-/textInputRule-Mechanismus, sodass normale Texteingabe,
 * Undo (Strg+Z) und nicht-destruktive Dekorationen unberührt bleiben.
 * Über `editor.storage.smartQuotes` zur Laufzeit umschaltbar.
 */
export const SmartQuotesExtension = Extension.create<SmartQuotesOptions, SmartQuotesStorage>({
  name: 'smartQuotes',

  addOptions() {
    return {
      enabled: true,
      style: 'german'
    };
  },

  addStorage() {
    return {
      enabled: this.options.enabled,
      style: this.options.style
    };
  },

  addInputRules() {
    const isEnabled = () => this.storage.enabled;
    const getOpenQuote = () => SMART_QUOTE_PAIRS[this.storage.style]?.open ?? '„';
    const getCloseQuote = () => SMART_QUOTE_PAIRS[this.storage.style]?.close ?? '“';

    return [
      // Öffnendes Anführungszeichen am Absatzanfang oder nach Leerzeichen/Klammer/Gedankenstrich
      guardedTextInputRule(/(?:^|[\s(\[{–—])(")$/, getOpenQuote, isEnabled),
      // Schließendes Anführungszeichen nach Wort oder Satzzeichen
      guardedTextInputRule(/[^\s(\[{–—](")$/, getCloseQuote, isEnabled),
      // Gedankenstrich (Halbgeviertstrich): -- → –
      guardedTextInputRule(/--$/, () => '–', isEnabled),
      // Auslassungspunkte (Ellipse): ... → …
      guardedTextInputRule(/\.\.\.$/, () => '…', isEnabled)
    ];
  }
});
