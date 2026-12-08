import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, unzip, zip } from "./zip";

const text = (s: string) => new TextEncoder().encode(s);

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(text("123456789"))).toBe(0xcbf43926);
  });
  it("round-trips files, including UTF-8 names and binary data", async () => {
    const binary = new Uint8Array(1000).map((_, i) => (i * 7) % 256);
    const files = [
      { name: "trademetrics.json", data: text('{"a":1}') },
      { name: "screenshots/ä/before.webp", data: binary },
      { name: "empty.txt", data: new Uint8Array() },
    ];
    const out = await unzip(zip(files));
    expect(out.map((f) => f.name)).toEqual(files.map((f) => f.name));
    expect(out[1].data).toEqual(binary);
    expect(new TextDecoder().decode(out[0].data)).toBe('{"a":1}');
  });
  it("reads deflated entries written by other tools", async () => {
    const plain = text("hello ".repeat(200));
    const stored = zip([{ name: "a.txt", data: plain }]);
    // Rewrite the entry as deflate (method 8) to imitate a ZIP made by an archiver.
    const packed = deflateRawSync(plain);
    const name = text("a.txt");
    const head = new Uint8Array(30 + name.length);
    head.set(stored.subarray(0, 30 + name.length));
    const h = new DataView(head.buffer);
    h.setUint16(8, 8, true);
    h.setUint32(18, packed.length, true);
    const central = stored.subarray(30 + name.length + plain.length);
    const record = central.slice(0, 46 + name.length);
    const r = new DataView(record.buffer);
    r.setUint16(10, 8, true);
    r.setUint32(20, packed.length, true);
    const end = central.slice(46 + name.length);
    new DataView(end.buffer).setUint32(16, head.length + packed.length, true);
    const file = new Uint8Array([...head, ...packed, ...record, ...end]);
    expect((await unzip(file))[0].data).toEqual(plain);
  });
  it("rejects files that are not ZIPs or are damaged", async () => {
    await expect(unzip(text("not a zip at all, just some text"))).rejects.toThrow("not a ZIP");
    const bad = zip([{ name: "a.txt", data: text("abc") }]);
    bad[30 + 5] ^= 0xff; // flip a data byte
    await expect(unzip(bad)).rejects.toThrow("damaged");
  });
});
