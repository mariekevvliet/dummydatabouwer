// Bewijst dat de bewaker werkt: zonder deze test weet je niet of "geen netwerk" echt gecontroleerd wordt.
import http from "node:http";
import net from "node:net";
import { describe, expect, it } from "vitest";
import { NetwerkVerbodenFout, vergeefPogingen } from "./netwerkbewaker.js";

describe("netwerkbewaker", () => {
  it.each([
    ["fetch", () => fetch("https://example.org")],
    ["XMLHttpRequest", () => new XMLHttpRequest()],
    ["WebSocket", () => new WebSocket("wss://example.org")],
    ["http.request", () => http.request("http://example.org")],
    ["net.connect", () => net.connect(443, "example.org")],
  ])("blokkeert %s", (via, poging) => {
    expect(poging).toThrow(NetwerkVerbodenFout);
    expect(vergeefPogingen()).toEqual([via]);
  });

  it("telt ook een poging waarvan de fout is ingeslikt", () => {
    try {
      void fetch("https://example.org");
    } catch {
      // stil ingeslikt, zoals slordige code dat zou doen
    }
    expect(vergeefPogingen()).toEqual(["fetch"]);
  });
});
