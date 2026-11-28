import { useEffect, useState } from 'react';
import { Anchor, Button, Center, Group, Stack, Text, Title } from '@mantine/core';
import { Link, useParams } from 'react-router';
import { ArtworkViewer } from '../components/ArtworkViewer';
import { WorkGallery } from '../components/WorkGallery';
import { GuessForm, RoundDots, RoundReveal, Summary } from '../components/GamePanel';
import { getDay, MAX_SCORE, puzzleNumber, scoreRound, thumb, todayKey, totalScore } from '../game/puzzles';
import { loadProgress, saveProgress } from '../game/storage';
import { communityEnabled, loadCommunity } from '../game/community';
import type { GameProgress, Work } from '../game/types';
import { usePageTitle } from '../usePageTitle';
import classes from './GamePage.module.css';

export function GamePage() {
  const params = useParams();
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
  const [reviewing, setReviewing] = useState(false);
  const [viewing, setViewing] = useState<Work | null>(null);

  useEffect(() => {
    setProgress(loadProgress(date));
    setRevealing(null);
    setShown(null);
    setReviewing(false);
  }, [date]);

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
  const index = finished ? (shown ?? lastRound) : (revealing ?? Math.min(results.length, lastRound));
  const round = day.rounds[index];
  const revealed = revealing !== null || finished;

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

  const review = (i: number) => {
    setShown(i);
    setReviewing(true);
    // On phones the panel sits above the paintings; bring the round's answer back into view.
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={classes.page}>
      <header className={classes.header}>
        <Anchor component={Link} to="/" underline="never" c="inherit">
          <Title order={3} fz={26}>Triptych</Title>
        </Anchor>
        <Group gap="md">
          <Text fz="sm" c="dimmed" visibleFrom="xs">
            #{puzzleNumber(date)}
            {date !== today && ` · ${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
          </Text>
          <Text fz="sm" fw={600}>
            {totalScore(results)}/{MAX_SCORE}
          </Text>
        </Group>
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
                    onNext={() => {
                      setReviewing(false);
                      window.scrollTo({ top: 0 });
                    }}
                  />
                ) : revealing !== null ? (
                  <RoundReveal
                    round={round}
                    result={results[revealing]}
                    nextLabel={revealing === lastRound ? 'See your score' : 'Next round'}
                    onNext={() => setRevealing(null)}
                  />
                ) : (
                  <GuessForm key={index} onSubmit={submit} />
                )}
              </Stack>
            </div>
          </section>

          {/* After the panel in the DOM so phones get the guess form first, above the keyboard. */}
          <WorkGallery
            key={index}
            works={round.works}
            onExpand={setViewing}
            tileClassNames={[classes.a, classes.b, classes.c]}
          />
        </main>
      )}

      <ArtworkViewer work={viewing} revealed={revealed} onClose={() => setViewing(null)} />
    </div>
  );
}
