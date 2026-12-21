export type PeriodKey = "30d" | "90d" | "180d" | "365d" | "all";
export type FilterType = "all" | "warung" | "minimarket" | "restoran";
export type FilterArea = "all" | "Denpasar" | "Badung" | "Gianyar" | "Tabanan";

export interface ManagerFilterState {
  period: PeriodKey;
  type: FilterType;
  area: FilterArea;
}

export interface TrendPoint {
  key: string;
  label: string;
  orders: number;
  units: number;
  value: number;
}

export interface StockTrendPoint {
  month: string;
  label: string;
  totalDays: number;
  stockoutDays: number;
  overstockDays: number;
  stockoutRate: number | null;
  overstockRate: number | null;
}

export interface ProductSalesRow {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  accent: string;
  qtySold: number;
}

export interface CategorySalesRow {
  category: string;
  qtySold: number;
}

export interface RetailerRiskRow {
  retailerId: string;
  retailerName: string;
  retailerCode: string;
  type: string;
  area: string;
  criticalProducts: number;
  lowProducts: number;
  totalStock: number;
  worstProduct: string;
  worstDaysCover: number;
  riskScore: number;
}

export interface ManagerAnalytics {
  generatedAt: string;
  filters: {
    period: PeriodKey;
    type: FilterType;
    area: FilterArea;
    startDate: string;
    endDate: string;
    granularity: "week" | "month";
    label: string;
  };
  kpis: {
    volume: { units: number; value: number; orders: number; avgOrderValue: number | null };
    stockout: { actual: number | null; baseline: number; target: number; achieved: boolean | null; totalDays: number; stockoutDays: number };
    overstock: { actual: number | null; baseline: number; target: number; achieved: boolean | null; totalDays: number; overstockDays: number };
    schedule: { actual: number | null; baseline: number; target: number; achieved: boolean | null; total: number; onTime: number };
    processing: { actualMinutes: number | null; baselineMinutes: number; targetMinutes: number; achieved: boolean | null; sampleCount: number };
    adoption: {
      actual: number | null;
      itemsWithRecommendation: number;
      followed: number;
      adjusted: number;
      avgCloseness: number | null;
    };
    modelAccuracy: {
      actualAccuracyPct: number | null;
      mape: number | null;
      baselineMape: number | null;
      improvementPct: number | null;
      targetLowPct: number;
      targetHighPct: number;
      targetAchieved: boolean | null;
      modelVersion: string | null;
      trainedAt: string | null;
    };
  };
  orderTrend: TrendPoint[];
  stockTrend: StockTrendPoint[];
  salesByProduct: ProductSalesRow[];
  statusDistribution: Array<{ status: string; count: number }>;
  comparison: { aiMape: number | null; baselineMape: number | null; improvementPct: number | null; targetImprovementPct: number; targetAchieved: boolean | null };
  distribution: {
    byArea: Array<{ area: string; orders: number; units: number; value: number }>;
    byType: Array<{ type: string; orders: number; units: number; value: number }>;
    byCategory: CategorySalesRow[];
    topRetailers: Array<{ retailerId: string; name: string; area: string; type: string; orders: number; units: number; value: number }>;
  };
  riskRetailers: RetailerRiskRow[];
  riskSummary: { atRiskRetailers: number; criticalRetailers: number; evaluatedProducts: number; snapshotStart: string };
  ordersInPeriod: number;
  modelVersion: string | null;
}
