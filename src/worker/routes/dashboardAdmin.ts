import { Hono } from "hono";
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { createDb } from "../db";
import { customers, orders, products, repairBookings } from "../db/schema";
import type { AppVariables } from "../middleware/auth";
import type { Env } from "../types";

export const dashboardAdminRouter = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

dashboardAdminRouter.get("/dashboard", async (c) => {
  try {
    const db = createDb(c.env.DB);
    const now = new Date();
    const todayPrefix = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
    const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();

    const [
      todaySalesRes,
      weekSalesRes,
      monthSalesRes,
      pendingOrdersRes,
      readyRepairsRes,
      newRepairsTodayRes,
      salesChartRows,
      latestOrders,
      latestRepairs,
      lowStock,
      waitingApproval,
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`coalesce(sum(${orders.total}), 0)`,
          count: sql<number>`count(*)`,
        })
        .from(orders)
        .where(and(sql`${orders.createdAt} >= ${todayPrefix}`, sql`${orders.status} != 'cancelled'`)),
      db
        .select({
          total: sql<number>`coalesce(sum(${orders.total}), 0)`,
          count: sql<number>`count(*)`,
        })
        .from(orders)
        .where(and(sql`${orders.createdAt} >= ${weekAgo}`, sql`${orders.status} != 'cancelled'`)),
      db
        .select({
          total: sql<number>`coalesce(sum(${orders.total}), 0)`,
          count: sql<number>`count(*)`,
        })
        .from(orders)
        .where(and(sql`${orders.createdAt} >= ${monthAgo}`, sql`${orders.status} != 'cancelled'`)),
      db.select({ count: sql<number>`count(*)` }).from(orders).where(eq(orders.status, "pending")),
      db.select({ count: sql<number>`count(*)` }).from(repairBookings).where(eq(repairBookings.status, "ready")),
      db
        .select({ count: sql<number>`count(*)` })
        .from(repairBookings)
        .where(sql`${repairBookings.createdAt} >= ${todayPrefix}`),
      db
        .select({
          day: sql<string>`substr(${orders.createdAt}, 1, 10)`,
          sales: sql<number>`coalesce(sum(${orders.total}), 0)`,
        })
        .from(orders)
        .where(and(sql`${orders.createdAt} >= ${monthAgo}`, sql`${orders.status} != 'cancelled'`))
        .groupBy(sql`substr(${orders.createdAt}, 1, 10)`)
        .orderBy(sql`substr(${orders.createdAt}, 1, 10)`),
      db
        .select({
          id: orders.id,
          orderNumber: orders.orderNumber,
          total: orders.total,
          status: orders.status,
          createdAt: orders.createdAt,
          customerName: customers.name,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .orderBy(desc(orders.createdAt))
        .limit(5),
      db
        .select({
          id: repairBookings.id,
          bookingCode: repairBookings.bookingCode,
          brand: repairBookings.brand,
          model: repairBookings.model,
          status: repairBookings.status,
          createdAt: repairBookings.createdAt,
          customerName: customers.name,
        })
        .from(repairBookings)
        .innerJoin(customers, eq(repairBookings.customerId, customers.id))
        .orderBy(desc(repairBookings.createdAt))
        .limit(5),
      db
        .select({ id: products.id, title: products.title, stock: products.stock })
        .from(products)
        .where(and(eq(products.type, "accessory"), eq(products.status, "active"), lte(products.stock, 2)))
        .limit(5),
      db
        .select({
          id: repairBookings.id,
          bookingCode: repairBookings.bookingCode,
          brand: repairBookings.brand,
          model: repairBookings.model,
        })
        .from(repairBookings)
        .where(eq(repairBookings.status, "awaiting_approval"))
        .limit(5),
    ]);

    return c.json(
      {
        stats: {
          todaySales: Number(todaySalesRes[0]?.total ?? 0),
          todayOrders: Number(todaySalesRes[0]?.count ?? 0),
          weekSales: Number(weekSalesRes[0]?.total ?? 0),
          weekOrders: Number(weekSalesRes[0]?.count ?? 0),
          monthSales: Number(monthSalesRes[0]?.total ?? 0),
          monthOrders: Number(monthSalesRes[0]?.count ?? 0),
          pendingOrders: Number(pendingOrdersRes[0]?.count ?? 0),
          readyRepairs: Number(readyRepairsRes[0]?.count ?? 0),
          newRepairsToday: Number(newRepairsTodayRes[0]?.count ?? 0),
        },
        salesChart: salesChartRows.map((r) => ({
          day: r.day.slice(5),
          salesRupees: Math.round(Number(r.sales) / 100),
        })),
        latestOrders,
        latestRepairs,
        lowStock,
        waitingApproval,
      },
      200,
    );
  } catch (err) {
    console.error("GET /api/admin/dashboard error:", err);
    return c.json({ error: "Failed to load dashboard." }, 500);
  }
});
