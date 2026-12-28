import { cache } from "react";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import { fixTex, katexOpts } from "@/lib/tex";
import { libraryPages } from "@/lib/libraryPages";
import { PublicPage } from "@/components/site/PublicPage";
import { SUBJECT_LIST } from "@/lib/subjects";
import { meta, tools } from "@/lib/publicSite";
import { unitsFor } from "@/lib/topics";
import { loadGlossary, loadSequences } from "@/lib/gameContent";
import { loadQuestions } from "@/lib/content";
import { loadNote, NOTE_LABEL } from "@/lib/notes";
import { PRACTICALS_BANK } from "@/data/practicalsbank";
import { BLITZ_BANK } from "@/data/blitzbank";
import daily from "@/content/daily.json";
import ExamDiagram from "@/components/ExamDiagram";

type Props = { params: Promise<{ path?: string[] }> };
const pages = cache(libraryPages);
export const dynamicParams = false;
export async function generateStaticParams() {
  return (await pages()).map(({ path }) => ({ path }));
}
async function lookup({ params }: Props) {
  const key = ((await params).path ?? []).join("/");
  const entry = (await pages()).find((p) => p.path.join("/") === key);
  if (!entry) notFound();
  return entry;
}
export async function generateMetadata(props: Props) {
  const { path, title, description } = await lookup(props);
  return meta(
    ["/revision", ...path].join("/"),
    path.length === 2 ? title + " | " + SUBJECT_LIST.find((s) => s.id === path[0]).code : title,
    description,
  );
}
function Text({ children }: { children: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[[rehypeKatex, katexOpts]]}>
      {fixTex(children)}
    </Markdown>
  );
}
export default async function Page(props: Props) {
  const {
    path: [id, part],
    title,
    description,
  } = await lookup(props);
  if (!id)
    return (
      <PublicPage title={title}>
        <p>{description}</p>
        <h2>Subjects</h2>
        {SUBJECT_LIST.map((s) => (
          <p key={s.id}>
            <a href={"/revision/" + s.id}>{s.fullName}</a>
          </p>
        ))}
        <h2>Study tools and games</h2>
        {tools.slice(1).map(([url, label, body]) => (
          <p key={url}>
            <a href={url}>{label}</a> — {body}
          </p>
        ))}
      </PublicPage>
    );
  const s = SUBJECT_LIST.find((x) => x.id === id);
  const base = "/revision/" + id;
  const units = unitsFor(s.id);
  const practicals = PRACTICALS_BANK.filter((p) => p.subject === s.name);
  const practical = practicals.find((p) => p.id.toLowerCase() === part);
  const unit = units.find((u) => u.topics[0].id + "-practice" === part);
  const back = (
    <p>
      <a href={base}>{s.fullName}</a>
    </p>
  );
  if (practical)
    return (
      <PublicPage title={title}>
        {back}
        <Text>{practical.summary}</Text>
        {Object.entries({
          "Independent variables": practical.variables.independent,
          "Dependent variables": practical.variables.dependent,
          "Control variables": practical.variables.control,
          Apparatus: practical.apparatus,
          Reagents: practical.reagents,
          "Safety and sources of error": practical.safetyAndErrors,
          Method: practical.steps,
          Observations: practical.observations,
          "Exam technique": practical.examinerNotes,
        })
          .filter(([, items]) => items.length)
          .map(([label, items]) => (
            <section key={label}>
              <h2>{label}</h2>
              <ol>
                {items.map((x, i) => (
                  <li key={i}>
                    <Text>{x}</Text>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        <h2>Check your understanding</h2>
        {practical.quiz.map((q, i) => (
          <details key={i}>
            <summary>{q.question}</summary>
            <Text>{q.options[q.correctIndex]}</Text>
            <Text>{q.explanation}</Text>
          </details>
        ))}
        <p>
          <a href={"/practicals?subject=" + id}>Open interactive practicals</a>
        </p>
      </PublicPage>
    );
  if (part === "recall") {
    const bank = BLITZ_BANK.filter((q) => q.subject === (s.name === "Maths" ? "Mathematics" : s.name));
    return (
      <PublicPage title={title}>
        {back}
        <p>Try each question before revealing the answer.</p>
        {bank.map((q) => (
          <section key={q.id}>
            <Text>{q.question}</Text>
            <ol>
              {q.options.map((o, i) => (
                <li key={i}>
                  <Text>{o}</Text>
                </li>
              ))}
            </ol>
            <details>
              <summary>Answer</summary>
              <Text>{q.options[q.correctIndex]}</Text>
            </details>
          </section>
        ))}
        {(daily[id] ?? []).map((q, i) => (
          <section key={i}>
            <Text>{q.prompt}</Text>
            <details>
              <summary>Worked answer</summary>
              <Text>{q.correct}</Text>
              <Text>{q.explanation}</Text>
            </details>
          </section>
        ))}
        <p>
          <a href={"/blitz?subject=" + id}>Play Speed Blitz</a>
        </p>
      </PublicPage>
    );
  }
  const questions = await loadQuestions(s.id);
  if (unit) {
    const notes = await Promise.all(unit.topics.map(t => loadNote(s.id, t.id)));
    const terms = (await loadGlossary(s.id)).filter(g => unit.topics.some(t => t.id === g.topic));
    return (
      <PublicPage title={title}>
        {back}
        <h2>Revision notes</h2>
        {notes.some(n => n.body)
          ? notes.map((n, i) => n.body && <Text key={i}>{n.body}</Text>)
          : terms.slice(0, 3).map(g => <Text key={g.term}>{g.term + " — " + g.definition}</Text>)}
        {unit.topics.map((t) => {
          const items = questions.filter((q) => q.topic === t.name);
          if (!items.length) return null;
          return (
            <section id={t.id} key={t.id}>
              <h2>{t.name}</h2>
              {items.map((q) => (
                <article key={q.id} id={q.id}>
                  <Text>{q.question}</Text>
                  {q.diagram && <ExamDiagram id={q.diagram} />}
                  <details>
                    <summary>Mark scheme and model answer</summary>
                    <ul>
                      {q.markScheme.map((m, i) => (
                        <li key={i}>
                          <Text>{m}</Text>
                        </li>
                      ))}
                    </ul>
                    <h3>Model answer</h3>
                    <Text>{q.modelAnswer}</Text>
                  </details>
                </article>
              ))}
            </section>
          );
        })}
        {back}
      </PublicPage>
    );
  }
  const [glossary, sequences] = await Promise.all([loadGlossary(s.id), loadSequences(s.id)]);
  const notes = await Promise.all(
    units.flatMap((u) => u.topics).map(async (t) => ({ t, n: await loadNote(s.id, t.id) })),
  );
  return (
    <PublicPage title={title}>
      <p>{description}</p>
      <p>
        <a href={base + "/recall"}>Quick recall</a> · <a href="#terms">Key terms</a> ·{" "}
        <a href={"/practice?subject=" + s.id}>Start practising</a>
      </p>
      <h2>Sample practice questions</h2>
      {questions.filter(q => !q.diagram).slice(0, 2).map(q => (
        <article key={q.id}>
          <Text>{q.question}</Text>
          <details>
            <summary>Mark scheme</summary>
            {q.markScheme.map((m, i) => <Text key={i}>{m}</Text>)}
          </details>
        </article>
      ))}
      {units.map((u) => (
        <section key={u.unit}>
          <h2>{u.unit}</h2>
          <ul>
            {u.topics.map((t) => (
              <li key={t.id}>
                {questions.some((q) => q.topic === t.name) ? (
                  <a href={base + "/" + u.topics[0].id + "-practice#" + t.id}>{t.name}</a>
                ) : (
                  t.name
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {notes
        .filter(({ n }) => n.body)
        .map(({ t, n }) => (
          <section key={t.id}>
            <h2>
              {t.name} · {NOTE_LABEL[n.status]}
            </h2>
            <Text>{n.body}</Text>
          </section>
        ))}
      {practicals.length > 0 && (
        <>
          <h2>Required practicals</h2>
          {practicals.map((p) => (
            <p key={p.id}>
              <a href={base + "/" + p.id.toLowerCase()}>
                {p.number}. {p.title}
              </a>
            </p>
          ))}
        </>
      )}
      {sequences.map((x) => (
        <section key={x.title}>
          <h2>{x.title}</h2>
          <ol>
            {x.steps.map((item, i) => (
              <li key={i}>
                <Text>{item}</Text>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <h2 id="terms">Key terms</h2>
      {glossary.map((g) => (
        <details key={g.term}>
          <summary>{g.term}</summary>
          <Text>{g.definition}</Text>
        </details>
      ))}
    </PublicPage>
  );
}
