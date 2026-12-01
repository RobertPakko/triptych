import { Button, Container, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { IconPlayerPlay } from '@tabler/icons-react';
import { Link } from 'react-router';
import { SiteNav } from '../components/PageShell';
import { usePageTitle } from '../usePageTitle';
import { getDay, MAX_SCORE, puzzleNumber, todayKey, totalScore } from '../game/puzzles';
import { loadProgress } from '../game/storage';
import classes from './HomePage.module.css';

export function HomePage() {
  usePageTitle();
  const today = todayKey();
  const day = getDay(today);
  const progress = loadProgress(today);
  const done = day && progress.results.length >= day.rounds.length;
  const started = progress.results.length > 0;

  return (
    <Container size="sm" py={{ base: 40, sm: 72 }}>
      <Stack align="center" gap="xl" ta="center">
        <Stack gap={4} align="center">
          <Text tt="uppercase" fw={600} fz="xs" c="dimmed" style={{ letterSpacing: '0.2em' }}>
            A daily art game
          </Text>
          <Title order={1} fz={{ base: 56, sm: 80 }} lh={1}>
            Triptych
          </Title>
        </Stack>

        {/* Abstract triptych motif; real artwork here would spoil today's answers. */}
        <SimpleGrid cols={3} spacing="xs" className={classes.teaser} w="100%" maw={360} aria-hidden>
          <div className={classes.panel} data-variant="left" />
          <div className={classes.panel} data-variant="center" />
          <div className={classes.panel} data-variant="right" />
        </SimpleGrid>

        <Text fz="lg" maw={480}>
          Name the <b>movement</b> behind five sets of artwork, with a bonus point each time you know the exact{' '}
          <b>artist</b>, for up to {MAX_SCORE} points.
        </Text>

        {day ? (
          <Stack gap="xs" align="center">
            <Button component={Link} to="/play" size="lg" leftSection={<IconPlayerPlay size={20} />}>
              {done ? 'See today’s results' : started ? 'Continue today’s game' : 'Play today'}
            </Button>
            <Text fz="sm" c="dimmed">
              Triptych #{puzzleNumber(today)}
              {done && ` · You scored ${totalScore(progress.results)}/${MAX_SCORE}`}
            </Text>
          </Stack>
        ) : (
          <Text c="dimmed">There’s no puzzle scheduled for today. Check back soon!</Text>
        )}

        <SiteNav />

        <Text fz="xs" c="dimmed" maw={420}>
          Artwork data from Wikidata; images from Wikimedia Commons.
        </Text>
      </Stack>
    </Container>
  );
}
