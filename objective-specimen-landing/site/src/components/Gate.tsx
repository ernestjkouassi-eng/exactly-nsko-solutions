import { useCallback, useEffect, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { DotMatrix } from './DotMatrix';
import { HelixMark } from './HelixMark';
import { LANDING_PASSCODE, rememberUnlock } from '../lib/passcode';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'];

/** 4-digit passcode screen with a dot-matrix readout. Shown before anything heavy loads. */
export function Gate({ onUnlock }: { onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'wrong' | 'ok'>('idle');
  const shake = useAnimationControls();

  const press = useCallback(
    (k: string) => {
      if (state === 'ok') return;
      setState('idle');
      if (k === 'del') return setCode((c) => c.slice(0, -1));
      if (k === 'clr') return setCode('');
      setCode((c) => (c.length >= LANDING_PASSCODE.length ? c : c + k));
    },
    [state],
  );

  useEffect(() => {
    if (code.length < LANDING_PASSCODE.length) return;
    if (code === LANDING_PASSCODE) {
      setState('ok');
      rememberUnlock();
      const t = window.setTimeout(onUnlock, 700);
      return () => window.clearTimeout(t);
    }
    setState('wrong');
    try {
      navigator.vibrate?.(60);
    } catch {
      /* ignore */
    }
    shake
      .start({ x: 24, transition: { duration: 0.04 } })
      .then(() => shake.start({ x: 0, transition: { type: 'spring', stiffness: 1400, damping: 9, mass: 0.6 } }))
      .then(() => setCode(''));
  }, [code, onUnlock, shake]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Escape') press('clr');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  const lit = state === 'wrong' ? '#4D5BFF' : '#E9EAEC';

  return (
    <motion.div className="gate" exit={{ opacity: 0, scale: 1.03, filter: 'blur(10px)' }} transition={{ duration: 0.6 }}>
      <div className="gate-glow" />
      <div className="gate-inner">
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 110, damping: 20 }} className="gate-head">
          <HelixMark size={44} />
          <div className="gate-word">THE OBJECTIVE SPECIMEN</div>
          <div className="mono-label">Private preview · Enter passcode</div>
        </motion.div>

        <motion.div animate={shake} className="gate-display" aria-live="polite" aria-label={`${code.length} of 4 digits entered`}>
          <span className="gate-corner tl" />
          <span className="gate-corner br" />
          <div className="gate-cells">
            {Array.from({ length: LANDING_PASSCODE.length }).map((_, i) => {
              const filled = i < code.length;
              return (
                <div key={i} className={'gate-cell' + (filled ? ' on' : '') + (state === 'wrong' ? ' bad' : '') + (state === 'ok' ? ' ok' : '')}>
                  <DotMatrix value={filled ? '8' : '-'} dot={7} color={filled ? lit : '#AAB2FF'} dim={filled ? 0.9 : 0.14} glow={filled} label={filled ? 'digit entered' : 'empty'} />
                </div>
              );
            })}
          </div>
          <div className="gate-status mono-label">{state === 'wrong' ? 'Access denied · try again' : state === 'ok' ? 'Access granted' : 'Awaiting code'}</div>
        </motion.div>

        <div className="gate-pad">
          {KEYS.map((k) => (
            <motion.button
              key={k}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 600, damping: 30 }}
              onClick={() => press(k)}
              aria-label={k === 'del' ? 'Delete' : k === 'clr' ? 'Clear' : k}
              data-key={k}
              className={'gate-key' + (k === 'del' || k === 'clr' ? ' fn' : '')}
            >
              {k === 'del' ? (
                <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden>
                  <path d="M8 1h16v16H8L1 9z" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M12 5.5l7 7M19 5.5l-7 7" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              ) : k === 'clr' ? (
                'CLR'
              ) : (
                k
              )}
            </motion.button>
          ))}
        </div>
        <div className="gate-foot mono-label">NSKO Solutions · Confidential preview</div>
      </div>
    </motion.div>
  );
}
