import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useNavigate } from "react-router-dom";
import { BackButton } from "../components/ui";
import {
  addChild,
  addRoot,
  calcTotals,
  depthMap,
  emptyRow,
  indent,
  insertSibling,
  labelKeys,
  lineAmount,
  lineCost,
  moveBlockRelative,
  moveDown,
  moveUp,
  outdent,
  recalcPrice,
  removeBlock,
  rollupAmounts,
  type LineRow,
} from "../lib/estimateTree";
import { formatYen, marginTone } from "../lib/format";
import { TAX_RATE_OPTIONS, taxRateLabel } from "../lib/taxRates";

// ---------------------------------------------------------------------------
// サンプルマスタ・ダミー明細データ生成 (60行 / 200行)
// ---------------------------------------------------------------------------

const SAMPLE_UNITS = [
  { id: 1, name: "式" },
  { id: 2, name: "ケ所" },
  { id: 3, name: "m2" },
  { id: 4, name: "m" },
  { id: 5, name: "台" },
  { id: 6, name: "個" },
  { id: 7, name: "人工" },
];

const SAMPLE_WORK_TYPES = [
  "仮設工事",
  "電気工事",
  "給排水工事",
  "空調工事",
  "内装工事",
  "大工工事",
  "塗装工事",
  "外装工事",
];

const SAMPLE_WORK_PLACES = [
  "全体",
  "リビング",
  "キッチン",
  "浴室",
  "洗面所",
  "トイレ",
  "廊下",
  "玄関",
  "外壁",
  "屋根",
];

