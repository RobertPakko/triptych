import { ActionIcon, Button, Text, Title } from '@mantine/core';
import { IconArrowLeft, IconArrowRight, IconMap } from '@tabler/icons-react';
import { type LearnMovement, type MuseumRoom, museumRooms, roomNumber } from '../game/learn';
import { SalonWall } from './SalonWall';
import classes from './Museum.module.css';

/**
 * The museum's floor plan: one room per span of dates, numbered from the entrance. Rooms show
 * only their dates, not the movements inside, so finding the right one is part of the hunt.
 */
export function MuseumMap({ onEnter }: { onEnter: (room: MuseumRoom) => void }) {
  return (
    <div className={classes.mapPage}>
      <div className={classes.mapInner}>
        <header className={classes.mapHeader}>
          <Title order={2} fz={{ base: 26, sm: 32 }}>
            The museum
          </Title>
          <Text c="dimmed" maw={460} mx="auto">
            Each room holds the styles that flourished in its years. Pick a room to walk in.
          </Text>
        </header>

        <nav aria-label="Museum rooms">
          <p className={classes.entrance} aria-hidden>
            Entrance <span className={classes.entranceArrow}>▼</span>
          </p>
          <ol className={classes.plan}>
            {museumRooms.map((room) => (
              <li key={room.id} className={classes.planCell}>
                <button type="button" className={classes.room} data-wall={room.wall} onClick={() => onEnter(room)}>
                  <span className={classes.roomNumber}>Room {roomNumber(room)}</span>
                  <span className={classes.roomLabel}>{room.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </div>
  );
}

interface RoomProps {
  room: MuseumRoom;
  /** The movements hanging in this room, already without any from unanswered rounds. */
  movements: LearnMovement[];
  /** Shown in the game's overlay, whose close button sits in the top-right corner. */
  inOverlay?: boolean;
  onMap: () => void;
  /** Walk to the room next door. */
  onRoom: (room: MuseumRoom) => void;
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
}

/** One room: its wall of paintings, with a way back to the map and doors to the rooms either side. */
export function MuseumRoomView({ room, movements, inOverlay, onMap, onRoom, onOpen }: RoomProps) {
  const i = museumRooms.indexOf(room);
  const earlier = museumRooms[i - 1];
  const later = museumRooms[i + 1];

  return (
    <div className={classes.roomView}>
      {movements.length > 0 ? (
        <SalonWall key={room.id} movements={movements} wall={room.wall} onOpen={onOpen} />
      ) : (
        <div className={classes.emptyRoom} data-wall={room.wall}>
          <Text>This room is being rehung. Try another one.</Text>
        </div>
      )}
      <div className={classes.roomBar} data-overlay={inOverlay || undefined}>
        <Button variant="white" color="dark" radius="xl" size="sm" leftSection={<IconMap size={16} />} onClick={onMap}>
          Map
        </Button>
        <div className={classes.roomTitle} aria-live="polite">
          <span className={classes.roomTitleNumber}>Room {i + 1}</span>
          <span>{room.label}</span>
        </div>
        <ActionIcon
          variant="white"
          color="dark"
          radius="xl"
          size={30}
          disabled={!earlier}
          onClick={() => earlier && onRoom(earlier)}
          aria-label={earlier ? `Previous room: ${earlier.label}` : 'No earlier room'}
          title={earlier?.label}
        >
          <IconArrowLeft size={16} />
        </ActionIcon>
        <ActionIcon
          variant="white"
          color="dark"
          radius="xl"
          size={30}
          disabled={!later}
          onClick={() => later && onRoom(later)}
          aria-label={later ? `Next room: ${later.label}` : 'No later room'}
          title={later?.label}
        >
          <IconArrowRight size={16} />
        </ActionIcon>
      </div>
    </div>
  );
}
