import { notFound } from "next/navigation";
import { info } from "@/lib/info";
import { email, linkedIn, youtube, meta } from "@/lib/publicSite";
import { PublicPage } from "@/components/site/PublicPage";
import Feedback from "@/components/site/Feedback";
type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(info).map((slug) => ({ slug }));
}
async function read({ params }: Props) {
  const { slug } = await params;
  if (!Object.hasOwn(info, slug)) notFound();
  return { slug, ...info[slug] };
}
export async function generateMetadata(props: Props) {
  const { slug, title, sections } = await read(props);
  return meta(
    "/info/" + slug,
    slug === "omar-hawamda" ? "Omar Hawamda, founder of Mobic AI" : title,
    sections[0][1].split(". ")[0].replace(/\.$/, "") + ".",
  );
}
export default async function Page(props: Props) {
  const { slug, title, sections } = await read(props);
  return (
    <PublicPage title={title}>
      {sections.map(([head, body]) => (
        <section key={head}>
          <h2>{head}</h2>
          <p>{body}</p>
        </section>
      ))}
      {slug === "about" && (
        <p>
          <a href="/info/omar-hawamda">Meet Omar Hawamda</a>
        </p>
      )}
      {slug === "licences" && (
        <p>
          <a href="/credits.txt">Read the software licence notices</a>
        </p>
      )}
      {slug === "feedback" ? (
        <Feedback />
      ) : (
        <p>
          <a href="/info/feedback">Send feedback</a>
        </p>
      )}
      <p>
        <a href={"mailto:" + email}>{email}</a>
      </p>
      {["contact", "omar-hawamda"].includes(slug) && (
        <p>
          <a href={linkedIn}>Omar Hawamda on LinkedIn</a> · <a href={youtube}>Mobic AI on YouTube</a>
        </p>
      )}
    </PublicPage>
  );
}
