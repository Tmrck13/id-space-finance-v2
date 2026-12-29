import { afterEach, describe, expect, it, vi } from "vitest";
import { copyMemberText, memberPayload, parseMemberPayload } from "./member-card";

afterEach(() => vi.unstubAllGlobals());
describe("Internal member QR", () => {
  it("uses the required version and organization with the full active uid", () => {
    const uid = "ef2a1188-4920-4f2d-92b2-ba8259269000";
    expect(memberPayload(uid, "Beautifulm0m")).toBe(`IDPI-MEMBER|v2.0.3|uid=${uid}|user=Beautifulm0m|org=PT_INDO_DIGITALPI`);
    expect(parseMemberPayload(memberPayload(uid, "Beautifulm0m"))).toEqual({ uid, username: "Beautifulm0m" });
  });
  it("rejects foreign prefixes, missing identity and malformed encoding", () => {
    expect(parseMemberPayload("OTHER|v2.0.3|uid=x|user=y|org=PT_INDO_DIGITALPI")).toBeNull();
    expect(parseMemberPayload(memberPayload("", "user"))).toBeNull();
    expect(parseMemberPayload("IDPI-MEMBER|v2.0.3|uid=%zz|user=y|org=PT_INDO_DIGITALPI")).toBeNull();
  });
  it("preserves identity values containing delimiter characters", () => {
    expect(parseMemberPayload(memberPayload("uid|x", "name=a"))).toEqual({ uid: "uid|x", username: "name=a" });
  });
});
describe("Identity copy", () => {
  it("copies the complete value with Clipboard API", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyMemberText("full-uid-not-truncated")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("full-uid-not-truncated");
  });
  it("falls back to execCommand and cleans up when Clipboard API is blocked", async () => {
    const remove = vi.fn(); const execCommand = vi.fn().mockReturnValue(true);
    const input = { value: "", readOnly: false, style: { cssText: "" }, focus: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove };
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("blocked")) } });
    vi.stubGlobal("HTMLElement", class {});
    vi.stubGlobal("document", { activeElement: null, body: { appendChild: vi.fn() }, createElement: () => input, execCommand });
    expect(await copyMemberText("@Beautifulm0m")).toBe(true);
    expect(input.value).toBe("@Beautifulm0m");
    expect(execCommand).toHaveBeenCalledWith("copy"); expect(remove).toHaveBeenCalledOnce();
  });
});
describe("PNG delivery fallback", () => {
  it("copies payload when file delivery fails and never reports a download", async () => {
    const { deliverMemberPng } = await import("./member-card");
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText }, canShare: () => true, share: vi.fn().mockRejectedValue(new Error("blocked")) });
    const payload = memberPayload("test-pi", "test-user");
    expect(await deliverMemberPng(new Blob(["png"], {type:"image/png"}), payload)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(payload);
  });
  it("uses file sharing when supported", async () => {
    const { deliverMemberPng } = await import("./member-card");
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {canShare: () => true, share});
    expect(await deliverMemberPng(new Blob(["png"]), "payload")).toBe("shared");
    expect(share).toHaveBeenCalledOnce();
  });
});
