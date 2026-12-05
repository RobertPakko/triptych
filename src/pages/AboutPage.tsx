import { Anchor, Button, Divider, Stack, Text, Title } from '@mantine/core';
import { IconHeart } from '@tabler/icons-react';
import { ChoiceLabCard } from '../components/ChoiceLabCard';
import { PageShell } from '../components/PageShell';

const EMAIL = 'RobertPakko@gmail.com';
const WIKIMEDIA_DONATE = 'https://donate.wikimedia.org/';

export function AboutPage() {
  return (
    <PageShell title="About">
      <Stack gap="md" fz="lg" lh={1.6}>
        <Text inherit>
          This game was made by <b>Robert Pakko</b> (
          <Anchor href={`mailto:${EMAIL}`} inherit>
            {EMAIL}
          </Anchor>
          ). It's just for fun and it’s not monetized. Featured art may not always align to a specific movement precisely. The history of art is diverse and it is impossible to generalize the past without losing nuance. I hope you enjoy the game and learn something new along the way!
        </Text>
      </Stack>

      <Divider />

      <Stack gap="sm">
        <Title order={2} fz={28}>
          Thank you, Wikimedia
        </Title>
        <Text lh={1.6}>
          Triptych is made possible thanks to Wikimedia’s generous and permissive API. Consider a donation to Wikipedia
          to help them run their servers.
        </Text>
        <Button
          component="a"
          href={WIKIMEDIA_DONATE}
          target="_blank"
          rel="noreferrer"
          variant="light"
          leftSection={<IconHeart size={18} />}
          style={{ alignSelf: 'flex-start' }}
        >
          Donate to Wikipedia
        </Button>
      </Stack>

      <Divider />

      <Stack gap="sm">
        <ChoiceLabCard />
      </Stack>
    </PageShell>
  );
}
