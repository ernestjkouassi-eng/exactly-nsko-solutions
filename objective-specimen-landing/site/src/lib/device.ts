const mq = (q: string) => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : false);

export const isMobile = mq('(max-width: 820px)') || mq('(pointer: coarse)');
export const isSmall = mq('(max-width: 560px)');
export const reducedMotion = mq('(prefers-reduced-motion: reduce)');

/** devicePixelRatio range per spec: capped at 1.5 on mobile. */
export const DPR: [number, number] = isMobile ? [1, 1.5] : [1, 2];

/** quality tier: 0 phone, 1 tablet / small laptop, 2 desktop */
export const tier = isSmall ? 0 : isMobile ? 1 : 2;
