export const meta = {
  name: 'kanpeki-debug-sweep',
  description: '大きい対象のデバッグ探索を分担する: 区画ごとに「精読」と「実動作」で候補を集め、別のエージェントが実際に再現して確定し、新しい不具合が出なくなるまで繰り返す（修正はしない）',
  whenToUse: 'kanpeki-debug スキルの手順3〜4を、1人で読み切れない規模の対象や「徹底的に」と言われたときに分担する。使い方は references/parallel.md',
  phases: [
    { title: '探す', detail: '区画 × 探し方（精読・実動作）と、横断の観点ごとに候補を集める' },
    { title: '確定する', detail: '候補を実際に再現して、不具合・仕様確認・誤検出に分ける' },
    { title: '漏れを探す', detail: '調べていない場所・観点を洗い出す' },
  ],
}

// ---- 入力（Workflow の args）----
// {
//   projectDir: '/abs/対象',  workDir: '/abs/作業フォルダ',  skillDir: '/abs/…/kanpeki-debug',
//   context: '何を作っている対象か・動かし方（起動コマンド、既に配っている URL、見本データの入れ方）・利用者の環境',
//   units: [{ id: 'U1', title: '住宅ローン計算', files: ['src/mortgage/calc.ts', …], features: ['借入額を変えると再計算', …], lenses: ['lenses-web.md', 'lenses-data-ja.md'] }, …],
//   cross: [{ id: 'X1', title: '公開先と同じ条件で動くか', lens: 'lenses-deploy.md' }, …],   // 省略可
//   modes: ['read', 'run'],        // 省略時は両方
//   known: ['既に見つけてある不具合の一行説明', …],                                         // 省略可
//   maxRounds: 2                   // 省略時 2
// }
const A = typeof args === 'string' ? JSON.parse(args) : (args || {})
for (const k of ['projectDir', 'workDir', 'skillDir', 'units']) {
  if (!A[k] || (k === 'units' && !A.units.length)) throw new Error(`args.${k} がありません。references/parallel.md の形で渡してください。`)
}
const MODES = A.modes && A.modes.length ? A.modes : ['read', 'run']
const MAX_ROUNDS = A.maxRounds || 2
const REF = `${A.skillDir}/references`

const RULES = `
守ること:
- 対象（${A.projectDir}）のファイルは書き換えない。直さない。確かめるための実験は、必ず ${A.workDir}/sweep/ の下に写したコピーで行う（他の人も同時に同じ対象を調べている）。
- 自分で起動したサーバーやプロセスは、終わる前に自分で止める（起動時の PID で）。ポートは空いている番号を使う。
- デプロイ・外部サービスへの送信・費用のかかる API 呼び出し・git の状態を変える操作はしない。
- 利用者はプログラマーではない日本の事業者で、日本時間・日本語・円で使う。スマホでも使う。
- 報告するのは「使う人が困る不具合」。書き方の好み・速さ・見た目の改善案は候補にしない。README やコメントに理由が書かれた意図的な動作は不具合ではない。
- 確かめていないことを確かめたと書かない。読んで疑っただけのものは observed を false にする。
対象の説明: ${A.context || '（説明なし。README と設定ファイルから読み取ること）'}`

const CAND = {
  type: 'object',
  properties: {
    candidates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '使う人から見て何が起きるか（1文）' },
          where: { type: 'string', description: 'ファイル:行' },
          howToTrigger: { type: 'string', description: '起こす手順・入力（最短で）' },
          expectedVsActual: { type: 'string' },
          whySuspect: { type: 'string', description: '原因の見立て' },
          severity: { type: 'string', enum: ['高', '中', '低'] },
          observed: { type: 'boolean', description: '実際に動かして起きるのを見たなら true' },
        },
        required: ['title', 'where', 'howToTrigger', 'expectedVsActual', 'whySuspect', 'severity', 'observed'],
      },
    },
    covered: { type: 'array', items: { type: 'string' }, description: '最後まで読んだファイル／実際に操作した機能' },
    notCovered: { type: 'array', items: { type: 'string' }, description: '調べ切れなかったものと理由' },
  },
  required: ['candidates', 'covered', 'notCovered'],
}
const VERD = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'number' },
          verdict: { type: 'string', enum: ['不具合', '仕様確認', '誤検出', '確かめられない'] },
          reproSteps: { type: 'string', description: '実際に行った再現の手順（コマンド・操作）' },
          evidence: { type: 'string', description: '見えた結果（出力・値・画面の様子）' },
          rootCause: { type: 'string', description: '「〜だから〜になる」の1文' },
          siblings: { type: 'array', items: { type: 'string' }, description: '同じ原因が他にもある場所（ファイル:行）' },
          duplicateOf: { type: 'number', description: '同じ不具合を指す別の候補の index。無ければ -1' },
        },
        required: ['index', 'verdict', 'reproSteps', 'evidence', 'rootCause', 'siblings', 'duplicateOf'],
      },
    },
  },
  required: ['verdicts'],
}
const GAPS = {
  type: 'object',
  properties: { gaps: { type: 'array', items: { type: 'object', properties: { what: { type: 'string' }, why: { type: 'string' }, howToCheck: { type: 'string' } }, required: ['what', 'why', 'howToCheck'] } } },
  required: ['gaps'],
}

