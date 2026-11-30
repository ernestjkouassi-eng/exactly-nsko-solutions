import { useEffect, useState } from 'react';
import { HelixMark } from '../components/HelixMark';
import { scrollToId } from '../lib/scroll';

export function Footer() {
  return (
    <footer className="footer">
      <div className="foot-top">
        <HelixMark size={64} />
        <div className="foot-word">THE OBJECTIVE SPECIMEN</div>
        <div className="foot-promise">Where boys become men.</div>
      </div>
      <div className="foot-row">
        <a className="foot-ig" href="https://instagram.com/objectivespecimen" target="_blank" rel="noopener noreferrer">
          <span className="mono-label">Instagram</span>
          <span>@objectivespecimen</span>
        </a>
        <span className="mono-label">Launching Q4 2026</span>
      </div>
      <p className="foot-legal mono-label">© 2026 NSKO Solutions. Concept preview for The Objective Specimen. Not licensed for use.</p>
    </footer>
  );
}

/** mobile: sticky cobalt pill once past the hero, hidden over the waitlist */
export function MobilePill() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const y = window.scrollY;
      const wl = document.getElementById('waitlist');
      const r = wl?.getBoundingClientRect();
      const overWl = r ? r.top < window.innerHeight * 0.85 && r.bottom > 0 : false;
      const hero = document.getElementById('top');
      const heroEnd = hero ? hero.offsetTop + hero.offsetHeight - window.innerHeight * 0.6 : window.innerHeight;
      setShow(y > heroEnd && !overWl);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', on, { passive: true });
    check();
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <button className={'pill' + (show ? ' on' : '')} onClick={() => scrollToId('waitlist')} tabIndex={show ? 0 : -1} aria-hidden={!show}>
      Join waitlist <span aria-hidden>→</span>
    </button>
  );
}

export function Nav() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const stack = document.elementsFromPoint(24, 30);
      setLight(stack.some((el) => el.closest('.light')));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    const iv = window.setInterval(on, 400);
    check();
    return () => {
      window.clearInterval(iv);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, []);
  return (
    <header className={'nav' + (light ? ' on-light' : '')}>
      <button className="nav-word" onClick={() => scrollToId('top')} aria-label="The Objective Specimen, back to top">
        <HelixMark size={24} />
        <span>THE OBJECTIVE SPECIMEN</span>
      </button>
    </header>
  );
}
