import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setLenis } from './lib/scroll';
import { reducedMotion, isMobile } from './lib/device';
import { Hero } from './sections/Hero';
import { Ascent } from './sections/Ascent';
import { Founder } from './sections/Founder';
import { Born } from './sections/Born';
import { Products } from './sections/Products';
import { AppShowcase } from './sections/AppShowcase';
import { Camp } from './sections/Camp';
import { Waitlist } from './sections/Waitlist';
import { Footer, MobilePill, Nav } from './sections/Footer';

gsap.registerPlugin(ScrollTrigger);

export default function Site() {
  useEffect(() => {
    if (reducedMotion) {
      document.documentElement.classList.add('reduced');
      return;
    }
    const lenis = new Lenis({ lerp: isMobile ? 0.14 : 0.09, smoothWheel: true, syncTouch: false });
    setLenis(lenis);
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const r = () => ScrollTrigger.refresh();
    window.addEventListener('load', r);
    const id = window.setTimeout(r, 600);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
      window.removeEventListener('load', r);
      window.clearTimeout(id);
    };
  }, []);

  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Ascent />
        <Founder />
        <Born />
        <Products />
        <AppShowcase />
        <Camp />
        <Waitlist />
      </main>
      <Footer />
      <MobilePill />
    </>
  );
}
