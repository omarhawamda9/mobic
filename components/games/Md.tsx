"use client";

import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import "katex/contrib/mhchem";
import { fixTex, katexOpts } from "@/lib/tex";

/** Markdown with maths, in the app's theme colours (the exam sheet has its own paper styling). */
export default function Md({ children, className = "" }: { children: string; className?: string }) {
  return (
    <div className={`break-words leading-relaxed [&_p]:my-1.5 [&>:first-child]:mt-0 [&>:last-child]:mb-0 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[[rehypeKatex, katexOpts]]}>
        {fixTex(children)}
      </ReactMarkdown>
    </div>
  );
}
