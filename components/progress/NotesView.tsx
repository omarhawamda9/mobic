"use client";
import { updateQuery } from "@/lib/routes";
import { useSearchParams } from "next/navigation";

import { useRef } from "react";
import type { Subject } from "@/types/mobic";
import type { ProgressActions } from "./ProgressView";
import TopicPage from "./TopicPage";
import TopicTree from "./TopicTree";
import { useMinWidth } from "./useWide";
import { useProgress } from "./useProgress";

/**
 * Revision notes. On large screens: the topic tree on the left and the chosen topic's page beside it.
 * On smaller screens: the tree is the page, and a topic opens on its own page.
 */
export default function NotesView({ subject, year, onOpenTopic, actions }: { subject: Subject; year: 12 | 13; onOpenTopic: (id: string) => void; actions: ProgressActions }) {
  const { strengths, units, notes, counts, refresh } = useProgress(subject, year, true);
  const { ref, wide } = useMinWidth(770);
  const article = useRef<HTMLDivElement>(null);
  const picked = useSearchParams().get("topic");
  const written = notes ? strengths.filter((s) => notes[s.topic.id]?.status !== "blank").length : 0;
  const current = picked && strengths.some((s) => s.topic.id === picked) ? picked : (strengths[0]?.topic.id ?? null);
  const currentUnit = strengths.find((s) => s.topic.id === current)?.unit;

  const tree = (
    <TopicTree key={subject}
      units={units}
      mode="single"
      selected={wide && current ? [current] : []}
      activeUnit={wide ? currentUnit : undefined}
      counts={counts}
      countLabel="notes"
      heading="Topics with revision notes"
      onPick={(id) => {
        if (!wide) return onOpenTopic(id);
        updateQuery({topic:id});
        requestAnimationFrame(() => article.current?.scrollIntoView({ block: "start" }));
      }}
    />
  );

  return (
    <div ref={ref} className="m-page space-y-6">
      <header className="print:hidden">
        <h1 className="m-title">Notes</h1>
        <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
          Choose a topic to review its notes, key terms and practice steps.
          {notes ? (written === 0 ? " The notes are being written, topic by topic." : ` ${written} of ${strengths.length} topics have notes.`) : ""}
        </p>
      </header>
      {wide && current ? (
        <div className="grid grid-cols-[minmax(16rem,30%)_minmax(0,1fr)] gap-x-8 print:block">
          <div className="m-topics print:hidden">{tree}</div>
          <div ref={article} className="min-w-0 scroll-mt-5">
            <TopicPage key={`${subject}-${current}`} embedded subject={subject} year={year} topicId={current} from="notes" onBack={() => {}} actions={actions} onChange={refresh} />
          </div>
        </div>
      ) : (
        current && current === picked ?
          <TopicPage subject={subject} year={year} topicId={current} from="notes" onBack={() => updateQuery({topic:null})} actions={actions} onChange={refresh} /> : tree
      )}
    </div>
  );
}
