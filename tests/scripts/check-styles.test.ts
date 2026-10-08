import { findStyleViolations } from "@/scripts/check-styles/find";

const f = (path: string, text: string) => findStyleViolations([{ path, text }]);

describe("findStyleViolations", () => {
  it("flags inline style with real properties", () => {
    expect(f("a.tsx", `const x = <div style={{ color: "red" }} />;`)).toEqual([
      { path: "a.tsx", line: 1, rule: "inline-style" },
    ]);
  });
  it("allows custom-property styles", () => {
    expect(f("a.tsx", `<div style={{ "--value": "40%" }} />`)).toEqual([]);
  });
  it("flags mixed styles and reports 1-based lines", () => {
    const text = `a\n<div style={{ "--v": "1", width: 3 }} />`;
    expect(f("a.tsx", text)).toEqual([{ path: "a.tsx", line: 2, rule: "inline-style" }]);
  });
  it.each([
    ["a variable", `<div style={someVar} />`],
    ["a function call", `<div style={fn()} />`],
    ["spaces around =", `<div style = {{ color: "red" }} />`],
    ["a space inside the braces", `<div style={ { color: "red" } } />`],
    ["a spread", `<div style={{ ...rest }} />`],
    ["an unquoted custom-looking key", `<div style={{ width: "--x" }} />`],
  ])("flags %s", (_n, text) => {
    expect(f("a.tsx", text)).toEqual([{ path: "a.tsx", line: 1, rule: "inline-style" }]);
  });
  it("allows an empty style object and spaced custom properties", () => {
    expect(f("a.tsx", `<div style={{}} />`)).toEqual([]);
    expect(f("a.tsx", `<div style={ { "--v": "1" } } />`)).toEqual([]);
    expect(f("a.tsx", `<div style = {{ "--v": "1" }} />`)).toEqual([]);
    expect(f("a.tsx", `<div style={{ "--v": "1" } as React.CSSProperties} />`)).toEqual([]);
  });
  it("flags hex colours in css", () => {
    expect(f("a.module.css", `.a {\n  color: #fff;\n}`)).toEqual([
      { path: "a.module.css", line: 2, rule: "hex-colour" },
    ]);
  });
  it("flags 4, 6 and 8 digit hex in tsx", () => {
    const text = `const a = "#abcd";\nconst b = "#1F7A4D";\nconst c = "#1F7A4DCC";`;
    expect(f("a.tsx", text).map((v) => v.line)).toEqual([1, 2, 3]);
  });
  it("ignores anchors and non-colour hashes", () => {
    expect(f("a.tsx", `<a href="#main">x</a> <a href="#section-1">y</a> #12345`)).toEqual([]);
  });
  it("is clean for tokens", () => {
    expect(f("a.module.css", `.a { color: var(--color-text); }`)).toEqual([]);
  });
});
