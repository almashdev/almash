// REQ-108 (CarmaCars REQ-1173): the reply watch and the Reply channels matrix. SQL: sql/reply-watch.sql.tmpl. Styles: @almash/kit/reply-watch/reply-watch.css.
// Tests in Node import the words from @almash/kit/reply-watch/model (no React there).
export { ReplyChannelsTable } from './ReplyChannelsTable.tsx';
export { replyHealth, ago, HEALTH_WORDS, type ReplyChannelRow, type ReplyHealth } from './model.ts';
