# 3D の舞台の作り方

目次： 座標の決まり ／ 舞台（Stage） ／ 断面の作り方 3 通り ／ 形 ／ 模様と材質 ／ 光 ／ 水・流れ ／ 群れ ／
コマごとの動き ／ カメラと演出 ／ 縮尺のちがう模型 ／ 速くする工夫

## 座標の決まり

- **1 単位 = 1m。地面 y = 0、下が −y。カメラは +z 側から見る。切り口は z = 0 の面。** x は左右。
- 実物の寸法を `layout.ts` に定数でまとめ、模型も図もそこから取る（数字の二重管理をしない）。
  例：`SHAFT = { r: 15, yBottom: -70 }`、`TANK = { x0: -88.5, x1: 88.5, yFloor: -22, … }`。
- 奥行き方向（−z）に物を置き、手前（+z）は「ふた」として取り払えるように分けて作る。

## 舞台（Stage）

見本は `assets/engine/examples/Stage.tsx`。

```tsx
<ThreeCanvas width={w} height={h} shadows gl={{ antialias: true }} camera={{ fov: 35, near: 0.5, far: 6000 }}>
  <Cam pose={pose} exposure={exposure} />      {/* そのコマのカメラ位置を直接書きこむ */}
  <color attach="background" args={[…]} />
  <fog attach="fog" args={[color, near, far]} />
  <hemisphereLight args={["#eef4ff", "#7a6a55", hemi]} />
  <directionalLight position={[-260, 420, 380]} intensity={sun} castShadow shadow-mapSize={[4096, 4096]} … />
  <World … />                                   {/* 模型。状態は props で受ける */}
</ThreeCanvas>
```

- `Cam` は `useThree` でカメラを取り、`position`・`fov`・`lookAt` をコンポーネント本体で設定する（`useFrame` は使わない）。
- 色の見え方は `gl.toneMapping = THREE.NeutralToneMapping` と `toneMappingExposure`。
  明るい面が白く飛ばず、決めた色がほぼそのまま出る。露出は演出の値にして、雨の場面は下げる、など。
- 影は太陽 1 灯だけ（`shadow-mapSize 4096`、影の範囲は模型全体が入る大きさ、`shadow-bias -0.0006`、`normalBias 0.4`）。
- 霧（fog）は遠くをかすませて奥行きを出す。屋内・地下は暗い色の霧に切り替える。

## 断面の作り方 3 通り

断面は「切られた物の中身」と「切り口の面」の 2 つでできている。次の 3 つを使い分ける。

### 1. 奥の半分だけ作り、切り口に「ふた面」を張る（基本。いちばん確実）

- 構造物は z ≤ 0 の側だけ作る。円筒は半円筒
  `new THREE.CylinderGeometry(r, r, h, 48, 1, true, thetaStart, Math.PI)`、箱は奥半分。内側が見えるので材質は `DoubleSide`。
- 地面の切り口（z = 0 の面）は `world/cap.ts` の `buildCap(範囲, 空洞の一覧, …)` で作る。
  空洞（立坑・トンネル・部屋）を「x・y に平行な長方形」の集まりで渡すと、
  **空洞は穴、まわり `wall` m はコンクリート（斜線の模様）、それ以外は土（地層の模様）**に自動で塗り分ける。
- 切り口のすぐ手前（z = 0.02）に、水の断面や機械の断面など「切り口に見える物」を平らな面で足す。
- 切り口のふちに光る線（`cutGlow`）を足すと、「ここで切った」が一目で伝わる。

### 2. 手前の半分を「ふた」として、すべらせて消す（切る瞬間を見せる）

- 地面・街・川などを「奥（常に見える）」と「手前（ふた）」に分けて作り、手前の材質だけ `transparent` にする。
- `lid`（0〜1）で、手前を少し持ち上げ・手前に引きながら `opacity` を下げる。最後は `visible = false`。
- 「地上の景色 → 切り口が現れる → 中が見える」の順で見せると、どこを切ったかが伝わる。
- 影は `castShadow={lid < 0.5}` のように、消えかけたら落とさない。

