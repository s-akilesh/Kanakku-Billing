import { alpha, createTheme } from '@mui/material/styles';

/** Meaning colours used across the app. */
export const tone = {
  given: '#d14343',
  received: '#1f8a5b',
  spent: '#e07800',
  load: '#2563c9',
  bill: '#7c4dce',
  dues: '#0e8a85',
  late: '#c62828',
};
export type Tone = keyof typeof tone;

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0f6b4f', light: '#3f8f74', dark: '#0a4d39', contrastText: '#fff' },
    secondary: { main: '#2563c9' },
    error: { main: '#d14343' },
    warning: { main: '#e07800' },
    success: { main: '#1f8a5b' },
    background: { default: '#f4f6f5', paper: '#ffffff' },
    text: { primary: '#17201c', secondary: '#5f6b66' },
    divider: '#e3e8e5',
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Inter Variable", "Noto Sans Tamil", system-ui, -apple-system, "Segoe UI", sans-serif',
    fontSize: 15,
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, letterSpacing: '-0.01em' },
    h6: { fontWeight: 650 },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { WebkitFontSmoothing: 'antialiased' },
        '@media print': { body: { background: '#fff' }, '.no-print': { display: 'none !important' } },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 10, paddingInline: 18 }, sizeLarge: { minHeight: 48, fontSize: 16 } },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: ({ theme }) => ({ border: `1px solid ${theme.palette.divider}`, borderRadius: 16 }) },
    },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 16 } } },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 10, background: '#fff' } } },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          textTransform: 'none', fontWeight: 600, borderRadius: 10, paddingInline: 14, gap: 6,
          '&.Mui-selected': {
            color: theme.palette.primary.main, background: alpha(theme.palette.primary.main, 0.1),
            borderColor: alpha(theme.palette.primary.main, 0.5),
          },
        }),
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiListItemButton: { styleOverrides: { root: { borderRadius: 10 } } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 600, color: '#5f6b66', background: '#f8faf9' } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 18 } } },
  },
});
