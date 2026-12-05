import { useMemo } from 'react';
import { CloseButton } from '@mantine/core';
import { learnMovements, type LearnMovement, type MuseumRoom, unplayed, withoutUnplayed } from '../game/learn';
import { Lightbox } from './Lightbox';
import { MuseumMap, MuseumRoomView } from './Museum';
import classes from './MuseumOverlay.module.css';

interface Props {
  /** The room the player is standing in, or undefined for the map. */
  room?: MuseumRoom;
  onEnter: (room: MuseumRoom) => void;
  onMap: () => void;
  onRoom: (room: MuseumRoom) => void;
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
  onClose: () => void;
}

/** The museum in a panel over the game, so the player can browse and come straight back. */
export function MuseumOverlay({ room, onEnter, onMap, onRoom, onOpen, onClose }: Props) {
  // Without paintings from rounds still to come, as on the museum page.
  const movements = useMemo(() => {
    const hidden = unplayed();
    return learnMovements.map((m) => withoutUnplayed(m, hidden)).filter((m) => m !== undefined);
  }, []);

  return (
    <Lightbox label="The museum" onClose={onClose} className={classes.root}>
      {/* Clicking anywhere around the panel closes it. */}
      <div className={classes.backdrop} onClick={onClose} aria-hidden />
      <div className={classes.panel}>
        {room ? (
          <MuseumRoomView
            room={room}
            movements={movements.filter((m) => m.room === room.id)}
            inOverlay
            onEntrance={onMap}
            onRoom={onRoom}
            onOpen={onOpen}
          />
        ) : (
          <MuseumMap onEnter={onEnter} onOpen={onOpen} />
        )}
        <CloseButton size="lg" radius="xl" className={classes.close} onClick={onClose} aria-label="Close the museum" />
      </div>
    </Lightbox>
  );
}
