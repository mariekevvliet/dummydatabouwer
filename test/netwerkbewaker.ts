// Draait voor elke testfile (vitest setupFiles). Elke poging om naar buiten te gaan
// gooit een fout én wordt geteld, zodat een test ook faalt als de fout ergens wordt ingeslikt.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import dgram from "node:dgram";
import dns from "node:dns";
import { afterEach, expect } from "vitest";

export const pogingen: string[] = [];

export class NetwerkVerbodenFout extends Error {
  constructor(via: string) {
    super(`Netwerkverzoek tijdens test geblokkeerd (${via}). Deze tools moeten offline werken.`);
    this.name = "NetwerkVerbodenFout";
  }
}

function blokkeer(via: string): never {
  pogingen.push(via);
  throw new NetwerkVerbodenFout(via);
}

const vervang = (obj: object, key: string, via: string) => {
  Object.defineProperty(obj, key, {
    configurable: true,
    writable: true,
    value: () => blokkeer(via),
  });
};

vervang(globalThis, "fetch", "fetch");
for (const naam of ["XMLHttpRequest", "WebSocket", "EventSource"]) {
  Object.defineProperty(globalThis, naam, {
    configurable: true,
    writable: true,
    value: class {
      constructor() {
        blokkeer(naam);
      }
    },
  });
}
vervang(http, "request", "http.request");
vervang(http, "get", "http.get");
vervang(https, "request", "https.request");
vervang(https, "get", "https.get");
vervang(net, "connect", "net.connect");
vervang(net, "createConnection", "net.createConnection");
vervang(net.Socket.prototype, "connect", "net.Socket.connect");
vervang(tls, "connect", "tls.connect");
vervang(dgram, "createSocket", "dgram.createSocket");
vervang(dns, "lookup", "dns.lookup");
vervang(dns.promises, "lookup", "dns.promises.lookup");

/** Alleen voor de test van de bewaker zelf: tellen zonder dat de afterEach faalt. */
export function vergeefPogingen(): string[] {
  return pogingen.splice(0, pogingen.length);
}

afterEach(() => {
  const gezien = pogingen.splice(0, pogingen.length);
  expect(gezien, `netwerkverzoeken tijdens deze test: ${gezien.join(", ")}`).toEqual([]);
});
