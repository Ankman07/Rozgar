import { useEffect, useRef } from 'react';
import styles from './portrait.module.css';

// A brief gust on a new shot. Each mote travels through depth at its own speed.
// The hero stays still after the exposure, even when the tab is left open.
export default function CinemaAir() {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!reduced || reduced.matches || !window.requestAnimationFrame) return;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    const width = node.clientWidth;
    const height = node.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    node.width = width * ratio;
    node.height = height * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    const motes = Array.from({ length: Math.min(86, Math.ceil(width / 10)) }, () => ({
      x: (Math.random() - .6) * width, y: (Math.random() - .25) * height,
      speed: 44 + 110 * Math.random(), depth: .7 + Math.random() * 1.7,
      delay: 1.7 * Math.random(), phase: Math.random() * Math.PI * 2
    }));
    const start = performance.now();
    let request;
    const stop = () => {
      cancelAnimationFrame(request);
      ctx.clearRect(0, 0, width, height);
    };
    function draw(now) {
      const t = (now - start) / 1000;
      if (t >= 4.8 || reduced.matches || document.hidden) return stop();
      ctx.clearRect(0, 0, width, height);
      for (const m of motes) {
        const age = t - m.delay;
        if (age <= 0 || age >= 3.1) continue;
        const perspective = 1 / (m.depth - age * .06);
        const velocity = m.speed * perspective;
        const x = width * .55 + m.x * perspective + age * velocity * .6;
        const y = height * .55 + (m.y + 9 * age ** 2) * perspective - age * velocity;
        const light = Math.sin(age * Math.PI / 3.1) * (.65 + .3 * Math.cos(m.phase + 8 * age));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - velocity * .033, y + velocity * .044);
        ctx.globalAlpha = light * .33;
        ctx.strokeStyle = '#ff6519';
        ctx.lineWidth = perspective * 4;
        ctx.stroke();
        ctx.globalAlpha = light;
        ctx.strokeStyle = '#ffe3a8';
        ctx.lineWidth = perspective * 1.5;
        ctx.stroke();
      }
      request = requestAnimationFrame(draw);
    }
    request = requestAnimationFrame(draw);
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', stop);
    };
  }, []);
  return <canvas ref={ref} className={styles.air} />;
}
