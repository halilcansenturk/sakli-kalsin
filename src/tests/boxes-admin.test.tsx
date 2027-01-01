import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoxesAdmin } from "@/components/admin/BoxesAdmin";

const box = (slug: string, displayName: string, hasEmail: boolean, emailVerified: boolean) => ({
  slug, displayName, status: "active", visibility: "private", accepting: false, createdAt: "2026-12-20T10:00:00.000Z",
  memories: 2, openReports: 0, hasEmail, emailVerified,
});
const fetchMock = vi.fn();
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const search = (text: string) => {
  const input = screen.getByPlaceholderText(/Kısa ad/);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest("form")!);
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(async () => reply({ boxes: [box("aaaa", "Postasız", false, false)], nextCursor: null }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Kutular: e-postayla arama", () => {
  it("tam adres POST gövdesiyle aranır, URL'ye yazılmaz; doğrulama durumu görünür", async () => {
    render(<BoxesAdmin canDelete />);
    await screen.findByText("e-posta yok");
    fetchMock.mockImplementation(async () =>
      reply({ boxes: [box("bbbb", "Bir", true, true), box("cccc", "İki", true, false)], nextCursor: null }));
    search("sahip@example.com");
    await screen.findByText("e-posta doğrulanmış");
    expect(screen.getByText("e-posta doğrulanmamış")).toBeTruthy();
    expect(screen.getByText(/Bu adrese bağlı kutular/)).toBeTruthy();
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toMatchObject({ action: "findByEmail", email: "sahip@example.com" });
    expect(fetchMock.mock.calls.map((c) => String(c[0])).join()).not.toContain("sahip");
    expect(String(url)).toBe("/api/admin/boxes");
  });

  it("sonuç yoksa açıklar; ad araması eskisi gibi GET ile yapılır", async () => {
    render(<BoxesAdmin canDelete />);
    await screen.findByText("Postasız");
    fetchMock.mockImplementation(async () => reply({ boxes: [], nextCursor: null }));
    search("yok@example.com");
    await screen.findByText(/Bu adrese bağlı kutu yok/);
    search("Ayşe");
    await waitFor(() => expect(String(fetchMock.mock.calls.at(-1)![0])).toContain(`q=${encodeURIComponent("Ayşe")}`));
    await screen.findByText("Sonuç yok.");
  });
});
