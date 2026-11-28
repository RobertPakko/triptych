import { createTheme, type MantineColorsTuple } from '@mantine/core';

// A deep oxblood, like gallery wall paint.
const oxblood: MantineColorsTuple = [
  '#fbeff0', '#f1dcde', '#e3b5b9', '#d68c92', '#ca6970',
  '#c3535b', '#c0474f', '#a93941', '#973139', '#84262f',
];

export const theme = createTheme({
  primaryColor: 'oxblood',
  primaryShade: 8,
  colors: { oxblood },
  fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, sans-serif',
  headings: {
    fontFamily: '"Cormorant Garamond", Georgia, serif',
    fontWeight: '600',
  },
  defaultRadius: 'sm',
});
