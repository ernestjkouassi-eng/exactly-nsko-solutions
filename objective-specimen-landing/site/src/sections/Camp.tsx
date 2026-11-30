import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Arrow } from '../components/HelixMark';
import { scrollToId } from '../lib/scroll';
import { reducedMotion } from '../lib/device';

const BASE = import.meta.env.BASE_URL;

export function Camp() {
  const sec = useRef<HTMLElement>(null);
  useEffect(() => {
    if (reducedMotion || !sec.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.camp-img', { scale: 1.12 }, { scale: 1.0, ease: 'none', scrollTrigger: { trigger: '.camp-frame', start: 'top bottom', end: 'bottom top', scrub: true } });
      gsap.from('.camp-title .q-line', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: '.camp-title', start: 'top 85%' } });
    }, sec);
    return () => ctx.revert();
  }, []);
  return (
    <section id="camp" ref={sec} className="camp light">
      <div className="camp-top">
        <div className="sec-label static dark">
          <span className="mono-label">007</span>
          <span className="mono-label">Camp</span>
        </div>
        <h2 className="camp-title">
          <span className="q-mask">
            <span className="q-line">CAMP 01.</span>
          </span>
          <span className="q-mask">
            <span className="q-line">
              <em>Done.</em>
            </span>
          </span>
        </h2>
      </div>
      <div className="camp-frame">
        <div className="camp-clip">
          <img className="camp-img no-save" src={BASE + 'media/camp01.jpg'} alt="Camp 01: eight members after the final session" loading="lazy" decoding="async" draggable={false} />
          <div className="camp-shade" />
        </div>
        <div className="camp-block">
          <span className="mono-label">CAMP 01 · COMPLETE</span>
          <span className="camp-block-n">08</span>
        </div>
        <div className="camp-vert mono-label">Camp 01 · Photographed on the last day</div>
      </div>
      <div className="camp-next">
        <div>
          <div className="camp-next-t">
            Camp 02. <em>By invitation.</em>
          </div>
          <div className="mono-label dark dim">Twenty-four places. Waitlist members are asked first.</div>
        </div>
        <button className="btn-cobalt" onClick={() => scrollToId('waitlist')}>
          <span>Request an invite</span>
          <span className="btn-arrow">
            <Arrow />
          </span>
        </button>
      </div>
    </section>
  );
}
