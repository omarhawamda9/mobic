"use client";

import { useState } from "react";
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
  const { strengths, units, notes, counts, refresh } = useProgress(subject, year);
  const wide = useMinWidth(1280);
  const [picked, setPicked] = useState<string | null>(null);
  const written = notes ? strengths.filter((s) => notes[s.topic.id]?.status !== "blank").length : 0;
  const current = picked && strengths.some((s) => s.topic.id === picked) ? picked : (strengths[0]?.topic.id ?? null);
  const currentUnit = strengths.find((s) => s.topic.id === current)?.unit;

  const tree = (
    <TopicTree
      units={units}
      mode="single"
      selected={wide && current ? [current] : []}
      activeUnit={wide ? currentUnit : undefined}
      counts={counts}
      countLabel="notes"
      heading="Topics with revision notes"
      onPick={(id) => (wide ? setPicked(id) : onOpenTopic(id))}
    />
  );

  return (
    <div className="m-page space-y-6">
      <header>
        <h1 className="text-3xl font-bold leading-tight text-[color:var(--m-heading)]">Notes</h1>
        <p className="mt-1 text-[15px] text-[color:var(--m-muted)]">
          One page for every topic: the notes, your results, what to do next and the key terms.
          {notes ? (written === 0 ? " The notes are being written, topic by topic." : ` ${written} of ${strengths.length} topics have notes.`) : ""}
        </p>
      </header>
      {wide && current ? (
        <div className="grid grid-cols-[21rem_minmax(0,1fr)] gap-x-10">
          <div className="max-h-[calc(100dvh-14rem)] self-start overflow-y-auto pr-2">{tree}</div>
          <div>
            <TopicPage key={`${subject}-${current}`} embedded subject={subject} year={year} topicId={current} from="notes" onBack={() => {}} actions={actions} onChange={refresh} />
          </div>
        </div>
      ) : (
        tree
      )}
    </div>
  );
}
