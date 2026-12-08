import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ControlView } from "../FilterControls";

/** Years in the filter panel are two boxes, From and To; an open side is an empty box whose placeholder says so. */
describe("a range as From and To boxes", () => {
  const years = { kind: "range", min: 0, max: 25, step: 1, unit: "yrs", plus: true } as const;
  const html = (value: [number, number]) =>
    renderToStaticMarkup(<ControlView c={years} id="years" value={value} onChange={() => {}} label="Total experience" boxes />);

  it("shows the values set, with the unit, and an open top as 25+", () => {
    const out = html([4, 25]);
    expect(out).toContain(">From<");
    expect(out).toContain(">To<");
    expect(out).toContain('value="4"');
    expect(out).toContain('placeholder="25+"');
    expect(out).toContain('aria-label="Total experience to" value=""');
    expect(out.match(/fd-box-u/g)).toHaveLength(2);
  });

  it("leaves both boxes empty for any number of years", () => {
    const out = html([0, 25]);
    expect(out).toContain('aria-label="Total experience from" value=""');
    expect(out).not.toContain("fd-range-track");
  });

  it("keeps the slider where boxes are not asked for (the filters dialog)", () => {
    expect(renderToStaticMarkup(<ControlView c={years} id="y" value={[4, 10]} onChange={() => {}} label="Years" />)).toContain("fd-range-track");
  });
});