const knownText = (list) => (list.length ? `\n既に見つかっているもの（同じものは報告不要。これらの「隣」や「同じ原因の別の場所」を重点的に）:\n${list.map((s) => `- ${s}`).join('\n')}` : '')

function finderPrompt(job, known, round) {
  const u = job.unit
  if (job.kind === 'read') {
    return `あなたはデバッグの「精読」担当。次の区画のファイルを1つ残らず最後の行まで読み、不具合の候補を集める。
区画 ${u.id}: ${u.title}
ファイル（${A.projectDir} からの相対）:\n${u.files.map((f) => `- ${f}`).join('\n')}
先に次の観点表を読み、項目を頭に入れてから読む: ${['lenses-common.md', ...(u.lenses || [])].map((l) => `${REF}/${l}`).join(' , ')}
読みながら、呼び出し元・呼び出し先が区画の外にあれば、必要なだけそちらも読む。README・コメント・画面の文言が言う「はず」と、コードの実際を突き合わせる。計算は具体的な数を入れて頭の中で通す。怪しいと思ったら、小さな実験（node -e / python3 -c、${A.workDir}/sweep/${u.id}-read/ に写したコピーの上での実行）で確かめてから報告すると確度が上がる。${round > 1 ? '\nこれは2周目以降。前の周で誰も疑わなかった所（端の値・異常系・後始末・コピーされた似た処理）を重点的に。' : ''}${knownText(known)}
${RULES}`
  }
  if (job.kind === 'run') {
    return `あなたはデバッグの「実動作」担当。コードを読んで推測するのではなく、使う人と同じように実際に動かして不具合を見つける。
区画 ${u.id}: ${u.title}
確かめる機能:\n${(u.features && u.features.length ? u.features : ['（一覧なし。README と画面・コマンドの実物から、この区画でできることを洗い出して全部試す）']).map((f) => `- ${f}`).join('\n')}
関係するファイル: ${u.files.slice(0, 30).join(', ')}
手順は ${REF}/exercise.md を読む（対象の種類の節だけ）。対象は ${A.workDir}/sweep/${u.id}-run/ に写してから動かす。各機能について「ふつうの使い方 → 端の値（空・0・巨大・全角・長文・記号）→ 変な順序（連打・途中でやめる・戻る・再読み込み・2回目）→ 環境（スマホ幅 375px、日本時間の 0:00〜8:59 と月末、本番ビルド、保存データが空・壊れている）」の順に当てる。落ちないかだけでなく、結果が正しいか（保存して読み直した値、手計算との一致、消えたのが選んだ1件だけか）まで見る。画面写真は自分で開いて見る。道具: node ${A.skillDir}/scripts/browser-check.cjs --help 、node ${A.skillDir}/scripts/serve.cjs --help。${round > 1 ? '\nこれは2周目以降。前の周で試していない組み合わせ（絞り込み中の操作、編集のキャンセル、連続登録、境界の日付、長い入力）を重点的に。' : ''}${knownText(known)}
${RULES}`
  }
  return `あなたはデバッグの「横断」担当。区画に分けると見落とす、対象全体にまたがる観点を1つ受け持つ。
観点 ${job.cross.id}: ${job.cross.title}
観点表: ${REF}/${job.cross.lens} を読み、対象（${A.projectDir}）に当てはまる項目を1つずつ実際に確かめる（実験は ${A.workDir}/sweep/${job.cross.id}/ に写したコピーで）。対象の全体像は README・設定ファイル・フォルダ構成から掴む。区画の一覧（参考）: ${A.units.map((x) => `${x.id} ${x.title}`).join(' / ')}${knownText(known)}
${RULES}`
}

