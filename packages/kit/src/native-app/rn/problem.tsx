// REQ-112 (reference platform REQ-1281): the app never closes on an error. An error in one part of a page leaves the rest of
// the page, an error in a screen shows Try again, an error in a tap or a timer leaves the screen as it was, and each is sent
// to the brand site's error list. Brand wiring is in ../README.md.
import { Component, type ReactNode } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { readableFormFiles } from './form-files';
import { errorReport } from '../report-error';
import { space, useTheme } from './theme';
import { Button, H2, P } from './ui';

export interface ErrorReports {
  /** Where the site takes browser errors, e.g. https://brand.example/api/client-error. */
  url: string;
  version: string;
}
const sent = new Set<string>();
let to: ErrorReports | null = null;
let here = '/';
/** The screen in front, for the reports (ViewScreen keeps it; a hand-written screen may set it). */
export const setHere = (path: string): void => { here = path; };

export function report(e: unknown, part?: string): void {
  if (!to || __DEV__) return;
  const body = errorReport(e, { path: here, version: to.version, platform: Platform.OS, part }, sent);
  // `k` and `kind` name the report for a site that takes errors on its beacon route
  if (body) void fetch(to.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: 'client_error', kind: 'client_error', ...body }) }).catch(() => undefined);
}

/** Call once in the app's entry file, before anything draws. Also catches errors outside a draw (a tap, a timer): React
 *  Native closes the app on them unless a handler is set. A development build keeps its red screen. */
export function startErrorReports(o: ErrorReports): void {
  to = o;
  readableFormFiles();
  const g = globalThis as { ErrorUtils?: { setGlobalHandler(f: (e: unknown, fatal?: boolean) => void): void } };
  if (!__DEV__) g.ErrorUtils?.setGlobalHandler((e) => report(e));
}

function ScreenProblem({ retry }: { retry: () => void }) {
  const { c } = useTheme();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.m }} testID="page-problem">
      <H2>This page did not open</H2>
      <P>Something went wrong and we have been told. Try again, or go back.</P>
      <Button title="Try again" onPress={retry} />
    </ScrollView>
  );
}

/** Round each screen: <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>. Inside ThemeProvider. */
export class ScreenGuard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: unknown) { report(e, 'page'); }
  render() { return this.state.bad ? <ScreenProblem retry={() => this.setState({ bad: false })} /> : this.props.children; }
}

/** One part of a page: when it fails to draw, a short line stands in its place and the rest stays. New content (`of`) is tried again. */
export class Part extends Component<{ id: string; of?: unknown; children: ReactNode }, { bad: boolean; of: unknown }> {
  state = { bad: false, of: this.props.of };
  static getDerivedStateFromError() { return { bad: true }; }
  static getDerivedStateFromProps(p: { of?: unknown }, s: { of: unknown }) { return p.of === s.of ? null : { bad: false, of: p.of }; }
  componentDidCatch(e: unknown) { report(e, this.props.id); }
  render() {
    if (!this.state.bad) return this.props.children;
    return <View testID="part-problem"><P quiet>This part could not be shown. Pull down to try again.</P></View>;
  }
}
