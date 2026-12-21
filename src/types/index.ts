import type { Role } from "@/lib/constants";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  retailerId: string | null;
  retailerName: string | null;
  retailerType: string | null;
  area: string | null;
}

export interface NotificationDTO {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  orderId: string | null;
}

export interface OrderItemDTO {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  brand: string;
  category: string;
  packaging: string;
  unitSize: string;
  accent: string;
  qtyOrdered: number;
  qtyRecommended: number;
  unitPrice: number;
  subtotal: number;
  aiSource: string | null;
  confidence: number | null;
  reason: string | null;
}

export interface OrderDTO {
  id: string;
  orderNo: string;
  retailerId: string;
  retailerName: string;
  retailerCode: string;
  retailerType: string;
  retailerArea: string;
  status: string;
  requestedDate: string;
  approvedDate: string | null;
  deliveredDate: string | null;
  adminNote: string | null;
  rejectReason: string | null;
  rescheduleCount: number;
  submittedAt: string | null;
  approvedAt: string | null;
  shippedAt: string | null;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  total: number;
  totalQty: number;
  items: OrderItemDTO[];
}
