import { lazy, Suspense, useRef } from 'react';
import { Stage } from '../three/Stage';
import { useProgress } from '../lib/useProgress';
import { Arrow } from '../components/HelixMark';
import { scrollToId } from '../lib/scroll';

const ProductsScene = lazy(() => import('../three/ProductsScene'));

const ITEMS = [
  { n: '001', name: 'ENCODE', kind: 'Creatine', note: 'Matte black · 300 g' },
  { n: '002', name: 'SPECIMEN', kind: 'Daily Capsules', note: 'Stacked pair · 60 caps' },
  { n: '003', name: 'SHRED', kind: 'Thermogenic', note: 'Graphite · 240 g' },
];

export function Products() {
  const sec = useRef<HTMLElement>(null);
  const s0 = useRef<HTMLDivElement>(null);
  const s1 = useRef<HTMLDivElement>(null);
  const s2 = useRef<HTMLDivElement>(null);
  const slots = [s0, s1, s2];
  const progress = useProgress(sec, { start: 'top bottom', end: 'bottom top', reducedValue: 0.3 });
  return (
    <section id="products" ref={sec} className="products light">
      <div className="prod-head">
        <div className="sec-label static dark">
          <span className="mono-label">005</span>
          <span className="mono-label">The Products</span>
        </div>
        <h2 className="title-xl">
          Members first.
          <br />
          <em>Coming soon.</em>
        </h2>
        <p className="mono-label dark prod-kicker">Three formulas. Released to members before anyone else.</p>
      </div>
      <div className="prod-grid">
        {ITEMS.map((it, i) => (
          <article key={it.n} className={'prod-card c' + i}>
            <div className="prod-index">{it.n}</div>
            <div className="prod-block">
              <span className="block-sheen" />
            </div>
            <div className="prod-shadow" />
            <div className="prod-slot" ref={slots[i]} />
            <div className="prod-meta">
              <div className="prod-name">{it.name}</div>
              <div className="mono-label">{it.kind}</div>
              <div className="mono-label dim">{it.note}</div>
            </div>
            <button className="sq-btn" aria-label={`Get ${it.name} first: join the waitlist`} onClick={() => scrollToId('waitlist')}>
              <Arrow />
            </button>
            <div className="prod-soon mono-label">Coming soon</div>
          </article>
        ))}
      </div>
      <Stage className="prod-canvas" watch={sec} mountMargin="80% 0px" activeMargin="0px" camera={{ fov: 30, position: [0, 0, 6] }}>
        <Suspense fallback={null}>
          <ProductsScene slots={slots} progress={progress} />
        </Suspense>
      </Stage>
    </section>
  );
}
