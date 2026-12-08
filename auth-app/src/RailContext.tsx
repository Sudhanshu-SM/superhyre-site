import type { ReactNode } from "react";

/**
 * The top of the chat list belongs to automated search (7 Dec: the owner asked for the day's figures to go and the top to be about
 * automated search alone, simple to set up and use). The title names the campaign the chat is about, or all campaigns; what is under it
 * (RailDaily.tsx) is that campaign's automated search, or the workspace's.
 */

type Props = {
  /** The campaign the chat is about, or null for everything. */
  campaign: { id: string; name: string } | null;
  children?: ReactNode;
};

export function RailContext({ campaign, children }: Props) {
  return (
    <section className="hx-top" aria-label={campaign ? `Automated search for ${campaign.name}` : "Automated search, all campaigns"}>
      <div className="hx-wk">
      <p className="hx-wk-t">
        <span className="hx-wk-c" title={campaign ? campaign.name : "All campaigns"}>{campaign ? campaign.name : "All campaigns"}</span>
      </p>
      {children}
      </div>
    </section>
  );
}