### 3. 切断面（clipping plane）で切る（球や複雑な形）

- `gl.localClippingEnabled = true` にし、材質に `clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]`。
- 切り口は自動では埋まらないので、同じ位置に断面の絵（同心円・層の色など）を平らな面で置く。
- 球を半分にするだけなら、切断面より `SphereGeometry(r, 96, 64, 0, Math.PI)`（半球）＋円盤のほうが軽くて確実。

どの方法でも、**切り口の面と構造物の面を同じ位置に重ねない**（ちらつく）。0.02〜0.05m ずらす。

## 形

`world/geo.ts` の小さな部品を組み合わせ、最後に `merge()` で 1 つのジオメトリにまとめる（描く回数が減って速い）。

- `box(w, h, d, x, y, z, color)`、`roof(...)`、`tree(...)`、`groundPlane(...)`、`wallX / wallZ(...)`、`texturedRect(...)`。
  色は頂点色（`colored(geo, color)`）で持たせ、材質は `vertexColors: true` の 1 つを共有する。
- 地形は格子の面（`PlaneGeometry` を寝かせ、頂点の高さを関数 `height(x, z)` で決める）。
  側面と切り口は、ふちの点を底まで下ろした「スカート」を足す。
- 川・道のような帯は、中心線の点列から左右に幅を取って三角形を張る。
  **三角形の向き（頂点の順番）に注意。** 上から見て反時計回りにしないと、裏面あつかいで見えなくなる。
  切り口で帯を止めるときは、点列を切り口の位置でぴったり切ってから張る。
- らせん・曲がった管は、パラメータ（角度・高さ）から点を出して帯にする。`setDrawRange` で途中まで描けば「伸びていく」動きになる。
- 人・車・木などは、箱と円筒の組み合わせで十分。大きさの比べ物（人、ビル、家）は実寸で作る。

## 模様と材質

- 模様は `<canvas>` に描いて `THREE.CanvasTexture` にする（`world/textures.ts`：コンクリート、地層、草、斜線、道路、空）。
  画像ファイルを持たないので権利の心配がなく、色も自由に変えられる。`colorSpace = SRGBColorSpace`、くり返しは `RepeatWrapping`。
- 乱数は種つきの `mulberry32(seed)`。`Math.random` だと描くたびに模様が変わる。
- 材質はほぼ `MeshStandardMaterial`（roughness 0.8〜0.95、metalness 0）。光る物・図形は `MeshBasicMaterial` に
  `toneMapped: false`（決めた色がそのまま出る）。
- 材質とジオメトリは `useMemo` で 1 回だけ作り、コマごとには値（`opacity`、`emissiveIntensity`、`color`）だけ書きかえる。
- 半透明（水・ガラス）は `transparent: true, depthWrite: false` にし、`renderOrder` で描く順を決める
  （奥の物 → 水 → 手前の物）。順番を決めないと、水の向こうの物が消えたり手前に出たりする。

## 光

- 屋外：`hemisphereLight`（空色と地面色）1.0〜1.2 ＋ 太陽 1.6〜1.8。雨の場面は両方を下げ、露出も 0.8 くらいに。
- 地下・屋内：太陽の影を切り、霧を暗い色に。部屋ごとに `pointLight` を数個（強さは演出の値）。
  暗い場面でも、主役（水・柱・機械）には必ず光を当て、背景との明るさの差で見せる。
- 光る物（ポンプの稼働、熱い岩）は `emissive` と `emissiveIntensity` を演出の値で変える。

## 水・流れ

- **たまる水**：箱や円筒を「水位」に合わせて伸ばす（`scale` と `position` をコマごとに計算）。
  切り口には、少し濃い色の水の断面を平らな面で足す。水面は小さな `sin` でゆらす。
