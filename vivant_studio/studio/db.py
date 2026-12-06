"""素材・セリフ・BGM・使用履歴・権利状況のSQLiteデータベース."""
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

from . import ROOT

DB_PATH = ROOT / "data" / "vivant.sqlite"

SCHEMA = """
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY,
  sha256 TEXT UNIQUE NOT NULL,
  path TEXT NOT NULL,
  kind TEXT NOT NULL,               -- source_video / bgm / dialogue / sfx / image / reference
  origin TEXT,                      -- 入手元（購入先・配信元・自作 等）
  official INTEGER DEFAULT 0,       -- 公式音源=1 / 非公式=0
  rights_status TEXT DEFAULT 'unconfirmed',  -- unconfirmed / personal_only / cleared / rejected
  rights_note TEXT,
  duration REAL,
  meta TEXT,                        -- JSON
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS characters (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  affiliation TEXT,
  relations TEXT,
  verified INTEGER DEFAULT 0,       -- 公式情報と照合済み=1
  source TEXT
);
CREATE TABLE IF NOT EXISTS lines (
  id INTEGER PRIMARY KEY,
  asset_id INTEGER REFERENCES assets(id),   -- 元の本編素材
  episode INTEGER,
  start REAL NOT NULL,
  end REAL NOT NULL,
  text TEXT NOT NULL,               -- 文字起こし（改変禁止。修正は text_verified へ）
  text_verified TEXT,               -- 人手で本編と照合した確定テキスト
  speaker TEXT DEFAULT '未確認',
  speaker_confidence REAL DEFAULT 0,
  scene TEXT,
  emotion TEXT,
  importance INTEGER DEFAULT 0,     -- 0-5
  foreshadowing TEXT,               -- 伏線との関連（『事実』『考察』を明記）
  related_characters TEXT,
  clip_path TEXT,                   -- 切り出したセリフ単体ファイル
  separation_model TEXT,
  quality REAL,                     -- 0-1 音声品質スコア
  bgm_residue REAL,                 -- 0-1 元BGM残留の推定
  rights_status TEXT DEFAULT 'unconfirmed'
);
CREATE INDEX IF NOT EXISTS idx_lines_speaker ON lines(speaker);
CREATE INDEX IF NOT EXISTS idx_lines_episode ON lines(episode);
CREATE TABLE IF NOT EXISTS bgm_tracks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,              -- 公式表記（照合前は title_working）
  title_verified INTEGER DEFAULT 0,
  composer TEXT DEFAULT '千住明',
  album TEXT,
  track_no INTEGER,
  duration REAL,
  categories TEXT,                  -- JSON list（メインテーマ/緊迫/疑惑/家族愛 …）
  climax_points TEXT,               -- JSON list 秒（盛り上がり位置。analyze で自動推定）
  used_in_scenes TEXT,
  asset_id INTEGER REFERENCES assets(id),
  official INTEGER DEFAULT 1,
  rights_status TEXT DEFAULT 'unconfirmed',
  source TEXT
);
CREATE TABLE IF NOT EXISTS usage_history (
  id INTEGER PRIMARY KEY,
  project TEXT NOT NULL,
  item_type TEXT NOT NULL,          -- line / bgm / image / sfx
  item_ref TEXT NOT NULL,
  used_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS error_log (
  id INTEGER PRIMARY KEY,
  step TEXT, target TEXT, error TEXT, auto_fix TEXT,
  at TEXT DEFAULT CURRENT_TIMESTAMP
);
"""


def connect(path: Path = DB_PATH) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def register_asset(con, path, kind, origin=None, official=False, rights_status="unconfirmed",
                   rights_note=None, duration=None, meta=None) -> int:
    digest = sha256_file(path)
    row = con.execute("SELECT id FROM assets WHERE sha256=?", (digest,)).fetchone()
    if row:  # キャッシュ：同じ素材は再処理しない
        return row["id"]
    cur = con.execute(
        "INSERT INTO assets(sha256,path,kind,origin,official,rights_status,rights_note,duration,meta)"
        " VALUES(?,?,?,?,?,?,?,?,?)",
        (digest, str(path), kind, origin, int(official), rights_status, rights_note, duration,
         json.dumps(meta or {}, ensure_ascii=False)))
    con.commit()
    return cur.lastrowid


def log_error(con, step, target, error, auto_fix=None):
    con.execute("INSERT INTO error_log(step,target,error,auto_fix) VALUES(?,?,?,?)",
                (step, str(target), str(error), auto_fix))
    con.commit()


def search_lines(con, keyword=None, speaker=None, episode=None, min_importance=0, limit=50):
    q = "SELECT * FROM lines WHERE importance >= ?"
    args: list = [min_importance]
    if keyword:
        q += " AND (text LIKE ? OR text_verified LIKE ? OR foreshadowing LIKE ? OR scene LIKE ?)"
        args += [f"%{keyword}%"] * 4
    if speaker:
        q += " AND speaker LIKE ?"
        args.append(f"%{speaker}%")
    if episode:
        q += " AND episode = ?"
        args.append(episode)
    q += " ORDER BY importance DESC, episode, start LIMIT ?"
    args.append(limit)
    return con.execute(q, args).fetchall()


def seed_from_json(con, path: Path):
    """data/characters.json と data/bgm_catalog.json を投入（重複は無視）."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    for c in data.get("characters", []):
        con.execute("INSERT OR IGNORE INTO characters(name,affiliation,relations,verified,source)"
                    " VALUES(?,?,?,?,?)", (c["name"], c.get("affiliation"), c.get("relations"),
                                          int(c.get("verified", 0)), c.get("source")))
    for t in data.get("bgm_tracks", []):
        exists = con.execute("SELECT 1 FROM bgm_tracks WHERE title=?", (t["title"],)).fetchone()
        if not exists:
            con.execute("INSERT INTO bgm_tracks(title,title_verified,album,categories,used_in_scenes,source)"
                        " VALUES(?,?,?,?,?,?)",
                        (t["title"], int(t.get("title_verified", 0)), t.get("album"),
                         json.dumps(t.get("categories", []), ensure_ascii=False),
                         t.get("used_in_scenes"), t.get("source")))
    con.commit()
