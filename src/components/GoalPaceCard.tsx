import {formatDateJa} from '../lib/date';
import {formatSignedKg, STEEP_PACE_KG_PER_WEEK, type GoalPace} from '../lib/goalPace';

// 目標体重までの現在地とペース。数値の提示に徹し、評価や断定はしない。
export function GoalPaceSummary({pace, compact = false}: {pace: GoalPace; compact?: boolean}) {
  if (pace.target == null) {
    return <p className="text-sm text-slate-500">目標体重が未設定です（体重・体組成の画面で設定できます）。</p>;
  }
  if (pace.current == null) {
    return <p className="text-sm text-slate-500">体重の記録がまだないため、目標までの差を計算できません。</p>;
  }

  const remaining = pace.remaining!;
  const rows: {label: string; value: string; note?: string}[] = [
    {label: '現在', value: `${pace.current.toFixed(1)}kg`, note: pace.currentLabel},
    {label: '目標', value: `${pace.target.toFixed(1)}kg`},
    {
      label: '目標まで',
      value: pace.reached ? '目標付近です' : formatSignedKg(remaining),
    },
  ];

  if (pace.recentPacePerWeek != null && pace.paceBasis) {
    rows.push({
      label: '最近のペース',
      value: `週 ${formatSignedKg(pace.recentPacePerWeek, 2)}`,
      note: `直近28日の${pace.paceBasis.entries}件から計算`,
    });
  } else if (!compact) {
    rows.push({label: '最近のペース', value: '—', note: '直近28日に3件以上・1週間以上の幅の記録がそろうと表示します'});
  }

  if (!pace.reached && pace.paceDirection === 'toward') {
    rows.push({
      label: '到達見込み',
      value: pace.etaDate ? `${formatDateJa(pace.etaDate)}ごろ` : '3年以上先',
      note: '今のペースが続いた場合の目安',
    });
  } else if (!pace.reached && pace.paceDirection === 'away') {
    rows.push({label: '到達見込み', value: '—', note: '最近は目標と逆方向に推移しています'});
  } else if (!pace.reached && pace.paceDirection === 'flat') {
    rows.push({label: '到達見込み', value: '—', note: '最近はほぼ横ばいです'});
  }

  if (pace.targetDate && !pace.reached) {
    if (pace.daysLeft != null && pace.daysLeft > 0) {
      rows.push({
        label: `${formatDateJa(pace.targetDate)}までに`,
        value: `週 ${formatSignedKg(pace.requiredPerWeek!, 2)}`,
        note: `残り${pace.daysLeft}日で必要なペース`,
      });
    } else {
      rows.push({label: '目標日', value: `${formatDateJa(pace.targetDate)}（経過）`});
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <dl className={`grid gap-x-4 gap-y-2 text-sm ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        {rows.map((r) => (
          <div key={r.label} className="flex flex-col">
            <dt className="text-xs text-slate-500">{r.label}</dt>
            <dd className="font-medium text-slate-800">
              {r.value}
              {r.note && !compact && <span className="ml-1 text-xs font-normal text-slate-400">{r.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {pace.steepRequired && (
        <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
          必要なペースが週{STEEP_PACE_KG_PER_WEEK}kgを超えています。無理のない計画になっているか確認し、不安があれば医師にご相談ください。
        </p>
      )}
    </div>
  );
}
