import { NextResponse } from "next/server"
import { connectDB } from "@/lib/db"
import Order from "@/lib/models/order"
import Stock from "@/lib/models/stock"
import DailyExpense from "@/lib/models/daily-expense"
import OperationalExpense from "@/lib/models/operational-expense"
import StoreLog from "@/lib/models/store-log"
import TransferRequest from "@/lib/models/transfer-request"
import { calculateStockConsumption } from "@/lib/stock-logic"
import { validateSession } from "@/lib/auth"
import { addNotification } from "@/lib/notifications"

const round4 = (n: number) => Math.round(n * 10000) / 10000

interface StockDelta {
    pos: number
    store: number
    purchased: number
    investment: number
    consumed: number
}

// Permanently remove all report data inside a date range:
// orders, stock purchases/restocks, transfers, adjustments, expenses and transfer requests.
// Stock quantities are returned to their state at the start of the range.
export async function DELETE(request: Request) {
    try {
        const decoded = await validateSession(request)
        if (decoded.role !== "admin" && decoded.role !== "super-admin") {
            return NextResponse.json({ message: "Forbidden - Admin access required" }, { status: 403 })
        }

        const { searchParams } = new URL(request.url)
        const startRaw = searchParams.get("startDate")
        const endRaw = searchParams.get("endDate")

        if (!startRaw || !endRaw) {
            return NextResponse.json({ message: "startDate and endDate are required" }, { status: 400 })
        }

        const startDate = new Date(startRaw)
        const endDate = new Date(endRaw)

        if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
            return NextResponse.json({ message: "Invalid startDate or endDate" }, { status: 400 })
        }
        if (endDate < startDate) {
            return NextResponse.json({ message: "endDate must be after startDate" }, { status: 400 })
        }

        await connectDB()

        const range = { $gte: startDate, $lte: endDate }

        // 1. Load everything that will be removed
        const OrderModel = Order as any
        const StockModel = Stock as any
        const DailyExpenseModel = DailyExpense as any
        const OperationalExpenseModel = OperationalExpense as any
        const StoreLogModel = StoreLog as any
        const TransferRequestModel = TransferRequest as any

        const [orders, stocks, dailyExpenses, operationalExpenses, storeLogs, transferRequests] = await Promise.all([
            OrderModel.find({ createdAt: range }).lean() as Promise<any[]>,
            StockModel.find({}),
            DailyExpenseModel.find({ date: range }).lean() as Promise<any[]>,
            OperationalExpenseModel.find({ date: range }).lean() as Promise<any[]>,
            StoreLogModel.find({ date: range }).lean() as Promise<any[]>,
            TransferRequestModel.find({ createdAt: range }).lean() as Promise<any[]>,
        ])

        // 2. Collect stock balance changes needed to undo the removed data
        const deltas = new Map<string, StockDelta>()
        const getDelta = (stockId: string): StockDelta => {
            let d = deltas.get(stockId)
            if (!d) {
                d = { pos: 0, store: 0, purchased: 0, investment: 0, consumed: 0 }
                deltas.set(stockId, d)
            }
            return d
        }

        // 2a. Orders: restore stock consumed by active orders (cancelled orders already restored it)
        const activeOrders = orders.filter((o: any) => o.status !== "cancelled" && !o.isDeleted)
        const activeItems = activeOrders.flatMap((o: any) => o.items || [])
        if (activeItems.length > 0) {
            const consumption = await calculateStockConsumption(activeItems)
            for (const [stockId, amount] of consumption) {
                const d = getDelta(stockId)
                d.pos += amount
                d.consumed -= amount
            }
        }

        // 2b. Stock restock history entries inside the range
        const stocksWithHistoryChange = new Set<string>()
        let restockEntriesRemoved = 0
        for (const stock of stocks) {
            const history: any[] = (stock.restockHistory || []) as any[]
            const kept: any[] = []
            for (const entry of history) {
                const entryDate = new Date(entry.date)
                if (entryDate >= startDate && entryDate <= endDate) {
                    const d = getDelta(stock._id.toString())
                    d.store -= entry.quantityAdded || 0
                    d.purchased -= entry.quantityAdded || 0
                    d.investment -= entry.totalPurchaseCost || 0
                    restockEntriesRemoved++
                } else {
                    kept.push(entry)
                }
            }
            if (kept.length !== history.length) {
                stocksWithHistoryChange.add(stock._id.toString())
                stock.set("restockHistory", kept)
            }
        }

        // 2c. Daily expenses: undo the stock added by their purchase items
        for (const exp of dailyExpenses) {
            for (const item of exp.items || []) {
                if (!item || !item.name) continue
                const name = String(item.name).trim().toLowerCase()
                if (!name) continue
                const stock =
                    stocks.find((s: any) => s.name.trim().toLowerCase() === name && s.status !== "finished") ||
                    stocks.find((s: any) => s.name.trim().toLowerCase() === name) ||
                    stocks.find((s: any) => s.name.trim().toLowerCase().startsWith(name))
                if (!stock) continue
                const d = getDelta(stock._id.toString())
                d.store -= item.quantity || 0
                d.purchased -= item.quantity || 0
                d.investment -= item.amount || 0
            }
        }

        // 2d. Store logs: undo transfers, adjustments and conversions.
        // PURCHASE logs are already handled through restock history and daily expenses.
        for (const log of storeLogs) {
            if (!log.stockId) continue
            if (log.type === "PURCHASE") continue
            const d = getDelta(log.stockId.toString())
            const quantity = Number(log.quantity) || 0
            const location = (log as any).location || "STORE"
            if (log.type === "TRANSFER_OUT") {
                // Transfer moved store -> POS, so undo it
                d.store += quantity
                d.pos -= quantity
            } else if (location === "POS") {
                d.pos -= quantity
            } else {
                d.store -= quantity
            }
        }

        // 3. Apply stock corrections
        let stockItemsUpdated = 0
        for (const stock of stocks) {
            const stockId = stock._id.toString()
            const d = deltas.get(stockId)
            const historyChanged = stocksWithHistoryChange.has(stockId)
            if (!d && !historyChanged) continue
            stockItemsUpdated++

            if (d) {
                stock.quantity = Math.max(0, round4((stock.quantity || 0) + d.pos))
                stock.storeQuantity = Math.max(0, round4((stock.storeQuantity || 0) + d.store))
                stock.totalPurchased = Math.max(0, round4((stock.totalPurchased || 0) + d.purchased))
                stock.totalInvestment = Math.max(0, round4((stock.totalInvestment || 0) + d.investment))
                stock.totalConsumed = Math.max(0, round4((stock.totalConsumed || 0) + d.consumed))

                if (stock.totalPurchased > 0) {
                    const avg = round4(stock.totalInvestment / stock.totalPurchased)
                    stock.averagePurchasePrice = avg
                    stock.purchaseCost = avg
                } else {
                    stock.averagePurchasePrice = 0
                    stock.purchaseCost = 0
                }
            }

            await stock.save()
        }

        // 4. Permanently delete the range data
        const [ordersResult, dailyResult, opResult, logsResult, transfersResult] = await Promise.all([
            OrderModel.deleteMany({ createdAt: range }),
            DailyExpenseModel.deleteMany({ date: range }),
            OperationalExpenseModel.deleteMany({ date: range }),
            StoreLogModel.deleteMany({ date: range }),
            TransferRequestModel.deleteMany({ createdAt: range }),
        ])

        const removed = {
            orders: ordersResult.deletedCount || 0,
            dailyExpenses: dailyResult.deletedCount || 0,
            operationalExpenses: opResult.deletedCount || 0,
            storeLogs: logsResult.deletedCount || 0,
            transferRequests: transfersResult.deletedCount || 0,
            restockEntries: restockEntriesRemoved,
            stockItemsUpdated,
        }

        addNotification(
            "warning",
            `🗑️ Report data from ${startDate.toLocaleString()} to ${endDate.toLocaleString()} was permanently removed by admin (${removed.orders} orders, ${removed.dailyExpenses} daily expenses, ${removed.operationalExpenses} operational expenses, ${removed.storeLogs} stock logs, ${removed.transferRequests} transfer requests). Stock was reset to the start of this period.`,
            "admin"
        )

        return NextResponse.json({
            message: `Report removed permanently.\n\nOrders removed: ${removed.orders}\nDaily expenses removed: ${removed.dailyExpenses}\nOperational expenses removed: ${removed.operationalExpenses}\nStock logs removed: ${removed.storeLogs}\nTransfer requests removed: ${removed.transferRequests}\nRestock entries removed: ${removed.restockEntries}\nStock items corrected: ${removed.stockItemsUpdated}`,
            removed,
        })
    } catch (error: any) {
        console.error("❌ Remove report error:", error)
        const status = error.message?.includes("Unauthorized") ? 401 : 500
        return NextResponse.json({ message: error.message || "Failed to remove report data" }, { status })
    }
}
