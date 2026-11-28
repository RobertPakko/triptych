import { useState } from 'react';
import { ActionIcon, Loader, Text, Tooltip } from '@mantine/core';
import { IconArrowsMaximize } from '@tabler/icons-react';
import { thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import classes from './ArtworkTile.module.css';

interface Props {
  work: Work;
  index: number;
  /** Show the title/year caption (only after the round is answered). */
  revealed: boolean;
  onExpand: () => void;
  className?: string;
}

export function ArtworkTile({ work, index, revealed, onExpand, className }: Props) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const src = thumb(work.image, 1280);
  const loaded = loadedSrc === src;

  return (
    <figure className={`${classes.tile} ${className ?? ''}`}>
      <button type="button" className={classes.frame} onClick={onExpand} aria-label={`Expand artwork ${index + 1}`}>
        {!loaded && <Loader color="gray.5" size="sm" className={classes.loader} />}
        <img
          key={src}
          src={src}
          alt={revealed ? work.title : `Artwork ${index + 1}`}
          className={classes.image}
          data-loaded={loaded || undefined}
          onLoad={() => setLoadedSrc(src)}
          draggable={false}
        />
      </button>
      <Tooltip label="View full detail">
        <ActionIcon variant="filled" color="dark" radius="xl" size="lg" className={classes.expand} onClick={onExpand} aria-label="View full detail">
          <IconArrowsMaximize size={18} />
        </ActionIcon>
      </Tooltip>
      {revealed && (
        <figcaption className={classes.caption}>
          <Text fz="sm" fw={600} lineClamp={1} c="white">
            {work.title}
            {work.year && <Text span fw={400} c="gray.4">{`, ${work.year}`}</Text>}
          </Text>
        </figcaption>
      )}
    </figure>
  );
}
