import { useEffect, useState } from 'react';
import { Anchor, Button, Center, Group, Stack, Text, Title } from '@mantine/core';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArtworkViewer } from '../components/ArtworkViewer';
import { MovementViewer } from '../components/MovementViewer';
import { MuseumOverlay } from '../components/MuseumOverlay';
import { WorkGallery } from '../components/WorkGallery';
import { GuessForm, RoundDots, RoundReveal, Summary } from '../components/GamePanel';
import { getDay, puzzleNumber, scoreRound, thumb, todayKey } from '../game/puzzles';
import { loadProgress, saveProgress } from '../game/storage';
import { communityEnabled, loadCommunity } from '../game/community';
import { learnById, roomById, withoutUnplayed } from '../game/learn';
import type { GameProgress, Work } from '../game/types';
import { morphClose, morphOpen, morphOrigin } from '../morph';
import { usePageTitle } from '../usePageTitle';
import classes from './GamePage.module.css';

/**
 * Overlays that the browser's Back button should close live in history state rather than
 * component state: each one pushes an entry, so Back returns to the screen underneath.
 */
interface NavState {
  /** Round reopened from the score screen. */
  review?: number;
  /** Id of the work open in the full-screen viewer. */
  view?: string;
  /** Id of the movement open in the "How can you tell?" explainer. */
  learn?: string;
  /** The museum is open over the game. */
  museum?: boolean;
  /** Id of the museum room the player is in; the map when unset. */
  museumRoom?: string;
  /** Id of the movement opened from a museum wall. */
  museumMovement?: string;
}

/** The tile showing a work, preferring one the player can see (phones show one at a time). */
function tileImage(works: Work[]): { img: HTMLImageElement | null; work: Work } {
  const tiles = works.map((work) => ({ work, img: document.querySelector<HTMLImageElement>(`img[data-work="${work.id}"]`) }));
  const onScreen = tiles.find(({ img }) => {
    const r = img?.getBoundingClientRect();
    return r && r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
  });
  return onScreen ?? tiles[0];
}

/**
 * The one round painting the explainer opens on: the one it zoomed from. The player has
 * already studied the other two, so it moves straight on to the movement's own examples.
 */
function leadWork(works: Work[]): Work[] {
  return [works.find((w) => morphOrigin(w.id)) ?? works[0]];
}

