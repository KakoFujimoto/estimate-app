using ClosedXML.Excel;
using EstimateApp.Api.Domain;

namespace EstimateApp.Api.Services;

public record ImportedEstimateLineDto(
    int ClientKey,
    int? ParentClientKey,
    string Name,
    string ConstructionType,
    string ConstructionSite,
    string Summary,
    string Memo1,
    string Amount,
    int? UnitId,
    string UnitName,
    string BasicUnitPrice,
    string EstimatedUnitPrice,
    decimal TaxRate,
    bool IsTaxExempt);

public record ImportExcelResultDto(
    string SuggestedTitle,
    List<ImportedEstimateLineDto> Items,
    List<string> Warnings);

/// <summary>
/// インポート用 Excel テンプレート (.xlsx) の生成と、アップロードされた .xlsx の明細解析を行う。
/// </summary>
public class EstimateExcelImporter
{
    public const string DataSheetName = "明細取込";

    public byte[] CreateTemplate(bool withSampleData = true)
    {
        using var wb = new XLWorkbook();
        wb.Style.Font.FontName = "Yu Gothic UI";
        wb.Style.Font.FontSize = 10;

        var ws = wb.Worksheets.Add(DataSheetName);
        var navy = XLColor.FromHtml("#1C3A5E");
        var borderGray = XLColor.FromHtml("#B8C2CC");

        string[] headers = ["階層", "項目名", "工事種類", "工事場所", "摘要", "備考", "数量", "単位", "原単価", "見積単価", "税率"];
        double[] widths = [8, 30, 14, 14, 20, 22, 10, 8, 12, 12, 10];
        ws.Row(1).Height = 24;
        for (var c = 1; c <= headers.Length; c++)
        {
            ws.Column(c).Width = widths[c - 1];
            var cell = ws.Cell(1, c);
            cell.Value = headers[c - 1];
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Fill.BackgroundColor = navy;
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            cell.Style.Border.OutsideBorderColor = navy;
        }

        if (withSampleData)
        {
            object?[][] sampleRows =
            [
                [1, "仮設工事", "仮設", "外部", "一式工事", "", null, "式", null, null, 10],
                [2, "枠組足場 組立・解体", "仮設", "外部", "W900", "安全ネット含む", 120, "㎡", 1200, 1800, 10],
                [2, "養生シート設置", "仮設", "外部", "防音シート", "", 1, "式", 45000, 68000, 10],
                [1, "内装仕上工事", "内装", "1F", "", "", null, "式", null, null, 10],
                [2, "天井・壁 クロス張替", "内装", "1F", "量産クロス", "", 85, "㎡", 950, 1500, 10],
                [2, "床 長尺シート貼替", "内装", "1F", "防滑性シート", "", 40, "㎡", 3200, 4800, 10],
                [1, "電気設備工事", "電気", "全館", "", "", null, "式", null, null, 10],
                [2, "LED照明器具 交換", "電気", "1F", "40W相当", "既設撤去処分含む", 12, "台", 8500, 13500, 10],
                [1, "出精値引き", "", "", "", "一式値引", 1, "式", 0, -20000, 0],
            ];

            for (var i = 0; i < sampleRows.Length; i++)
            {
                var r = i + 2;
                ws.Row(r).Height = 20;
                for (var c = 1; c <= headers.Length; c++)
                {
                    var cell = ws.Cell(r, c);
                    var val = sampleRows[i][c - 1];
                    if (val is int iv) cell.Value = iv;
                    else if (val is decimal dv) cell.Value = dv;
                    else if (val is string sv) cell.Value = sv;
                    cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
                    cell.Style.Border.OutsideBorderColor = borderGray;
                }
                ws.Cell(r, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                ws.Cell(r, 7).Style.NumberFormat.Format = "#,##0.##";
                ws.Cell(r, 8).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
                ws.Cell(r, 9).Style.NumberFormat.Format = "#,##0";
                ws.Cell(r, 10).Style.NumberFormat.Format = "#,##0";
                ws.Cell(r, 11).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            }
        }

        var guide = wb.Worksheets.Add("入力ルール");
        guide.Column(1).Width = 18;
        guide.Column(2).Width = 70;
        (string Col, string Desc)[] rules =
        [
            ("階層", "1〜5 の整数を指定します（省略時は 1）。1 が最上位、2 は直前の 1 の子明細になります。"),
            ("項目名", "明細の名称（必須）。空行は無視されます。"),
            ("工事種類 / 工事場所", "任意の文字列。マスタに未登録の場合は保存時に自動登録されます。"),
            ("数量 / 原単価 / 見積単価", "子明細を持つ見出し行は空欄にしてください。値引行は見積単価にマイナス値を入力します。"),
            ("単位", "単位マスタの名称（例: 式, ㎡, 台）。未一致の場合は先頭の既定単位が適用されます。"),
            ("税率", "10 / 8 / 0 または「非課税」（省略時は 10）。マイナス値引行は自動按分されます。"),
        ];
        guide.Cell(1, 1).Value = "列名";
        guide.Cell(1, 2).Value = "入力ルール";
        guide.Range("A1:B1").Style.Font.Bold = true;
        guide.Range("A1:B1").Style.Fill.BackgroundColor = navy;
        guide.Range("A1:B1").Style.Font.FontColor = XLColor.White;
        for (var i = 0; i < rules.Length; i++)
        {
            guide.Cell(i + 2, 1).Value = rules[i].Col;
            guide.Cell(i + 2, 1).Style.Font.Bold = true;
            guide.Cell(i + 2, 2).Value = rules[i].Desc;
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public ImportExcelResultDto Parse(Stream stream, string fileName, List<Unit> units)
    {
        using var wb = new XLWorkbook(stream);
        var ws = wb.Worksheets.FirstOrDefault(s => s.Name == DataSheetName) ?? wb.Worksheets.First();

        var warnings = new List<string>();
        var items = new List<ImportedEstimateLineDto>();

        var unitByName = units
            .Where(u => !string.IsNullOrWhiteSpace(u.Name))
            .GroupBy(u => u.Name!.Trim())
            .ToDictionary(g => g.Key, g => g.First());
        var defaultUnit = units.FirstOrDefault();

        // 1行目のヘッダ名から列番号を柔軟にマッピング
        var colMap = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var headerRow = ws.Row(1);
        var lastHeaderCol = headerRow.LastCellUsed()?.Address.ColumnNumber ?? 11;
        for (var c = 1; c <= lastHeaderCol; c++)
        {
            var h = headerRow.Cell(c).GetString().Trim();
            if (!string.IsNullOrEmpty(h)) colMap[h] = c;
        }

        int Col(string[] aliases, int fallback)
        {
            foreach (var a in aliases)
            {
                if (colMap.TryGetValue(a, out var idx)) return idx;
            }
            return fallback;
        }

        var cDepth = Col(["階層", "レベル", "level", "depth"], 1);
        var cName = Col(["項目名", "名称", "品名", "name"], 2);
        var cType = Col(["工事種類", "工種"], 3);
        var cSite = Col(["工事場所", "場所"], 4);
        var cSummary = Col(["摘要", "仕様"], 5);
        var cMemo = Col(["備考", "メモ"], 6);
        var cAmount = Col(["数量"], 7);
        var cUnit = Col(["単位"], 8);
        var cBasic = Col(["原単価", "原価単価"], 9);
        var cEst = Col(["見積単価", "単価"], 10);
        var cTax = Col(["税率", "消費税率"], 11);

        var lastRow = ws.LastRowUsed()?.RowNumber() ?? 1;
        var lastKeyAtDepth = new Dictionary<int, int>();
        var nextKey = -1;

        for (var r = 2; r <= lastRow; r++)
        {
            var name = ws.Cell(r, cName).GetString().Trim();
            var rawAmount = ws.Cell(r, cAmount).GetString().Trim();
            var rawEst = ws.Cell(r, cEst).GetString().Trim();
            if (string.IsNullOrEmpty(name) && string.IsNullOrEmpty(rawAmount) && string.IsNullOrEmpty(rawEst))
            {
                continue; // 空行スキップ
            }

            var depth = 0;
            var rawDepth = ws.Cell(r, cDepth).GetString().Trim();
            if (int.TryParse(rawDepth, out var lv))
            {
                depth = Math.Clamp(lv - 1, 0, 4);
            }

            int? parentKey = null;
            if (depth > 0)
            {
                for (var d = depth - 1; d >= 0; d--)
                {
                    if (lastKeyAtDepth.TryGetValue(d, out var pk))
                    {
                        parentKey = pk;
                        break;
                    }
                }
            }

            var key = nextKey--;
            lastKeyAtDepth[depth] = key;
            // より深い階層のリセット
            foreach (var d in lastKeyAtDepth.Keys.Where(k => k > depth).ToList())
            {
                lastKeyAtDepth.Remove(d);
            }

            var unitText = ws.Cell(r, cUnit).GetString().Trim();
            int? unitId = defaultUnit?.Id;
            var unitName = defaultUnit?.Name ?? "";
            if (!string.IsNullOrEmpty(unitText))
            {
                if (unitByName.TryGetValue(unitText, out var matched))
                {
                    unitId = matched.Id;
                    unitName = matched.Name ?? unitText;
                }
                else
                {
                    warnings.Add($"{r}行目: 単位「{unitText}」はマスタ未登録のため「{unitName}」を適用しました");
                }
            }

            var amountStr = ParseDecimalString(ws.Cell(r, cAmount));
            var basicStr = ParseIntString(ws.Cell(r, cBasic));
            var estStr = ParseIntString(ws.Cell(r, cEst));
            var (taxRate, isExempt) = ParseTaxRate(ws.Cell(r, cTax));

            items.Add(new ImportedEstimateLineDto(
                ClientKey: key,
                ParentClientKey: parentKey,
                Name: name,
                ConstructionType: ws.Cell(r, cType).GetString().Trim(),
                ConstructionSite: ws.Cell(r, cSite).GetString().Trim(),
                Summary: ws.Cell(r, cSummary).GetString().Trim(),
                Memo1: ws.Cell(r, cMemo).GetString().Trim(),
                Amount: string.IsNullOrEmpty(amountStr) ? "1" : amountStr,
                UnitId: unitId,
                UnitName: unitName,
                BasicUnitPrice: basicStr,
                EstimatedUnitPrice: estStr,
                TaxRate: taxRate,
                IsTaxExempt: isExempt));
        }

        var title = Path.GetFileNameWithoutExtension(fileName).Trim();
        return new ImportExcelResultDto(title, items, warnings);
    }

    private static string ParseDecimalString(IXLCell cell)
    {
        if (cell.IsEmpty()) return "";
        if (cell.DataType == XLDataType.Number) return cell.GetDouble().ToString("0.####");
        var s = cell.GetString().Replace(",", "").Trim();
        return decimal.TryParse(s, out var d) ? d.ToString("0.####") : "";
    }

    private static string ParseIntString(IXLCell cell)
    {
        if (cell.IsEmpty()) return "";
        if (cell.DataType == XLDataType.Number) return Math.Round(cell.GetDouble()).ToString("0");
        var s = cell.GetString().Replace(",", "").Replace("¥", "").Trim();
        return decimal.TryParse(s, out var d) ? Math.Round(d, 0, MidpointRounding.AwayFromZero).ToString("0") : "";
    }

    private static (decimal Rate, bool IsExempt) ParseTaxRate(IXLCell cell)
    {
        if (cell.IsEmpty()) return (10m, false);
        if (cell.DataType == XLDataType.Number)
        {
            var n = (decimal)cell.GetDouble();
            // 0.1 のようなパーセント書式にも対応
            if (n > 0 && n < 1) n *= 100m;
            return n <= 0 ? (0m, true) : (Math.Round(n, 2), false);
        }
        var s = cell.GetString().Replace("%", "").Trim();
        if (s.Contains("非課税", StringComparison.Ordinal)) return (0m, true);
        if (decimal.TryParse(s, out var d))
        {
            if (d > 0 && d < 1) d *= 100m;
            return d <= 0 ? (0m, true) : (Math.Round(d, 2), false);
        }
        return (10m, false);
    }
}