function verifyPrompt(batch, dir) {
  return `あなたはデバッグの「確定」担当。別の担当が挙げた不具合の候補を、疑ってかかって実際に再現できるか確かめる。候補を信じない。再現できたものだけが不具合になる。
候補（index つき）:\n${batch.map((c) => `[${c.index}] ${c.title}\n    場所: ${c.where}\n    起こし方: ${c.howToTrigger}\n    期待と実際: ${c.expectedVsActual}\n    見立て: ${c.whySuspect}\n    報告者は実際に見たか: ${c.observed ? 'はい' : 'いいえ（読んだだけ）'}`).join('\n')}
各候補について:
1. ${dir}/ に対象を写し（他の担当と場所を分けるため、必ずこのフォルダを使う）、最短の手順で実際に起こす（画面なら Playwright、コマンドなら実行、関数なら小さなスクリプト）。日本時間・スマホ幅など条件があるものはその条件を作る。手順は ${REF}/exercise.md。
2. 判定: 「不具合」= 実際に再現し、使う人が困る／「仕様確認」= 再現はするが、どちらが正しいか README 等から決められない／「誤検出」= 正しく動いた、または意図された動作（根拠を書く）／「確かめられない」= この環境では条件を作れない（何が要るかを書く）。
3. 不具合なら、原因を「〜だから〜になる」の1文にし、同じ原因・同じ書き方が他に無いか対象全体を検索して siblings に書く（文字列検索だけでなく、書き方の違うコピーも）。
4. 同じ不具合を指す候補が複数あれば、代表以外の duplicateOf に代表の index を書く（無ければ -1）。
全部の候補に1つずつ判定を返す。${RULES}`
}

const keyOf = (c) => `${String(c.where).split(':')[0].trim().toLowerCase()}|${String(c.title).replace(/\s+/g, '').slice(0, 24)}`
const confirmed = []
const needsDecision = []
const rejected = []
const unverified = []
const seen = new Set()
const coverage = { covered: [], notCovered: [] }
const known = [...(A.known || [])]
let agentsUsed = 0
const lostJobs = []

for (let round = 1; round <= MAX_ROUNDS; round++) {
  const jobs = []
  for (const u of A.units) for (const m of MODES) jobs.push({ kind: m, unit: u, label: `${m === 'read' ? '精読' : '実動作'}:${u.id}` })
  if (round === 1) for (const x of (A.cross || [])) jobs.push({ kind: 'cross', cross: x, label: `横断:${x.id}` })
  log(`${round} 周目: ${jobs.length} 人で探します`)
  // ここは全員の結果がそろってから重複を除くので、あえて待ち合わせる
  const found = (await parallel(jobs.map((j) => () => agent(finderPrompt(j, known, round), { label: `${j.label}#${round}`, phase: '探す', schema: CAND })
    .then((r) => r && { ...r, job: j.label }, () => null)))).filter(Boolean)
  agentsUsed += jobs.length
  if (found.length < jobs.length) {
    const back = new Set(found.map((f) => f.job))
    const lost = jobs.filter((j) => !back.has(j.label)).map((j) => j.label)
    log(`注意: ${lost.length} 人が結果を返しませんでした（その担当分は未調査として扱う）: ${lost.join(', ')}`)
    coverage.notCovered.push(...lost.map((l) => `${l}: ${round} 周目の担当が結果を返さなかった（まるごと未調査）`))
    lostJobs.push(...lost.map((l) => `${l}#${round}`))
  }
  if (!found.length) { log(`${round} 周目: 誰も結果を返しませんでした（利用枠の上限などの可能性）。探索を打ち切ります`); break }
  for (const f of found) {
    coverage.covered.push(...(f.covered || []).map((s) => `${f.job}: ${s}`))
    coverage.notCovered.push(...(f.notCovered || []).map((s) => `${f.job}: ${s}`))
  }
  const fresh = []
  for (const f of found) for (const c of (f.candidates || [])) {
    const k = keyOf(c)
    if (seen.has(k)) continue
    seen.add(k)
    fresh.push({ ...c, by: f.job })
  }
  if (!fresh.length) { log(`${round} 周目: 新しい候補なし。探索を終えます`); break }
  fresh.sort((a, b) => String(a.where).localeCompare(String(b.where)))
  fresh.forEach((c, i) => { c.index = i })
  const BATCH = 6
  const batches = []
  for (let i = 0; i < fresh.length; i += BATCH) batches.push(fresh.slice(i, i + BATCH))
  log(`${round} 周目: 新しい候補 ${fresh.length} 件を ${batches.length} 組に分けて確かめます`)
  const judged = await parallel(batches.map((b, bi) => () => agent(verifyPrompt(b, `${A.workDir}/sweep/verify-${round}-${bi + 1}`), { label: `確定:${round}-${bi + 1}`, phase: '確定する', schema: VERD })
    .then((v) => ({ v, b }), () => ({ v: null, b }))))
  agentsUsed += batches.length
  let newConfirmed = 0
  for (const j of judged.filter(Boolean)) {
    const byIndex = new Map(((j.v && j.v.verdicts) || []).map((x) => [x.index, x]))
    for (const c of j.b) {
      const x = byIndex.get(c.index)
      if (!x) { unverified.push({ ...c, reason: '確定担当が判定を返さなかった' }); continue } // 判定なし = 未確認（誤検出ではない）
      const repOf = x.duplicateOf >= 0 && x.duplicateOf !== c.index ? byIndex.get(x.duplicateOf) : null
      if (repOf && !(repOf.duplicateOf >= 0 && repOf.duplicateOf !== repOf.index)) continue
      const rec = { title: c.title, where: c.where, severity: c.severity, howToTrigger: c.howToTrigger, expectedVsActual: c.expectedVsActual, foundBy: c.by, round, reproSteps: x.reproSteps, evidence: x.evidence, rootCause: x.rootCause, siblings: x.siblings }
      if (x.verdict === '不具合') { confirmed.push(rec); known.push(`${c.title}（${c.where}）`); newConfirmed++ }
      else if (x.verdict === '仕様確認') needsDecision.push(rec)
      else if (x.verdict === '誤検出') rejected.push(rec)
      else unverified.push({ ...rec, reason: x.evidence })
    }
  }
  log(`${round} 周目: 不具合と確定 ${newConfirmed} 件（累計 ${confirmed.length} 件）`)
  if (!newConfirmed) { log('新しい不具合が出なくなったので探索を終えます'); break }
  if (round === MAX_ROUNDS) log(`上限の ${MAX_ROUNDS} 周に達しました。まだ出ていたので、残りは自分で続けて探してください`)
}

