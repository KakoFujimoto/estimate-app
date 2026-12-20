using ClosedXML.Excel;

namespace EstimateApp.Api.Services;

/// <summary>
/// 差し込み印刷用のサンプル Excel テンプレート (.xlsx) を生成する。
/// 生成された EstimateTemplate.xlsx は Excel で直接編集してレイアウトをカスタマイズできる。
/// </summary>
public static class EstimateTemplateGenerator
{
    public const string CoverSheetName = "御見積書";
    public const string DetailSheetName = "内訳明細";

    public static void EnsureTemplateExists(string templatePath)
    {
        if (File.Exists(templatePath)) return;
        var dir = Path.GetDirectoryName(templatePath);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        using var wb = CreateSampleWorkbook();
        wb.SaveAs(templatePath);
    }

    public static XLWorkbook CreateSampleWorkbook()
    {
        var wb = new XLWorkbook();
        wb.Style.Font.FontName = "Yu Gothic UI";
        wb.Style.Font.FontSize = 10;

        BuildCoverSheet(wb.Worksheets.Add(CoverSheetName));
        BuildDetailSheet(wb.Worksheets.Add(DetailSheetName));
        return wb;
    }

    private static void BuildCoverSheet(IXLWorksheet ws)
    {
        // A4 縦・横幅1ページ収め
        ws.PageSetup.PaperSize = XLPaperSize.A4Paper;
        ws.PageSetup.PageOrientation = XLPageOrientation.Portrait;
        ws.PageSetup.FitToPages(1, 1);
        ws.PageSetup.Margins.SetLeft(0.5);
        ws.PageSetup.Margins.SetRight(0.5);
        ws.PageSetup.Margins.SetTop(0.6);
        ws.PageSetup.Margins.SetBottom(0.6);

        // 列幅 (A..H の8列でレイアウト)
        double[] widths = [4, 14, 14, 14, 12, 12, 12, 12];
        for (var i = 0; i < widths.Length; i++) ws.Column(i + 1).Width = widths[i];

        var navy = XLColor.FromHtml("#1C3A5E");
        var lightBg = XLColor.FromHtml("#F4F6F9");
        var borderGray = XLColor.FromHtml("#B8C2CC");

        // タイトル帯
        var titleRange = ws.Range("A1:H2");
        titleRange.Merge();
        titleRange.Value = "御 見 積 書";
        titleRange.Style.Font.FontSize = 20;
        titleRange.Style.Font.Bold = true;
        titleRange.Style.Font.FontColor = XLColor.White;
        titleRange.Style.Fill.BackgroundColor = navy;
        titleRange.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        titleRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Row(1).Height = 20;
        ws.Row(2).Height = 20;

        // 右上: 見積番号・発行日
        ws.Cell("F4").Value = "見積番号";
        ws.Cell("F4").Style.Font.Bold = true;
        ws.Cell("F4").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Range("G4:H4").Merge().Value = "{{EstimateNumber}}";
        ws.Range("G4:H4").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

        ws.Cell("F5").Value = "発行日";
        ws.Cell("F5").Style.Font.Bold = true;
        ws.Cell("F5").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Range("G5:H5").Merge().Value = "{{IssueDate}}";
        ws.Range("G5:H5").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;

        // 左上: 宛先
        var addrRange = ws.Range("A4:E5");
        addrRange.Merge();
        addrRange.Value = "{{AddressName}} 御中";
        addrRange.Style.Font.FontSize = 14;
        addrRange.Style.Font.Bold = true;
        addrRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        addrRange.Style.Border.BottomBorder = XLBorderStyleValues.Medium;
        addrRange.Style.Border.BottomBorderColor = navy;

        ws.Range("A7:E7").Merge().Value = "下記の通り御見積申し上げます。";
        ws.Cell("A7").Style.Font.FontSize = 10;

        // 自社情報 (右側)
        ws.Range("F7:H7").Merge().Value = "{{CompanyName}}";
        ws.Cell("F7").Style.Font.FontSize = 11;
        ws.Cell("F7").Style.Font.Bold = true;
        ws.Range("F8:H8").Merge().Value = "{{CompanyPostalCode}}";
        ws.Range("F9:H10").Merge().Value = "{{CompanyAddress}}";
        ws.Range("F9:H10").Style.Alignment.WrapText = true;
        ws.Range("F9:H10").Style.Alignment.Vertical = XLAlignmentVerticalValues.Top;
        ws.Range("F11:H11").Merge().Value = "登録番号: {{CompanyInvoiceNumber}}";
        ws.Cell("F11").Style.Font.FontSize = 9;
        ws.Range("F12:H12").Merge().Value = "担当: {{PersonInChargeName}}";
        ws.Cell("F12").Style.Font.FontSize = 9;

        // 御見積金額（税込）強調枠
        ws.Row(14).Height = 28;
        var totalLabel = ws.Range("A14:B14");
        totalLabel.Merge();
        totalLabel.Value = "御見積金額 (税込)";
        totalLabel.Style.Font.FontSize = 11;
        totalLabel.Style.Font.Bold = true;
        totalLabel.Style.Font.FontColor = XLColor.White;
        totalLabel.Style.Fill.BackgroundColor = navy;
        totalLabel.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        totalLabel.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;

        var totalVal = ws.Range("C14:E14");
        totalVal.Merge();
        totalVal.Value = "{{TotalAmount}}";
        totalVal.Style.Font.FontSize = 16;
        totalVal.Style.Font.Bold = true;
        totalVal.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        totalVal.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        totalVal.Style.NumberFormat.Format = "¥#,##0";
        totalVal.Style.Border.OutsideBorder = XLBorderStyleValues.Medium;
        totalVal.Style.Border.OutsideBorderColor = navy;

        // 小計・消費税
        ws.Cell("F14").Value = "小計";
        ws.Cell("F14").Style.Font.FontSize = 9;
        ws.Cell("F14").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Cell("F14").Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Range("G14:H14").Merge().Value = "{{Subtotal}}";
        ws.Range("G14:H14").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Range("G14:H14").Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
        ws.Range("G14:H14").Style.NumberFormat.Format = "¥#,##0";

        ws.Cell("F15").Value = "消費税";
        ws.Cell("F15").Style.Font.FontSize = 9;
        ws.Cell("F15").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Range("G15:H15").Merge().Value = "{{TaxAmount}}";
        ws.Range("G15:H15").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Range("G15:H15").Style.NumberFormat.Format = "¥#,##0";

        // 工事概要テーブル
        (string Label, string Placeholder)[] overviewRows =
        [
            ("件名", "{{Title}}"),
            ("工期", "{{ConstructionPeriod}}"),
            ("工事場所", "{{EstimateAddress}}"),
            ("見積有効期限", "{{DateOfExpiry}}"),
        ];

        var row = 17;
        foreach (var (label, ph) in overviewRows)
        {
            ws.Row(row).Height = 24;
            var l = ws.Range(row, 1, row, 2);
            l.Merge();
            l.Value = label;
            l.Style.Font.Bold = true;
            l.Style.Fill.BackgroundColor = lightBg;
            l.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            l.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            l.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            l.Style.Border.OutsideBorderColor = borderGray;

            var v = ws.Range(row, 3, row, 8);
            v.Merge();
            v.Value = ph;
            v.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            v.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            v.Style.Border.OutsideBorderColor = borderGray;
            row++;
        }

        // 備考欄
        row += 1;
        var remHeader = ws.Range(row, 1, row, 8);
        remHeader.Merge();
        remHeader.Value = "備考";
        remHeader.Style.Font.Bold = true;
        remHeader.Style.Fill.BackgroundColor = lightBg;
        remHeader.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        remHeader.Style.Border.OutsideBorderColor = borderGray;
        ws.Row(row).Height = 20;

        var remBody = ws.Range(row + 1, 1, row + 5, 8);
        remBody.Merge();
        remBody.Value = "{{Remarks}}";
        remBody.Style.Alignment.Vertical = XLAlignmentVerticalValues.Top;
        remBody.Style.Alignment.WrapText = true;
        remBody.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        remBody.Style.Border.OutsideBorderColor = borderGray;
    }

