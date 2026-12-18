import { afterEach, describe, expect, it, vi } from "vitest";
import { codeMatches, decodeSession, encodeSession, loginCode, safeNext, SESSION_DAYS } from "@/lib/auth/token";

const SECRET = "x".repeat(40);
const ID = "6b243f2b01745e2563c3943a";

describe("login cookie", () => {
  it("round-trips the account id", () => {
    expect(decodeSession(encodeSession(ID, SECRET), SECRET)).toBe(ID);
  });
  it("rejects a cookie signed with another secret, or edited by hand", () => {
    const token = encodeSession(ID, SECRET);
    expect(decodeSession(token, "y".repeat(40))).toBeNull();
    const other = "6b243f2b01745e2563c3943b";
    expect(decodeSession(token.replace(ID, other), SECRET)).toBeNull(); // someone else's account
    const [id, , sig] = token.split(".");
    expect(decodeSession(`${id}.9999999999999.${sig}`, SECRET)).toBeNull(); // longer expiry
  });
  it("expires after 30 days", () => {
    const now = Date.UTC(2026, 11, 18);
    const token = encodeSession(ID, SECRET, now);
    expect(decodeSession(token, SECRET, now + (SESSION_DAYS - 1) * 86_400_000)).toBe(ID);
    expect(decodeSession(token, SECRET, now + (SESSION_DAYS + 1) * 86_400_000)).toBeNull();
  });
  it("ignores junk", () => {
    for (const junk of [undefined, "", "a.b", "a.b.c", `${ID}.abc.sig`, `../../${ID}.1.x`]) expect(decodeSession(junk, SECRET)).toBeNull();
  });
});

describe("login code (demo)", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is 1234 unless OTP_CODE says otherwise", () => {
    vi.stubEnv("OTP_CODE", "");
    expect(loginCode()).toBe("1234");
    expect(codeMatches(" 1234 ")).toBe(true);
    expect(codeMatches("1111")).toBe(false);
    vi.stubEnv("OTP_CODE", "5678");
    expect(codeMatches("1234")).toBe(false);
    expect(codeMatches("5678")).toBe(true);
  });
});

describe("where to go after logging in", () => {
  it("only same-site paths", () => {
    expect(safeNext("/start")).toBe("/start");
    expect(safeNext("/dashboard/abc?x=1")).toBe("/dashboard/abc?x=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, undefined]) expect(safeNext(bad)).toBe("/sites");
  });
});
