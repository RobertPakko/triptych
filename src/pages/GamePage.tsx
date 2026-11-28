import { useEffect, useState } from 'react';
import { Anchor, Button, Center, Group, Stack, Text, Title } from '@mantine/core';
import { Link, useParams } from 'react-router';
import { ArtworkTile } from '../components/ArtworkTile';
import { ArtworkViewer } from '../components/ArtworkViewer';
import { GuessForm, RoundDots, RoundReveal, Summary } from '../components/GamePanel';
import { getDay, MAX_SCORE, puzzleNumber, scoreRound, thumb, todayKey, totalScore } from '../game/puzzles';
import { loadProgress, saveProgress } from '../game/storage';
import type { GameProgress, Work } from '../game/types';
import classes from './GamePage.module.css';

const AREAS = ['a', 'b', 'c'] as const;

export function GamePage() {
  const params = useParams();
  const today = todayKey();
  // /play/:date is ready for the archive; future dates are never playable.
  const date = params.date && params.date <= today ? params.date : today;
  const day = getDay(date);

  const [progress, setProgress] = useState<GameProgress>(() => loadProgress(date));
  // Index of the round whose answer is being shown, or null while guessing.
  const [revealing, setRevealing] = useState<number | null>(null);
  const [viewing, setViewing] = useState<Work | null>(null);

  useEffect(() => {
    setProgress(loadProgress(date));
    setRevealing(null);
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
  const finished = results.length >= day.rounds.length && revealing === null;
  const index = revealing ?? Math.min(results.length, day.rounds.length - 1);
  const round = day.rounds[index];
  const revealed = revealing !== null || finished;

  const submit = (artist: string, movement: string) => {
    const next = { ...progress, results: [...results, scoreRound(round, artist, movement)] };
    setProgress(next);
    saveProgress(next);
    setRevealing(index);
    // Warm the cache for the next round's images while the player reads the fact.
    day.rounds[index + 1]?.works.forEach((w) => (new Image().src = thumb(w.image, 1280)));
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
          </Text>
          <Text fz="sm" fw={600}>
            {totalScore(results)}/{MAX_SCORE}
          </Text>
        </Group>
      </header>

      <main className={classes.board}>
        {round.works.map((w, i) => (
          <ArtworkTile
            key={`${index}-${w.id}`}
            work={w}
            index={i}
            revealed={revealed}
            onExpand={() => setViewing(w)}
            className={classes[AREAS[i]]}
          />
        ))}

        <section className={classes.panel}>
          <div className={classes.panelInner}>
            {finished ? (
              <Summary date={date} results={results} rounds={day.rounds} />
            ) : (
              <Stack gap="md">
                <Group justify="space-between" align="center">
                  <Title order={2} fz={28}>
                    Round {index + 1}
                    <Text span c="dimmed" fz={20}> of {day.rounds.length}</Text>
                  </Title>
                  <RoundDots results={results} current={index} />
                </Group>
                {revealing !== null ? (
                  <RoundReveal
                    round={round}
                    result={results[revealing]}
                    isLast={revealing === day.rounds.length - 1}
                    onNext={() => setRevealing(null)}
                  />
                ) : (
                  <>
                    <Text c="dimmed" fz="sm">
                      Three works, one artist, one movement. Who painted them, and in which movement?
                    </Text>
                    <GuessForm key={index} onSubmit={submit} />
                  </>
                )}
              </Stack>
            )}
          </div>
        </section>
      </main>

      <ArtworkViewer work={viewing} revealed={revealed} onClose={() => setViewing(null)} />
    </div>
  );
}
