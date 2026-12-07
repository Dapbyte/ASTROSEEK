import { ExternalLink, ImageOff, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { getAssetBaseUrl } from "../../features/search/api";
import type { SearchResult } from "../../features/search/types";
import {
  formatScoreLabel,
  isValidExternalUrl,
  resolveImageSrc,
  sanitizePlainText,
} from "../../lib/utils";

interface ResultDetailDialogProps {
  item: SearchResult | null;
  isRecordedDemo?: boolean;
  onClose: () => void;
}

export function ResultDetailDialog({
  item,
  isRecordedDemo = false,
  onClose,
}: ResultDetailDialogProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item?.image_id]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  const imgSrc = item
    ? resolveImageSrc(item, getAssetBaseUrl(), "full", isRecordedDemo)
    : null;
  const safeDescription = item ? sanitizePlainText(item.description) : "";
  const credit = item?.image_credit?.trim() || "ESO";

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-dialog-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#303540] bg-[#272B33] text-[#E8EAF0] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#303540] px-5 py-3.5">
              <div className="min-w-0 pr-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A6B3]">
                  <span className="rounded bg-[#20232A] px-2 py-0.5 font-semibold text-[#8B9CFF]">
                    Peringkat #{item.rank}
                  </span>
                  <span>{formatScoreLabel(item.method, item.score)}</span>
                  {isRecordedDemo && (
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">
                      Mode demo terekam
                    </span>
                  )}
                </div>
                <h2
                  id="detail-dialog-title"
                  className="mt-1 truncate text-base font-semibold text-[#E8EAF0]"
                >
                  {item.title || item.image_id}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog detail"
                className="rounded-xl p-2 text-[#A1A6B3] transition-colors hover:bg-[#20232A] hover:text-[#E8EAF0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              <div className="overflow-hidden rounded-xl border border-[#303540] bg-[#0B0D12]">
                {imgSrc && !imgFailed ? (
                  <img
                    src={imgSrc}
                    alt={item.title || item.object_name || item.image_id}
                    onError={() => setImgFailed(true)}
                    className="max-h-[55vh] w-full object-contain"
                  />
                ) : (
                  <div className="flex h-60 flex-col items-center justify-center gap-2 text-[#737987]">
                    <ImageOff className="h-8 w-8" />
                    <span className="text-sm">Gambar tidak tersedia</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2 rounded-xl bg-[#20232A] p-4 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-[#737987]">
                    Metadata Astronomi
                  </p>
                  <dl className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#737987]">ID Gambar</dt>
                      <dd className="font-mono text-[#E8EAF0]">{item.image_id}</dd>
                    </div>
                    {item.object_name && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#737987]">Objek</dt>
                        <dd className="text-right text-[#E8EAF0]">{item.object_name}</dd>
                      </div>
                    )}
                    {item.category && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#737987]">Kategori</dt>
                        <dd className="text-right text-[#E8EAF0]">{item.category}</dd>
                      </div>
                    )}
                    {item.distance && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#737987]">Jarak</dt>
                        <dd className="text-right text-[#E8EAF0]">{item.distance}</dd>
                      </div>
                    )}
                    {item.release_date && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#737987]">Tanggal Rilis</dt>
                        <dd className="text-right text-[#E8EAF0]">{item.release_date}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="space-y-2 rounded-xl bg-[#20232A] p-4 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-[#737987]">
                    Atribusi & Lisensi
                  </p>
                  <dl className="space-y-1.5">
                    <div>
                      <dt className="text-[#737987]">Kredit</dt>
                      <dd className="text-[#E8EAF0]">{credit}</dd>
                    </div>
                    {item.license_information && (
                      <div>
                        <dt className="text-[#737987]">Lisensi</dt>
                        <dd className="text-[#A1A6B3]">{item.license_information}</dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-[#737987]">Catatan Thumbnail Grid</dt>
                      <dd className="text-[#A1A6B3]">
                        Kartu hasil menyajikan pratinjau JPEG 320px yang diperkecil; gambar resolusi penuh 1280px tampil di atas.
                      </dd>
                    </div>
                  </dl>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {isValidExternalUrl(item.source_url) && (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B9CFF] px-3 py-1.5 text-xs font-semibold text-[#0B0D12] transition-opacity hover:opacity-90"
                      >
                        <span>Buka sumber ESO</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {isValidExternalUrl(item.license_url) && (
                      <a
                        href={item.license_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#303540] px-3 py-1.5 text-xs text-[#A1A6B3] transition-colors hover:text-[#E8EAF0]"
                      >
                        <span>Ketentuan lisensi</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {safeDescription && (
                <div className="rounded-xl bg-[#20232A] p-4">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#737987]">
                    Deskripsi
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#A1A6B3]">
                    {safeDescription}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
