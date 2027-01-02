// REQ-083: the public site menu every Almash brand configures (items, groups, one CTA stays the brand's own).
// Styles: @almash/kit/site-menu/site-menu.css. Tests in Node import validateMenu from @almash/kit/site-menu/rules (no React there).
export { SiteMenu } from './SiteMenu.tsx';
export { validateMenu, type MenuRules } from './rules.ts';
export type { MenuItem } from './types.ts';
