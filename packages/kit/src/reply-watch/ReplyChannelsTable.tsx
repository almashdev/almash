import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from './model.ts';

/** REQ-108: the Reply channels matrix for a brand's Admin. Server component; the brand passes app.reply_channel_matrix. */
export function ReplyChannelsTable({ rows, now = new Date() }: { rows: ReplyChannelRow[]; now?: Date }) {
  return (
    <div className="rw" role="region" tabIndex={0} aria-label="Reply channels">
      <table className="rw__table">
        <thead>
          <tr><th scope="col">Channel</th><th scope="col">State</th><th scope="col">Last message in</th><th scope="col">Last reply</th><th scope="col">Answered this week by</th><th scope="col">Waiting over the limit</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const h = replyHealth(r);
            return (
              <tr key={r.channel} className={`rw__row rw__row--${h}`}>
                <th scope="row">{r.label}</th>
                <td data-label="State">{HEALTH_WORDS[h]}{r.missing && !r.connected ? <span className="rw__missing"> ({r.missing})</span> : null}</td>
                <td data-label="Last message in">{ago(r.last_in, now)}</td>
                <td data-label="Last reply">{ago(r.last_reply, now)}</td>
                <td data-label="Answered this week by">{r.code_7d} by code, {r.assistant_7d} by the assistant, {r.person_7d} by a person</td>
                <td data-label="Waiting over the limit">{r.unanswered} (over {r.window_minutes} min)</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
