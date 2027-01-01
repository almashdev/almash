import type { ReactNode } from 'react';
import type { Head, BarItem } from './bar-head';

// The iPhone's own bar is system-bar.ios.tsx. Android has the one drawn in bar.tsx, from the same buttons.
export interface Laid { lead: BarItem[]; main: BarItem[]; more: BarItem[][] }
export interface FrameProps { head: Head; bar: Laid; title: string; tab: boolean; back: BarItem | null; children: ReactNode }
export const SYSTEM_BAR: boolean = false;
export const SystemFrame = ({ children }: FrameProps): ReactNode => children;
/** The page's own scroll view: the iPhone's bar follows it. */
export const PageScroll = ({ children }: { children: ReactNode }): ReactNode => children;
