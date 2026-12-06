import { useState } from 'react';
import { ActionIcon, Loader, Text, Tooltip } from '@mantine/core';
import { IconArrowsMaximize } from '@tabler/icons-react';
import { formatYear, thumb } from '../game/puzzles';
import type { Work } from '../game/types';
import classes from './ArtworkTile.module.css';

interface Props {
  work: Work;
  index: number;
  /** The year shows only once the round is answered, so players judge the age by eye. */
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
      {/* The title is a clue, shown from the start. The year (which would point straight to the
          right museum room) and the Commons link (whose file name often names the artist) wait
          for the reveal; see ArtworkViewer. */}
      <figcaption className={classes.caption}>
        <Text fz="sm" fw={600} lineClamp={1} c="white">
          {work.title}
          {revealed && work.year && <Text span fw={400} c="gray.4">{`, ${formatYear(work.year)}`}</Text>}
        </Text>
      </figcaption>
    </figure>
  );
}
