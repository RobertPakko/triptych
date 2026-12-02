import { useMemo } from 'react';
import { Button } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { SiteHeader } from '../components/PageShell';
import { MovementViewer } from '../components/MovementViewer';
import { SalonWall } from '../components/SalonWall';
import { learnMovements, unplayed, withoutUnplayed } from '../game/learn';
import { morphClose, morphOpen } from '../morph';
import { usePageTitle } from '../usePageTitle';
import classes from './LearnPage.module.css';

/** Where the player came from mid-game, so the salon can offer a way back. */
export interface SalonReturn {
  /** Path to go back to, e.g. `/play/2026-11-27`. */
  returnTo?: string;
  /** The button's text, e.g. "Back to round 3". */
  returnLabel?: string;
}

interface NavState extends SalonReturn {
  /** The movement was opened from the wall, so Back returns to it. */
  fromWall?: boolean;
}

/** Find a painting on the wall by its work id. */
const wallImage = (workId: string) => document.querySelector<HTMLImageElement>(`img[data-work="${workId}"]`);

/** A salon wall with every movement's signature painting; each one opens to show how to recognise it. */
export function LearnPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // Leave out paintings from rounds the player hasn't answered yet, in case they're mid-game.
  const movements = useMemo(() => {
    const hidden = unplayed();
    return learnMovements.map((m) => withoutUnplayed(m, hidden)).filter((m) => m !== undefined);
  }, []);
  const open = slug ? movements.find((m) => m.slug === slug) : undefined;
  usePageTitle(open ? open.name : 'Learn');

  const state = (location.state ?? {}) as NavState;
  // Kept in every entry this page pushes, so the way back survives opening a movement.
  const back: SalonReturn = { returnTo: state.returnTo, returnLabel: state.returnLabel };

  const close = () => {
    morphClose(() => (state.fromWall ? navigate(-1) : navigate('/learn', { replace: true, state: back })), open && wallImage(open.works[0].id));
  };

  return (
    <div className={classes.page}>
      <SiteHeader />
      <SalonWall
        movements={movements}
        onOpen={(m, img) => morphOpen(img, m.works[0].id, () => navigate(`/learn/${m.slug}`, { state: { ...back, fromWall: true } satisfies NavState }))}
      />
      {state.returnTo && (
        <Button
          className={classes.back}
          color="dark"
          radius="xl"
          leftSection={<IconArrowLeft size={18} />}
          onClick={() => navigate(state.returnTo!)}
        >
          {state.returnLabel ?? 'Back to the game'}
        </Button>
      )}
      {open && <MovementViewer key={open.id} movement={open} onClose={close} />}
    </div>
  );
}
