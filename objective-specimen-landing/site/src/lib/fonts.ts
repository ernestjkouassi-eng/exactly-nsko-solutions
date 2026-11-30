import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource/unbounded/latin-300.css';
import '@fontsource/unbounded/latin-500.css';
import '@fontsource/unbounded/latin-700.css';
import '@fontsource/geist-mono/latin-400.css';
import '@fontsource/geist-mono/latin-500.css';

export const SERIF = '"Instrument Serif", "Times New Roman", serif';
export const WIDE = '"Unbounded", "Arial Black", sans-serif';
export const MONO = '"Geist Mono", ui-monospace, monospace';

let ready: Promise<void> | null = null;
/** Resolves once the three brand faces are usable in <canvas>. */
export function fontsReady(): Promise<void> {
  if (ready) return ready;
  const f = document.fonts;
  if (!f || !f.load) return (ready = Promise.resolve());
  ready = Promise.all([
    f.load('400 64px "Instrument Serif"'),
    f.load('italic 400 64px "Instrument Serif"'),
    f.load('300 32px "Unbounded"'),
    f.load('500 32px "Unbounded"'),
    f.load('700 32px "Unbounded"'),
    f.load('400 20px "Geist Mono"'),
    f.load('500 20px "Geist Mono"'),
  ])
    .then(() => undefined)
    .catch(() => undefined);
  return ready;
}
