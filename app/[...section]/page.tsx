import { meta, tools } from "@/lib/publicSite";
import { notFound } from "next/navigation";
import { parseRoute } from "@/lib/routes";
import Page from "../page";

export default async function Section({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const { section } = await params;
  if (!parseRoute("/" + section.join("/"), new URLSearchParams()).valid)
    notFound();
  return <Page />;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const path = "/" + (await params).section.join("/");
  const tool = tools.find(([url]) => url === path);
  return tool
    ? meta(path, tool[1], tool[2])
    : { robots: { index: false, follow: true } };
}
