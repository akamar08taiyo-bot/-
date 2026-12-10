// 見積書の一覧・見積もりの入口の「📥 取り込む」：申請書・見積書・理由書の Excel を選ぶ／ドロップすると、名字ごとにまとめた確かめの画面を出し、
// 「取り込む」で様邸を作る（同じ名字の様邸があれば、そこに足す＝合算）。読み取り・まとめ方は importDocs.ts。
// 申請書の写真貼付用紙・平面図の写真と書き込みも一緒に入れる（枠ごとに1枚にまとめて端末に保存。photoImport.ts・photos.ts の composeFrame）。
// 前に取り込んだ申請書でも、まだ入っていない写真があれば「写真を取り込む」（ユーザーの指示「申請書などを取り込んだときに、一括で写真などもと取り込めるようにする」2026-10-28）。
// 携帯から送った「📲 様邸のデータ」（.json。jobShare.ts）も入れられる：同じ様邸（同じ番号）は送ったデータで置きかえ、なければ足す。写真・特定福祉用具の案件も（2026-10-30）
import {useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {jobName} from '../calc.ts';
import {Btn, DropArea, Modal, TextInput, useToast} from '../components/ui.tsx';
import {applyImport, DOC_LABEL, importIntoJob, planImport, readDoc} from '../importDocs.ts';
import type {ImportGroup, ReadDoc} from '../importDocs.ts';
import {frameLayout, missingFrames, withImportedPhotos} from '../photoImport.ts';
import type {FramePhotos, StoredFrame} from '../photoImport.ts';
import {isJobPackage, jobPackageSummary, parseJobPackage} from '../jobShare.ts';
import type {JobPackage} from '../jobShare.ts';
import {composeFrame, putPhoto, putPhotoAs} from '../photos.ts';
import {mergeById} from '../storage.ts';
import {putTokuteiCase} from '../tokuteiLink.ts';
import type {AppData, Job} from '../types.ts';
import type {Update} from '../useStore.ts';
import {monthLabel, todayIso, yen} from '../util.ts';
import {DEMO} from '../demo/flag.ts';

/** 確かめの画面の1まとまり（name・target・month・separate は画面で直せる） */
type Draft = ImportGroup & {separate: boolean};

const KIND_STYLE: Record<ReadDoc['kind'], string> = {
  shinsei: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  estimate: 'border-sky-300 bg-sky-50 text-sky-800',
  riyu: 'border-amber-300 bg-amber-50 text-amber-800',
  tokutei: 'border-violet-300 bg-violet-50 text-violet-800',
};

function amountText(d: ReadDoc): string {
  // 工務店の見積書のいちばん右の列（元請様入り）＝仕入れも（様邸の仕切り（税込）に入る。2026-12-10）
  if (d.kind === 'estimate' && d.total) return `合計 ${yen(d.total)}円${d.cost ? `　仕入れ ${yen(d.cost)}円` : ''}`;
  if (d.kind === 'shinsei' && d.total) return `改修費用 ${yen(d.total)}円`;
  if (d.kind === 'tokutei' && d.total) return `福祉用具 ${d.tokutei.length}点 ${yen(d.total)}円`;
  return '';
}

/**
 * 取り込みの部品：start（ファイルを読んで確かめの画面を出す）・pick（ファイルを選ぶ）と、画面に置くもの（ファイルを選ぶ欄・確かめの画面）。
 * onImported は取り込んだあと（一覧をその月にする）
 */
export function useDocImport(data: AppData, update: Update, onImported: (month: string) => void): {start: (files: File[]) => void; pick: () => void; element: ReactNode} {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  // 様邸のデータ（携帯から送ったもの）と、一緒に入れた Excel（様邸のデータを取り込んだあとに読む）
  const [pkgs, setPkgs] = useState<{list: JobPackage[]; rest: File[]} | null>(null);
  const s = data.settings;

  const start = async (all: File[]) => {
    const packages: JobPackage[] = [];
    const files: File[] = [];
    for (const f of all) {
      if (!/\.json$/i.test(f.name) && f.type !== 'application/json') {
        files.push(f);
        continue;
      }
      try {
        const text = await f.text();
        if (!isJobPackage(text)) throw new Error('様邸のデータのファイルではありません');
        packages.push(parseJobPackage(text));
      } catch (e) {
        toast(`読めませんでした：${f.name}（${e instanceof Error ? e.message : String(e)}）`, 'error');
      }
    }
    if (packages.length) {
      setPkgs({list: packages, rest: files});
      return;
    }
    if (files.length === 0) return;
    const docs: ReadDoc[] = [];
    const unread: string[] = [];
    for (const f of files) {
      const d = readDoc(new Uint8Array(await f.arrayBuffer()), f.name, s, f.lastModified, DEMO ? '' : s.officeName.trim());
      if (d) docs.push(d);
      else unread.push(f.name);
    }
    if (docs.length === 0) {
      toast(unread.length ? `読めませんでした：${unread.join('、')}` : 'ファイルがありません');
      return;
    }
    setBad(unread);
    setDrafts(planImport(docs, data.jobs, todayIso()).map((g) => ({...g, separate: false})));
  };
  const close = () => {
    setDrafts(null);
    setBad([]);
  };
  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds && ds.map((d) => (d.key === key ? {...d, ...p} : d)));
  const live = new Map(data.jobs.filter((j) => !j.trashedAt).map((j) => [j.id, j]));
  /** 前に取り込んだ申請書のうち、様邸にまだ入っていない写真（写真だけ取り込む） */
  const photosToAdd = (doc: ReadDoc, jobId: string): FramePhotos[] => {
    const job = live.get(jobId);
    return job ? missingFrames(job, doc.photos, s) : [];
  };
  const photoOnly = (drafts ?? []).flatMap((g) => g.done.filter((x) => photosToAdd(x.doc, x.jobId).length > 0));
  const count = (drafts ?? []).reduce((n, d) => n + d.docs.length, 0) + photoOnly.length;

  const run = async () => {
    if (!drafts || busy) return;
    const now = Date.now();
    const made: Job[] = [];
    const changed = new Map<string, Job>();
    // 写真を入れる様邸：書類ごとに、入れた様邸の id と、その書類の写真
    const photoJobs: {jobId: string; frames: FramePhotos[]}[] = [];
    for (const g of drafts) {
      for (const x of g.done) {
        const frames = photosToAdd(x.doc, x.jobId);
        if (frames.length) photoJobs.push({jobId: x.jobId, frames});
      }
      if (g.docs.length === 0) continue;
      const name = g.name.trim();
      if (g.separate) {
        // 1つずつ（まとめない）：書類ごとに新しい様邸
        for (const d of g.docs) {
          const job = applyImport(null, [d], d.name || name, g.month, s, now);
          made.push(job);
          if (d.photos.length) photoJobs.push({jobId: job.id, frames: d.photos});
        }
        continue;
      }
      const target = g.target ? (changed.get(g.target) ?? live.get(g.target) ?? null) : null;
      // 前からの様邸：明細のある見積書は今の見積書を置きかえる（上書き。importIntoJob）。新しい様邸は今までどおり
      const job = target ? importIntoJob(target, g.docs, name, g.month, s, now) : applyImport(null, g.docs, name, g.month, s, now);
      if (target) changed.set(target.id, job);
      else made.push(job);
      for (const d of g.docs) if (d.photos.length) photoJobs.push({jobId: job.id, frames: d.photos});
    }
    // 写真：枠ごとに1枚にまとめて端末に保存し、写真番号の箇所（平面図は平面図の図）の空いた所に入れる（入っている写真は変えない）
    let photos = 0;
    if (photoJobs.length) {
      setBusy(true);
      toast('写真を取り込んでいます');
      const stored = new Map<string, StoredFrame[]>();
      for (const {jobId, frames} of photoJobs) {
        for (const f of frames) {
          try {
            const {region, marks} = frameLayout(f);
            const img = await composeFrame(region, f.pics);
            if (!img) continue;
            const id = await putPhoto(img);
            stored.set(jobId, [...(stored.get(jobId) ?? []), {photo: f.photo, slot: f.slot, id, marks, date: f.date}]);
          } catch {
            // 保存できなかった写真は飛ばす（ほかの写真・書類は入れる）
          }
        }
      }
      const add = (job: Job) => {
        const frames = stored.get(job.id);
        if (!frames) return job;
        const next = withImportedPhotos(job, frames, s);
        photos += frames.length;
        return next;
      };
      for (let i = 0; i < made.length; i++) made[i] = add(made[i]);
      for (const [id, job] of changed) changed.set(id, add(job));
      for (const jobId of stored.keys()) {
        const job = live.get(jobId);
        if (job && !changed.has(jobId) && !made.some((j) => j.id === jobId)) changed.set(jobId, {...add(job), updatedAt: now});
      }
      setBusy(false);
    }
    update('jobs', (jobs) => [...jobs.map((j) => changed.get(j.id) ?? j), ...made]);
    toast(photos ? `${count}件を取り込みました（写真 ${photos}枚）` : `${count}件を取り込みました`);
    const first = drafts.find((g) => g.docs.length > 0);
    close();
    if (first) onImported(first.target && !first.separate ? (live.get(first.target)?.month ?? first.month) : first.month);
    else {
      const month = photoJobs[0] && live.get(photoJobs[0].jobId)?.month; // 写真だけ取り込んだ：その様邸の月の一覧に
      if (month) onImported(month);
    }
  };

  /** 様邸のデータを取り込む：写真（同じ番号で）→ 様邸（同じ番号は置きかえ）→ 特定福祉用具の案件（特定福祉用具のアプリに頼む）。そのあと一緒に入れた Excel を読む */
  const runPkgs = async () => {
    if (!pkgs || busy) return;
    setBusy(true);
    let photos = 0;
    try {
      for (const p of pkgs.list) {
        for (const ph of p.photos) {
          await putPhotoAs({id: ph.id, blob: new Blob([ph.bytes as BlobPart], {type: ph.type}), w: ph.w, h: ph.h});
          photos += 1;
        }
        update('jobs', (jobs) => mergeById(jobs, [p.job]));
        // 送った端末の設定にだけある値：申請書の施工業者に足した営業所（同じ名前がなければ足す）・特定福祉用具の売上月
        if (p.builders?.length || p.tokuteiMonth) {
          const {builders = [], tokuteiMonth} = p;
          update('settings', (st) => ({
            ...st,
            ...(builders.length ? {builders: [...(st.builders ?? []), ...builders.filter((b) => !(st.builders ?? []).some((x) => x.name === b.name))]} : {}),
            ...(tokuteiMonth ? {tokuteiSalesMonths: {...st.tokuteiSalesMonths, [tokuteiMonth.id]: tokuteiMonth.month}} : {}),
          }));
        }
        if (p.tokutei) {
          try {
            if (!(await putTokuteiCase(p.job, p.tokutei))) throw new Error('保存できませんでした');
          } catch (e) {
            toast(`${jobName(p.job)}の特定福祉用具は入れられませんでした（${e instanceof Error ? e.message : String(e)}）`, 'error');
          }
        }
      }
      toast(`${pkgs.list.map((p) => jobName(p.job)).join('・')}を取り込みました${photos ? `（写真 ${photos}枚）` : ''}`);
      const rest = pkgs.rest;
      setPkgs(null);
      onImported(pkgs.list[0].job.month);
      if (rest.length) void start(rest);
    } catch (e) {
      toast(`取り込めませんでした：${e instanceof Error ? e.message : String(e)}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  const closePkgs = () => {
    if (busy) return;
    const rest = pkgs?.rest ?? [];
    setPkgs(null);
    if (rest.length) void start(rest);
  };
  const when = (iso: string | number) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const element = (
    <>
      <input
        ref={input}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.json,application/json"
        multiple
        className="hidden"
        aria-label="取り込むファイル"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void start(files);
        }}
      />
      {pkgs && (
        <Modal
          title="📲 様邸のデータの取り込み"
          onClose={closePkgs}
          footer={
            <>
              <Btn color="white" onClick={closePkgs} disabled={busy}>
                やめる
              </Btn>
              <Btn color="purple" disabled={busy} onClick={() => void runPkgs()}>
                {busy ? '取り込んでいます…' : `取り込む（${pkgs.list.length}件）`}
              </Btn>
            </>
          }
        >
          <div className="space-y-3" aria-label="取り込む様邸のデータ">
            {pkgs.list.map((p) => {
              const sum = jobPackageSummary(p);
              const here = data.jobs.find((j) => j.id === p.job.id);
              return (
                <section key={p.job.id} className="rounded-lg border border-slate-200 bg-white p-3" aria-label={`${jobName(p.job)}のデータ`}>
                  <div className="text-base font-bold text-slate-800">{jobName(p.job)}</div>
                  <p className="mt-1 text-sm text-slate-700">
                    改修の箇所 {sum.places}・見積書の行 {sum.rows}・写真 {sum.photos}枚{sum.tokuteiItems !== null ? `・特定福祉用具 ${sum.tokuteiItems}点` : ''}
                    {p.exportedAt && <span className="ml-2 text-slate-500">（{when(p.exportedAt)} に送ったもの）</span>}
                  </p>
                  {here ? (
                    <p className={`mt-1 text-sm ${here.updatedAt > p.job.updatedAt ? 'font-bold text-rose-700' : 'text-slate-600'}`}>
                      {here.updatedAt > p.job.updatedAt
                        ? `この端末の方があとで直されています（${when(here.updatedAt)}）。送ったデータで置きかえます`
                        : `この端末の同じ様邸を、送ったデータで置きかえます`}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-slate-600">新しく足します（{monthLabel(p.job.month)}）</p>
                  )}
                </section>
              );
            })}
          </div>
        </Modal>
      )}
      {drafts && (
        <Modal
          title={DEMO ? '📥 申請書の取り込み' : '📥 申請書・見積書・理由書の取り込み'}
          onClose={close}
          wide
          footer={
            <>
              <Btn color="white" onClick={close}>
                やめる
              </Btn>
              <Btn color="purple" disabled={count === 0 || busy} onClick={() => void run()}>
                {busy ? '写真を取り込んでいます…' : `取り込む（${count}件）`}
              </Btn>
            </>
          }
        >
          <div className="space-y-3" aria-label="取り込む書類">
            {drafts.map((g) => {
              const target = g.target ? live.get(g.target) : undefined;
              return (
                <section key={g.key} className="rounded-lg border border-slate-200 bg-white p-3" aria-label={`${g.name || 'お客様名なし'}の書類`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <TextInput value={g.name} onChange={(v) => patch(g.key, {name: v})} className="w-48 text-base font-bold" aria-label="お客様名" placeholder="お客様名" disabled={g.docs.length === 0 || (!!target && !g.separate)} />
                    <span className="text-base text-slate-600">様邸</span>
                    {g.docs.length > 0 && (
                      <select
                        value={g.separate ? '' : g.target}
                        disabled={g.separate}
                        onChange={(e) => patch(g.key, {target: e.target.value})}
                        className="h-9 rounded border border-slate-300 bg-white px-2 text-sm"
                        aria-label="入れる様邸"
                      >
                        <option value="">新しく作る</option>
                        {g.candidates.map((id) => {
                          const j = live.get(id);
                          return j ? (
                            <option key={id} value={id}>
                              {jobName(j)}に入れる
                            </option>
                          ) : null;
                        })}
                      </select>
                    )}
                    {g.docs.length > 0 && (
                      <label className="flex items-center gap-1 text-sm text-slate-600">
                        売上月
                        <input type="month" value={g.month} onChange={(e) => e.target.value && patch(g.key, {month: e.target.value})} disabled={!!target && !g.separate} className="h-9 rounded border border-slate-300 px-1 text-sm" aria-label="売上月" />
                      </label>
                    )}
                    {g.docs.length > 1 && (
                      <label className="flex items-center gap-1 text-sm text-slate-600">
                        <input type="checkbox" checked={g.separate} onChange={(e) => patch(g.key, {separate: e.target.checked})} className="h-4 w-4" />
                        まとめない（1つずつ）
                      </label>
                    )}
                  </div>
                  <ul className="mt-2 space-y-1 text-sm">
                    {g.docs.map((d) => (
                      <li key={d.hash} className="flex flex-wrap items-center gap-2">
                        <span className={`rounded border px-1.5 py-0.5 ${KIND_STYLE[d.kind]}`}>{DOC_LABEL[d.kind]}</span>
                        <span className="text-slate-800">{d.file}</span>
                        {d.sourceSheet && <span className="text-slate-700">下請け見積書（シート：{d.sourceSheet}、工事 {d.places.length}か所）</span>}
                        {d.name && d.name !== g.name && <span className="text-slate-500">（{d.name}）</span>}
                        <span className="tabular-nums text-slate-700">{amountText(d)}</span>
                        {d.photos.length > 0 && <span className="text-slate-600">写真 {d.photos.length}枚</span>}
                      </li>
                    ))}
                    {g.done.map(({doc, jobId}) => (
                      <li key={doc.hash} className="flex flex-wrap items-center gap-2 text-slate-400">
                        <span className="rounded border border-slate-200 px-1.5 py-0.5">{DOC_LABEL[doc.kind]}</span>
                        <span>{doc.file}</span>
                        <span>取り込み済み（{live.get(jobId) ? jobName(live.get(jobId)!) : ''}）</span>
                        {photosToAdd(doc, jobId).length > 0 && <span className="text-slate-700">まだ入っていない写真 {photosToAdd(doc, jobId).length}枚を取り込む</span>}
                      </li>
                    ))}
                  </ul>
                  {target && !g.separate && g.docs.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">
                      {monthLabel(target.month)}の{jobName(target)}に入れます
                      {g.docs.some((d) => d.kind === 'estimate' && d.rows && d.places.length > 0) && (
                        <span className="font-bold text-amber-800">。見積書の明細は、取り込む見積書に置きかえます（上書き。申請書の箇所・写真・寸法はそのまま）</span>
                      )}
                    </p>
                  )}
                </section>
              );
            })}
            {bad.length > 0 && (
              <p className="text-sm text-rose-700">
                読めないファイル：{bad.join('、')}
                {bad.some((f) => /\.xls$/i.test(f)) && '（.xls は Excel で .xlsx に保存し直すと読めます）'}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
  return {start: (files) => void start(files), pick: () => input.current?.click(), element};
}

/** 見積もりの入口の取り込みの欄（ファイルをドロップ・押して選ぶ） */
export function DocImportDrop({onFiles, onPick}: {onFiles: (files: File[]) => void; onPick: () => void}) {
  // （株）イヤーズ デモアプリは申請書と平面図だけ（2026-11-12）
  const what = DEMO ? '申請書' : '申請書・見積書・理由書';
  return <DropArea name={`${what}を取り込む`} label={`📥 ${what}を取り込む`} hint="ここにドロップ・押して選ぶ（.xlsx・様邸データ）" onFiles={onFiles} onPick={onPick} big className="w-full" />;
}
