import More from "./More";
import Footer from "./Footer";
import { SUBJECT_LIST } from "@/lib/subjects";
import { tools } from "@/lib/publicSite";
export function PublicPage({ title, children, home = false }: { title: string; children: React.ReactNode; home?: boolean }) {
  return (
    <div className="site-page">
      <header>
        <a href="/">Mobic AI</a>
        <div className="flex items-center gap-3">
          <a href="/revision">Revision library</a>
          {!home && <More />}
        </div>
      </header>
      <main>
        <h1>{title}</h1>
        {children}
      </main>
      <Footer />
    </div>
  );
}

export function Overview({ path }: { path: string }) {
  const tool = tools.find(([href]) => href === path) ?? tools[0];
  return (
    <PublicPage title={tool[1]} home={path === "/"}>
      <p>{tool[2]}</p>
      <p>
        Explore the <a href="/revision">revision library</a> for questions, mark schemes and key terms. Enable
        JavaScript to use the interactive tools.
      </p>
      {path === "/" && (
        <>
          <h2>Browse all A-Level subjects and topics</h2>
          <ul>
            {SUBJECT_LIST.map(({ id, fullName }) => (
              <li key={id}>
                <a href={`/revision/${id}`}>{fullName}</a>
              </li>
            ))}
          </ul>
          <Samples />
          <h2>Revision tools</h2>
          {tools.slice(1, 8).map(([href, label, body]) => (
            <p key={href}>
              <a href={href}>{label}</a> — {body}
            </p>
          ))}
        </>
      )}
      {path === "/games" &&
        tools.slice(8).map(([href, label, body]) => (
          <section key={href}>
            <h2>
              <a href={href}>{label}</a>
            </h2>
            <p>{body}</p>
          </section>
        ))}
    </PublicPage>
  );
}

export function Samples() {
  return (
    <section className="space-y-3 py-5">
      <h2 className="font-semibold">A-Level practice questions</h2>
      <p>Condensation joins two monomers and releases water. Hydrolysis uses water to split the bond.</p>
      <details>
        <summary className="cursor-pointer">Biology · How does maltose form from two glucose molecules? (2 marks)</summary>
        <p>Mark scheme — A condensation reaction forms a glycosidic bond (1) and releases one molecule of water (1).</p>
      </details>
      <details>
        <summary className="cursor-pointer">Maths · Find the gradient of y = x³ at x = 2. (2 marks)</summary>
        <p>Mark scheme — Differentiate to get dy/dx = 3x² (1). Substitute x = 2 to get 12 (1).</p>
      </details>
    </section>
  );
}
