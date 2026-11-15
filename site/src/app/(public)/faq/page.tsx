import Link from 'next/link';
import { faq } from '@kit/seo/jsonld.ts';
import { Crumbs } from '@/components/Shell';
import { JsonLd } from '@/components/JsonLd';
import { meta } from '@/lib/meta';

export const metadata = meta({ title: 'Questions about Almash and its companies', path: '/faq',
  description: 'What Almash is, how its companies relate, how to reach the right team, how hiring works and how to work with Almash as a partner or supplier.' });

const FAQ: Array<{ question: string; answer: string }> = [
  { question: 'What is Almash?', answer: 'Almash is a Toronto group of companies. Each company serves its own customers under its own name, and Almash gives them the shared systems, the team and the operating approach: find real demand, build a real system, and make it last.' },
  { question: 'Which companies are part of Almash?', answer: 'The companies page lists every Almash company with what it does and a link to its own site. Customers buy from and talk to each company directly.' },
  { question: 'I am a customer of one of the companies. Who do I contact?', answer: 'Contact that company through its own website: it has your order, booking or account and replies fastest. Write to Almash only when a question is about the group itself.' },
  { question: 'How do I apply for a role?', answer: 'Every open role across the group is on the Almash careers page. Choose a role, read what it involves and apply on its page. One application reaches the team that is hiring.' },
  { question: 'Can I partner with or supply Almash?', answer: 'Yes. Use the contact page, say which company or which part of the group your offer is for, and the right person replies.' },
  { question: 'How do I stop emails from Almash?', answer: 'Every marketing email has a one-click unsubscribe link. Emails about something you asked for, such as an application, are always sent.' }
];

export default function Faq() {
  const trail: Array<[string, string?]> = [['Home', '/'], ['FAQ']];
  return (
    <>
      <JsonLd path="/faq" trail={trail} nodes={[faq(FAQ)]} />
      <Crumbs trail={trail} />
      <section className="section">
        <div className="wrap narrow">
          <h1 className="h-1">Questions and answers</h1>
          <div className="prose" style={{ marginTop: 'var(--s-6)' }}>
            {FAQ.map((q) => (<div key={q.question}><h2>{q.question}</h2><p className="muted">{q.answer}</p></div>))}
          </div>
          <div className="actions">
            <Link className="btn-a btn-a--solid" href="/brands">See the Almash companies</Link>
            <Link className="btn-a btn-a--line" href="/contact">Contact Almash</Link>
          </div>
        </div>
      </section>
    </>
  );
}
