import { groups } from "@/lib/publicSite";

export default function Footer({ compact = false, mobile = false }: { compact?: boolean; mobile?: boolean }) {
  return (
    <footer className="site-footer">
      <nav aria-label="Site directory">
        {groups.map(({ title, links }) => {
          const items = links.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ));
          return mobile ? (
            <details key={title}>
              <summary>{title}</summary>
              {items}
            </details>
          ) : (
            <section key={title}>
              <h2>{title}</h2>
              {items}
            </section>
          );
        })}
      </nav>
      <div className="credit">
        <span>© {new Date().getFullYear()} Mobic AI</span>
        <span>
          Founded by <a href="/info/omar-hawamda">Omar Hawamda</a> · London, UK
        </span>
      </div>
      {!compact && <p>Independent of AQA, Pearson Edexcel and OCR.</p>}
    </footer>
  );
}
