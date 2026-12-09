import { useRef, useState } from 'react';
import { UnstyledButton } from '@mantine/core';
import type { Work } from '../game/types';
import { ArtworkTile } from './ArtworkTile';
import classes from './WorkGallery.module.css';

interface Props {
  works: Work[];
  onExpand: (work: Work) => void;
  /** Whether the round is answered, which shows each work's year. */
  revealed: boolean;
  /** Per-tile class, used on desktop to place each tile in the board grid. */
  tileClassNames: string[];
}

/**
 * The round's three works. On phones this is a swipeable carousel with equal-size slides
 * (neighbours peek in at the edges) and dots below; on desktop the wrappers vanish
 * (`display: contents`) and the tiles sit directly in the board grid.
 * Remount it (via `key`) when the round changes so it starts back on the first work.
 */
export function WorkGallery({ works, onExpand, revealed, tileClassNames }: Props) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const onScroll = () => {
    const strip = stripRef.current;
    if (!strip) return;
    const center = strip.scrollLeft + strip.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(strip.children).forEach((el, i) => {
      const slide = el as HTMLElement;
      const dist = Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    setActive(best);
  };

  const goTo = (i: number) => {
    const slide = stripRef.current?.children[i] as HTMLElement | undefined;
    slide?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };

  return (
    <div className={classes.gallery}>
      <div ref={stripRef} className={classes.strip} onScroll={onScroll}>
        {works.map((w, i) => (
          <ArtworkTile
            key={w.id}
            work={w}
            index={i}
            revealed={revealed}
            onExpand={() => onExpand(w)}
            className={`${classes.slide} ${tileClassNames[i] ?? ''}`}
          />
        ))}
      </div>
      <div className={classes.dots}>
        {works.map((w, i) => (
          <UnstyledButton
            key={w.id}
            className={classes.dotButton}
            onClick={() => goTo(i)}
            aria-label={`Show work ${i + 1} of ${works.length}`}
            aria-current={i === active || undefined}
          >
            <span className={classes.dot} data-active={i === active || undefined} />
          </UnstyledButton>
        ))}
      </div>
    </div>
  );
}
