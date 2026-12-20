using ClosedXML.Excel;
using EstimateApp.Api.Contracts;

namespace EstimateApp.Api.Services;

/// <summary>
/// EstimateTemplate.xlsx へ見積データを差し込んで .xlsx バイト列を生成する。
/// </summary>
public class EstimateExcelExporter(IWebHostEnvironment env)
{
    public string TemplatePath => Path.Combine(env.ContentRootPath, "Templates", "EstimateTemplate.xlsx");

    public byte[] Export(EstimateDetailDto detail, string? companyName)
    {
        EstimateTemplateGenerator.EnsureTemplateExists(TemplatePath);

        using var wb = new XLWorkbook(TemplatePath);

        // 1. 内訳明細シートの明細行を複製・差し込み (単一プレースホルダー置換より先に実行)
        var detailSheet = wb.Worksheets.FirstOrDefault(s => s.Name == EstimateTemplateGenerator.DetailSheetName)
            ?? wb.Worksheets.Last();
        FillItemRows(detailSheet, detail.Items);

        // 2. 全シートの単一プレースホルダーを置換
        var scalars = BuildScalarValues(detail, companyName);
        var numericPlaceholders = new Dictionary<string, decimal>
        {
            ["{{TotalAmount}}"] = Math.Round(detail.Total, 0, MidpointRounding.AwayFromZero),
            ["{{Subtotal}}"] = Math.Round(detail.Subtotal, 0, MidpointRounding.AwayFromZero),
            ["{{TaxAmount}}"] = Math.Round(detail.TaxAmount, 0, MidpointRounding.AwayFromZero),
        };

        foreach (var ws in wb.Worksheets)
        {
            foreach (var cell in ws.CellsUsed())
            {
                if (cell.DataType != XLDataType.Text) continue;
                var raw = cell.GetString();
                if (!raw.Contains("{{", StringComparison.Ordinal)) continue;

                var trimmed = raw.Trim();
                if (numericPlaceholders.TryGetValue(trimmed, out var num))
                {
                    cell.Value = num;
                    continue;
                }

                var replaced = raw;
                foreach (var (key, val) in scalars)
                {
                    if (replaced.Contains(key, StringComparison.Ordinal))
                    {
                        replaced = replaced.Replace(key, val, StringComparison.Ordinal);
                    }
                }
                cell.Value = replaced;
            }
        }

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static Dictionary<string, string> BuildScalarValues(EstimateDetailDto d, string? companyName)
    {
        var title = !string.IsNullOrWhiteSpace(d.Title) ? d.Title : (d.EstimateName ?? "");
        var period = (d.ConstructionStartDate, d.ConstructionEndDate) switch
        {
            (DateOnly s, DateOnly e) => $"{s:yyyy年M月d日} ～ {e:yyyy年M月d日}",
            (DateOnly s, null) => $"{s:yyyy年M月d日} ～",
            (null, DateOnly e) => $"～ {e:yyyy年M月d日}",
            _ => "",
        };

        return new Dictionary<string, string>
        {
            ["{{EstimateNumber}}"] = d.EstimateNumber ?? "",
            ["{{IssueDate}}"] = d.IssueDate.HasValue ? d.IssueDate.Value.ToString("yyyy年M月d日") : "",
            ["{{DateOfExpiry}}"] = d.DateOfExpiry.HasValue ? d.DateOfExpiry.Value.ToString("yyyy年M月d日") : "",
            ["{{AddressName}}"] = d.AddressName ?? "",
            ["{{Title}}"] = title,
            ["{{ConstructionPeriod}}"] = period,
            ["{{EstimateAddress}}"] = d.EstimateAddress ?? "",
            ["{{PersonInChargeName}}"] = d.PersonInChargeName ?? "",
            ["{{Remarks}}"] = d.Remarks ?? "",
            ["{{CompanyName}}"] = companyName ?? "",
            ["{{CompanyPostalCode}}"] = string.IsNullOrWhiteSpace(d.CompanyPostalCode) ? "" : $"〒{d.CompanyPostalCode}",
            ["{{CompanyAddress}}"] = d.CompanyAddress ?? "",
            ["{{CompanyInvoiceNumber}}"] = d.CompanyInvoiceNumber ?? "",
            ["{{TotalAmount}}"] = $"¥{Math.Round(d.Total, 0, MidpointRounding.AwayFromZero):#,##0}",
            ["{{Subtotal}}"] = $"¥{Math.Round(d.Subtotal, 0, MidpointRounding.AwayFromZero):#,##0}",
            ["{{TaxAmount}}"] = $"¥{Math.Round(d.TaxAmount, 0, MidpointRounding.AwayFromZero):#,##0}",
        };
    }

    private static void FillItemRows(IXLWorksheet ws, List<EstimateLineDto> items)
    {
        // {{Item.*}} を含む雛形行を探す
        var templateRowCell = ws.CellsUsed()
            .FirstOrDefault(c => c.DataType == XLDataType.Text && c.GetString().Contains("{{Item.", StringComparison.Ordinal));
        if (templateRowCell is null) return;

        var templateRowNum = templateRowCell.Address.RowNumber;
        var lastCol = ws.Row(templateRowNum).LastCellUsed()?.Address.ColumnNumber ?? 8;

        // 雛形行の各列のプレースホルダーを記憶
        var colTokens = new string[lastCol + 1];
        for (var c = 1; c <= lastCol; c++)
        {
            colTokens[c] = ws.Cell(templateRowNum, c).GetString().Trim();
        }

        if (items.Count == 0)
        {
            for (var c = 1; c <= lastCol; c++) ws.Cell(templateRowNum, c).Clear(XLClearOptions.Contents);
            return;
        }

        // 必要な行数ぶん雛形行の下へ挿入し、スタイルと高さを複製
        if (items.Count > 1)
        {
            ws.Row(templateRowNum).InsertRowsBelow(items.Count - 1);
            var rowHeight = ws.Row(templateRowNum).Height;
            for (var i = 1; i < items.Count; i++)
            {
                var targetRow = templateRowNum + i;
                ws.Row(targetRow).Height = rowHeight;
                for (var c = 1; c <= lastCol; c++)
                {
                    ws.Cell(targetRow, c).Style = ws.Cell(templateRowNum, c).Style;
                }
            }
        }

        // 階層深さ・ラベル行 (子を持つ行) ・合算金額を計算
        var byId = items.ToDictionary(x => x.Id);
        var labelIds = new HashSet<int>(items.Where(x => x.ParentId.HasValue).Select(x => x.ParentId!.Value));
        var depths = new Dictionary<int, int>();
        int GetDepth(EstimateLineDto line)
        {
            if (depths.TryGetValue(line.Id, out var d)) return d;
            var res = line.ParentId.HasValue && byId.TryGetValue(line.ParentId.Value, out var p) ? GetDepth(p) + 1 : 0;
            depths[line.Id] = res;
            return res;
        }
        foreach (var item in items) GetDepth(item);

        var rolledAmount = new Dictionary<int, decimal>();
        foreach (var item in items)
        {
            if (labelIds.Contains(item.Id)) continue;
            var amt = item.EstimatedAmount;
            rolledAmount[item.Id] = amt;
            var pId = item.ParentId;
            while (pId.HasValue && byId.TryGetValue(pId.Value, out var parent))
            {
                rolledAmount[parent.Id] = rolledAmount.GetValueOrDefault(parent.Id) + amt;
                pId = parent.ParentId;
            }
        }

        var labelBg = XLColor.FromHtml("#EEF3F8");

        for (var i = 0; i < items.Count; i++)
        {
            var item = items[i];
            var rowNum = templateRowNum + i;
            var isLabel = labelIds.Contains(item.Id);
            var depth = depths[item.Id];
            var lineAmount = Math.Round(rolledAmount.GetValueOrDefault(item.Id), 0, MidpointRounding.AwayFromZero);

            for (var c = 1; c <= lastCol; c++)
            {
                var cell = ws.Cell(rowNum, c);
                var token = colTokens[c];
                switch (token)
                {
                    case "{{Item.No}}":
                        cell.Value = i + 1;
                        break;
                    case "{{Item.Name}}":
                        cell.Value = $"{new string('　', depth)}{item.Name ?? ""}";
                        break;
                    case "{{Item.Summary}}":
                        cell.Value = item.Summary ?? "";
                        break;
                    case "{{Item.Amount}}":
                        if (!isLabel && item.Amount.HasValue) cell.Value = item.Amount.Value;
                        else cell.Clear(XLClearOptions.Contents);
                        break;
                    case "{{Item.Unit}}":
                        cell.Value = isLabel ? "" : (item.UnitName ?? "");
                        break;
                    case "{{Item.UnitPrice}}":
                        if (!isLabel && item.EstimatedUnitPrice.HasValue) cell.Value = item.EstimatedUnitPrice.Value;
                        else cell.Clear(XLClearOptions.Contents);
                        break;
                    case "{{Item.LineAmount}}":
                        cell.Value = lineAmount;
                        break;
                    case "{{Item.TaxRate}}":
                        cell.Value = isLabel || lineAmount < 0 ? "" : (item.IsTaxExempt || item.TaxRate == 0 ? "非課税" : $"{item.TaxRate:0.##}%");
                        break;
                }

                if (isLabel)
                {
                    cell.Style.Font.Bold = true;
                    cell.Style.Fill.BackgroundColor = labelBg;
                }
            }
        }
    }
}