function createSampleRows(targetCount: 60 | 200): LineRow[] {
  const rows: LineRow[] = [];
  let key = 1;

  const push = (
    parentKey: number | null,
    name: string,
    workType: string,
    site: string,
    opts?: {
      summary?: string;
      memo1?: string;
      amount?: number;
      unitId?: number;
      basic?: number;
      est?: number;
    },
  ): number => {
    const k = key++;
    rows.push({
      key: k,
      id: k,
      parentKey,
      name,
      constructionType: workType,
      constructionSite: site,
      summary: opts?.summary ?? "",
      memo1: opts?.memo1 ?? "",
      memo2: "",
      amount: opts?.amount !== undefined ? String(opts.amount) : "",
      unitId: opts?.unitId ?? 1,
      basicUnitPrice: opts?.basic !== undefined ? String(opts.basic) : "",
      estimatedUnitPrice: opts?.est !== undefined ? String(opts.est) : "",
      rate: "",
      isStatutoryWelfareExpenses: false,
      isTaxExempt: false,
      taxRate: "10",
    });
    return k;
  };

  const sections = [
    {
      title: "電気設備改修工事（分電盤・幹線・照明・コンセント一式）",
      workType: "電気工事",
      site: "全体",
      groups: [
        {
          title: "照明器具更新工事（LDK・廊下・水回り）",
          site: "リビング",
          subgroups: [
            {
              title: "LDK ダウンライト・間接照明系統（調光調色対応）",
              items: [
                {
                  name: "LEDダウンライト器具支給・配線・開口・取付工事一式（調光調色対応・埋込穴φ100・断熱施工対応型）",
                  summary: "パナソニック LGD3116LU1 相当",
                  memo1: "既存天井開口補修および断熱材施工確認を含む",
                  amount: 12,
                  unitId: 5,
                  basic: 7800,
                  est: 12500,
                },
                {
                  name: "建築化照明（コーブ照明）LEDシームレスライン器具設置および電源ユニット隠蔽配線",
                  summary: "L1200 電球色 2700K",
                  memo1: "幕板造作は大工工事にて別途計上",
                  amount: 4,
                  unitId: 5,
                  basic: 14500,
                  est: 23000,
                },
                {
                  name: "ライコン調光スイッチ（4回路・シーン記憶機能付）取付・結線・動作確認",
                  summary: "NQ28771W 相当",
                  memo1: "",
                  amount: 1,
                  unitId: 5,
                  basic: 38000,
                  est: 58000,
                },
              ],
            },
            {
              title: "キッチン手元灯・ペンダント照明系統",
              items: [
                {
                  name: "ダクトレール（埋込型 L2000）取付・電源引込工事",
                  summary: "ホワイト仕上",
                  memo1: "天井下地補強位置を事前確認",
                  amount: 1,
                  unitId: 1,
                  basic: 16000,
                  est: 25000,
                },
                {
                  name: "キッチン手元灯（棚下直付LED・タッチレススイッチ付）取付",
                  summary: "昼白色 5000K",
                  memo1: "",
                  amount: 2,
                  unitId: 5,
                  basic: 9200,
                  est: 14800,
                },
              ],
            },
          ],
        },
        {
          title: "コンセント・弱電・分電盤改修工事",
          site: "キッチン",
          subgroups: [
            {
              title: "専用回路増設（IH・食洗機・電子レンジ・エアコン）",
              items: [
                {
                  name: "IHクッキングヒーター専用回路（200V 30A）VVF2.6-3C 配線および専用コンセント取付",
                  summary: "分電盤〜キッチン床下経由",
                  memo1: "既存分電盤空き回路確認済",
                  amount: 1,
                  unitId: 2,
                  basic: 22000,
                  est: 36000,
                },
                {
                  name: "ビルトイン食器洗い乾燥機専用回路（100V 20A）増設・アース付コンセント",
                  summary: "キャビネット内設置",
                  memo1: "",
                  amount: 1,
                  unitId: 2,
                  basic: 15000,
                  est: 24000,
                },
                {
                  name: "分電盤更新（主幹60A・分岐22回路・感震ブレーカー内蔵スマートコスモ）",
                  summary: "絶縁抵抗測定・完了試験含む",
                  memo1: "停電作業 約2時間（事前周知要）",
                  amount: 1,
                  unitId: 1,
                  basic: 68000,
                  est: 110000,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: "給排水衛生設備工事（キッチン・浴室・洗面・トイレ）",
      workType: "給排水工事",
      site: "キッチン",
      groups: [
        {
          title: "システムキッチン給排水・ガス接続工事",
          site: "キッチン",
          subgroups: [
            {
              title: "給水・給湯・排水管切回しおよび器具接続",
              items: [
                {
                  name: "給水・給湯架橋ポリエチレン管切回し配管（ヘッダー分岐〜キッチンシンク下）",
                  summary: "保温材巻共",
                  memo1: "水圧試験実施",
                  amount: 1,
                  unitId: 1,
                  basic: 32000,
                  est: 52000,
                },
                {
                  name: "排水管（VU50）勾配調整・防臭トラップ接続および漏水確認",
                  summary: "床下配管更新",
                  memo1: "",
                  amount: 1,
                  unitId: 1,
                  basic: 24000,
                  est: 38000,
                },
              ],
            },
          ],
        },
        {
          title: "浴室・洗面・トイレ衛生器具更新",
          site: "浴室",
          subgroups: [
            {
              title: "ユニットバス・洗面化粧台・節水トイレ",
              items: [
                {
                  name: "システムバス（1616サイズ・断熱浴槽・浴室換気乾燥暖房機付）本体および組立設置",
                  summary: "メーカー責任施工",
                  memo1: "既存在来浴室解体・土間コンクリート打設は別途",
                  amount: 1,
                  unitId: 1,
                  basic: 420000,
                  est: 640000,
                },
                {
                  name: "洗面化粧台（W900・三面鏡LED照明・タッチレス水栓）取付・給排水接続",
                  summary: "引き出しタイプ",
                  memo1: "",
                  amount: 1,
                  unitId: 5,
                  basic: 115000,
                  est: 178000,
                },
                {
                  name: "タンクレス節水トイレ（自動開閉・温水洗浄便座一体型）および手洗い器設置",
                  summary: "排水芯200mmリモデル対応",
                  memo1: "",
                  amount: 1,
                  unitId: 5,
                  basic: 148000,
                  est: 230000,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: "内装仕上げ・木工事（LDK・廊下・各居室）",
      workType: "内装工事",
      site: "リビング",
      groups: [
        {
          title: "床フローリング・巾木・建具更新",
          site: "リビング",
          subgroups: [
            {
              title: "複合フローリング上張りおよび下地調整",
              items: [
                {
                  name: "突板複合フローリング（幅広150mm・床暖房対応・抗菌UV塗装）材料および施工",
                  summary: "オーク柄ナチュラル",
                  memo1: "既存床鳴り箇所のビス増し締め含む",
                  amount: 42,
                  unitId: 3,
                  basic: 8500,
                  est: 13800,
                },
                {
                  name: "ソフト巾木・木製巾木交換および入隅・出隅見切り材施工",
                  summary: "H60 ホワイト",
                  memo1: "",
                  amount: 58,
                  unitId: 4,
                  basic: 750,
                  est: 1250,
                },
              ],
            },
          ],
        },
        {
          title: "壁・天井クロス貼替および下地パテ処理",
          site: "廊下",
          subgroups: [
            {
              title: "量産・機能性ビニルクロス全面貼替",
              items: [
                {
                  name: "壁面ビニルクロス（防カビ・表面強化・消臭機能付）既存剥がし・パテ処理・貼替",
                  summary: "サンゲツ SP/RE 相当",
                  memo1: "下地ボード段差全面しごき処理",
                  amount: 145,
                  unitId: 3,
                  basic: 1150,
                  est: 1950,
                },
                {
                  name: "天井面ビニルクロス貼替（高所脚立作業・照明開口切欠き含む）",
                  summary: "白無地マット調",
                  memo1: "",
                  amount: 54,
                  unitId: 3,
                  basic: 1300,
                  est: 2150,
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: "仮設・養生・廃材処分・諸経費",
      workType: "仮設工事",
      site: "全体",
      groups: [
        {
          title: "共用部・専有部養生および発生材運搬処分",
          site: "玄関",
          subgroups: [
            {
              title: "養生・清掃・産業廃棄物処理",
              items: [
                {
                  name: "エレベーター・共用廊下・玄関アプローチ養生（プラベニヤ・養生ボード敷設および撤去）",
                  summary: "管理組合届出書作成含む",
                  memo1: "",
                  amount: 1,
                  unitId: 1,
                  basic: 28000,
                  est: 45000,
                },
                {
                  name: "解体発生材・梱包材 産業廃棄物収集運搬および中間処理費（マニフェスト発行）",
                  summary: "2tトラック 2台相当",
                  memo1: "",
                  amount: 2,
                  unitId: 5,
                  basic: 32000,
                  est: 48000,
                },
                {
                  name: "完工時ハウスクリーニング一式（水回り・サッシ・建具・床ワックス仕上げ）",
                  summary: "引渡し前美装",
                  memo1: "",
                  amount: 1,
                  unitId: 1,
                  basic: 42000,
                  est: 68000,
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  // 基本セットを展開（約40行）し、targetCount に達するまで追加棟・追加フロアを展開
  let cycle = 1;
  while (rows.length < targetCount) {
    const suffix = cycle === 1 ? "" : `（第${cycle}期・追加エリア）`;
    for (const sec of sections) {
      if (rows.length >= targetCount) break;
      const secKey = push(null, `${sec.title}${suffix}`, sec.workType, sec.site);
      for (const grp of sec.groups) {
        if (rows.length >= targetCount) break;
        const grpKey = push(secKey, grp.title, sec.workType, grp.site);
        for (const sub of grp.subgroups) {
          if (rows.length >= targetCount) break;
          const subKey = push(grpKey, sub.title, sec.workType, grp.site);
          for (const item of sub.items) {
            if (rows.length >= targetCount) break;
            push(subKey, item.name, sec.workType, grp.site, {
              summary: item.summary,
              memo1: item.memo1,
              amount: item.amount,
              unitId: item.unitId,
              basic: item.basic,
              est: item.est,
            });
          }
        }
      }
    }
    cycle++;
  }

  return rows;
}

// ---------------------------------------------------------------------------
// 列定義
// ---------------------------------------------------------------------------

type ColId =
  | "rowNum"
  | "name"
  | "constructionType"
  | "constructionSite"
  | "summary"
  | "memo1"
  | "amount"
  | "unitId"
  | "basicUnitPrice"
  | "cost"
  | "estimatedUnitPrice"
  | "estimatedAmount"
  | "margin"
  | "taxRate";

const NAV_COLS: ColId[] = [
  "name",
  "constructionType",
  "constructionSite",
  "summary",
  "memo1",
  "amount",
  "unitId",
  "basicUnitPrice",
  "cost",
  "estimatedUnitPrice",
  "estimatedAmount",
  "margin",
  "taxRate",
];

const COL_LABELS: Record<ColId, string> = {
  rowNum: "#",
  name: "項目名",
  constructionType: "工事種類",
  constructionSite: "工事場所",
  summary: "摘要",
  memo1: "備考",
  amount: "数量",
  unitId: "単位",
  basicUnitPrice: "原単価",
  cost: "原価",
  estimatedUnitPrice: "見積単価",
  estimatedAmount: "見積価格",
  margin: "粗利率",
  taxRate: "税率",
};

const READONLY_COLS = new Set<ColId>(["rowNum", "cost", "estimatedAmount", "margin"]);
const LEAF_ONLY_COLS = new Set<ColId>([
  "amount",
  "unitId",
  "basicUnitPrice",
  "estimatedUnitPrice",
  "taxRate",
]);
const NUMERIC_COLS = new Set<ColId>(["amount", "basicUnitPrice", "estimatedUnitPrice"]);

function isCellEditable(col: ColId, isLabel: boolean): boolean {
  if (READONLY_COLS.has(col)) return false;
  if (isLabel && LEAF_ONLY_COLS.has(col)) return false;
  return true;
}

function getRawCellValue(row: LineRow, col: ColId): string {
  switch (col) {
    case "name":
      return row.name;
    case "constructionType":
      return row.constructionType;
    case "constructionSite":
      return row.constructionSite;
    case "summary":
      return row.summary;
    case "memo1":
      return row.memo1;
    case "amount":
      return row.amount;
    case "unitId":
      return row.unitId ? String(row.unitId) : "";
    case "basicUnitPrice":
      return row.basicUnitPrice;
    case "estimatedUnitPrice":
      return row.estimatedUnitPrice;
    case "taxRate":
      return row.isTaxExempt ? "0" : String(Number(row.taxRate) || 0);
    default:
      return "";
  }
}

interface ActiveCell {
  key: number;
  col: ColId;
}

interface EditingCell {
  key: number;
  col: ColId;
  draft: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  rowKey: number;
}

const columnHelper = createColumnHelper<LineRow>();

// ---------------------------------------------------------------------------
// ページ本体
// ---------------------------------------------------------------------------

export default function EstimateGridPrototypePage() {
  const navigate = useNavigate();
  const [preset, setPreset] = useState<60 | 200>(60);
  const [rows, setRows] = useState<LineRow[]>(() => createSampleRows(60));
  const nextKey = useRef(-1);

  // アウトライン折りたたみ状態
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  // アクティブセル & インライン編集
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  // 切り取り＆挿入 (Ctrl+X -> Ctrl+V)
  const [cutKey, setCutKey] = useState<number | null>(null);
  // ドラッグ移動
  const [dragKey, setDragKey] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    key: number;
    position: "before" | "after";
  } | null>(null);
  // 右クリックメニュー
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);
  const inlineInputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const depths = useMemo(() => depthMap(rows), [rows]);
  const labels = useMemo(() => labelKeys(rows), [rows]);
  const rollups = useMemo(() => rollupAmounts(rows), [rows]);
  const totals = useMemo(() => calcTotals(rows), [rows]);
  const overallMarginPct =
    totals.subtotal > 0
      ? (((totals.subtotal - totals.cost) / totals.subtotal) * 100).toFixed(1)
      : "0.0";

  // 折りたたみを考慮した表示行
  const visibleRows = useMemo(() => {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    const isHidden = (r: LineRow): boolean => {
      let p = r.parentKey;
      while (p !== null) {
        if (collapsed.has(p)) return true;
        p = byKey.get(p)?.parentKey ?? null;
      }
      return false;
    };
    return rows.filter((r) => !isHidden(r));
  }, [rows, collapsed]);

  // 行番号 (全行ベースの1始まり番号)
  const rowNumberByKey = useMemo(() => {
    const m = new Map<number, number>();
    rows.forEach((r, i) => m.set(r.key, i + 1));
    return m;
  }, [rows]);

  // コンテキストメニューを外側クリックで閉じる
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menu]);

  // インライン編集開始時にフォーカス
  useEffect(() => {
    if (editing && inlineInputRef.current) {
      inlineInputRef.current.focus();
      if (inlineInputRef.current instanceof HTMLInputElement) {
        const len = inlineInputRef.current.value.length;
        inlineInputRef.current.setSelectionRange(len, len);
      }
    }
  }, [editing?.key, editing?.col]);

  const switchPreset = (count: 60 | 200) => {
    setPreset(count);
    setRows(createSampleRows(count));
    setCollapsed(new Set());
    setActiveCell(null);
    setEditing(null);
    setCutKey(null);
  };

  // ---- ツリー・セル更新ヘルパー ------------------------------------------
  const applyCellValue = (key: number, col: ColId, value: string) => {
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        let next = r;
        switch (col) {
          case "name":
            next = { ...r, name: value };
            break;
          case "constructionType":
            next = { ...r, constructionType: value };
            break;
          case "constructionSite":
            next = { ...r, constructionSite: value };
            break;
          case "summary":
            next = { ...r, summary: value };
            break;
          case "memo1":
            next = { ...r, memo1: value };
            break;
          case "amount":
            next = { ...r, amount: value };
            break;
          case "unitId":
            next = { ...r, unitId: value ? Number(value) : null };
            break;
          case "basicUnitPrice":
            next = recalcPrice({ ...r, basicUnitPrice: value }, "basic");
            break;
          case "estimatedUnitPrice":
            next = recalcPrice({ ...r, estimatedUnitPrice: value }, "estimated");
            break;
          case "taxRate": {
            const rate = Number(value) || 0;
            next = { ...r, taxRate: String(rate), isTaxExempt: rate === 0 };
            break;
          }
          default:
            break;
        }
        return next;
      }),
    );
  };

  const commitEdit = () => {
    if (!editing) return;
    applyCellValue(editing.key, editing.col, editing.draft);
    setEditing(null);
    gridRef.current?.focus();
  };

  const cancelEdit = () => {
    setEditing(null);
    gridRef.current?.focus();
  };

  const startEdit = (key: number, col: ColId, initialDraft?: string) => {
    const row = rows.find((r) => r.key === key);
    if (!row || !isCellEditable(col, labels.has(key))) return;
    setActiveCell({ key, col });
    setEditing({
      key,
      col,
      draft: initialDraft !== undefined ? initialDraft : getRawCellValue(row, col),
    });
  };

  // アウトライン開閉
  const toggleCollapse = (key: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /** レベル一括切替 (1 = 最上位のみ表示, 5 = 全展開) */
  const setOutlineLevel = (level: number) => {
    if (level >= 5) {
      setCollapsed(new Set());
      return;
    }
    const next = new Set<number>();
    for (const r of rows) {
      if (labels.has(r.key) && (depths.get(r.key) ?? 0) >= level - 1) {
        next.add(r.key);
      }
    }
    setCollapsed(next);
  };

  // 行追加・移動・階層変更・削除
  const makeNewRow = (parentKey: number | null) =>
    emptyRow(nextKey.current--, parentKey, SAMPLE_UNITS[0].id, 10);

  const handleAddRoot = () => {
    const r = makeNewRow(null);
    setRows((rs) => addRoot(rs, r));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleInsertNear = (refKey: number, pos: "before" | "after") => {
    const r = makeNewRow(null);
    setRows((rs) => insertSibling(rs, refKey, r, pos));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleAddChild = (parentKey: number) => {
    if ((depths.get(parentKey) ?? 0) >= 4) return;
    const r = makeNewRow(parentKey);
    setCollapsed((prev) => {
      if (!prev.has(parentKey)) return prev;
      const n = new Set(prev);
      n.delete(parentKey);
      return n;
    });
    setRows((rs) => addChild(rs, parentKey, r));
    setActiveCell({ key: r.key, col: "name" });
    setEditing({ key: r.key, col: "name", draft: "" });
  };

  const handleDeleteRow = (rowKey: number) => {
    const target = rows.find((r) => r.key === rowKey);
    if (!target) return;
    const next = removeBlock(rows, rowKey);
    const removedCount = rows.length - next.length;
    const msg =
      removedCount > 1
        ? `「${target.name || "(無題)"}」と配下の子項目（合計 ${removedCount} 行）を削除しますか？`
        : `「${target.name || "(無題)"}」を削除しますか？`;
    if (!window.confirm(msg)) return;
    setRows(next);
    if (activeCell?.key === rowKey) setActiveCell(null);
    if (cutKey === rowKey) setCutKey(null);
  };

  const handlePasteCut = (targetKey: number, pos: "before" | "after" = "after") => {
    if (cutKey === null || cutKey === targetKey) {
      setCutKey(null);
      return;
    }
    setRows((rs) => moveBlockRelative(rs, cutKey, targetKey, pos));
    setActiveCell((prev) => ({ key: cutKey, col: prev?.col ?? "name" }));
    setCutKey(null);
  };

  // ---- キーボード操作 (Excel モデル) -------------------------------------
  const moveActive = (dRow: number, dCol: number) => {
    if (visibleRows.length === 0) return;
    const curRowIdx = activeCell
      ? visibleRows.findIndex((r) => r.key === activeCell.key)
      : 0;
    const curColIdx = activeCell ? NAV_COLS.indexOf(activeCell.col) : 0;
    const nextRowIdx = Math.max(0, Math.min(visibleRows.length - 1, (curRowIdx < 0 ? 0 : curRowIdx) + dRow));
    const nextColIdx = Math.max(0, Math.min(NAV_COLS.length - 1, (curColIdx < 0 ? 0 : curColIdx) + dCol));
    const nextRow = visibleRows[nextRowIdx];
    const nextCol = NAV_COLS[nextColIdx];
    setActiveCell({ key: nextRow.key, col: nextCol });
    // 画面外ならスクロール追従
    requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-cell-key="${nextRow.key}"][data-cell-col="${nextCol}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  const handleGridKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    // 編集中はインライン input 側で処理する
    if (editing) return;
    if (!activeCell) return;

    const { key, col } = activeCell;

    // Ctrl+X / Ctrl+V: 切り取り & ブロック挿入
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
      e.preventDefault();
      setCutKey(key);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && cutKey !== null) {
      e.preventDefault();
      handlePasteCut(key, "after");
      return;
    }

    // Alt + 矢印: 行ブロック移動 / 階層変更
    if (e.altKey) {
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setRows((rs) => moveUp(rs, key));
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setRows((rs) => moveDown(rs, key));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if ((depths.get(key) ?? 0) < 4) setRows((rs) => indent(rs, key));
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRows((rs) => outdent(rs, key));
        return;
      }
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1, 0);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1, 0);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      moveActive(0, -1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      moveActive(0, 1);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      moveActive(0, e.shiftKey ? -1 : 1);
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startEdit(key, col);
      return;
    }
    if (e.key === "Escape") {
      setCutKey(null);
      return;
    }

    // 印字可能文字の直接入力で編集開始
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (isCellEditable(col, labels.has(key)) && col !== "unitId" && col !== "taxRate") {
        e.preventDefault();
        startEdit(key, col, e.key);
      }
    }
  };

  // ---- TanStack Table 列定義 (列幅リサイズ対応) ---------------------------
  const columns = useMemo(
    () => [
      columnHelper.display({ id: "rowNum", header: "#", size: 54, minSize: 44, maxSize: 80 }),
      columnHelper.accessor("name", { id: "name", header: "項目名", size: 320, minSize: 160, maxSize: 700 }),
      columnHelper.accessor("constructionType", { id: "constructionType", header: "工事種類", size: 110, minSize: 80 }),
      columnHelper.accessor("constructionSite", { id: "constructionSite", header: "工事場所", size: 100, minSize: 76 }),
      columnHelper.accessor("summary", { id: "summary", header: "摘要", size: 170, minSize: 100 }),
      columnHelper.accessor("memo1", { id: "memo1", header: "備考", size: 220, minSize: 120 }),
      columnHelper.accessor("amount", { id: "amount", header: "数量", size: 74, minSize: 56 }),
      columnHelper.accessor("unitId", { id: "unitId", header: "単位", size: 68, minSize: 56 }),
      columnHelper.accessor("basicUnitPrice", { id: "basicUnitPrice", header: "原単価", size: 96, minSize: 72 }),
      columnHelper.display({ id: "cost", header: "原価", size: 104, minSize: 80 }),
      columnHelper.accessor("estimatedUnitPrice", { id: "estimatedUnitPrice", header: "見積単価", size: 96, minSize: 72 }),
      columnHelper.display({ id: "estimatedAmount", header: "見積価格", size: 112, minSize: 88 }),
      columnHelper.display({ id: "margin", header: "粗利率", size: 84, minSize: 72 }),
      columnHelper.accessor("taxRate", { id: "taxRate", header: "税率", size: 74, minSize: 60 }),
    ],
    [],
  );

  const table = useReactTable({
    data: visibleRows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    columnResizeMode: "onChange",
  });

  const rowNumWidth = table.getColumn("rowNum")?.getSize() ?? 54;

  // 数式バー用の現在選択行・値
  const activeRow = activeCell ? rows.find((r) => r.key === activeCell.key) ?? null : null;
  const activeIsLabel = activeRow ? labels.has(activeRow.key) : false;
  const activeEditable = activeCell && activeRow ? isCellEditable(activeCell.col, activeIsLabel) : false;
  const formulaValue = useMemo(() => {
    if (!activeCell || !activeRow) return "";
    if (editing && editing.key === activeCell.key && editing.col === activeCell.col) {
      return editing.draft;
    }
    if (activeCell.col === "cost") return formatYen(rollups.get(activeRow.key)?.cost ?? 0);
    if (activeCell.col === "estimatedAmount") return formatYen(rollups.get(activeRow.key)?.amount ?? 0);
    if (activeCell.col === "margin") {
      const r = rollups.get(activeRow.key) ?? { cost: 0, amount: 0 };
      const m = r.amount > 0 ? Math.round(((r.amount - r.cost) / r.amount) * 1000) / 10 : 0;
      return `${m.toFixed(1)}%`;
    }
    if (activeIsLabel && LEAF_ONLY_COLS.has(activeCell.col)) return "-";
    if (activeCell.col === "unitId") {
      return SAMPLE_UNITS.find((u) => u.id === activeRow.unitId)?.name ?? "";
    }
    if (activeCell.col === "taxRate") {
      return taxRateLabel(activeRow.isTaxExempt ? 0 : Number(activeRow.taxRate) || 0);
    }
    return getRawCellValue(activeRow, activeCell.col);
  }, [activeCell, activeRow, activeIsLabel, editing, rollups]);

  // ドラッグ中の上下端自動スクロール
  const autoScrollOnDrag = (clientY: number) => {
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const edge = 48;
    if (clientY < rect.top + edge) {
      el.scrollTop -= 14;
    } else if (clientY > rect.bottom - edge) {
      el.scrollTop += 14;
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#f3f5f8] text-[#1a1d24]">
      {/* ヘッダ */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#d0d7de] bg-white px-4">
        <div className="flex items-center gap-3">
          <BackButton label="ホーム" onClick={() => navigate("/")} />
          <div className="h-4 w-px bg-[#d0d7de]" />
          <h1 className="text-sm font-semibold">明細グリッド プロトタイプ（Excel風UI検証）</h1>
          <span className="rounded bg-[#e8f1fb] px-2 py-0.5 text-xs font-medium text-[#0b5cad]">
            試作ルート
          </span>
        </div>

        {/* サマリー + 行数プリセット切替 */}
        <div className="flex items-center gap-4 text-xs">
          <div className="hidden items-center gap-4 md:flex">
            <span>
              原価 <strong className="font-mono">{formatYen(totals.cost)}</strong>
            </span>
            <span>
              見積税抜 <strong className="font-mono text-[#0b5cad]">{formatYen(totals.subtotal)}</strong>
            </span>
            <span>
              税込 <strong className="font-mono">{formatYen(totals.total)}</strong>
            </span>
            <span style={{ color: marginTone(parseFloat(overallMarginPct)).color }}>
              粗利率{" "}
              <strong className="font-mono">
                {marginTone(parseFloat(overallMarginPct)).mark} {overallMarginPct}%
              </strong>
            </span>
          </div>
          <div className="flex items-center overflow-hidden rounded-md border border-[#d0d7de]">
            {([60, 200] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => switchPreset(cnt)}
                className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                  preset === cnt ? "bg-[#1c3a5e] text-white" : "bg-white text-[#4b5563] hover:bg-[#f3f5f8]"
                }`}
              >
                {cnt}行
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ツールバー */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#d0d7de] bg-[#f8fafc] px-4 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* アウトラインレベル一括切替 */}
          <div className="flex items-center gap-1 rounded border border-[#d0d7de] bg-white px-2 py-1">
            <span className="mr-1 text-[#5a6070]">階層レベル:</span>
            {[1, 2, 3, 4, 5].map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => setOutlineLevel(lv)}
                title={lv === 5 ? "すべて展開" : `レベル ${lv} まで表示`}
                className="h-5 w-5 rounded border border-[#d0d7de] bg-[#f8fafc] font-mono text-[11px] font-semibold text-[#1a1d24] hover:bg-[#e8f1fb] hover:border-[#0b5cad]"
              >
                {lv}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddRoot}
            className="rounded bg-[#1c3a5e] px-2.5 py-1 font-medium text-white hover:bg-[#142b47]"
          >
            + 項目追加
          </button>

          {activeRow && (
            <>
              <button
                type="button"
                onClick={() => handleInsertNear(activeRow.key, "before")}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
              >
                ↑上に挿入
              </button>
              <button
                type="button"
                onClick={() => handleInsertNear(activeRow.key, "after")}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
              >
                ↓下に挿入
              </button>
              <button
                type="button"
                disabled={(depths.get(activeRow.key) ?? 0) >= 4}
                onClick={() => handleAddChild(activeRow.key)}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6] disabled:opacity-40"
              >
                + 子追加
              </button>
              <button
                type="button"
                onClick={() => setCutKey(activeRow.key)}
                className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#1a1d24] hover:bg-[#eef2f6]"
                title="Ctrl+X"
              >
                切り取り
              </button>
              {cutKey !== null && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePasteCut(activeRow.key, "after")}
                    className="rounded border border-[#0b5cad] bg-[#e8f1fb] px-2 py-1 font-medium text-[#0b5cad] hover:bg-[#d8e8fa]"
                    title="Ctrl+V"
                  >
                    ここに挿入
                  </button>
                  <button
                    type="button"
                    onClick={() => setCutKey(null)}
                    className="rounded border border-[#d0d7de] bg-white px-2 py-1 text-[#5a6070] hover:bg-[#eef2f6]"
                    title="Esc"
                  >
                    切り取り解除
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleDeleteRow(activeRow.key)}
                className="rounded border border-[#c0392b] bg-white px-2 py-1 text-[#c0392b] hover:bg-[#fdecea]"
              >
                削除
              </button>
            </>
          )}
        </div>

        <div className="text-[11px] text-[#5a6070]">
          表示 {visibleRows.length} / {rows.length} 行 ｜ 行番号ドラッグ・Ctrl+X/V で移動 ｜ Alt+↑↓←→ で移動/階層 ｜ 列境界ドラッグで幅調整
        </div>
      </div>

      {/* 数式バー (フォーカスバー) */}
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-[#c5cdd6] bg-white px-4 text-xs">
        <div className="flex w-36 shrink-0 items-center justify-center rounded border border-[#d0d7de] bg-[#f8fafc] px-2 py-1 font-mono text-[11px] font-semibold text-[#1c3a5e]">
          {activeCell && activeRow
            ? `行${rowNumberByKey.get(activeRow.key)} : ${COL_LABELS[activeCell.col]}`
            : "セル未選択"}
        </div>
        <span className="font-mono text-xs font-semibold text-[#656b76]">fx</span>
        <input
          type="text"
          value={formulaValue}
          disabled={!activeEditable || activeCell?.col === "unitId" || activeCell?.col === "taxRate"}
          placeholder={
            activeRow
              ? activeEditable
                ? "選択中セルの内容をここで編集できます（長い項目名・備考も全文表示）"
                : "読み取り専用セル"
              : "セルをクリックまたは矢印キーで選択してください"
          }
          onChange={(e) => {
            if (!activeCell || !activeEditable) return;
            applyCellValue(activeCell.key, activeCell.col, e.target.value);
          }}
          className="h-7 flex-1 rounded border border-[#d0d7de] bg-white px-2.5 text-xs text-[#1a1d24] outline-none focus:border-[#0b5cad] disabled:bg-[#f8fafc] disabled:text-[#656b76]"
        />
      </div>

      {/* グリッド本体 (ビューポート固定高さ・内部スクロール) */}
      <div className="relative flex-1 overflow-hidden">
        <div
          ref={gridRef}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          className="h-full overflow-auto bg-white outline-none"
        >
        <table
          className="border-collapse text-xs"
          style={{ width: table.getTotalSize(), tableLayout: "fixed" }}
        >
          {/* 固定ヘッダ */}
          <thead className="sticky top-0 z-30 bg-[#eef2f6]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const colId = header.column.id as ColId;
                  const isStickyLeft = colId === "rowNum" || colId === "name";
                  const leftOffset = colId === "name" ? rowNumWidth : 0;
                  const isRightAlign = [
                    "amount",
                    "basicUnitPrice",
                    "cost",
                    "estimatedUnitPrice",
                    "estimatedAmount",
                    "margin",
                  ].includes(colId);

                  return (
                    <th
                      key={header.id}
                      style={{
                        width: header.getSize(),
                        position: isStickyLeft ? "sticky" : undefined,
                        left: isStickyLeft ? leftOffset : undefined,
                        zIndex: isStickyLeft ? 40 : 30,
                      }}
                      className={`relative select-none border-b border-r border-[#c5cdd6] bg-[#eef2f6] px-2 py-2 font-semibold text-[#374151] ${
                        colId === "rowNum" || colId === "taxRate"
                          ? "text-center"
                          : isRightAlign
                            ? "text-right"
                            : "text-left"
                      } ${colId === "name" ? "shadow-[2px_0_4px_-2px_rgba(0,0,0,0.18)]" : ""}`}
                    >
                      <div className="truncate">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </div>
                      {/* 列幅リサイズハンドル */}
                      <div
                        onMouseDown={header.getResizeHandler()}
                        onTouchStart={header.getResizeHandler()}
                        title="ドラッグして列幅を変更"
                        className={`absolute right-0 top-0 h-full w-1.5 cursor-col-resize select-none touch-none hover:bg-[#0b5cad] ${
                          header.column.getIsResizing() ? "bg-[#0b5cad]" : ""
                        }`}
                      />
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody>
            {table.getRowModel().rows.map((tr) => {
              const row = tr.original;
              const depth = depths.get(row.key) ?? 0;
              const isLabel = labels.has(row.key);
              const isCollapsed = collapsed.has(row.key);
              const isCut = cutKey === row.key;
              const isDropBefore = dropTarget?.key === row.key && dropTarget.position === "before";
              const isDropAfter = dropTarget?.key === row.key && dropTarget.position === "after";
              const rolled = rollups.get(row.key) ?? { cost: 0, amount: 0 };
              const cost = isLabel ? rolled.cost : lineCost(row);
              const est = isLabel ? rolled.amount : lineAmount(row);
              const margin = est > 0 ? Math.round(((est - cost) / est) * 1000) / 10 : 0;

              // 階層ごとの視認しやすい背景色
              const rowBg =
                depth === 0
                  ? isLabel
                    ? "bg-[#f0f4f8]"
                    : "bg-white"
                  : depth === 1
                    ? "bg-[#f8fafc]"
                    : "bg-white";

              return (
                <tr
                  key={row.key}
                  onContextMenu={(e: ReactMouseEvent) => {
                    e.preventDefault();
                    setActiveCell((prev) => ({ key: row.key, col: prev?.col ?? "name" }));
                    setMenu({ x: e.clientX, y: e.clientY, rowKey: row.key });
                  }}
                  onDragOver={(e) => {
                    if (dragKey === null) return;
                    e.preventDefault();
                    autoScrollOnDrag(e.clientY);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
                    setDropTarget({ key: row.key, position: pos });
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragKey !== null && dropTarget) {
                      setRows((rs) => moveBlockRelative(rs, dragKey, dropTarget.key, dropTarget.position));
                    }
                    setDragKey(null);
                    setDropTarget(null);
                  }}
                  style={{
                    opacity: dragKey === row.key ? 0.4 : 1,
                    outline: isCut ? "2px dashed #0b5cad" : undefined,
                    outlineOffset: isCut ? "-2px" : undefined,
                  }}
                  className={`${rowBg} hover:bg-[#f2f7fd]`}
                >
                  {tr.getVisibleCells().map((cell) => {
                    const colId = cell.column.id as ColId;
                    const isStickyLeft = colId === "rowNum" || colId === "name";
                    const leftOffset = colId === "name" ? rowNumWidth : 0;
                    const isActive = activeCell?.key === row.key && activeCell?.col === colId;
                    const isEditing = editing?.key === row.key && editing?.col === colId;

                    const dropBorderClass = isDropBefore
                      ? "border-t-2 border-t-[#0b5cad]"
                      : isDropAfter
                        ? "border-b-2 border-b-[#0b5cad]"
                        : "";

                    const stickyBg =
                      colId === "rowNum"
                        ? activeCell?.key === row.key
                          ? "bg-[#dbeafe]"
                          : "bg-[#f3f5f8]"
                        : depth === 0 && isLabel
                          ? "bg-[#f0f4f8]"
                          : depth === 1
                            ? "bg-[#f8fafc]"
                            : "bg-white";

                    // 行番号セル (ドラッグ移動ハンドル)
                    if (colId === "rowNum") {
                      return (
                        <td
                          key={cell.id}
                          draggable
                          onDragStart={(e) => {
                            setDragKey(row.key);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", String(row.key));
                          }}
                          onDragEnd={() => {
                            setDragKey(null);
                            setDropTarget(null);
                          }}
                          onClick={() => {
                            if (editing) commitEdit();
                            setActiveCell({ key: row.key, col: "name" });
                          }}
                          title="ドラッグして行ブロックを移動 / 右クリックでメニュー"
                          style={{
                            width: cell.column.getSize(),
                            position: "sticky",
                            left: 0,
                            zIndex: 20,
                          }}
                          className={`cursor-grab select-none border-b border-r border-[#d0d7de] px-1 py-1.5 text-center font-mono text-[11px] text-[#5a6070] active:cursor-grabbing ${stickyBg} ${dropBorderClass}`}
                        >
                          {rowNumberByKey.get(row.key)}
                        </td>
                      );
                    }

                    // セル内容の描画
                    const renderContent = () => {
                      if (isEditing) {
                        if (colId === "unitId") {
                          return (
                            <select
                              ref={(el) => {
                                inlineInputRef.current = el;
                              }}
                              value={editing.draft}
                              onChange={(e) => {
                                applyCellValue(row.key, colId, e.target.value);
                                setEditing(null);
                                gridRef.current?.focus();
                              }}
                              onBlur={() => setEditing(null)}
                              className="h-full w-full bg-white px-1 text-xs outline-none"
                            >
                              {SAMPLE_UNITS.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          );
                        }
                        if (colId === "taxRate") {
                          return (
                            <select
                              ref={(el) => {
                                inlineInputRef.current = el;
                              }}
                              value={editing.draft}
                              onChange={(e) => {
                                applyCellValue(row.key, colId, e.target.value);
                                setEditing(null);
                                gridRef.current?.focus();
                              }}
                              onBlur={() => setEditing(null)}
                              className="h-full w-full bg-white px-1 text-xs outline-none"
                            >
                              {TAX_RATE_OPTIONS.map((r) => (
                                <option key={r} value={r}>
                                  {taxRateLabel(r)}
                                </option>
                              ))}
                            </select>
                          );
                        }
                        const listId =
                          colId === "constructionType"
                            ? "proto-work-types"
                            : colId === "constructionSite"
                              ? "proto-work-places"
                              : undefined;
                        return (
                          <input
                            ref={(el) => {
                              inlineInputRef.current = el;
                            }}
                            type={NUMERIC_COLS.has(colId) ? "number" : "text"}
                            list={listId}
                            value={editing.draft}
                            onChange={(e) =>
                              setEditing((prev) => (prev ? { ...prev, draft: e.target.value } : null))
                            }
                            onBlur={commitEdit}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") {
                                e.preventDefault();
                                commitEdit();
                                moveActive(1, 0);
                              } else if (e.key === "Tab") {
                                e.preventDefault();
                                commitEdit();
                                moveActive(0, e.shiftKey ? -1 : 1);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelEdit();
                              }
                            }}
                            className={`h-full w-full bg-white px-1.5 text-xs outline-none ${
                              NUMERIC_COLS.has(colId) ? "text-right font-mono" : ""
                            }`}
                          />
                        );
                      }

                      // 項目名列: アウトライン開閉 + インデント + 1行固定 truncate
                      if (colId === "name") {
                        return (
                          <div
                            className="flex items-center gap-1 overflow-hidden"
                            style={{ paddingLeft: depth * 16 }}
                          >
                            {isLabel ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleCollapse(row.key);
                                }}
                                title={isCollapsed ? "展開する" : "折りたたむ"}
                                className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#b0b8c4] bg-white font-mono text-[10px] font-bold text-[#1c3a5e] hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
                              >
                                {isCollapsed ? "+" : "−"}
                              </button>
                            ) : (
                              <span className="inline-block w-4 shrink-0 text-center text-[#b0b8c4]">
                                {depth > 0 ? "└" : ""}
                              </span>
                            )}
                            <span
                              className={`truncate ${isLabel ? "font-semibold text-[#142b47]" : "text-[#1a1d24]"}`}
                              title={row.name}
                            >
                              {row.name || <span className="text-[#9ca3af]">(未入力)</span>}
                            </span>
                          </div>
                        );
                      }

                      if (isLabel && LEAF_ONLY_COLS.has(colId)) {
                        return <span className="block text-center text-[#9ca3af]">-</span>;
                      }
                      if (colId === "cost") {
                        return <span className="font-mono text-[#4b5563]">{formatYen(cost)}</span>;
                      }
                      if (colId === "estimatedAmount") {
                        return (
                          <span className={`font-mono ${isLabel ? "font-bold text-[#142b47]" : "font-semibold text-[#1c3a5e]"}`}>
                            {formatYen(est)}
                          </span>
                        );
                      }
                      if (colId === "margin") {
                        const tone = marginTone(margin);
                        return (
                          <span className="font-mono font-semibold" style={{ color: tone.color }} title={tone.label}>
                            <span aria-hidden="true" className="mr-0.5 text-[10px]">
                              {tone.mark}
                            </span>
                            {margin.toFixed(1)}%
                          </span>
                        );
                      }
                      if (colId === "unitId") {
                        return SAMPLE_UNITS.find((u) => u.id === row.unitId)?.name ?? "";
                      }
                      if (colId === "taxRate") {
                        return taxRateLabel(row.isTaxExempt ? 0 : Number(row.taxRate) || 0);
                      }
                      if (colId === "basicUnitPrice" || colId === "estimatedUnitPrice") {
                        const v = getRawCellValue(row, colId);
                        return (
                          <span className="font-mono">
                            {v ? Number(v).toLocaleString("ja-JP") : ""}
                          </span>
                        );
                      }
                      if (colId === "amount") {
                        return <span className="font-mono">{row.amount}</span>;
                      }
                      const text = getRawCellValue(row, colId);
                      return (
                        <span className="block truncate" title={text}>
                          {text}
                        </span>
                      );
                    };

                    const isRightAlign = [
                      "amount",
                      "basicUnitPrice",
                      "cost",
                      "estimatedUnitPrice",
                      "estimatedAmount",
                      "margin",
                    ].includes(colId);

                    return (
                      <td
                        key={cell.id}
                        data-cell-key={row.key}
                        data-cell-col={colId}
                        onClick={() => {
                          if (editing && (editing.key !== row.key || editing.col !== colId)) {
                            commitEdit();
                          }
                          setActiveCell({ key: row.key, col: colId });
                        }}
                        onDoubleClick={() => startEdit(row.key, colId)}
                        style={{
                          width: cell.column.getSize(),
                          position: isStickyLeft ? "sticky" : undefined,
                          left: isStickyLeft ? leftOffset : undefined,
                          zIndex: isStickyLeft ? 20 : undefined,
                        }}
                        className={`h-8 border-b border-r border-[#dde2e8] ${
                          isEditing ? "p-0" : "px-2 py-1"
                        } ${isRightAlign ? "text-right" : colId === "taxRate" ? "text-center" : "text-left"} ${
                          isStickyLeft ? `${stickyBg} shadow-[2px_0_4px_-2px_rgba(0,0,0,0.12)]` : ""
                        } ${
                          isActive
                            ? "z-25 outline-2 -outline-offset-2 outline-[#0b5cad]"
                            : ""
                        } ${dropBorderClass}`}
                      >
                        {renderContent()}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>

          {/* 固定合計行 */}
          <tfoot className="sticky bottom-0 z-30 bg-[#eef2f6] shadow-[0_-1px_0_#c5cdd6]">
            <tr>
              <td
                colSpan={9}
                style={{ position: "sticky", left: 0, zIndex: 40 }}
                className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-3 py-2 text-right font-semibold text-[#374151]"
              >
                合計（末端明細の集計）
              </td>
              <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-semibold text-[#1a1d24]">
                {formatYen(totals.cost)}
              </td>
              <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6]" />
              <td className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-bold text-[#0b5cad]">
                {formatYen(totals.subtotal)}
              </td>
              <td
                className="border-t-2 border-r border-[#b0b8c4] bg-[#eef2f6] px-2 py-2 text-right font-mono font-semibold"
                style={{ color: marginTone(parseFloat(overallMarginPct)).color }}
              >
                {marginTone(parseFloat(overallMarginPct)).mark} {overallMarginPct}%
              </td>
              <td className="border-t-2 border-[#b0b8c4] bg-[#eef2f6]" />
            </tr>
          </tfoot>
        </table>
        </div>

        {/* グリッド右側の先頭/末尾ジャンプボタン */}
        <div className="pointer-events-none absolute right-5 top-3 z-40 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => gridRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
            className="pointer-events-auto rounded-md border border-[#c5cdd6] bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#1c3a5e] shadow-sm hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
            title="明細の先頭へ移動"
          >
            ↑ 先頭へ
          </button>
          <button
            type="button"
            onClick={() =>
              gridRef.current?.scrollTo({ top: gridRef.current.scrollHeight, behavior: "smooth" })
            }
            className="pointer-events-auto rounded-md border border-[#c5cdd6] bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#1c3a5e] shadow-sm hover:border-[#0b5cad] hover:bg-[#e8f1fb]"
            title="明細の末尾へ移動"
          >
            ↓ 末尾へ
          </button>
        </div>
      </div>

      {/* コンボ候補 datalist */}
      <datalist id="proto-work-types">
        {SAMPLE_WORK_TYPES.map((w) => (
          <option key={w} value={w} />
        ))}
      </datalist>
      <datalist id="proto-work-places">
        {SAMPLE_WORK_PLACES.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* 右クリックコンテキストメニュー */}
      {menu && (
        <div
          style={{ top: menu.y, left: menu.x }}
          className="fixed z-50 w-44 rounded-lg border border-[#c5cdd6] bg-white py-1 text-xs shadow-lg"
        >
          <MenuItem label="↑ この行の上に挿入" onClick={() => handleInsertNear(menu.rowKey, "before")} />
          <MenuItem label="↓ この行の下に挿入" onClick={() => handleInsertNear(menu.rowKey, "after")} />
          <MenuItem
            label="+ 子項目を追加"
            disabled={(depths.get(menu.rowKey) ?? 0) >= 4}
            onClick={() => handleAddChild(menu.rowKey)}
          />
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem label="切り取り (Ctrl+X)" onClick={() => setCutKey(menu.rowKey)} />
          <MenuItem
            label="ここに挿入 (Ctrl+V)"
            disabled={cutKey === null || cutKey === menu.rowKey}
            onClick={() => handlePasteCut(menu.rowKey, "after")}
          />
          {cutKey !== null && (
            <MenuItem label="切り取り解除 (Esc)" onClick={() => setCutKey(null)} />
          )}
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem
            label="階層を1段下げる (Alt+→)"
            disabled={(depths.get(menu.rowKey) ?? 0) >= 4}
            onClick={() => setRows((rs) => indent(rs, menu.rowKey))}
          />
          <MenuItem
            label="階層を1段上げる (Alt+←)"
            disabled={(depths.get(menu.rowKey) ?? 0) === 0}
            onClick={() => setRows((rs) => outdent(rs, menu.rowKey))}
          />
          <div className="my-1 border-t border-[#e5e7eb]" />
          <MenuItem label="削除" danger onClick={() => handleDeleteRow(menu.rowKey)} />
        </div>
      )}
    </div>
  );
}

function MenuItem({
  label,
  disabled,
  danger,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`block w-full px-3 py-1.5 text-left hover:bg-[#f2f7fd] disabled:opacity-40 ${
        danger ? "text-[#c0392b]" : "text-[#1a1d24]"
      }`}
    >
      {label}
    </button>
  );
}