export function GamePage() {
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const nav = (location.state ?? {}) as NavState;
  const today = todayKey();
  // Future dates are never playable.
  const date = params.date && params.date <= today ? params.date : today;
  const day = getDay(date);
  usePageTitle(day ? `#${puzzleNumber(date)}` : undefined);

  const [progress, setProgress] = useState<GameProgress>(() => loadProgress(date));
  // Index of the round whose answer is being shown, or null while guessing.
  const [revealing, setRevealing] = useState<number | null>(null);
  // Once the game is over: the round last opened from the score screen, and whether it is open now.
  const [shown, setShown] = useState<number | null>(null);
  const reviewing = nav.review !== undefined;

  useEffect(() => {
    setProgress(loadProgress(date));
    setRevealing(null);
    setShown(null);
  }, [date]);

  useEffect(() => {
    if (nav.review !== undefined) setShown(nav.review);
  }, [nav.review]);

  // Leaving a reviewed round (by the button or the browser's Back) lands at the top of the scores.
  useEffect(() => {
    if (!reviewing) window.scrollTo({ top: 0 });
  }, [reviewing]);

  if (!day) {
    return (
      <Center mih="100dvh">
        <Stack align="center">
          <Title order={2}>No puzzle for {date}</Title>
          <Button component={Link} to="/">Back home</Button>
        </Stack>
      </Center>
    );
  }

  const results = progress.results;
  const lastRound = day.rounds.length - 1;
  const finished = results.length >= day.rounds.length && revealing === null;
  const index = finished ? (nav.review ?? shown ?? lastRound) : (revealing ?? Math.min(results.length, lastRound));
  const round = day.rounds[index];
  const revealed = revealing !== null || finished;
  const viewing = (nav.view && day.rounds.flatMap((r) => r.works).find((w) => w.id === nav.view)) || null;
  const result = results[index];
  // The explainer shows the answer's movement, or the player's guess when comparing the two.
  const answerLearn = learnById(round.movement.id);
  const guessLearn = result && !result.movementCorrect ? learnById(result.movementGuess) : undefined;
  const learnMovement = revealed && nav.learn ? learnById(nav.learn) : undefined;
  // Without paintings from rounds still to come, so the examples don't give later answers away.
  const learning = learnMovement && withoutUnplayed(learnMovement);
  const learningGuess = !!learning && learning.id !== answerLearn?.id;

  const submit = (artist: string, movement: string) => {
    const nextResults = [...results, scoreRound(round, artist, movement)];
    const next: GameProgress = { ...progress, results: nextResults };
    const done = nextResults.length >= day.rounds.length;
    if (done) next.finishedOn = todayKey();
    setProgress(next);
    saveProgress(next);
    // Fetch how everyone else did while the player reads the last fact, so the score screen
    // opens with it already there.
    if (done && communityEnabled) loadCommunity(next).catch(() => {});
    setRevealing(index);
    // Warm the cache for the next round's images while the player reads the fact.
    day.rounds[index + 1]?.works.forEach((w) => (new Image().src = thumb(w.image, 1280)));
  };

  const expand = (w: Work) => {
    const img = document.querySelector<HTMLImageElement>(`img[data-work="${w.id}"]`);
    morphOpen(img, w.id, () => navigate(location.pathname, { state: { ...nav, view: w.id } satisfies NavState }));
  };

  // Zoom from the painting on screen into the movement's explainer, starting with this round's works.
  const explain = () => {
    if (!answerLearn) return;
    const { img, work } = tileImage(round.works);
    morphOpen(img, work.id, () => navigate(location.pathname, { state: { ...nav, learn: answerLearn.id } satisfies NavState }));
  };
  const explainProps = answerLearn ? { onExplain: explain } : {};

  // The museum opens over the game, so the guess in progress is still there when it closes. Each
  // step in (map, room, movement) pushes an entry, so Back walks back out the way the player came.
  const openMuseum = () => navigate(location.pathname, { state: { museum: true } satisfies NavState });
  const museumRoom = nav.museum ? roomById(nav.museumRoom) : undefined;
  const museumMovement = nav.museum && nav.museumMovement ? learnById(nav.museumMovement) : undefined;
  const museumLearning = museumMovement && withoutUnplayed(museumMovement);

  const review = (i: number) => {
    // From the score screen this pushes an entry, so Back returns to the scores. Hopping between
    // rounds while already reviewing replaces it, so Back still goes straight to the scores.
    navigate(location.pathname, { state: { review: i } satisfies NavState, replace: reviewing });
    // On phones the panel sits above the paintings; bring the round's answer back into view.
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={classes.page}>
      <header className={classes.header}>
        <Anchor component={Link} to="/" underline="never" c="inherit">
          <Title order={3} fz={26}>Triptych</Title>
        </Anchor>
        <Text fz="md" c="dimmed">
          #{puzzleNumber(date)}
          {date !== today && ` · ${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
        </Text>
      </header>

      {finished && !reviewing ? (
        // The final score gets its own screen; rounds reopen on the board from the list.
        <main className={classes.summaryScreen}>
          <div className={classes.summaryCard}>
            <Summary date={date} results={results} rounds={day.rounds} shown={shown} onReview={review} />
          </div>
        </main>
      ) : (
        <main className={classes.board}>
          <section className={classes.panel}>
            <div className={classes.panelInner}>
              <Stack gap="md">
                <Group justify="space-between" align="center">
                  <Title order={2} fz={28}>
                    Round {index + 1}
                    <Text span c="dimmed" fz={20}> of {day.rounds.length}</Text>
                  </Title>
                  <RoundDots results={results} current={index} onSelect={finished ? review : undefined} />
                </Group>
                {finished ? (
                  <RoundReveal
                    round={round}
                    result={results[index]}
                    nextLabel="Back to your score"
                    backIcon
                    onNext={() => navigate(-1)}
                    {...explainProps}
                  />
                ) : revealing !== null ? (
                  <RoundReveal
                    round={round}
                    result={results[revealing]}
                    nextLabel={revealing === lastRound ? 'See your score' : 'Next round'}
                    onNext={() => setRevealing(null)}
                    {...explainProps}
                  />
                ) : (
                  <GuessForm key={index} onSubmit={submit} onMuseum={openMuseum} hasArtist={!!round.artist} />
                )}
              </Stack>
            </div>
          </section>

          {/* After the panel in the DOM so phones get the guess form first, above the keyboard. */}
          <WorkGallery
            key={index}
            works={round.works}
            revealed={revealed}
            onExpand={expand}
            tileClassNames={[classes.a, classes.b, classes.c]}
          />
        </main>
      )}

      {nav.museum && (
        <MuseumOverlay
          room={museumRoom}
          onEnter={(r) => navigate(location.pathname, { state: { museum: true, museumRoom: r.id } satisfies NavState })}
          // A room is always one step in from the map, so Back is the way out to it.
          onMap={() => navigate(-1)}
          // Walking next door replaces the room, so Back still returns to the map.
          onRoom={(r) => navigate(location.pathname, { state: { museum: true, museumRoom: r.id } satisfies NavState, replace: true })}
          onOpen={(m, img) => morphOpen(img, m.works[0].id, () => navigate(location.pathname, { state: { ...nav, museumMovement: m.id } satisfies NavState }))}
          // Out past the map too, straight back to the game.
          onClose={() => navigate(museumRoom ? -2 : -1)}
        />
      )}
      {museumLearning && (
        <MovementViewer
          key={museumLearning.id}
          movement={museumLearning}
          onClose={() => morphClose(() => navigate(-1), document.querySelector<HTMLImageElement>(`img[data-work="${museumLearning.works[0].id}"]`))}
        />
      )}
      <ArtworkViewer work={viewing} revealed={revealed} onClose={() => morphClose(() => navigate(-1))} />
      {learning && (
        <MovementViewer
          key={learning.id}
          movement={learning}
          eyebrow={learningGuess ? 'Your guess' : 'How can you tell?'}
          lead={learningGuess ? undefined : { tag: 'This round', artist: round.artist?.name ?? '', works: leadWork(round.works) }}
          compare={
            learningGuess
              ? answerLearn && { movement: answerLearn, label: `Back to ${answerLearn.name}, the answer` }
              : guessLearn && { movement: guessLearn, label: `You guessed ${guessLearn.name}. See how it compares` }
          }
          onCompare={(m) => navigate(location.pathname, { state: { ...nav, learn: m.id } satisfies NavState, replace: true })}
          onClose={() => morphClose(() => navigate(-1))}
        />
      )}
    </div>
  );
}
