import { describe, expect, it } from "vitest";
import { ARTIFACT_FORMATS, artifactText, fileName, tableCsv } from "./exportArtifact";

describe("artifact export", () => {
  it("names the file from the title", () => {
    expect(fileName("Muhasebe 1 2Vize Föyü", "html")).toBe("Muhasebe-1-2Vize-Foyu.html");
    expect(fileName("Işık / ölçüm", "csv")).toBe("Isik-olcum.csv");
    expect(fileName("???", "md")).toBe("artifact.md");
  });

  it("writes tables as CSV with quoting", () => {
    expect(tableCsv({ columns: ["a", "b"], rows: [[1, 'x, "y"'], [null, "z"]] })).toBe('a,b\r\n1,"x, ""y"""\r\n,z');
  });

  it("gives every kind a main format and its text", () => {
    for (const formats of Object.values(ARTIFACT_FORMATS)) expect(formats.length).toBeGreaterThan(0);
    expect(artifactText("markdown", "md", "# Hi")).toBe("# Hi");
    expect(artifactText("html", "html", null, "<p>x</p>")).toBe("<p>x</p>");
    expect(artifactText("chart", "json", { mark: "bar" })).toContain('"mark": "bar"');
  });
});
