import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { clearSearchCache } from "./features/search/cache";
import {
  formatCompactLicense,
  isAllowedTunnelBaseUrl,
  sanitizePlainText,
} from "./lib/utils";

function renderApp() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}

describe("Helper keamanan & URL", () => {
  it("menghapus tag HTML mentah dari deskripsi ESO untuk mencegah XSS", () => {
    const raw =
      'Galaxy <a href="https://eso.org">link</a> <script>alert(1)</script> &amp; nebula';
    expect(sanitizePlainText(raw)).toBe("Galaxy link alert(1) & nebula");
  });

  it("hanya mengizinkan origin Quick Tunnel trycloudflare.com HTTPS atau localhost", () => {
    expect(isAllowedTunnelBaseUrl("https://demo-123.trycloudflare.com")).toBe(true);
    expect(isAllowedTunnelBaseUrl("http://127.0.0.1:8000")).toBe(true);
    expect(isAllowedTunnelBaseUrl("https://evil.example.com")).toBe(false);
    expect(isAllowedTunnelBaseUrl("http://demo.trycloudflare.com")).toBe(false);
  });

  it("memformat label lisensi ringkas", () => {
    expect(
      formatCompactLicense("Creative Commons Attribution 4.0 International (CC BY 4.0)")
    ).toBe("CC BY 4.0");
  });
});

