import type { CallDetail, CallRow, CallSegment, RecordingLink } from "../api/calls";

/**
 * The call behind a sample row (Analytics' "Sample data", and the fixtures' "call-1"): the same sheet Outreach
 * opens, with a summary, a timed transcript, the caller's note, the details and a recording to play. Built from the
 * row alone, the same every time for the same row; the recording is made in the browser (speech-like tones).
 * Nothing here is saved: the sample call cannot be edited.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Whether an id is a sample's rather than a real call's (real calls have database ids). */
export const isSampleCall = (id: string): boolean => !UUID.test(id);

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}
const pick = <T,>(seed: string, items: readonly T[]): T => items[Math.floor(unit(seed) * items.length)] as T;
const firstOf = (name: string | null | undefined, fallback: string) => (name ?? "").trim().split(/\s+/)[0] || fallback;

type Line = ["caller" | "candidate", string];
type Talk = { lines: Line[]; summary: { text: string; points: string[]; next: string | null } | null; note: string | null };

/** What the call said, agreeing with the note the row already shows. */
function talkOf(row: CallRow): Talk {
  const s = row.id;
  const caller = firstOf(row.caller.name, "Your recruiter");
  const who = firstOf(row.candidate?.name, "there");
  const role = row.campaign?.name || row.candidate?.title || "this role";
  const notice = pick(`${s}n`, [30, 45, 60, 90]);
  const current = 14 + Math.round(unit(`${s}c`) * 22);
  const slot = pick(`${s}s`, ["Thursday at 11", "Friday at 4", "Monday at 3", "Tuesday morning"]);
  const note = row.summary;
  switch (row.outcome) {
    case "connected": {
      const kinds: Record<string, { says: string; close: string; next: string; point: string }> = {
        "Interested, notice is 60 days": { says: "Sounds good, I'm interested.", close: "I'll share your profile with the hiring manager today.", next: "Share the profile with the hiring manager", point: "Interested in the role" },
        "Strong on systems, booked the tech round": { says: "I've led most of the systems work in my current team.", close: `Let's book the technical round for ${slot}.`, next: `Send the invite for ${slot}`, point: "Led the systems work in their team" },
        "Wants a remote option": { says: "Is it remote? I'd only move for a remote role.", close: "Let me check remote with the hiring manager and come back.", next: "Ask the hiring manager about remote", point: "Will only move for a remote role" },
        "Expects 30% over current": { says: "I'm open to it, but I'd need about 30% over what I make now.", close: "I'll check the band and come back to you.", next: "Check the band with the client", point: "Asks about 30% over current pay" },
        "Happy to talk to the hiring manager": { says: "I'd like to speak with the hiring manager before anything else.", close: "I'll set that up this week.", next: "Book a call with the hiring manager", point: "Wants to meet the hiring manager first" },
      };
      const k = (note && kinds[note]) || { says: "That sounds interesting, tell me more.", close: "I'll send the details by email today.", next: "Email the role details", point: "Open to hearing more" };
      const n = note === "Interested, notice is 60 days" ? 60 : notice;
      return {
        note,
        lines: [
          ["caller", `Hi ${who}, this is ${caller}. I'm hiring for a ${role} role. Is now a good time?`],
          ["candidate", "Yes, go ahead."],
          ["caller", "The team owns the product end to end, and your background looks close to what they need."],
          ["candidate", k.says],
          ["caller", "Where are you on notice period and pay?"],
          ["candidate", `${n} days notice. I'm at ${current} lakh right now.`],
          ["caller", k.close],
          ["candidate", "Thanks, talk soon."],
        ],
        summary: { text: `${who} talked through the ${role} role. ${note ?? "Open to hearing more"}.`, points: [k.point, `${n} days notice`, `At ${current} lakh`], next: k.next },
      };
    }
    case "call_back":
      return {
        note,
        lines: [
          ["caller", `Hi ${who}, ${caller} here about a ${role} role. Is this a good time?`],
          ["candidate", "I'm at work right now. Could you call me back later?"],
          ["caller", "Of course. I'll send a short note with the role meanwhile."],
          ["candidate", "Thanks, talk then."],
        ],
        summary: { text: `${who} was busy and asked to be called back.`, points: [note ?? "Call back later", "Send the role in writing first"], next: `Call ${who} back` },
      };
    case "not_interested":
      return {
        note: note ?? "Happy where they are, not looking",
        lines: [
          ["caller", `Hi ${who}, this is ${caller}. I'm hiring a ${role}.`],
          ["candidate", "Thanks, but I moved roles a few months ago and I'm not looking."],
          ["caller", "Understood. Can I check in again in six months?"],
          ["candidate", "Sure, that's fine."],
        ],
        summary: { text: `${who} isn't looking right now and is fine with a check-in later.`, points: ["Moved roles recently", "Check in again in six months"], next: null },
      };
    case "voicemail":
      return {
        note,
        lines: [["caller", `Hi ${who}, this is ${caller}. I'm calling about a ${role} role that fits your background. I'll send the details by email; call me back when you can. Thanks.`]],
        summary: null,
      };
    default:
      return { note, lines: [], summary: null };
  }
}

