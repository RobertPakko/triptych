import { useMemo } from 'react';
import { CloseButton } from '@mantine/core';
import { learnMovements, unplayed, withoutUnplayed, type LearnMovement } from '../game/learn';
import { Lightbox } from './Lightbox';
import { SalonWall } from './SalonWall';
import classes from './SalonOverlay.module.css';

interface Props {
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
  onClose: () => void;
}

/** The salon wall in a panel over the game, so the player can browse and come straight back. */
export function SalonOverlay({ onOpen, onClose }: Props) {
  // Without paintings from rounds still to come, as on the Learn page.
  const movements = useMemo(() => {
    const hidden = unplayed();
    return learnMovements.map((m) => withoutUnplayed(m, hidden)).filter((m) => m !== undefined);
  }, []);

  return (
    <Lightbox label="The salon" onClose={onClose} className={classes.root}>
      {/* Clicking anywhere around the panel closes it. */}
      <div className={classes.backdrop} onClick={onClose} aria-hidden />
      <div className={classes.panel}>
        <SalonWall movements={movements} onOpen={onOpen} />
        <CloseButton size="lg" radius="xl" className={classes.close} onClick={onClose} aria-label="Close the salon" />
      </div>
    </Lightbox>
  );
}
