using EstimateApp.Api.Data;
using EstimateApp.Api.Domain;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Services;

/// <summary>Figures of one estimation line needed for the derived (never stored) amounts.</summary>
public record LineFigures(
    decimal? Amount,
    int? BasicUnitPrice,
    int? EstimatedUnitPrice,
    decimal TaxRate,
    bool IsTaxExempt,
    bool IsStatutoryWelfareExpenses);

public record EstimateTotals(
    decimal CostTotal,
    decimal Subtotal,
    decimal TaxAmount,
    decimal Total,
    decimal StatutoryWelfareExpenses,
    decimal GrossProfitRate)
{
    public static readonly EstimateTotals Empty = new(0, 0, 0, 0, 0, 0);

    public static EstimateTotals Sum(IEnumerable<EstimateTotals> parts)
    {
        var list = parts.ToList();
        var cost = list.Sum(p => p.CostTotal);
        var sub = list.Sum(p => p.Subtotal);
        var tax = list.Sum(p => p.TaxAmount);
        return new EstimateTotals(
            cost, sub, tax, sub + tax,
            list.Sum(p => p.StatutoryWelfareExpenses),
            EstimateCalculator.GrossProfitRate(cost, sub));
    }
}

public static class EstimateCalculator
{
    public static decimal RoundYen(decimal value) => Math.Round(value, 0, MidpointRounding.AwayFromZero);

    public static decimal EstimatedAmount(decimal? amount, int? estimatedUnitPrice) =>
        RoundYen((amount ?? 0) * (estimatedUnitPrice ?? 0));

    public static decimal CostAmount(decimal? amount, int? basicUnitPrice) =>
        RoundYen((amount ?? 0) * (basicUnitPrice ?? 0));

    /// <summary>Gross profit rate as a fraction (0.300 = 30%), based on sales.</summary>
    public static decimal GrossProfitRate(decimal cost, decimal sales) =>
        sales == 0 ? 0 : Math.Round((sales - cost) / sales, 3, MidpointRounding.AwayFromZero);

    /// <summary>Estimated unit price from cost and the desired gross profit rate (fraction).</summary>
    public static int? UnitPriceFromRate(int? basicUnitPrice, decimal? plannedRate)
    {
        if (basicUnitPrice is null || plannedRate is null || plannedRate >= 1)
        {
            return null;
        }

        return (int)RoundYen(basicUnitPrice.Value / (1 - plannedRate.Value));
    }

    /// <summary>
    /// Tax is computed once per tax rate on the sum of taxable lines (floor).
    /// Negative discount lines are automatically prorated across positive lines by tax rate.
    /// </summary>
    public static EstimateTotals Calculate(IEnumerable<LineFigures> lines)
    {
        decimal cost = 0, subtotal = 0, welfare = 0;
        decimal positiveTotal = 0, discountTotal = 0;
        var taxableByRate = new Dictionary<decimal, decimal>();

        foreach (var line in lines)
        {
            var amount = EstimatedAmount(line.Amount, line.EstimatedUnitPrice);
            cost += CostAmount(line.Amount, line.BasicUnitPrice);
            subtotal += amount;
            if (line.IsStatutoryWelfareExpenses)
            {
                welfare += amount;
            }

            if (amount < 0)
            {
                discountTotal += amount;
            }
            else
            {
                positiveTotal += amount;
                if (!line.IsTaxExempt)
                {
                    taxableByRate[line.TaxRate] = taxableByRate.GetValueOrDefault(line.TaxRate) + amount;
                }
            }
        }

        var tax = taxableByRate.Sum(kv =>
        {
            var allocatedDiscount = discountTotal < 0 && positiveTotal > 0
                ? discountTotal * (kv.Value / positiveTotal)
                : 0m;
            var adjusted = Math.Max(0m, kv.Value + allocatedDiscount);
            return Math.Floor(adjusted * kv.Key / 100m);
        });
        return new EstimateTotals(cost, subtotal, tax, subtotal + tax, welfare, GrossProfitRate(cost, subtotal));
    }

    public static LineFigures ToFigures(EstimationItem i) =>
        new(i.Amount, i.BasicUnitPrice, i.EstimatedUnitPrice, i.TaxRate, i.IsTaxExempt, i.IsStatutoryWelfareExpenses);
}

/// <summary>Loads derived totals for many headers with a single query.</summary>
public class EstimateTotalsService(AppDbContext db)
{
    public async Task<Dictionary<int, EstimateTotals>> LoadAsync(IReadOnlyCollection<int> headerIds)
    {
        if (headerIds.Count == 0)
        {
            return [];
        }

        var rows = await db.Items
            .AsNoTracking()
            .Where(i => headerIds.Contains(i.Breakdown.HeadersId))
            // 子を持つ行はラベル項目 (金額は子の合算) なので、末端の行だけを集計する
            .Where(i => !db.Breakdowns.Any(c => c.ParentId == i.BreakdownsId))
            .Select(i => new
            {
                HeaderId = i.Breakdown.HeadersId,
                i.Amount,
                i.BasicUnitPrice,
                i.EstimatedUnitPrice,
                i.TaxRate,
                i.IsTaxExempt,
                i.IsStatutoryWelfareExpenses,
            })
            .ToListAsync();

        var result = rows
            .GroupBy(r => r.HeaderId)
            .ToDictionary(
                g => g.Key,
                g => EstimateCalculator.Calculate(g.Select(r => new LineFigures(
                    r.Amount, r.BasicUnitPrice, r.EstimatedUnitPrice, r.TaxRate, r.IsTaxExempt,
                    r.IsStatutoryWelfareExpenses))));

        foreach (var id in headerIds)
        {
            result.TryAdd(id, EstimateTotals.Empty);
        }

        return result;
    }
}