    private static void BuildDetailSheet(IXLWorksheet ws)
    {
        // A4 縦・横幅1ページ・縦は自動改ページ・ヘッダ行を毎ページ印刷
        ws.PageSetup.PaperSize = XLPaperSize.A4Paper;
        ws.PageSetup.PageOrientation = XLPageOrientation.Portrait;
        ws.PageSetup.FitToPages(1, 0);
        ws.PageSetup.SetRowsToRepeatAtTop(1, 4);
        ws.PageSetup.Margins.SetLeft(0.4);
        ws.PageSetup.Margins.SetRight(0.4);
        ws.PageSetup.Margins.SetTop(0.5);
        ws.PageSetup.Margins.SetBottom(0.5);

        double[] widths = [6, 36, 20, 9, 8, 13, 15, 9];
        for (var i = 0; i < widths.Length; i++) ws.Column(i + 1).Width = widths[i];

        var navy = XLColor.FromHtml("#1C3A5E");
        var lightBg = XLColor.FromHtml("#F4F6F9");
        var borderGray = XLColor.FromHtml("#B8C2CC");

        // タイトル・見積件名
        ws.Range("A1:H1").Merge().Value = "御見積内訳明細書";
        ws.Cell("A1").Style.Font.FontSize = 14;
        ws.Cell("A1").Style.Font.Bold = true;
        ws.Cell("A1").Style.Font.FontColor = navy;
        ws.Row(1).Height = 24;

        ws.Range("A2:E2").Merge().Value = "件名: {{Title}}";
        ws.Cell("A2").Style.Font.Bold = true;
        ws.Range("F2:H2").Merge().Value = "見積番号: {{EstimateNumber}}";
        ws.Range("F2:H2").Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Row(2).Height = 18;

        // テーブルヘッダ (行4)
        string[] headers = ["No", "項目名", "摘要", "数量", "単位", "単価", "金額", "税率"];
        ws.Row(4).Height = 22;
        for (var c = 1; c <= headers.Length; c++)
        {
            var cell = ws.Cell(4, c);
            cell.Value = headers[c - 1];
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Fill.BackgroundColor = navy;
            cell.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
            cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            cell.Style.Border.OutsideBorderColor = navy;
        }

        // 明細雛形行 (行5): 実行時に明細件数ぶん複製される
        string[] placeholders =
        [
            "{{Item.No}}",
            "{{Item.Name}}",
            "{{Item.Summary}}",
            "{{Item.Amount}}",
            "{{Item.Unit}}",
            "{{Item.UnitPrice}}",
            "{{Item.LineAmount}}",
            "{{Item.TaxRate}}",
        ];
        ws.Row(5).Height = 20;
        for (var c = 1; c <= placeholders.Length; c++)
        {
            var cell = ws.Cell(5, c);
            cell.Value = placeholders[c - 1];
            cell.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            cell.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            cell.Style.Border.OutsideBorderColor = borderGray;
        }
        ws.Cell(5, 1).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(5, 4).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Cell(5, 4).Style.NumberFormat.Format = "#,##0.##";
        ws.Cell(5, 5).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        ws.Cell(5, 6).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Cell(5, 6).Style.NumberFormat.Format = "#,##0";
        ws.Cell(5, 7).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        ws.Cell(5, 7).Style.NumberFormat.Format = "#,##0";
        ws.Cell(5, 8).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;

        // 合計フッタ (行6..8)
        (int Row, string Label, string Placeholder, bool Emphasize)[] footerRows =
        [
            (6, "小計", "{{Subtotal}}", false),
            (7, "消費税", "{{TaxAmount}}", false),
            (8, "合計 (税込)", "{{TotalAmount}}", true),
        ];

        foreach (var f in footerRows)
        {
            ws.Row(f.Row).Height = 22;
            var labelRange = ws.Range(f.Row, 1, f.Row, 6);
            labelRange.Merge();
            labelRange.Value = f.Label;
            labelRange.Style.Font.Bold = true;
            labelRange.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
            labelRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            labelRange.Style.Fill.BackgroundColor = f.Emphasize ? navy : lightBg;
            if (f.Emphasize) labelRange.Style.Font.FontColor = XLColor.White;
            labelRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            labelRange.Style.Border.OutsideBorderColor = borderGray;

            var valRange = ws.Range(f.Row, 7, f.Row, 8);
            valRange.Merge();
            valRange.Value = f.Placeholder;
            valRange.Style.Font.Bold = true;
            valRange.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
            valRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;
            valRange.Style.NumberFormat.Format = "¥#,##0";
            valRange.Style.Fill.BackgroundColor = f.Emphasize ? lightBg : XLColor.White;
            valRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
            valRange.Style.Border.OutsideBorderColor = borderGray;
        }
    }
}
