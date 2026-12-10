import { useEffect } from 'react';

/**
 * Fades `[data-reveal]` elements up as they scroll into view. Re-scans when
 * `key` changes so sections that render later (after data loads) join in.
 * Without IntersectionObserver nothing is hidden in the first place.
 */
export function useReveal(key: unknown) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    document.documentElement.classList.add('reveal-armed');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    document.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [key]);
}
