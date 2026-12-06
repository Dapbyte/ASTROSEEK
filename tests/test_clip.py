import numpy as np
import pandas as pd
import pytest
from PIL import Image

from app.indexing.build_clip_index import load_corpus, resolve_image_path, run_build
from app.retrieval.clip import ClipSearcher
from app.retrieval.vector_search import (
    build_flat_ip_index, l2_normalize, load_index, save_index, search_index,
)

COLORS = {"red": (255, 0, 0), "green": (0, 255, 0), "blue": (0, 0, 255)}


class FakeEncoder:
    """Encoder palsu: gambar -> rata-rata warna RGB; teks 'red/green/blue' -> sumbu terkait."""
    model_name = "fake/clip"

    def encode_images(self, images, batch_size=32):
        vecs = [np.asarray(im, dtype="float32").reshape(-1, 3).mean(axis=0) + 1e-3 for im in images]
        return l2_normalize(np.vstack(vecs))

    def encode_texts(self, texts, batch_size=64):
        axis = {"red": [1, 0, 0], "green": [0, 1, 0], "blue": [0, 0, 1]}
        return l2_normalize(np.array([axis[t.split()[-1]] for t in texts], dtype="float32"))


@pytest.fixture
def corpus(tmp_path):
    img_dir = tmp_path / "Image"
    img_dir.mkdir()
    rows = []
    for name, rgb in COLORS.items():
        Image.new("RGB", (32, 32), rgb).save(img_dir / f"eso_{name}.jpg")
        rows.append({"image_id": f"eso_{name}", "title": name,
                     "local_image_path": f"C:\\other_pc\\Image\\eso_{name}.jpg",
                     "download_status": "downloaded"})
    rows.append({"image_id": "eso_skipped", "title": "x", "local_image_path": "",
                 "download_status": "skipped_license"})
    rows.append({"image_id": "eso_red", "title": "dup", "local_image_path": "",
                 "download_status": "downloaded"})
    (img_dir / "eso_broken.jpg").write_bytes(b"not an image")
    rows.append({"image_id": "eso_broken", "title": "rusak", "local_image_path": "",
                 "download_status": "downloaded"})
    csv = tmp_path / "full_dataset.csv"
    pd.DataFrame(rows).to_csv(csv, index=False)
    return csv, img_dir, tmp_path / "indexes"


def test_l2_normalize_unit_length():
    out = l2_normalize(np.array([[3.0, 4.0], [0.0, 0.0]]))
    assert np.allclose(np.linalg.norm(out[0]), 1.0)
    assert np.allclose(out[1], 0.0)


def test_index_roundtrip_and_mapping(tmp_path):
    ids = ["a", "b", "c", "d"]
    save_index(build_flat_ip_index(np.eye(4, dtype="float32")), ids, tmp_path)
    index, loaded_ids = load_index(tmp_path)
    assert loaded_ids == ids and index.ntotal == 4
    top = search_index(index, loaded_ids, np.array([0, 0, 1, 0], dtype="float32"), top_k=2)
    assert top[0][0] == "c" and top[0][1] == pytest.approx(1.0)
    assert len(top) == 2 and top[0][1] >= top[1][1]


def test_search_top_k_larger_than_corpus(tmp_path):
    save_index(build_flat_ip_index(np.eye(3, dtype="float32")), ["a", "b", "c"], tmp_path)
    index, ids = load_index(tmp_path)
    assert len(search_index(index, ids, np.ones(3, dtype="float32"), top_k=50)) == 3
    assert search_index(index, ids, np.ones(3, dtype="float32"), top_k=0) == []


def test_save_index_rejects_mismatched_ids(tmp_path):
    with pytest.raises(ValueError):
        save_index(build_flat_ip_index(np.eye(3, dtype="float32")), ["a", "b"], tmp_path)


def test_load_index_missing_gives_clear_error(tmp_path):
    with pytest.raises(FileNotFoundError, match="build_clip_index"):
        load_index(tmp_path / "nope")


def test_resolve_image_path_fallbacks(corpus):
    csv, img_dir, _ = corpus
    row = pd.Series({"image_id": "eso_red", "local_image_path": "C:\\other_pc\\Image\\eso_red.jpg"})
    assert resolve_image_path(row, img_dir) == img_dir / "eso_red.jpg"
    row2 = pd.Series({"image_id": "eso_green", "local_image_path": None})
    assert resolve_image_path(row2, img_dir) == img_dir / "eso_green.jpg"
    assert resolve_image_path(pd.Series({"image_id": "zzz"}), img_dir) is None


def test_load_corpus_filters_and_sorts(corpus):
    csv, img_dir, _ = corpus
    items, stats = load_corpus(csv, img_dir)
    ids = [i for i, _ in items]
    assert ids == sorted(ids)
    assert "eso_skipped" not in ids
    assert ids.count("eso_red") == 1
    assert stats["duplicates"] == 1 and stats["not_downloaded"] == 1


def test_build_and_search_end_to_end(corpus):
    csv, img_dir, out_dir = corpus
    enc = FakeEncoder()
    summary = run_build(csv, img_dir, out_dir, enc, batch_size=2, save_every_batches=1)
    assert summary["num_images"] == 3 and summary["num_failed_images"] == 1
    assert (out_dir / "failed_images.txt").exists()

    searcher = ClipSearcher(out_dir, encoder=enc)
    results = searcher.search("red", top_k=3)
    assert results[0]["image_id"] == "eso_red"
    assert all(set(r) == {"image_id", "score", "method"} and r["method"] == "clip" for r in results)
    scores = [r["score"] for r in results]
    assert scores == sorted(scores, reverse=True)
    assert searcher.search("green")[0]["image_id"] == "eso_green"


def test_empty_query_returns_empty_list(corpus):
    csv, img_dir, out_dir = corpus
    run_build(csv, img_dir, out_dir, FakeEncoder())
    assert ClipSearcher(out_dir, encoder=FakeEncoder()).search("   ") == []


def test_cache_prevents_reextraction(corpus):
    csv, img_dir, out_dir = corpus
    run_build(csv, img_dir, out_dir, FakeEncoder())

    class ExplodingEncoder(FakeEncoder):
        def encode_images(self, images, batch_size=32):
            raise AssertionError("Seharusnya tidak ekstraksi ulang (cache valid).")

    run_build(csv, img_dir, out_dir, ExplodingEncoder())


def test_cache_ignored_when_model_changes(corpus):
    csv, img_dir, out_dir = corpus
    run_build(csv, img_dir, out_dir, FakeEncoder())

    class OtherModel(FakeEncoder):
        model_name = "fake/other"
        calls = 0

        def encode_images(self, images, batch_size=32):
            OtherModel.calls += len(images)
            return super().encode_images(images, batch_size)

    run_build(csv, img_dir, out_dir, OtherModel())
    assert OtherModel.calls == 3