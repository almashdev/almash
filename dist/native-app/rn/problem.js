import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// REQ-112 (reference platform REQ-1281): the app never closes on an error. An error in one part of a page leaves the rest of
// the page, an error in a screen shows Try again, an error in a tap or a timer leaves the screen as it was, and each is sent
// to the brand site's error list. Brand wiring is in ../README.md.
import { Component } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { readableFormFiles } from './form-files';
import { errorReport } from '../report-error';
import { space, useTheme } from './theme';
import { Button, H2, P } from './ui';
const sent = new Set();
let to = null;
let here = '/';
/** The screen in front, for the reports (ViewScreen keeps it; a hand-written screen may set it). */
export const setHere = (path) => { here = path; };
export function report(e, part) {
    if (!to || __DEV__)
        return;
    const body = errorReport(e, { path: here, version: to.version, platform: Platform.OS, part }, sent);
    // `k` and `kind` name the report for a site that takes errors on its beacon route
    if (body)
        void fetch(to.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k: 'client_error', kind: 'client_error', ...body }) }).catch(() => undefined);
}
/** Call once in the app's entry file, before anything draws. Also catches errors outside a draw (a tap, a timer): React
 *  Native closes the app on them unless a handler is set. A development build keeps its red screen. */
export function startErrorReports(o) {
    to = o;
    readableFormFiles();
    const g = globalThis;
    if (!__DEV__)
        g.ErrorUtils?.setGlobalHandler((e) => report(e));
}
function ScreenProblem({ retry }) {
    const { c } = useTheme();
    return (_jsxs(ScrollView, { keyboardShouldPersistTaps: "handled", style: { backgroundColor: c.bg }, contentContainerStyle: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.m }, testID: "page-problem", children: [_jsx(H2, { children: "This page did not open" }), _jsx(P, { children: "Something went wrong and we have been told. Try again, or go back." }), _jsx(Button, { title: "Try again", onPress: retry })] }));
}
/** Round each screen: <S.Navigator screenLayout={({ children }) => <ScreenGuard>{children}</ScreenGuard>}>. Inside ThemeProvider. */
export class ScreenGuard extends Component {
    state = { bad: false };
    static getDerivedStateFromError() { return { bad: true }; }
    componentDidCatch(e) { report(e, 'page'); }
    render() { return this.state.bad ? _jsx(ScreenProblem, { retry: () => this.setState({ bad: false }) }) : this.props.children; }
}
/** One part of a page: when it fails to draw, a short line stands in its place and the rest stays. New content (`of`) is tried again. */
export class Part extends Component {
    state = { bad: false, of: this.props.of };
    static getDerivedStateFromError() { return { bad: true }; }
    static getDerivedStateFromProps(p, s) { return p.of === s.of ? null : { bad: false, of: p.of }; }
    componentDidCatch(e) { report(e, this.props.id); }
    render() {
        if (!this.state.bad)
            return this.props.children;
        return _jsx(View, { testID: "part-problem", children: _jsx(P, { quiet: true, children: "This part could not be shown. Pull down to try again." }) });
    }
}
