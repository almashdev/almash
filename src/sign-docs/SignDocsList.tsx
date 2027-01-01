import { STATE_WORD, stateLine, type DocRow, type SignWords } from './model.ts';

/** The documents, newest first: the title, who signs, the state and the last step. One block per row on a phone. */
export function SignDocsList({ rows, words }: { rows: DocRow[]; words: SignWords }) {
  if (!rows.length) return <p className="sd sd-card sd-note">No documents yet. Upload a PDF above to send the first one.</p>;
  return (
    <div className="sd sd-tablebox"><table className="sd-table" aria-label="Documents to sign"><thead><tr><th scope="col">Document</th><th scope="col">Who signs</th><th scope="col">State</th><th scope="col">Last step</th></tr></thead>
      <tbody>{rows.map((d) => (
        <tr key={d.id} data-testid="doc-row"><td><a href={`${words.base}/${d.id}`}>{d.title}</a> <span className="sd-small">{d.number}</span></td><td>{d.signers.map((s) => s.name).join(', ')}</td><td><SignState state={d.state} /></td><td>{stateLine(d, words.timeZone)}</td></tr>))}</tbody></table></div>
  );
}
export const SignState = ({ state }: { state: DocRow['state'] }) => <span className="sd-state" data-state={state}>{STATE_WORD[state]}</span>;
