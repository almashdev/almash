// REQ-008 (REQ-078): the social plan, built once. SQL: sql/social-plan.sql.tmpl. Page: SocialPlanView. Words and the
// form check: @almash/kit/social/model (no React, for Node tests and native screens). Styles: @almash/kit/social/social.css.
export { SocialPlanView, type SocialForm, type SocialFormProps } from './ui.tsx';
export * from './model.ts';
