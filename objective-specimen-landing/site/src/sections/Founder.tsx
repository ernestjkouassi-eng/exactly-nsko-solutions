import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { onPlayFilm } from '../lib/scroll';
import { reducedMotion } from '../lib/device';

const BASE = import.meta.env.BASE_URL;

export function Founder() {
  const sec = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => undefined);
        else v.pause();
      },
      { threshold: 0.15 },
    );
    io.observe(v);
    const off = onPlayFilm(() => {
      v.muted = false;
      setMuted(false);
      v.currentTime = 0;
      v.play().catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => undefined);
      });
    });
    return () => {
      io.disconnect();
      off();
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || !sec.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(block.current, { yPercent: 14, xPercent: -4 }, { yPercent: -10, xPercent: 4, ease: 'none', scrollTrigger: { trigger: sec.current, start: 'top bottom', end: 'bottom top', scrub: true } });
      gsap.fromTo('.founder-frame', { yPercent: 6 }, { yPercent: -6, ease: 'none', scrollTrigger: { trigger: sec.current, start: 'top bottom', end: 'bottom top', scrub: true } });
      gsap.from('.founder-quote .q-line', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: '.founder-quote', start: 'top 80%' } });
    }, sec);
    return () => ctx.revert();
  }, []);

  const toggle = () => {
    const v = vid.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (v.paused) v.play().catch(() => undefined);
  };

  return (
    <section id="founder" ref={sec} className="founder">
      <div className="sec-label static">
        <span className="mono-label">003</span>
        <span className="mono-label">The Founder</span>
      </div>
      <div className="founder-grid">
        <div className="founder-media">
          <div className="founder-block" ref={block} />
          <div className="founder-frame">
            <video ref={vid} className="no-save" muted loop playsInline autoPlay preload="metadata" poster={BASE + 'media/founder.jpg'} disablePictureInPicture controlsList="nodownload noplaybackrate" tabIndex={-1}>
              <source src={BASE + 'media/founder.webm'} type="video/webm" />
              <source src={BASE + 'media/founder.mp4'} type="video/mp4" />
            </video>
            <div className="frame-sheen" />
            <button className={'sound-btn' + (muted ? '' : ' on')} onClick={toggle} aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
              <span className="bars" aria-hidden>
                <i />
                <i />
                <i />
                <i />
              </span>
              <span>{muted ? 'Sound off' : 'Sound on'}</span>
            </button>
            <div className="frame-tag mono-label">REC · 00:10.8</div>
          </div>
        </div>
        <div className="founder-copy">
          <div className="index-big">003</div>
          <blockquote className="founder-quote">
            <span className="q-mask">
              <span className="q-line">Discipline is the</span>
            </span>
            <span className="q-mask">
              <span className="q-line">
                <em>only shortcut.</em>
              </span>
            </span>
          </blockquote>
          <div className="founder-sig">
            <span className="sig-rule" />
            <span className="mono-label">JOBA · FOUNDER</span>
            <span className="mono-label dim">@objectivespecimen</span>
          </div>
        </div>
      </div>
    </section>
  );
}
