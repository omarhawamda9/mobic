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
          <h2>A-Level subjects and exam boards</h2>
          <ul>
            {SUBJECT_LIST.map(({ id, fullName }) => (
              <li key={id}>
                <a href={`/revision/${id}`}>{fullName}</a>
              </li>
            ))}
          </ul>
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
