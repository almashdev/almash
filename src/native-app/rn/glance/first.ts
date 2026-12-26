import { boardProps, type BoardProps, type GlanceLook } from '../../../glance/model.ts';
/** What the widget draws before the app has handed over anything (the gallery, a phone that never opened the app). */
export const firstProps = (look: GlanceLook): BoardProps => boardProps(null, 'new', look);
