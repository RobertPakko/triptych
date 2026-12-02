import { useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { SiteHeader } from '../components/PageShell';
import { MovementViewer } from '../components/MovementViewer';
import { SalonWall } from '../components/SalonWall';
import { learnMovements, unplayed, withoutUnplayed } from '../game/learn';
import { morphClose, morphOpen } from '../morph';
import { usePageTitle } from '../usePageTitle';
import classes from './LearnPage.module.css';

interface NavState {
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

  const close = () => {
    const fromWall = (location.state as NavState | null)?.fromWall;
    morphClose(() => (fromWall ? navigate(-1) : navigate('/learn', { replace: true })), open && wallImage(open.works[0].id));
  };

  return (
    <div className={classes.page}>
      <SiteHeader />
      <SalonWall
        movements={movements}
        onOpen={(m, img) => morphOpen(img, m.works[0].id, () => navigate(`/learn/${m.slug}`, { state: { fromWall: true } satisfies NavState }))}
      />
      {open && <MovementViewer key={open.id} movement={open} onClose={close} onExplore={close} />}
    </div>
  );
}