describe("Alur UI AstroSeek berbahasa Indonesia", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearSearchCache();
    window.history.pushState({}, "", "/");
  });

  it("tampil tanpa sidebar, mendukung dropdown Top-K, mencari BM25, sanitasi HTML, dan membuka modal evaluasi + detail", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "astroseek-api",
            bm25_ready: true,
            clip_ready: true,
            corpus_version: "abc123",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/search")) {
        return new Response(
          JSON.stringify({
            query: "spiral galaxy",
            method: "bm25",
            top_k: 20,
            total: 1,
            latency_ms: 12.4,
            results: [
              {
                rank: 1,
                image_id: "eso9954d",
                score: 9.25,
                method: "bm25",
                title: "Galaksi Spiral Uji",
                description: 'Inti terang <img src=x onerror=alert(1)> di angkasa.',
                object_name: "NGC 999",
                category: "Galaxies",
                distance: "20 Mly",
                release_date: "1 May 2020",
                image_key: "eso9954d.jpg",
                local_image_url: "/api/images/eso9954d",
                source_image_url: "https://cdn.eso.org/images/screen/eso9954d.jpg",
                source_url: "https://www.eso.org/public/images/eso9954d/",
                image_credit: "ESO",
                license_information: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
                license_url: "https://www.eso.org/public/copyright/",
                has_image: true,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = renderApp();

    expect(container.querySelector("aside")).toBeNull();
    expect(screen.getByRole("heading", { name: "AstroSeek" })).toBeInTheDocument();

    // Custom Top-K dropdown selection
    const dropdownTrigger = screen.getByRole("button", {
      name: /Jumlah hasil Top-K saat ini 10/i,
    });
    fireEvent.click(dropdownTrigger);
    const listbox = screen.getByRole("listbox", { name: /Pilihan jumlah hasil Top-K/i });
    fireEvent.click(within(listbox).getByText("20 hasil"));
    expect(
      screen.getByRole("button", { name: /Jumlah hasil Top-K saat ini 20/i })
    ).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Cari galaksi, nebula/i);
    fireEvent.change(input, { target: { value: "spiral galaxy" } });
    fireEvent.click(screen.getByRole("button", { name: /Kirim pencarian/i }));

    await waitFor(() => {
      expect(screen.getByText("Galaksi Spiral Uji")).toBeInTheDocument();
    });
    expect(screen.getByText("9.25")).toBeInTheDocument();
    expect(screen.getByLabelText("Peringkat 1")).toHaveTextContent("1");

    // Deskripsi HTML harus disanitasi (tidak boleh memunculkan <img> kedua)
    const imgs = screen.getAllByRole("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute("src", "http://127.0.0.1:8000/api/images/eso9954d?size=thumb");

    // Buka detail dialog
    fireEvent.click(screen.getByRole("button", { name: /Lihat detail untuk Galaksi Spiral Uji/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("ESO");
    expect(dialog).toHaveTextContent("Inti terang di angkasa.");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Buka modal evaluasi ringkas dari flying button (harus menampilkan angka dinamis hasil aktif)
    const flyBtn = screen.getByRole("button", { name: "Evaluasi BM25" });
    fireEvent.click(flyBtn);
    const evalModal = screen.getByRole("dialog");
    expect(evalModal).toHaveTextContent("Evaluasi BM25");
    expect(evalModal).toHaveTextContent("9.2500");
    expect(evalModal).toHaveTextContent("12.40 ms");
    fireEvent.click(within(evalModal).getByRole("button", { name: "Tutup" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("menampilkan 2 jendela berdampingan pada mode Keduanya dan mengisolasi error 503 per panel", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "astroseek-api",
            bm25_ready: true,
            clip_ready: false,
            corpus_version: "abc123",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/search")) {
        const body = JSON.parse(String(init?.body || "{}"));
        if (body.method === "bm25") {
          return new Response(
            JSON.stringify({
              query: "nebula",
              method: "bm25",
              top_k: 10,
              total: 1,
              latency_ms: 4.2,
              results: [
                {
                  rank: 1,
                  image_id: "eso1015a",
                  score: 8.1,
                  method: "bm25",
                  title: "Nebula Leksikal",
                  description: null,
                  object_name: "NGC 6357",
                  category: "Nebulae",
                  distance: null,
                  release_date: null,
                  image_key: "eso1015a.jpg",
                  local_image_url: "/api/images/eso1015a",
                  source_image_url: null,
                  source_url: "https://www.eso.org/public/images/eso1015a/",
                  image_credit: "ESO",
                  license_information: "CC BY 4.0",
                  license_url: "https://www.eso.org/public/copyright/",
                  has_image: true,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            detail: {
              code: "INDEX_NOT_READY",
              message: "Indeks CLIP belum tersedia.",
            },
          }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Keduanya" }));
    fireEvent.change(screen.getByPlaceholderText(/Cari galaksi, nebula/i), {
      target: { value: "nebula" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim pencarian/i }));

    await waitFor(() => {
      expect(screen.getByLabelText("Jendela hasil BM25")).toHaveTextContent("Nebula Leksikal");
    });
    expect(screen.getByLabelText("Jendela hasil CLIP")).toHaveTextContent(
      /Indeks metode ini belum siap/i
    );

    const flyBtn = screen.getByRole("button", { name: "Evaluasi BM25 & CLIP" });
    fireEvent.click(flyBtn);
    const compareModal = screen.getByRole("dialog");
    expect(compareModal).toHaveTextContent("Perbandingan BM25 & CLIP");
    expect(compareModal).toHaveTextContent("8.1000");
    expect(compareModal).toHaveTextContent("4.20 ms");
    expect(compareModal).not.toHaveTextContent("Skor mentah BM25 dan CLIP tidak dibandingkan langsung.");
  });

  it("menampilkan banner offline dan mendukung perbandingan mode demo terekam BM25 dan CLIP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));

    renderApp();

    await waitFor(() => {
      expect(screen.getByText(/Server lokal sedang offline/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Mode Demo Terekam/i }));

    await waitFor(() => {
      expect(screen.getByText("Mode demo terekam")).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Structural components of a double-barred spiral galaxy/i)
    ).toBeInTheDocument();

    // Pindah ke Keduanya di sub-header ketika offline
    fireEvent.click(screen.getByRole("button", { name: "Keduanya" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Jendela hasil BM25")).toBeInTheDocument();
      expect(screen.getByLabelText("Jendela hasil CLIP")).toBeInTheDocument();
    });
  });

  it("menampilkan metrik evaluasi ringkas dan perbandingan dinamis langsung di rute /evaluation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/health")) {
          return new Response(
            JSON.stringify({
              status: "ok",
              service: "astroseek-api",
              bm25_ready: true,
              clip_ready: true,
              corpus_version: "abc123",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.endsWith("/search")) {
          const body = JSON.parse(String(init?.body || "{}"));
          const method = body.method as "bm25" | "clip";
          return new Response(
            JSON.stringify({
              query: body.query,
              method,
              top_k: body.top_k,
              total: 1,
              latency_ms: method === "bm25" ? 2.5 : 19.8,
              results: [
                {
                  rank: 1,
                  image_id: method === "bm25" ? "eso1111a" : "eso2222b",
                  score: method === "bm25" ? 11.75 : 0.3456,
                  method,
                  title: method === "bm25" ? "Hasil BM25" : "Hasil CLIP",
                  description: null,
                  object_name: null,
                  category: "Galaxies",
                  distance: null,
                  release_date: null,
                  image_key: null,
                  local_image_url: null,
                  source_image_url: null,
                  source_url: "https://www.eso.org/public/images/eso1111a/",
                  image_credit: "ESO",
                  license_information: "CC BY 4.0",
                  license_url: "https://www.eso.org/public/copyright/",
                  has_image: false,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("Not found", { status: 404 });
      })
    );
    window.history.pushState({}, "", "/evaluation");
    renderApp();

    expect(screen.getByRole("heading", { name: "Evaluasi Metode" })).toBeInTheDocument();
    expect(screen.getByText("0.8724")).toBeInTheDocument();
    expect(screen.getByText("0.5916")).toBeInTheDocument();

    // Jalankan perbandingan dinamis langsung dari halaman /evaluation
    const evalInput = screen.getByLabelText("Kueri perbandingan langsung");
    fireEvent.change(evalInput, { target: { value: "spiral galaxy" } });
    fireEvent.click(screen.getByRole("button", { name: "Bandingkan" }));

    await waitFor(() => {
      expect(screen.getAllByText("11.7500").length).toBeGreaterThan(0);
      expect(screen.getAllByText("0.3456").length).toBeGreaterThan(0);
      expect(screen.getByText("2.50 ms")).toBeInTheDocument();
      expect(screen.getByText("19.80 ms")).toBeInTheDocument();
    });
  });

  it("menyimpan cache pencarian dan mempertahankan hasil saat berpindah tab maupun dimuat ulang", async () => {
    let bm25Calls = 0;
    let clipCalls = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "astroseek-api",
            bm25_ready: true,
            clip_ready: true,
            corpus_version: "abc123",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/search")) {
        const body = JSON.parse(String(init?.body || "{}"));
        const method = body.method as "bm25" | "clip";
        if (method === "bm25") bm25Calls += 1;
        if (method === "clip") clipCalls += 1;

        return new Response(
          JSON.stringify({
            query: body.query,
            method,
            top_k: body.top_k,
            total: 1,
            latency_ms: method === "bm25" ? 3.5 : 22.1,
            results: [
              {
                rank: 1,
                image_id: method === "bm25" ? "eso1101a" : "eso2202b",
                score: method === "bm25" ? 10.2 : 0.34,
                method,
                title:
                  method === "bm25"
                    ? "Galaksi Spiral Cache BM25"
                    : "Galaksi Spiral Cache CLIP",
                description: "Deskripsi aman.",
                object_name: "NGC 1300",
                category: "Galaxies",
                distance: null,
                release_date: null,
                image_key: method === "bm25" ? "eso1101a.jpg" : "eso2202b.jpg",
                local_image_url:
                  method === "bm25" ? "/api/images/eso1101a" : "/api/images/eso2202b",
                source_image_url: null,
                source_url: "https://www.eso.org/public/images/eso1101a/",
                image_credit: "ESO",
                license_information: "CC BY 4.0",
                license_url: "https://www.eso.org/public/copyright/",
                has_image: true,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const firstRender = renderApp();

    // 1. Cari "spiral galaxy" di BM25
    fireEvent.change(screen.getByPlaceholderText(/Cari galaksi, nebula/i), {
      target: { value: "spiral galaxy" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim pencarian/i }));

    await waitFor(() => {
      expect(screen.getByText("Galaksi Spiral Cache BM25")).toBeInTheDocument();
    });
    expect(bm25Calls).toBe(1);

    // 2. Pindah ke tab Evaluasi -> Tentang -> kembali ke Pencarian
    fireEvent.click(screen.getByRole("link", { name: "Evaluasi" }));
    expect(screen.getByRole("heading", { name: "Evaluasi Metode" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Tentang" }));
    expect(screen.getByRole("heading", { name: /Tentang AstroSeek/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Pencarian" }));
    expect(screen.getByText("Galaksi Spiral Cache BM25")).toBeInTheDocument();
    expect(bm25Calls).toBe(1);

    // 3. Ganti mode ke CLIP lalu kembali ke BM25 (BM25 harus ambil dari cache)
    fireEvent.click(screen.getByRole("button", { name: "CLIP" }));
    await waitFor(() => {
      expect(screen.getByText("Galaksi Spiral Cache CLIP")).toBeInTheDocument();
    });
    expect(clipCalls).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "BM25" }));
    await waitFor(() => {
      expect(screen.getByText("Galaksi Spiral Cache BM25")).toBeInTheDocument();
    });
    expect(bm25Calls).toBe(1);

    // 4. Simulasi muat ulang halaman: hasil dipulihkan dari sessionStorage tanpa fetch ulang
    firstRender.unmount();
    renderApp();
    expect(screen.getByText("Galaksi Spiral Cache BM25")).toBeInTheDocument();
    expect(bm25Calls).toBe(1);
    expect(clipCalls).toBe(1);

    // 5. Klik logo/brand ASTROSEEK mereset ke landing hero & menghapus sessionStorage
    fireEvent.click(screen.getByRole("link", { name: "ASTROSEEK" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "AstroSeek" })).toBeInTheDocument();
    });
    expect(window.sessionStorage.getItem("astroseek_search_session_v1")).toBeNull();
  });

  it("menghitung nDCG/MRR/P@K secara live dari penilaian relevansi dan memisahkan penilaian per kueri", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            service: "astroseek-api",
            bm25_ready: true,
            clip_ready: true,
            corpus_version: "abc123",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/search")) {
        const body = JSON.parse(String(init?.body || "{}"));
        const method = body.method as "bm25" | "clip";
        return new Response(
          JSON.stringify({
            query: body.query,
            method,
            top_k: body.top_k,
            total: 1,
            latency_ms: method === "bm25" ? 3.0 : 21.0,
            results: [
              {
                rank: 1,
                image_id: method === "bm25" ? "eso_shared" : "eso_clip_only",
                score: method === "bm25" ? 12.5 : 0.33,
                method,
                title: method === "bm25" ? "Objek BM25" : "Objek CLIP",
                description: null,
                object_name: null,
                category: "Nebulae",
                distance: null,
                release_date: null,
                image_key: null,
                local_image_url: null,
                source_image_url: null,
                source_url: "https://www.eso.org/public/images/eso_shared/",
                image_credit: "ESO",
                license_information: "CC BY 4.0",
                license_url: "https://www.eso.org/public/copyright/",
                has_image: false,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Keduanya" }));
    fireEvent.change(screen.getByPlaceholderText(/Cari galaksi, nebula/i), {
      target: { value: "kueri satu" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Kirim pencarian/i }));

    await waitFor(() => {
      expect(screen.getByText("Objek BM25")).toBeInTheDocument();
      expect(screen.getByText("Objek CLIP")).toBeInTheDocument();
    });

    // Tandai hasil BM25 Tidak Relevan dan hasil CLIP Relevan
    fireEvent.click(screen.getByRole("button", { name: "Tandai tidak relevan untuk Objek BM25" }));
    fireEvent.click(screen.getByRole("button", { name: "Tandai relevan untuk Objek CLIP" }));

    // Buka modal evaluasi: CLIP harus unggul di nDCG@K (Live) dengan 1.0000 vs 0.0000
    fireEvent.click(screen.getByRole("button", { name: "Evaluasi BM25 & CLIP" }));
    const modal = screen.getByRole("dialog");
    expect(modal).toHaveTextContent("nDCG@K (Live)");
    expect(modal).toHaveTextContent("1.0000");
    expect(modal).toHaveTextContent("0.0000");
    expect(modal).toHaveTextContent("Skala beda");
    fireEvent.click(within(modal).getByRole("button", { name: "Tutup" }));

    // Pindah ke kueri kedua yang memunculkan image_id sama -> status penilaian harus kembali netral
    const headerInput = screen.getByPlaceholderText(/Cari galaksi, nebula/i);
    fireEvent.change(headerInput, { target: { value: "kueri dua" } });
    fireEvent.click(screen.getByRole("button", { name: /Kirim pencarian/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Tandai tidak relevan untuk Objek BM25" })
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.getByRole("button", { name: "Tandai relevan untuk Objek CLIP" })
      ).toHaveAttribute("aria-pressed", "false");
    });
  });
});
