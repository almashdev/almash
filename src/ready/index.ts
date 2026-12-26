// REQ-112: Good to go or Not yet before a start. Styles: @almash/kit/ready/ready.css. Tests in Node and the phone app import
// the model from @almash/kit/ready/model (no React there). SQL for the alerts: sql/start-watch.sql.tmpl.
export { GoodToGo } from './GoodToGo.tsx';
export { readyState, readyRefusal, type ReadyLine, type ReadyState } from './model.ts';
