import { useMemo } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { SiteHeader } from '../components/PageShell';
import { MovementViewer } from '../components/MovementViewer';
import { MuseumMap, MuseumRoomView } from '../components/Museum';
import { learnMovements, museumEntrance, roomById, unplayed, withoutUnplayed } from '../game/learn';
import { morphClose, morphOpen } from '../morph';
import { usePageTitle } from '../usePageTitle';
import classes from './MuseumPage.module.css';

interface NavState {
  /** The room was entered from the map, so Back (and the Map button) returns to it. */
  fromMap?: boolean;
  /** The movement was opened from the wall, so Back returns to it. */
  fromWall?: boolean;
}

/** Find a painting on the wall by its work id. */
const wallImage = (workId: string) => document.querySelector<HTMLImageElement>(`img[data-work="${workId}"]`);

/**
 * The museum: a map of rooms by date, each room a wall of movements' signature paintings, and
 * each painting opening to show how to recognise its movement.
 *
 *   /museum                the map
 *   /museum/:room          a room
 *   /museum/:room/:slug    a movement, open over its room
 *   /museum/entrance       the entrance hall's piece, open over the map
 */
export function MuseumPage() {
  const { room: roomId, slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as NavState;
  // Leave out paintings from rounds the player hasn't answered yet, in case they're mid-game.
  const movements = useMemo(() => {
    const hidden = unplayed();
    return learnMovements.map((m) => withoutUnplayed(m, hidden)).filter((m) => m !== undefined);
  }, []);
  const atEntrance = roomId === 'entrance' && !!museumEntrance;
  const room = roomById(roomId);
  const open = atEntrance ? museumEntrance : slug ? movements.find((m) => m.slug === slug && m.room === room?.id) : undefined;
  usePageTitle(open ? open.name : room ? `Museum: ${room.label}` : 'Museum');

  // An unknown room (or a movement not in it) falls back to the map, or the room.
  if (roomId && !room && !atEntrance) return <Navigate to="/museum" replace />;
  if (room && slug && !open) return <Navigate to={`/museum/${room.id}`} replace />;

  const close = () => {
    if (atEntrance && open) return morphClose(() => (state.fromWall ? navigate(-1) : navigate('/museum', { replace: true })), wallImage(open.works[0].id));
    if (!room || !open) return;
    morphClose(() => (state.fromWall ? navigate(-1) : navigate(`/museum/${room.id}`, { replace: true })), wallImage(open.works[0].id));
  };

  return (
    <div className={classes.page}>
      <SiteHeader />
      {room ? (
        <MuseumRoomView
          room={room}
          movements={movements.filter((m) => m.room === room.id)}
          onEntrance={() => (state.fromMap ? navigate(-1) : navigate('/museum', { replace: true }))}
          // Next door replaces this room, so Back (and Map) still lead to the map.
          onRoom={(r) => navigate(`/museum/${r.id}`, { replace: true, state: { fromMap: state.fromMap } satisfies NavState })}
          onOpen={(m, img) =>
            morphOpen(img, m.works[0].id, () => navigate(`/museum/${room.id}/${m.slug}`, { state: { fromWall: true } satisfies NavState }))
          }
        />
      ) : (
        <MuseumMap
          onEnter={(r) => navigate(`/museum/${r.id}`, { state: { fromMap: true } satisfies NavState })}
          onOpen={(m, img) => morphOpen(img, m.works[0].id, () => navigate('/museum/entrance', { state: { fromWall: true } satisfies NavState }))}
        />
      )}
      {open && <MovementViewer key={open.id} movement={open} onClose={close} />}
    </div>
  );
}

/** Old /learn links: the map, or a movement in whichever room it now hangs in. */
export function LearnRedirect() {
  const { slug } = useParams();
  const movement = slug ? learnMovements.find((m) => m.slug === slug) : undefined;
  return <Navigate to={movement ? `/museum/${movement.room}/${movement.slug}` : '/museum'} replace />;
}
