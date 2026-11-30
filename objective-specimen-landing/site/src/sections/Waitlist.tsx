import { lazy, Suspense, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Stage } from '../three/Stage';
import { Arrow } from '../components/HelixMark';
import { DotMatrix } from '../components/DotMatrix';
import { friendlyError, joinWaitlist, pad3 } from '../lib/waitlist';

const GlowHelixScene = lazy(() => import('../three/GlowHelixScene'));

type S = { k: 'idle' } | { k: 'busy' } | { k: 'done'; n: number; existing?: boolean } | { k: 'err'; msg: string };

export function Waitlist() {
  const [email, setEmail] = useState('');
  const [hp, setHp] = useState('');
  const [s, setS] = useState<S>({ k: 'idle' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (s.k === 'busy') return;
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setS({ k: 'err', msg: 'That email doesn’t look right. Check it and try again.' });
    setS({ k: 'busy' });
    const r = await joinWaitlist(v, hp);
    if (r.ok) setS({ k: 'done', n: r.specimen_no, existing: r.existing });
    else setS({ k: 'err', msg: friendlyError(r.error) });
  };

  return (
    <section id="waitlist" className="waitlist">
      <Stage className="wl-canvas" camera={{ fov: 35, position: [0, 0, 9] }}>
        <Suspense fallback={null}>
          <GlowHelixScene />
        </Suspense>
      </Stage>
      <div className="wl-inner">
        <div className="sec-label static">
          <span className="mono-label">008</span>
          <span className="mono-label">The List</span>
        </div>
        <h2 className="wl-title">
          Be first.
          <br />
          <em>Or be told.</em>
        </h2>
        <AnimatePresence mode="wait">
          {s.k === 'done' ? (
            <motion.div key="done" className="wl-done" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 140, damping: 20 }} role="status">
              <div className="mono-label">{s.existing ? 'Already on the list' : 'Access requested'}</div>
              <p className="wl-done-t">
                You&rsquo;re on the list. Specimen Nº {pad3(s.n)}
              </p>
              <div className="wl-no">
                <DotMatrix value={pad3(s.n)} dot={9} color="#E9EAEC" glow label={`Specimen number ${pad3(s.n)}`} />
              </div>
              <div className="mono-label dim">We&rsquo;ll be in touch before launch. Q4 2026.</div>
            </motion.div>
          ) : (
            <motion.form key="form" className="wl-form" onSubmit={submit} noValidate exit={{ opacity: 0, y: -10 }}>
              <label className="wl-field">
                <span className="mono-label">Email</span>
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (s.k === 'err') setS({ k: 'idle' });
                  }}
                  aria-invalid={s.k === 'err'}
                  aria-describedby="wl-msg"
                  required
                />
              </label>
              <div className="hp" aria-hidden>
                <label>
                  Company
                  <input type="text" name="company" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
                </label>
              </div>
              <button className="btn-cobalt big" type="submit" disabled={s.k === 'busy'}>
                <span>{s.k === 'busy' ? 'Requesting…' : 'Request access'}</span>
                <span className="btn-arrow">
                  <Arrow />
                </span>
              </button>
              <p id="wl-msg" className={'wl-msg' + (s.k === 'err' ? ' err' : '')} role={s.k === 'err' ? 'alert' : undefined}>
                {s.k === 'err' ? s.msg : 'One email. No spam. Members hear first.'}
              </p>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
