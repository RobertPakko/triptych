import { Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconArrowUpRight } from '@tabler/icons-react';
import classes from './ChoiceLabCard.module.css';

export const CHOICELAB_URL = 'https://choicelab.app';

/** ChoiceLab's app icon: a white star on its violet-to-sky gradient. */
function ChoiceLabLogo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className={classes.logo}>
      <defs>
        <linearGradient id="choicelab-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7e14ff" />
          <stop offset="1" stopColor="#45b4ff" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="11" fill="url(#choicelab-gradient)" />
      <path
        fill="#fff"
        d="M24 9.5l4.25 8.6 9.5 1.4-6.88 6.7 1.62 9.45L24 31.2l-8.49 4.45 1.62-9.45-6.88-6.7 9.5-1.4z"
      />
    </svg>
  );
}

/** A small, friendly plug for the author's other app. Shown after a finished game and on About. */
export function ChoiceLabCard() {
  return (
    <UnstyledButton component="a" href={CHOICELAB_URL} target="_blank" rel="noreferrer" className={classes.card}>
      <Group gap="md" wrap="nowrap" align="center">
        <ChoiceLabLogo />
        <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
          <Text fz="xs" tt="uppercase" fw={600} c="dimmed" style={{ letterSpacing: '0.08em' }}>
            You may also like
          </Text>
          <Text fw={700} className={classes.name}>
            ChoiceLab
          </Text>
          <Text fz="sm" c="dimmed" lh={1.35}>
            Make easy polls for better group decisions.
          </Text>
        </Stack>
        <IconArrowUpRight size={20} className={classes.arrow} />
      </Group>
    </UnstyledButton>
  );
}
