import { createContext, useContext, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { columnsFor, contentMax, hingeFrame, widthClass, type Hinge, type WidthClass } from '../layout';

// Tablets, split view, landscape and folding devices. `useLayout` tells a screen its width class; `Frame` caps content width,
// centres it and keeps it clear of a hinge. The hinge comes from the brand (a Jetpack WindowManager or Surface Duo bridge in the
// brand app, if it has one) through `HingeProvider`; without one the app simply sees the window as one screen.
const HingeCtx = createContext<Hinge | null>(null);
export function HingeProvider({ hinge, children }: { hinge: Hinge | null; children: ReactNode }) { return <HingeCtx.Provider value={hinge}>{children}</HingeCtx.Provider>; }

export function useLayout(): { width: number; height: number; cls: WidthClass; columns: 1 | 2 | 3; max: number | undefined } {
  const { width, height } = useWindowDimensions();
  const cls = widthClass(width);
  return { width, height, cls, columns: columnsFor(cls), max: contentMax(cls) };
}
/** Fills the screen; its content is centred, at most `max` wide (`wide`: a grid of pictures, which uses a tablet's width), and away from the hinge. */
export function Frame({ children, style, wide }: { children: ReactNode; style?: object; wide?: boolean }) {
  const { width, height, cls } = useLayout(), max = contentMax(cls, wide);
  const pad = hingeFrame({ width, height }, useContext(HingeCtx));
  return (
    <View style={[{ flex: 1, paddingLeft: pad?.left ?? 0, paddingRight: pad?.right ?? 0, paddingTop: pad?.top ?? 0, paddingBottom: pad?.bottom ?? 0 }, style]}>
      <View style={{ flex: 1, width: '100%', maxWidth: max, alignSelf: 'center' }}>{children}</View>
    </View>
  );
}
