import { type CSSProperties, useState } from 'react';
import { ActionIcon, Button, CloseButton, Text } from '@mantine/core';
import { IconArrowLeft, IconArrowRight, IconMap } from '@tabler/icons-react';
import { type LearnMovement, type MuseumRoom, museumEntrance, museumRooms, roomNumber } from '../game/learn';
import { thumb } from '../game/puzzles';
import { Lightbox } from './Lightbox';
import { MuseumModel } from './MuseumModel';
import { SalonWall } from './SalonWall';
import classes from './Museum.module.css';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** A room's dates on its door sign, broken after the first word ("1600" over "to 1800"). */
function DatesOnSign({ label }: { label: string }) {
  const gap = label.indexOf(' ');
  if (gap < 0) return <span className={classes.lintelDates}>{label}</span>;
  return (
    <span className={classes.lintelDates}>
      <span>{label.slice(0, gap)}</span> <span>{label.slice(gap + 1)}</span>
    </span>
  );
}

/**
 * The entrance: a round antechamber with a doorway into each room around its far side, in date
 * order from left to right like the model, and in the middle a pillar with the handprint on its
 * face and the model of the museum on top.
 */
export function MuseumMap({ onEnter, onOpen }: { onEnter: (room: MuseumRoom) => void; onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void }) {
  const entrance = museumEntrance;
  const piece = entrance?.works[0];
  const rooms = museumRooms.slice(0, 6);

  return (
    <div className={classes.rotunda}>
      <div className={classes.space}>
        <div className={classes.rotundaFloor} aria-hidden>
          <div className={classes.floorDisc} />
        </div>
        <div className={classes.rotundaCeiling} aria-hidden />
        <div className={classes.flank} data-side="left" aria-hidden />
        <div className={classes.flank} data-side="right" aria-hidden />
        {rooms.map((room, i) => {
          const n = roomNumber(room);
          return (
            <div key={room.id} className={classes.bay} style={{ '--t': `${75 - 30 * i}deg` } as CSSProperties}>
              <div className={classes.dado} aria-hidden />
              <div className={classes.entablature} aria-hidden />
              <div className={classes.clerestory} aria-hidden />
              <div className={classes.lintel} aria-hidden>
                <span className={classes.lintelNumber}>{ROMAN[n - 1]}</span>
                <DatesOnSign label={room.label} />
              </div>
              <button
                type="button"
                className={classes.doorway}
                data-wall={room.wall}
                onClick={() => onEnter(room)}
                aria-label={`Room ${n}: ${room.label}`}
              >
                <span className={classes.glimpse} aria-hidden>
                  <span />
                  <span />
                  <span />
                </span>
              </button>
              <div className={classes.spill} data-wall={room.wall} aria-hidden />
            </div>
          );
        })}
      </div>
      <div className={classes.vignette} aria-hidden />

      <div className={classes.pillarSpot}>
        <MuseumModel onEnter={onEnter} inHall />
        <div className={classes.pillar}>
          <div className={classes.capital} aria-hidden />
          <div className={classes.shaft}>
            {entrance && piece && (
              <button
                type="button"
                className={classes.hallPiece}
                onClick={(e) => onOpen(entrance, e.currentTarget.querySelector('img'))}
                aria-label={`${entrance.name}: ${piece.title}`}
              >
                <img
                  src={thumb(piece.image, 300)}
                  alt={piece.title}
                  data-work={piece.id}
                  draggable={false}
                  style={{ aspectRatio: `${piece.width} / ${piece.height}` }}
                />
              </button>
            )}
          </div>
          <div className={classes.foot} aria-hidden />
        </div>
      </div>
    </div>
  );
}

/** The model unfolded over a room, so the visitor can head anywhere without walking back to the entrance. */
function MapOverlay({ here, onEnter, onHall, onClose }: { here: MuseumRoom; onEnter: (room: MuseumRoom) => void; onHall: () => void; onClose: () => void }) {
  return (
    <Lightbox label="Museum map" onClose={onClose} className={classes.mapOverlay}>
      <div className={classes.mapBackdrop} onClick={onClose} aria-hidden />
      <div className={classes.mapCard}>
        <CloseButton size="md" radius="xl" className={classes.mapClose} onClick={onClose} aria-label="Close the map" />
        <MuseumModel
          here={here}
          onEnter={(room) => {
            onClose();
            if (room !== here) onEnter(room);
          }}
          onHall={() => {
            onClose();
            onHall();
          }}
        />
      </div>
    </Lightbox>
  );
}

interface RoomProps {
  room: MuseumRoom;
  /** The movements hanging in this room, already without any from unanswered rounds. */
  movements: LearnMovement[];
  /** Shown in the game's overlay, whose close button sits in the top-right corner. */
  inOverlay?: boolean;
  /** Walk back out to the entrance hall. */
  onEntrance: () => void;
  /** Walk to the room next door. */
  onRoom: (room: MuseumRoom) => void;
  onOpen: (movement: LearnMovement, image: HTMLImageElement | null) => void;
}

/** One room: its wall of paintings, with a map to unfold and doors to the rooms either side. */
export function MuseumRoomView({ room, movements, inOverlay, onEntrance, onRoom, onOpen }: RoomProps) {
  const [mapOpen, setMapOpen] = useState(false);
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
        <Button variant="white" color="dark" radius="xl" size="sm" leftSection={<IconMap size={16} />} onClick={() => setMapOpen(true)}>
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
      {mapOpen && <MapOverlay here={room} onEnter={onRoom} onHall={onEntrance} onClose={() => setMapOpen(false)} />}
    </div>
  );
}
