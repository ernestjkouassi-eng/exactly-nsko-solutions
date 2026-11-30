import { useEffect, useRef, useState } from 'react';
import { DotMatrix } from '../components/DotMatrix';
import { HelixMark } from '../components/HelixMark';
import { useProgress } from '../lib/useProgress';
import { ease, lerp } from '../lib/math';
import { isMobile, isSmall } from '../lib/device';
import { unlockDemoIframe } from '../lib/passcode';

const DEMO_SRC = '/demo/objective-specimen-b9f04eec/';

export function AppShowcase() {
  const sec = useRef<HTMLElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const [load, setLoad] = useState(false);

  useEffect(() => {
    unlockDemoIframe();
    const el = sec.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setLoad(true), { rootMargin: '60% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useProgress(sec, {
    start: 'top bottom',
    end: 'bottom top',
    reducedValue: 0.55,
    onUpdate: (p) => {
      const e = ease(p, 0.15, 0.55);
      const rk = isSmall ? 0.45 : 1;
      if (phone.current) phone.current.style.transform = `rotateY(${(lerp(-26, -12, p) * rk).toFixed(2)}deg) rotateX(${lerp(10, 2, p).toFixed(2)}deg) rotateZ(${lerp(3, 0, p).toFixed(2)}deg)`;
      const s = isSmall ? 0.12 : 1;
      const sy = isSmall ? 0.35 : 1;
      const spec = [
        { x: -150, y: -170, z: 160, r: -6 },
        { x: 170, y: 10, z: 210, r: 5 },
        { x: -140, y: 190, z: 130, r: -3 },
      ];
      cards.current.forEach((c, i) => {
        if (!c) return;
        const k = ease(p, 0.12 + i * 0.07, 0.5 + i * 0.07);
        const sp = spec[i];
        c.style.transform = `translate3d(${(sp.x * k * s).toFixed(1)}px, ${(sp.y * k * sy).toFixed(1)}px, ${(sp.z * k * (isSmall ? 0.4 : 1)).toFixed(1)}px) rotateZ(${(sp.r * k).toFixed(2)}deg)`;
        c.style.opacity = String(Math.min(1, k * 3));
      });
      void e;
    },
  });

  return (
    <section id="app" ref={sec} className="app-sec">
      <div className="app-copy">
        <div className="sec-label static">
          <span className="mono-label">006</span>
          <span className="mono-label">The App</span>
        </div>
        <h2 className="title-xl">
          The members&rsquo; app.
          <br />
          <em>Coming soon.</em>
        </h2>
        <p className="mono-label dim app-kicker">{isMobile ? 'Live demo · tap inside the phone' : 'Live demo · try it inside the phone'}</p>
      </div>
      <div className="app-stage">
        <div className="app-blue" />
        <div className="phone-wrap">
          <div className="phone" ref={phone}>
            <div className="phone-body">
              <div className="phone-screen">
                {load ? <iframe title="The Objective Specimen members' app, live demo" src={DEMO_SRC} loading="lazy" allow="autoplay" /> : <div className="phone-placeholder" />}
              </div>
              <div className="phone-island" />
              <div className="phone-glare" />
            </div>
            <div className="ui-card k0" ref={(el) => void (cards.current[0] = el)}>
              <span className="mono-label">Specimen Score</span>
              <div className="score">
                <DotMatrix value="61" dot={6} color="#E9EAEC" glow />
                <span className="mono-label dim">/100 · +4 this week</span>
              </div>
              <div className="score-bar">
                <i style={{ width: '61%' }} />
              </div>
            </div>
            <div className="ui-card k1" ref={(el) => void (cards.current[1] = el)}>
              <span className="badge-c">
                <HelixMark size={18} a="#E9EAEC" b="#AAB2FF" />
              </span>
              <div>
                <div className="card-t">Verified by the founder</div>
                <span className="mono-label dim">Form check · Joba</span>
              </div>
            </div>
            <div className="ui-card k2" ref={(el) => void (cards.current[2] = el)}>
              <div className="card-t">Camp 02 · 19 spots</div>
              <div className="spots">
                {Array.from({ length: 24 }).map((_, i) => (
                  <i key={i} className={i < 5 ? 'taken' : ''} />
                ))}
              </div>
              <span className="mono-label dim">By invitation</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
