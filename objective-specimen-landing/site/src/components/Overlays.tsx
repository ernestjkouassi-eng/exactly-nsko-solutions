import { useEffect, useMemo } from 'react';

/** Watermark tile, diagonal, as an SVG data URI (img-src data: is allowed by the CSP). */
function watermarkTile() {
  const t = 'NSKO SOLUTIONS · PREVIEW · NOT FOR USE';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='460' height='300'><g transform='rotate(-28 230 150)' fill='#E9EAEC' font-family='monospace' font-size='15' letter-spacing='3'><text x='-40' y='110'>${t}</text><text x='190' y='260'>${t}</text></g></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

/** NSKO protection: top-most watermark layer + corner badge + no right-click / drag on media. */
export function Protection() {
  const bg = useMemo(watermarkTile, []);
  useEffect(() => {
    const isMedia = (el: EventTarget | null) => el instanceof Element && !!el.closest('img, video, canvas, .no-save');
    const ctx = (e: MouseEvent) => isMedia(e.target) && e.preventDefault();
    const drag = (e: DragEvent) => isMedia(e.target) && e.preventDefault();
    document.addEventListener('contextmenu', ctx);
    document.addEventListener('dragstart', drag);
    return () => {
      document.removeEventListener('contextmenu', ctx);
      document.removeEventListener('dragstart', drag);
    };
  }, []);
  return (
    <>
      <div className="wm-layer" style={{ backgroundImage: bg }} aria-hidden />
      <div className="wm-badge" aria-hidden>
        <span>NSKO SOLUTIONS</span>
        <span>CONFIDENTIAL PREVIEW</span>
      </div>
    </>
  );
}

/** film grain (canvas-generated tile, animated by transform only) + vignette */
export function Grain() {
  const url = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }, []);
  return (
    <>
      <div className="grain" style={{ backgroundImage: `url(${url})` }} aria-hidden />
      <div className="vignette" aria-hidden />
    </>
  );
}
