// REQ-083: one menu shape for every Almash brand (CarmaCars uses the same shape: a short top level, groups as dropdowns).
export type MenuItem = {
  label: string;
  href: string;
  /** One short line shown under the label in the phone panel. */
  hint?: string;
  /** Group only: the first line of the phone list, the link to the group's own page. Default: "All <label>". */
  allLabel?: string;
  /** A group: the top-level link stays clickable and these show under it. */
  children?: MenuItem[];
};
