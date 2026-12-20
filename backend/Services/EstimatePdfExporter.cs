using EstimateApp.Api.Contracts;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace EstimateApp.Api.Services;

/// <summary>
/// QuestPDF を用いて見積書 PDF (表紙「御見積書」+「御見積内訳明細書」) を生成する。
/// </summary>
public class EstimatePdfExporter
{
    private const string Navy = "#1C3A5E";
    private const string LightBg = "#F4F6F9";
    private const string LabelBg = "#EEF3F8";
    private const string BorderGray = "#B8C2CC";
    private const string Muted = "#5A6070";

    static EstimatePdfExporter()
    {
        QuestPDF.Settings.License = LicenseType.Community;
        QuestPDF.Settings.UseSystemFonts = true;
    }

    public byte[] Export(EstimateDetailDto detail, string? companyName)
    {
        var title = !string.IsNullOrWhiteSpace(detail.Title) ? detail.Title : (detail.EstimateName ?? "");
        var period = (detail.ConstructionStartDate, detail.ConstructionEndDate) switch
        {
            (DateOnly s, DateOnly e) => $"{s:yyyy年M月d日} ～ {e:yyyy年M月d日}",
            (DateOnly s, null) => $"{s:yyyy年M月d日} ～",
            (null, DateOnly e) => $"～ {e:yyyy年M月d日}",
            _ => "",
        };

        var total = Math.Round(detail.Total, 0, MidpointRounding.AwayFromZero);
        var subtotal = Math.Round(detail.Subtotal, 0, MidpointRounding.AwayFromZero);
        var tax = Math.Round(detail.TaxAmount, 0, MidpointRounding.AwayFromZero);

        var items = detail.Items;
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

        var doc = Document.Create(container =>
        {
            // ---- 1ページ目: 表紙「御見積書」 ------------------------------
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(36);
                page.MarginVertical(36);
                page.DefaultTextStyle(x => x.FontFamily("Yu Gothic UI").FontSize(9.5f).FontColor("#1A1D24"));

                page.Content().Column(col =>
                {
                    col.Spacing(14);

                    // タイトル帯
                    col.Item()
                        .Background(Navy)
                        .PaddingVertical(10)
                        .AlignCenter()
                        .Text("御 見 積 書")
                        .FontSize(18)
                        .Bold()
                        .FontColor(Colors.White);

                    // 宛先 (左) + 見積番号・発行日・自社情報 (右)
                    col.Item().Row(row =>
                    {
                        row.RelativeItem(6).Column(left =>
                        {
                            left.Spacing(8);
                            left.Item()
                                .BorderBottom(1.5f)
                                .BorderColor(Navy)
                                .PaddingBottom(4)
                                .Text($"{detail.AddressName ?? ""} 御中")
                                .FontSize(14)
                                .Bold();

                            left.Item().PaddingTop(4).Text("下記の通り御見積申し上げます。");
                        });

                        row.ConstantItem(20);

                        row.RelativeItem(4).Column(right =>
                        {
                            right.Spacing(2);
                            right.Item().AlignRight().Text(t =>
                            {
                                t.Span("見積番号: ").FontColor(Muted).FontSize(8.5f);
                                t.Span(detail.EstimateNumber ?? "-").Bold().FontSize(9);
                            });
                            right.Item().AlignRight().Text(t =>
                            {
                                t.Span("発行日: ").FontColor(Muted).FontSize(8.5f);
                                t.Span(detail.IssueDate.HasValue ? detail.IssueDate.Value.ToString("yyyy年M月d日") : "-").FontSize(9);
                            });

                            right.Item().PaddingTop(10).Text(companyName ?? "").FontSize(11).Bold();
                            if (!string.IsNullOrWhiteSpace(detail.CompanyPostalCode))
                                right.Item().Text($"〒{detail.CompanyPostalCode}").FontSize(8.5f);
                            if (!string.IsNullOrWhiteSpace(detail.CompanyAddress))
                                right.Item().Text(detail.CompanyAddress).FontSize(8.5f);
                            if (!string.IsNullOrWhiteSpace(detail.CompanyInvoiceNumber))
                                right.Item().Text($"登録番号: {detail.CompanyInvoiceNumber}").FontSize(8.5f).FontColor(Muted);
                            if (!string.IsNullOrWhiteSpace(detail.PersonInChargeName))
                                right.Item().Text($"担当: {detail.PersonInChargeName}").FontSize(8.5f).FontColor(Muted);
                        });
                    });

                    // 御見積金額（税込）強調枠 + 小計・消費税
                    col.Item().PaddingTop(6).Row(row =>
                    {
                        row.RelativeItem(6.5f).Border(1.5f).BorderColor(Navy).Row(box =>
                        {
                            box.ConstantItem(115)
                                .Background(Navy)
                                .PaddingVertical(10)
                                .PaddingHorizontal(8)
                                .AlignMiddle()
                                .AlignCenter()
                                .Text("御見積金額 (税込)")
                                .FontSize(10)
                                .Bold()
                                .FontColor(Colors.White);

                            box.RelativeItem()
                                .PaddingVertical(8)
                                .PaddingHorizontal(12)
                                .AlignMiddle()
                                .AlignRight()
                                .Text($"¥{total:#,##0}")
                                .FontSize(16)
                                .Bold();
                        });

                        row.ConstantItem(12);

                        row.RelativeItem(3.5f).AlignMiddle().Column(sub =>
                        {
                            sub.Spacing(3);
                            sub.Item().Row(r =>
                            {
                                r.RelativeItem().AlignRight().Text("小計").FontSize(8.5f).FontColor(Muted);
                                r.ConstantItem(90).AlignRight().Text($"¥{subtotal:#,##0}").FontSize(9.5f);
                            });
                            sub.Item().Row(r =>
                            {
                                r.RelativeItem().AlignRight().Text("消費税").FontSize(8.5f).FontColor(Muted);
                                r.ConstantItem(90).AlignRight().Text($"¥{tax:#,##0}").FontSize(9.5f);
                            });
                        });
                    });

                    // 工事概要テーブル
                    col.Item().PaddingTop(4).Table(table =>
                    {
                        table.ColumnsDefinition(c =>
                        {
                            c.ConstantColumn(115);
                            c.RelativeColumn();
                        });

                        void AddOverviewRow(string label, string value)
                        {
                            table.Cell().Background(LightBg).Border(0.5f).BorderColor(BorderGray)
                                .PaddingVertical(7).PaddingHorizontal(8).AlignCenter().AlignMiddle()
                                .Text(label).Bold().FontSize(9);
                            table.Cell().Border(0.5f).BorderColor(BorderGray)
                                .PaddingVertical(7).PaddingHorizontal(10).AlignMiddle()
                                .Text(value).FontSize(9.5f);
                        }

                        AddOverviewRow("件名", title);
                        AddOverviewRow("工期", period);
                        AddOverviewRow("工事場所", detail.EstimateAddress ?? "");
                        AddOverviewRow("見積有効期限", detail.DateOfExpiry.HasValue ? detail.DateOfExpiry.Value.ToString("yyyy年M月d日") : "");
                    });

                    // 備考欄
                    col.Item().PaddingTop(6).Column(rem =>
                    {
                        rem.Item().Background(LightBg).Border(0.5f).BorderColor(BorderGray)
                            .PaddingVertical(5).PaddingHorizontal(8)
                            .Text("備考").Bold().FontSize(9);
                        rem.Item().MinHeight(90).Border(0.5f).BorderColor(BorderGray)
                            .Padding(8)
                            .Text(detail.Remarks ?? "").FontSize(9);
                    });
                });

                page.Footer().AlignCenter().Text(t =>
                {
                    t.CurrentPageNumber().FontSize(8).FontColor(Muted);
                    t.Span(" / ").FontSize(8).FontColor(Muted);
                    t.TotalPages().FontSize(8).FontColor(Muted);
                });
            });

            // ---- 2ページ目以降: 「御見積内訳明細書」 ----------------------
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.MarginHorizontal(28);
                page.MarginVertical(30);
                page.DefaultTextStyle(x => x.FontFamily("Yu Gothic UI").FontSize(8.5f).FontColor("#1A1D24"));

                page.Header().PaddingBottom(8).Column(h =>
                {
                    h.Item().Text("御見積内訳明細書").FontSize(13).Bold().FontColor(Navy);
                    h.Item().PaddingTop(3).Row(r =>
                    {
                        r.RelativeItem().Text($"件名: {title}").Bold().FontSize(9);
                        r.ConstantItem(160).AlignRight().Text($"見積番号: {detail.EstimateNumber ?? "-"}").FontSize(8.5f).FontColor(Muted);
                    });
                });

                page.Content().Table(table =>
                {
                    table.ColumnsDefinition(c =>
                    {
                        c.ConstantColumn(26);   // No
                        c.RelativeColumn(3.4f); // 項目名
                        c.RelativeColumn(1.9f); // 摘要
                        c.ConstantColumn(42);   // 数量
                        c.ConstantColumn(34);   // 単位
                        c.ConstantColumn(64);   // 単価
                        c.ConstantColumn(72);   // 金額
                        c.ConstantColumn(40);   // 税率
                    });

                    // 毎ページ繰り返すヘッダ
                    table.Header(header =>
                    {
                        string[] cols = ["No", "項目名", "摘要", "数量", "単位", "単価", "金額", "税率"];
                        foreach (var label in cols)
                        {
                            header.Cell()
                                .Background(Navy)
                                .Border(0.5f)
                                .BorderColor(Navy)
                                .PaddingVertical(5)
                                .PaddingHorizontal(4)
                                .AlignCenter()
                                .AlignMiddle()
                                .Text(label)
                                .FontColor(Colors.White)
                                .Bold()
                                .FontSize(8.5f);
                        }
                    });

                    for (var i = 0; i < items.Count; i++)
                    {
                        var item = items[i];
                        var isLabel = labelIds.Contains(item.Id);
                        var depth = depths[item.Id];
                        var lineAmt = Math.Round(rolledAmount.GetValueOrDefault(item.Id), 0, MidpointRounding.AwayFromZero);
                        var bg = isLabel ? LabelBg : (i % 2 == 1 ? "#FAFBFD" : Colors.White);

                        IContainer CellStyle(IContainer c) => c
                            .Background(bg)
                            .Border(0.5f)
                            .BorderColor(BorderGray)
                            .PaddingVertical(4)
                            .PaddingHorizontal(4)
                            .AlignMiddle();

                        table.Cell().Element(CellStyle).AlignCenter().Text($"{i + 1}").FontSize(8).FontColor(Muted);

                        var nameText = $"{new string('　', depth)}{item.Name ?? ""}";
                        var nameCell = table.Cell().Element(CellStyle).Text(nameText);
                        if (isLabel) nameCell.Bold();

                        table.Cell().Element(CellStyle).Text(item.Summary ?? "").FontSize(8);

                        table.Cell().Element(CellStyle).AlignRight()
                            .Text(!isLabel && item.Amount.HasValue ? $"{item.Amount.Value:#,##0.##}" : "");

                        table.Cell().Element(CellStyle).AlignCenter()
                            .Text(isLabel ? "" : (item.UnitName ?? ""));

                        table.Cell().Element(CellStyle).AlignRight()
                            .Text(!isLabel && item.EstimatedUnitPrice.HasValue ? $"{item.EstimatedUnitPrice.Value:#,##0}" : "");

                        var amtCell = table.Cell().Element(CellStyle).AlignRight().Text($"{lineAmt:#,##0}");
                        if (isLabel) amtCell.Bold();

                        var taxText = isLabel || lineAmt < 0
                            ? ""
                            : (item.IsTaxExempt || item.TaxRate == 0 ? "非課税" : $"{item.TaxRate:0.##}%");
                        table.Cell().Element(CellStyle).AlignCenter().Text(taxText).FontSize(8);
                    }

                    // 合計フッタ
                    void AddSummaryRow(string label, decimal amount, bool emphasize)
                    {
                        table.Cell().ColumnSpan(6)
                            .Background(emphasize ? Navy : LightBg)
                            .Border(0.5f).BorderColor(BorderGray)
                            .PaddingVertical(5).PaddingHorizontal(8)
                            .AlignRight().AlignMiddle()
                            .Text(label).Bold().FontColor(emphasize ? Colors.White : "#1A1D24");

                        table.Cell().ColumnSpan(2)
                            .Background(emphasize ? LightBg : Colors.White)
                            .Border(0.5f).BorderColor(BorderGray)
                            .PaddingVertical(5).PaddingHorizontal(6)
                            .AlignRight().AlignMiddle()
                            .Text($"¥{amount:#,##0}").Bold();
                    }

                    AddSummaryRow("小計", subtotal, false);
                    AddSummaryRow("消費税", tax, false);
                    AddSummaryRow("合計 (税込)", total, true);
                });

                page.Footer().AlignCenter().Text(t =>
                {
                    t.CurrentPageNumber().FontSize(8).FontColor(Muted);
                    t.Span(" / ").FontSize(8).FontColor(Muted);
                    t.TotalPages().FontSize(8).FontColor(Muted);
                });
            });
        });

        return doc.GeneratePdf();
    }
}
