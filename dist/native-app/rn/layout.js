import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { columnsFor, contentMax, hingeFrame, widthClass } from '../layout';
// Tablets, split view, landscape and folding devices. `useLayout` tells a screen its width class; `Frame` caps content width,
// centres it and keeps it clear of a hinge. The hinge comes from the brand (a Jetpack WindowManager or Surface Duo bridge in the
// brand app, if it has one) through `HingeProvider`; without one the app simply sees the window as one screen.
const HingeCtx = createContext(null);
export function HingeProvider({ hinge, children }) { return _jsx(HingeCtx.Provider, { value: hinge, children: children }); }
export function useLayout() {
    const { width, height } = useWindowDimensions();
    const cls = widthClass(width);
    return { width, height, cls, columns: columnsFor(cls), max: contentMax(cls) };
}
/** Fills the screen; its content is centred, at most `max` wide (`wide`: a grid of pictures, which uses a tablet's width), and away from the hinge. */
export function Frame({ children, style, wide }) {
    const { width, height, cls } = useLayout(), max = contentMax(cls, wide);
    const pad = hingeFrame({ width, height }, useContext(HingeCtx));
    return (_jsx(View, { style: [{ flex: 1, paddingLeft: pad?.left ?? 0, paddingRight: pad?.right ?? 0, paddingTop: pad?.top ?? 0, paddingBottom: pad?.bottom ?? 0 }, style], children: _jsx(View, { style: { flex: 1, width: '100%', maxWidth: max, alignSelf: 'center' }, children: children }) }));
}
