// The line at the foot of a free page (REQ-114). Show it when app.plan_allows(subject, 'no_badge') is false; `show` is that answer, so
// a page cannot forget to ask. `href` is the brand's own address with the page's handle in it, so a visitor who follows it is counted.
export function PlanBadge({ show, brand, href }: { show: boolean; brand: string; href: string }) {
  if (!show) return null;
  return <p className="akpl-badge" data-testid="plan-badge"><a href={href}>Powered by <strong>{brand}</strong></a></p>;
}
