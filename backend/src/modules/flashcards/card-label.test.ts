import { describe, expect, test } from "bun:test";
import { cardLabel, cardLabelHtml } from "./flashcards.service";

describe("cardLabel", () => {
  test("forward cards show the front", () => {
    expect(cardLabel("fwd", { front: "Capital of France?", back: "Paris" })).toBe("Capital of France?");
  });

  test("reverse cards show the back", () => {
    expect(cardLabel("rev", { front: "Paris", back: "Capital of France" })).toBe("Capital of France");
  });

  test("cloze gaps show their answers, hints dropped", () => {
    expect(cardLabel("c1", { text: "{{c1::Paris}} is the capital of {{c2::France::country}}." })).toBe("Paris is the capital of France.");
  });

  test("rich HTML is stripped for the plain label but kept for the rich label", () => {
    const content = { front: "<p>What is your name</p>", back: "<p>Whats up</p>" };
    expect(cardLabel("fwd", content)).toBe("What is your name");
    expect(cardLabelHtml("fwd", content)).toBe("<p>What is your name</p>");
  });

  test("reverse cards keep the back's HTML", () => {
    const content = { front: "<p>Paris</p>", back: "<p>Capital of <strong>France</strong></p>" };
    expect(cardLabel("rev", content)).toBe("Capital of France");
    expect(cardLabelHtml("rev", content)).toBe("<p>Capital of <strong>France</strong></p>");
  });

  test("entities are decoded after stripping, images and math become text", () => {
    const front = '<p>Fish &amp; chips, pi <span data-type="inline-math" data-latex="\\pi"></span> <img src="x.png"></p>';
    expect(cardLabel("fwd", { front, back: "y" })).toBe("Fish & chips, pi \\pi [image]");
  });

  test("cloze answers replace gaps inside HTML", () => {
    const content = { text: "<p>{{c1::Paris}} is the capital.</p>" };
    expect(cardLabel("c1", content)).toBe("Paris is the capital.");
    expect(cardLabelHtml("c1", content)).toBe("<p>Paris is the capital.</p>");
  });

  test("long text is cut", () => {
    const label = cardLabel("fwd", { front: "x".repeat(300), back: "y" });
    expect(label.length).toBe(140);
    expect(label.endsWith("…")).toBe(true);
  });
});