- **落ちる水・流れる水**：細い帯や円柱＋白い泡の小球を、時刻でずらして動かす。
- **流れの向き**は 3D で凝らず、画面の図（`FlowDots`：投影した経路の上を点が進む）で見せるほうが伝わる。
- 水の状態は 1 つの型にまとめる（例：`Water = { riverRise, shaft[5], tunnel[4], tank, pump, fall, inflow }`）。
  演出は時刻からこの値を作り、模型はそれを描くだけにする。

## 群れ（たくさんの同じ物）

- 家・柱・雨粒・人は `InstancedMesh`。位置は種つき乱数で 1 回決める。
- 動くもの（雨、増える家）は、コンポーネント本体で `setMatrixAt` して `instanceMatrix.needsUpdate = true`。
  「増える」は、順番に大きさを 0 → 1 にする（`k = clamp(growth * n - i)`）。

## コマごとの動き（書き方）

```tsx
export const World: React.FC<Props> = ({ lid, water, time }) => {
  const mat = useMemo(() => makeMaterials(), []);
  const geo = useMemo(() => makeGeometries(), []);
  // ↓ ここがコマごとに実行される。時刻と props から決まる値だけを書きこむ
  mat.lidGrass.opacity = 1 - lid;
  mat.pump.emissiveIntensity = 0.55 * water.pump;
  const tankDepth = water.tank;                       // 位置や scale は JSX の props に渡す
  return <group>…<mesh geometry={geo.water} position={[0, FLOOR + tankDepth / 2, 0]} scale={[1, tankDepth, 1]} />…</group>;
};
```

`useFrame`・`useEffect` での更新・`setState` は使わない。Remotion がコマを進めるたびに React が描き直すので、本体に書くだけでよい。

## カメラと演出

- カメラは `CamPose = { p: 位置, t: 注視点, fov }`。カットごとに「始まり」と「終わり」の 2 つを決め、
  `mixPose(a, b, easeInOut(k))` でつなぐ。**どのカットも、わずかに動き続ける**（寄る・引く・横にすべる）と絵が生きる。
- fov は 28〜40。広い景色は 35 前後、寄りは 28〜30（望遠ぎみのほうが、模型らしく整って見える）。
- 断面を見せるカットは、切り口にほぼ正対（少しだけ上から・横から）。斜めすぎると寸法線や図が読みにくい。
- カットのつなぎは、基本は切り替え。大きな移動（地上 → 地下）は 1 カットの中で動かし、深さ計の数字も一緒に動かす。
- 構図は「字幕の帯・計器・見出し」を除いた内側で決める。主役の下端が字幕の帯（y > 918px）にかからないこと。
- 演出の書き方（章ごとのファイル）：

```ts
export const ch2: Director = (id, t) => {
  if (id === "c2_weir") {
    const k = prog(t, shot(id).start, shot(id).end);
    return { pose: mixPose(K.weirA, K.weirB, easeInOut(k)), view: "cut", lid: 1,
             water: ch2Water(t), fx: { screen: appear(t, cue("b03", 1)) }, depth: 3 };
  }
  …
};
```

  返すのは「変えたい値」だけ。書かなかった値は既定値（`directBody` の中）になる。

## 縮尺のちがう模型（地域全体・地球など）

- 広い範囲は、別の模型（別のコンポーネント）として作り、`scene` の値で切り替える。
- 高さは強調してよい（平野の起伏は実寸では見えない）。そのかわり画面に「高さは強調しています」と書く。
- 「地図の単位」と世界の単位の変換（`R(x, y, z)`）を 1 つの関数にまとめ、模型も図もそれを通す。

## 速くする工夫（GPU なしでの書き出し）

- ジオメトリをまとめる（`merge`）、同じ物は `InstancedMesh`、材質を共有する。
- 影を落とす物を必要なものだけにする。半透明の面を重ねすぎない。
- 画面に映らないカットでは、重い部品を `visible = false` にする（屋内カットで地上の街を消す、など）。
- 確認は縮尺 0.4〜0.5 の静止画で。全編の書き出しは、確認が終わってから 1 回だけ。
