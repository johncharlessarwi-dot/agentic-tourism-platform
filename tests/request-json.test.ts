import { describe, expect, it } from "vitest";
import { isJsonContentType, readLimitedJson, RequestTooLargeError } from "../lib/request-json";

describe("bounded JSON request reader", () => {
  it("accepts JSON media type parameters and rejects malformed trailing parameters", () => {
    const request = (contentType: string) => new Request("http://localhost", { headers: { "content-type": contentType } });
    expect(isJsonContentType(request("application/json"))).toBe(true);
    expect(isJsonContentType(request("application/json; charset=utf-8"))).toBe(true);
    expect(isJsonContentType(request('application/json; charset="utf-8"'))).toBe(true);
    expect(isJsonContentType(request("application/json; unknown"))).toBe(false);
    expect(isJsonContentType(request("application/json; charset=utf-8; unexpected"))).toBe(false);
    expect(isJsonContentType(request("application/jsonjunk"))).toBe(false);
  });
  it("decodes valid JSON", async () => {
    expect(await readLimitedJson(new Request("http://localhost", { method: "POST", body: '{"ok":true}' }))).toEqual({ ok: true });
  });
  it("rejects streaming payloads over the limit without trusting content length", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "x".repeat(20_000) });
    await expect(readLimitedJson(request)).rejects.toBeInstanceOf(RequestTooLargeError);
  });
  it("releases the request stream lock after successful reading", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "{}" });
    await readLimitedJson(request);
    expect(request.body?.locked).toBe(false);
  });
  it("releases the stream lock when the streamed body is too large", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "x".repeat(20_000) });
    await expect(readLimitedJson(request)).rejects.toBeInstanceOf(RequestTooLargeError);
    expect(request.body?.locked).toBe(false);
  });
  it("preserves the size-limit error when upstream cancellation fails", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(4)); },
      cancel() { return Promise.reject(new Error("Stream could not be canceled")); },
    });
    const request = new Request("http://localhost", { method: "POST", body, duplex: "half" } as RequestInit & { duplex: "half" });
    await expect(readLimitedJson(request, 3)).rejects.toBeInstanceOf(RequestTooLargeError);
    expect(body.locked).toBe(false);
  });
  it("rejects an announced oversized body before reading it", async () => {
    const request = new Request("http://localhost", { method: "POST", headers: { "content-length": "30000" }, body: "{}" });
    await expect(readLimitedJson(request)).rejects.toBeInstanceOf(RequestTooLargeError);
  });
});

it('rejects oversized JSON Content-Type headers',()=>{
 expect(isJsonContentType(new Request('http://localhost',{headers:{'content-type':'application/json;'+'a'.repeat(2000)}}))).toBe(false);
});

it('rejects mismatched content length in supplied JSON stream',async()=>{
 const req=new Request('http://localhost',{method:'POST',headers:{'content-length':'1'},body:'{}'});
 await expect(readLimitedJson(req)).rejects.toThrow('Content-Length mismatch');
});

it("accepts escaped quotes and backslashes in JSON media type parameters", () => {
  const request = (contentType: string) => new Request("http://localhost", { headers: { "content-type": contentType } });
  expect(isJsonContentType(request('application/json; note="a\\"b"'))).toBe(true);
  expect(isJsonContentType(request('application/json; note="a\\\\b"'))).toBe(true);
  expect(isJsonContentType(request('application/json; note="a\\"'))).toBe(false);
});


describe("bounded JSON request reader edge cases", () => {
  it("rejects invalid configured byte limits before reading", async () => {
    const request = () => new Request("http://localhost", { method: "POST", body: "{}" });
    for (const limit of [0, -1, 1.5, 1_048_577, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(readLimitedJson(request(), limit)).rejects.toThrow("Invalid JSON body limit");
    }
  });

  it("rejects malformed Content-Length values", async () => {
    for (const value of ["-1", "1.5", "2x", "9007199254740992"]) {
      const request = new Request("http://localhost", {
        method: "POST",
        headers: { "content-length": value },
        body: "{}",
      });
      await expect(readLimitedJson(request)).rejects.toThrow("Invalid Content-Length header");
    }
  });

  it("rejects malformed UTF-8 instead of silently replacing invalid bytes", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0xc3, 0x28]));
        controller.close();
      },
    });
    const request = new Request("http://localhost", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    await expect(readLimitedJson(request)).rejects.toThrow();
  });

  it("rejects requests with no body", async () => {
    const request = new Request("http://localhost", { method: "POST" });
    await expect(readLimitedJson(request)).rejects.toThrow("Missing JSON body");
  });
});
