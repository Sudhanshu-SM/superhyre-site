import { useCallback, useEffect, useState } from "react";
import { LIVE } from "../../api/client";
import { frontierApi } from "../../api/frontier";
import { announceSeen, onSeen } from "../../autoSearchOpen";
import type { Candidate } from "../../sourcing";
import { useToast } from "../../toast";
import { isNew } from "../model/feed";

export type Seen = {
  /** Opened on this visit (the server's "new" catches up on the next read). */
  seen: ReadonlySet<string>;
  /** Opening a person: no longer new, here, on the server and on every other list that shows them. */
  markOpened: (id: string) => void;
  /** "Mark all seen", with Undo. */
  markAllSeen: () => void;
};

/**
 * "New" is per member and kept on the server: a person is new until this member opens them. Opening one clears it at once
 * here, tells the chat's lists, and writes it to the server.
 */
export function useSeen(campaignId: string, people: readonly Candidate[], reload: () => void): Seen {
  const toast = useToast();
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const add = useCallback((ids: readonly string[]) => setSeen((had) => new Set([...had, ...ids])), []);

  // Opened somewhere else (the chat's Latest candidates): new is cleared here too.
  useEffect(
    () =>
      onSeen((d) => {
        if (d.campaignId !== campaignId) return;
        add(d.people === "all" ? people.map((c) => c.id) : d.people);
      }),
    [campaignId, people, add],
  );

  const tellServer = useCallback(
    (ids: string[]) => {
      announceSeen(campaignId, ids);
      if (LIVE) void frontierApi.viewed(campaignId, ids).catch(() => undefined);
    },
    [campaignId],
  );

  const markOpened = useCallback(
    (id: string) => {
      const person = people.find((c) => c.id === id);
      if (!person || !isNew(person, seen)) return;
      add([id]);
      tellServer([id]);
    },
    [people, seen, add, tellServer],
  );

  const markAllSeen = useCallback(() => {
    const ids = people.filter((c) => isNew(c, seen)).map((c) => c.id);
    if (!ids.length) return;
    add(ids);
    tellServer(ids);
    toast(`${ids.length} marked as seen.`, "done", {
      label: "Undo",
      onClick: () => {
        setSeen((had) => new Set([...had].filter((id) => !ids.includes(id))));
        void frontierApi.unviewed(campaignId, ids).then(reload).catch(() => undefined);
      },
    });
  }, [people, seen, add, tellServer, toast, campaignId, reload]);

  return { seen, markOpened, markAllSeen };
}
