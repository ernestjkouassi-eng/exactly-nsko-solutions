import { lazy, Suspense, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Gate } from './components/Gate';
import { Grain, Protection } from './components/Overlays';
import { isUnlocked, unlockDemoIframe } from './lib/passcode';

// everything heavy (three.js, scenes, gsap, lenis) loads only after the passcode passes
const Site = lazy(() => import('./Site'));

export default function App() {
  const [open, setOpen] = useState(() => {
    const u = isUnlocked();
    if (u) unlockDemoIframe();
    return u;
  });
  return (
    <>
      {open && (
        <Suspense fallback={<div className="boot mono-label">Decoding…</div>}>
          <Site />
        </Suspense>
      )}
      <AnimatePresence>{!open && <Gate key="gate" onUnlock={() => setOpen(true)} />}</AnimatePresence>
      <Grain />
      <Protection />
    </>
  );
}