function timed(lines: Line[], seconds: number, names: { caller: string; candidate: string }): CallSegment[] {
  const words = lines.map(([, t]) => t.split(/\s+/).length);
  const total = words.reduce((a, b) => a + b, 0);
  const step = (seconds - 2) / (total + lines.length * 1.4);
  let t = 0.8;
  return lines.map(([who, text], i) => {
    const start = Math.round(t * 10) / 10;
    t += (words[i] ?? 1) * step;
    const end = Math.round(Math.min(t, seconds) * 10) / 10;
    t += 1.4 * step;
    return { start, end, role: who, name: who === "caller" ? names.caller : names.candidate, text };
  });
}

const made = new Map<string, CallDetail>();

export function sampleCallDetail(row: CallRow): CallDetail {
  const known = made.get(row.id);
  if (known) return known;
  const talk = talkOf(row);
  const seconds = row.durationSeconds ?? (talk.lines.length ? 30 : null);
  const segments = seconds && talk.lines.length
    ? timed(talk.lines, seconds, { caller: firstOf(row.caller.name, "Recruiter"), candidate: firstOf(row.candidate?.name, "Candidate") })
    : [];
  const playable = segments.length > 0 && !!seconds;
  const detail: CallDetail = {
    ...row,
    durationSeconds: seconds,
    summary: talk.summary?.text.split(". ")[0] ?? row.summary,
    summaryState: talk.summary ? "ready" : "none",
    hasRecording: playable,
    hasTranscript: segments.length > 0,
    notes: talk.note || null,
    summaryDetail: talk.summary ? { text: talk.summary.text, points: talk.summary.points, nextStep: talk.summary.next, at: row.at } : null,
    segments,
    transcript: null,
    recording: { available: playable, mime: playable ? "audio/wav" : null, seconds },
    canEdit: false,
    byHand: false,
  };
  made.set(row.id, detail);
  return detail;
}

/* ── the recording: speech-like tones under each line, quiet between ── */

const RATE = 8000;
const links = new Map<string, RecordingLink>();

function wav(seconds: number, segments: readonly CallSegment[], seed: string): Blob {
  const n = Math.ceil(seconds * RATE);
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  text(0, "RIFF"); data.setUint32(4, 36 + n * 2, true); text(8, "WAVE"); text(12, "fmt ");
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, RATE, true); data.setUint32(28, RATE * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  text(36, "data"); data.setUint32(40, n * 2, true);
  for (const seg of segments) {
    const base = seg.role === "caller" ? 150 : 210;
    const from = Math.floor(seg.start * RATE);
    const to = Math.min(n, Math.floor(seg.end * RATE));
    const wobble = 3 + unit(`${seed}${seg.start}`) * 2;
    for (let i = from; i < to; i++) {
      const t = i / RATE;
      const syllable = Math.max(0, Math.sin(2 * Math.PI * wobble * t)) ** 0.6;
      const pitch = base * (1 + 0.08 * Math.sin(2 * Math.PI * 0.7 * t));
      const v = Math.sin(2 * Math.PI * pitch * t) * 0.6 + Math.sin(4 * Math.PI * pitch * t) * 0.25 + Math.sin(6 * Math.PI * pitch * t) * 0.1;
      data.setInt16(44 + i * 2, Math.round(v * syllable * 0.22 * 32767), true);
    }
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}

/** A playable address for a sample call's recording, made once per call. */
export function sampleRecordingLink(id: string): RecordingLink {
  const known = links.get(id);
  if (known) return known;
  const call = made.get(id);
  const seconds = call?.recording.seconds ?? 30;
  const blob = wav(seconds, call?.segments ?? [], id);
  const link = { url: URL.createObjectURL(blob), expiresAt: Number.MAX_SAFE_INTEGER, bytes: blob.size };
  links.set(id, link);
  return link;
}
