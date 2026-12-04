import { useState } from 'react';
import { ActionIcon, Loader, Text, Tooltip } from '@mantine/core';
import { IconArrowsMaximize } from '@tabler/icons-react';
import { formatYear, thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import classes from './ArtworkTile.module.css';

interface Props {
  work: Work;
  index: number;
  onExpand: () => void;
  className?: string;
}

export function ArtworkTile({ work, index, onExpand, className }: Props) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const src = thumb(work.image, 1280);
  const loaded = loadedSrc === src;

  return (
    <figure className={`${classes.tile} ${className ?? ''}`}>
      <button type="button" className={classes.frame} onClick={onExpand} aria-label={`Expand artwork ${index + 1}: ${work.title}`}>
        {!loaded && <Loader color="gray.5" size="sm" className={classes.loader} />}
        <img
          key={src}
          data-work={work.id}
          src={src}
          alt={work.title}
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
      {/* Title and year are a clue, shown from the start. The Commons link (whose file name often
          names the artist) waits for the reveal; see ArtworkViewer and RoundReveal. */}
      <figcaption className={classes.caption}>
        <Text fz="sm" fw={600} lineClamp={1} c="white">
          {work.title}
          {work.year && <Text span fw={400} c="gray.4">{`, ${formatYear(work.year)}`}</Text>}
        </Text>
      </figcaption>
    </figure>
  );
}