const critic = await agent(`あなたはデバッグの「漏れ探し」担当。ここまでの探索で調べていない場所・試していない観点を洗い出す。新しい不具合を探すのではなく、「まだ誰も確かめていないこと」を具体的に挙げる。
対象: ${A.projectDir}（README・フォルダ構成・設定を自分で見て全体像を掴む）
区画と機能:\n${A.units.map((u) => `- ${u.id} ${u.title}: ファイル ${u.files.length} 個 / 機能 ${(u.features || []).join('、') || '（一覧なし）'}`).join('\n')}
担当が「調べた」と言ったもの:\n${coverage.covered.slice(0, 150).map((s) => `- ${s}`).join('\n') || '（報告なし）'}
担当が「調べ切れなかった」と言ったもの:\n${coverage.notCovered.slice(0, 60).map((s) => `- ${s}`).join('\n') || '（なし）'}
確定した不具合:\n${confirmed.map((c) => `- ${c.title}（${c.where}）`).join('\n') || '（なし）'}
観点表の一覧: ${REF}/lenses-common.md ほか lenses-*.md。対象に当てはまるのに誰も触れていない項目があれば挙げる。
挙げるもの: どの担当の「調べた」にも出てこないファイル・機能・画面、試していない環境（スマホ幅・日本時間の朝・本番ビルド・公開先の条件・壊れた保存データ）、確定した不具合と同じ原因がありそうなのに見ていない場所。各項目に、どう確かめるかを具体的に書く。
${RULES}`, { label: '漏れ探し', phase: '漏れを探す', schema: GAPS }).catch(() => null)
agentsUsed += 1
if (!critic) log('注意: 漏れ探しの担当が結果を返しませんでした。調べていない場所の洗い出しは自分で行ってください')

return {
  confirmed, needsDecision, rejected, unverified,
  gaps: (critic && critic.gaps) || [],
  gapsChecked: !!critic,
  warning: lostJobs.length || !critic
    ? `結果を返さなかった担当があります（${[...lostJobs, ...(critic ? [] : ['漏れ探し'])].join(', ')}）。その分は「調べていない」のであって「不具合なし」ではありません。自分で調べ直してください。`
    : '',
  coverage,
  stats: { agentsUsed, lost: lostJobs.length + (critic ? 0 : 1), confirmed: confirmed.length, needsDecision: needsDecision.length, rejected: rejected.length, unverified: unverified.length },
  next: '確定した不具合は ledger.cjs finding → fset 再現済み で台帳へ。仕様確認は利用者への報告へ。unverified と gaps は自分で確かめる。修正（手順5）と全体の確かめ直し（手順6）は自分が1か所で行う。',
}
