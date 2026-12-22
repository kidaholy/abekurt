"use client"

import { useEffect, useState } from "react"
import { ProtectedRoute } from "@/components/protected-route"
import { BentoNavbar } from "@/components/bento-navbar"
import { useAuth } from "@/context/auth-context"
import { useLanguage } from "@/context/language-context"
import { useSettings } from "@/context/settings-context"
import { ReportExporter, type ComprehensiveSection } from "@/lib/export-utils"
import { Download, FileText, Printer, CheckCircle, Clock, ShoppingCart, AlertTriangle, Package, ChevronRight, Calendar as CalendarIcon, Trash2 } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { format } from "date-fns"

interface MenuSalesItem {
    name: string;
    category: string;
    mainCategory: string;
    quantity: number;
    revenue: number;
}

const SLIDES = [
    { id: "financial", label: "Financial Summary", icon: FileText, color: "#8B4513", bg: "bg-[#8B4513]" },
    { id: "orders", label: "Order History", icon: ShoppingCart, color: "#D2691E", bg: "bg-[#D2691E]" },
    { id: "inventory", label: "Inventory Investment", icon: Clock, color: "#7C3AED", bg: "bg-purple-600" },
    { id: "store", label: "Store Investment", icon: Package, color: "#EA580C", bg: "bg-orange-600" },
    { id: "menu-sales", label: "Menu Item Sales", icon: ShoppingCart, color: "#10B981", bg: "bg-emerald-500" },
]

export default function ReportsPage() {
    const [timeRange, setTimeRange] = useState("week")
    const [activeSlide, setActiveSlide] = useState(0)
    const [animating, setAnimating] = useState(false)
    const [direction, setDirection] = useState<"left" | "right">("right")

    // Data State
    const [loading, setLoading] = useState(true)
    const [orders, setOrders] = useState<any[]>([])
    const [stockItems, setStockItems] = useState<any[]>([])
    const [periodData, setPeriodData] = useState<any>(null)
    const [stockUsageData, setStockUsageData] = useState<any>(null)
    const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date())
    const [menuItems, setMenuItems] = useState<any[]>([])
    const [menuSearchTerm, setMenuSearchTerm] = useState("")
    const [inventorySearchTerm, setInventorySearchTerm] = useState("")
    const [orderHistoryTab, setOrderHistoryTab] = useState<'All' | 'Food' | 'Drinks'>('All')
    const [menuSalesTab, setMenuSalesTab] = useState<'Food' | 'Drinks'>('Food')
    const [removing, setRemoving] = useState(false)
    const [removeFrom, setRemoveFrom] = useState(format(new Date(), "yyyy-MM-dd"))
    const [removeTo, setRemoveTo] = useState(format(new Date(), "yyyy-MM-dd"))

    // Context
    const { token } = useAuth()
    const { t } = useLanguage()
    const { settings } = useSettings()

    useEffect(() => {
        if (token) fetchAllData()
    }, [token, timeRange, selectedDate])

    const fetchAllData = async () => {
        setLoading(true)
        try {
            let salesUrl = `/api/reports/sales?period=${timeRange}`
            let ordersUrl = getOrdersUrl(timeRange)

            if (timeRange === 'custom' && selectedDate) {
                const startDateStr = new Date(selectedDate.setHours(0, 0, 0, 0)).toISOString()
                const endDateStr = new Date(selectedDate.setHours(23, 59, 59, 999)).toISOString()
                salesUrl += `&startDate=${startDateStr}&endDate=${endDateStr}`
                ordersUrl = `/api/orders?startDate=${startDateStr}&endDate=${endDateStr}`
            }

            const [salesRes, stockRes, usageRes, ordersRes, menuRes] = await Promise.all([
                fetch(salesUrl, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(`/api/stock`, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(`/api/reports/stock-usage?period=${timeRange}`, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(ordersUrl, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(`/api/menu?all=true`, { headers: { Authorization: `Bearer ${token}` } })
            ])
            if (salesRes.ok) setPeriodData(await salesRes.json())
            if (stockRes.ok) setStockItems(await stockRes.json())
            if (usageRes.ok) setStockUsageData(await usageRes.json())
            if (ordersRes.ok) setOrders(await ordersRes.json())
            if (menuRes.ok) setMenuItems(await menuRes.json())
        } catch (error) {
            console.error("Failed to load report data:", error)
        } finally {
            setLoading(false)
        }
    }

    const getOrdersUrl = (range: string) => {
        let url = "/api/orders"
        const now = new Date()
        let startDate: Date | null = null

        if (range === 'custom' && selectedDate) {
            startDate = selectedDate
        } else if (range === 'today') {
            startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        } else if (range === 'week') {
            startDate = new Date(now)
            startDate.setDate(now.getDate() - 7)
            startDate.setHours(0, 0, 0, 0)
        } else if (range === 'month') {
            startDate = new Date(now)
            startDate.setDate(now.getDate() - 30)
            startDate.setHours(0, 0, 0, 0)
        } else if (range === 'year') {
            startDate = new Date(now)
            startDate.setDate(now.getDate() - 365)
            startDate.setHours(0, 0, 0, 0)
        }

        if (startDate) {
            const ISO_START = new Date(startDate)
            ISO_START.setHours(0, 0, 0, 0)
            url += `?startDate=${ISO_START.toISOString()}`

            if (range === 'custom') {
                const ISO_END = new Date(startDate)
                ISO_END.setHours(23, 59, 59, 999)
                url += `&endDate=${ISO_END.toISOString()}`
            }
        }
        // Add limit and includeDeleted to ensure we get enough data for reports
        url += (url.includes('?') ? '&' : '?') + "includeDeleted=true&limit=1000"
        return url
    }

    const handleRemoveReport = async () => {
        if (removing) return
        if (!removeFrom || !removeTo) {
            alert("Please select both the From date and the To date.")
            return
        }

        const start = new Date(`${removeFrom}T00:00:00`)
        const end = new Date(`${removeTo}T23:59:59.999`)
        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            alert("Please select valid dates.")
            return
        }
        if (end < start) {
            alert("The To date must be the same as or after the From date.")
            return
        }

        const fromLabel = format(start, "MMM dd, yyyy")
        const toLabel = format(end, "MMM dd, yyyy")
        const rangeText = `${start.toLocaleString()}  to  ${end.toLocaleString()}`

        // First confirmation
        const first = window.confirm(
            `Remove report data from ${fromLabel} to ${toLabel}?\n\n` +
            `This will permanently delete ALL orders, stock purchases/restocks, stock transfers, stock adjustments, expenses and transfer requests inside:\n${rangeText}\n\n` +
            `Stock quantities will be reset to the state at the start of this range.\n\nDo you want to continue?`
        )
        if (!first) return

        // Second confirmation
        const second = window.confirm(
            `FINAL CONFIRMATION\n\n` +
            `This action CANNOT be undone. All data from ${fromLabel} to ${toLabel} will be removed from the database forever.\n\n` +
            `Press OK to remove permanently.`
        )
        if (!second) return

        setRemoving(true)
        try {
            const res = await fetch(
                `/api/reports/remove?startDate=${encodeURIComponent(start.toISOString())}&endDate=${encodeURIComponent(end.toISOString())}`,
                {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` }
                }
            )
            const data = await res.json()
            if (!res.ok) {
                alert(data.message || "Failed to remove report data")
                return
            }
            alert(data.message)
            await fetchAllData()
        } catch (error) {
            console.error("Failed to remove report data:", error)
            alert("Failed to remove report data")
        } finally {
            setRemoving(false)
        }
    }

    const goToSlide = (idx: number) => {
        if (idx === activeSlide || animating) return
        setDirection(idx > activeSlide ? "right" : "left")
        setAnimating(true)
        setTimeout(() => {
            setActiveSlide(idx)
            setAnimating(false)
        }, 260)
    }

    // Calculations
    const salesSummary = periodData?.summary || {}
    const totalRevenue = salesSummary.totalRevenue || 0
    const periodInvestment = (salesSummary.periodStockInvestment || 0) + (salesSummary.totalOtherExpenses || 0)
    const periodProfit = salesSummary.periodNetProfit || 0
    const lifetimeInvestment = salesSummary.lifetimeTotalInvestment || 0
    const lifetimeNetWorth = salesSummary.lifetimeNetWorth || 0
    const totalOperationalExpenses = salesSummary.totalOperationalExpenses || 0
    const filteredOrders = [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    const foodRevenue = filteredOrders
        .filter(o => o.status !== "cancelled" && !o.isDeleted)
        .reduce((sum, o) => sum + o.items
            .filter((i: any) => i.mainCategory === 'Food')
            .reduce((s: number, it: any) => s + ((it.price || 0) * (it.quantity || 0)), 0), 0)

    const drinksRevenue = filteredOrders
        .filter(o => o.status !== "cancelled" && !o.isDeleted)
        .reduce((sum, o) => sum + o.items
            .filter((i: any) => i.mainCategory === 'Drinks')
            .reduce((s: number, it: any) => s + ((it.price || 0) * (it.quantity || 0)), 0), 0)

    const menuItemSales: any[] = (Object.values(filteredOrders.reduce((acc, order) => {
        if (order.status === 'cancelled' || order.isDeleted) return acc;
        order.items.forEach((item: any) => {
            const name = item.name;
            if (!acc[name]) {
                acc[name] = { name: name, category: item.category || 'N/A', mainCategory: item.mainCategory || 'Food', quantity: 0, revenue: 0 };
            }
            acc[name].quantity += (item.quantity || 0);
            acc[name].revenue += (item.quantity || 0) * (item.price || 0);
        });
        return acc;
    }, {} as Record<string, any>)) as any[]).sort((a, b) => (b.quantity || 0) - (a.quantity || 0));

    // Export functions
    const exportFinancialReport = () => {
        const data = [
            { Metric: "Total Revenue", Type: "INCOME", Amount: `${totalRevenue.toLocaleString()} ETB`, Description: "Total completed orders value for this period" },
            { Metric: "Period Investment (Stock)", Type: "EXPENSE", Amount: `${periodInvestment.toLocaleString()} ETB`, Description: "Inventory restocks and historical bulk purchases" },
            { Metric: "Operational Expenses", Type: "EXPENSE", Amount: `${totalOperationalExpenses.toLocaleString()} ETB`, Description: "Running costs (Rent, Utilities, etc.)" },
            { Metric: "Period Net Profit", Type: "RESULT", Amount: `${periodProfit.toLocaleString()} ETB`, Description: "Revenue - Total Investment for this period" },
            { Metric: "Lifetime Investment", Type: "EXPENSE", Amount: `${lifetimeInvestment.toLocaleString()} ETB`, Description: "Total investment since launch" },
            { Metric: "LIFETIME NET WORTH", Type: "RESULT", Amount: `${lifetimeNetWorth.toLocaleString()} ETB`, Description: "Global business standing" }
        ]
        ReportExporter.exportToWord({ title: "Financial Summary Report", period: timeRange, headers: ["Metric", "Type", "Amount", "Description"], data, metadata: { companyName: settings.app_name || "Prime Addis" } })
    }

    const exportOrdersReport = () => {
        const data = filteredOrders.map(o => ({
            "Item Names": o.items.map((i: any) => i.name).join(", "),
            "Table": o.tableNumber ? `T-${o.tableNumber}` : "-",
            "Items (Qty)": o.items.reduce((acc: number, i: any) => acc + (i.quantity || 0), 0),
            "Total Payment": `${o.totalAmount.toLocaleString()} ETB`,
            "Status": o.status,
            "Date/Time": new Date(o.createdAt).toLocaleString()
        }))
        ReportExporter.exportToWord({ title: "Order History Report", period: timeRange, headers: ["Item Names", "Table", "Items (Qty)", "Total Payment", "Status", "Date/Time"], data, metadata: { companyName: settings.app_name || "Prime Addis" } })
    }

    const exportCategoryCSV = (mainCat: 'Food' | 'Drinks') => {
        if (loading || (menuItems.length === 0 && orders.length > 0)) {
            alert("Please wait for menu data to finish loading...")
            return
        }

        console.log(`Exporting ${mainCat} CSV... Total orders: ${filteredOrders.length}`)

        // 1. Build normalized category map for fallback
        const catMap = new Map()
        menuItems.forEach(m => {
            if (m.category && m.mainCategory) {
                catMap.set(m.category.trim().toLowerCase(), m.mainCategory.trim().toLowerCase())
            }
        })

        const targetMainCat = mainCat.toLowerCase()

        // 2. Flatten orders into items and filter by mainCategory
        const flattenedData: any[] = []
        filteredOrders.forEach(order => {
            // Filter out cancelled/deleted for sales reports
            if (order.status === 'cancelled' || order.isDeleted) return

            order.items.forEach((item: any) => {
                const itemCat = (item.category || "").trim().toLowerCase()
                const mappedMainCat = catMap.get(itemCat) || 'food' // Default to food if unknown

                // Prioritize persisted mainCategory, then mapped, then food
                const itemMainCat = (item.mainCategory || mappedMainCat).trim().toLowerCase()

                if (itemMainCat === targetMainCat) {
                    const qty = Number(item.quantity) || 0
                    const price = Number(item.price) || 0
                    flattenedData.push({
                        "Date": new Date(order.createdAt).toLocaleDateString(),
                        "Time": new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        "Order#": (order.orderNumber || order._id.slice(-6)),
                        "Table": order.tableNumber || "-",
                        "Item": item.name,
                        "Category": item.category || "-",
                        "Qty": qty,
                        "Unit Price": price,
                        "Total": (qty * price)
                    })
                }
            })
        })

        console.log(`Flattened ${mainCat} items: ${flattenedData.length}`)

        if (flattenedData.length === 0) {
            alert(`No ${mainCat} items found in completed/active orders for this period.`)
            return
        }

        ReportExporter.exportToCSV({
            title: `${mainCat} Sales Report`,
            period: timeRange,
            headers: ["Date", "Time", "Order#", "Table", "Item", "Category", "Qty", "Unit Price", "Total"],
            data: flattenedData
        })
    }

    const exportAllToCSV = () => {
        console.log(`Exporting All orders CSV... Orders count: ${filteredOrders.length}`)
        const flattenedData: any[] = []
        filteredOrders.forEach(order => {
            if (order.status === 'cancelled' || order.isDeleted) return

            order.items.forEach((item: any) => {
                const qty = Number(item.quantity) || 0
                const price = Number(item.price) || 0
                flattenedData.push({
                    "Date": new Date(order.createdAt).toLocaleDateString(),
                    "Time": new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    "Order#": (order.orderNumber || order._id.slice(-6)),
                    "Table": order.tableNumber || "-",
                    "Item": item.name,
                    "Category": item.category || "-",
                    "Qty": qty,
                    "Unit Price": price,
                    "Total": (qty * price)
                })
            })
        })

        console.log(`Total flattened items: ${flattenedData.length}`)

        if (flattenedData.length === 0) {
            alert("No orders found to export.")
            return
        }

        ReportExporter.exportToCSV({
            title: "All Sales Report",
            period: timeRange,
            headers: ["Date", "Time", "Order#", "Table", "Item", "Category", "Qty", "Unit Price", "Total"],
            data: flattenedData
        })
    }

    const exportMenuSalesCSV = (mainCat: 'Food' | 'Drinks') => {
        const data = menuItemSales
            .filter((item) => item.mainCategory === mainCat)
            .map((item) => ({
                "Menu Item": item.name,
                "Sub Category": item.category,
                "Quantity Sold": item.quantity,
                "Total Revenue": `${item.revenue.toLocaleString()} ETB`
            }))

        if (data.length === 0) {
            alert(`No ${mainCat} sales data to export for this period.`)
            return
        }

        ReportExporter.exportToCSV({
            title: `${mainCat} Menu Item Sales Summary`,
            period: timeRange,
            headers: ["Menu Item", "Sub Category", "Quantity Sold", "Total Revenue"],
            data
        })
    }

    const exportInventoryReport = () => {
        const data = (stockUsageData?.stockAnalysis || stockItems || []).map((item: any) => {
            const costPrice = item.weightedAvgCost ?? item.averagePurchasePrice ?? 0
            const sellingPrice = item.currentUnitCost ?? item.unitCost ?? 0
            const closingQuantity = item.closingStock ?? item.quantity ?? 0
            const consumedCount = item.consumed ?? 0
            const totalHandled = item.totalLifetimePurchased ?? (closingQuantity + consumedCount)
            const totalPurchaseValue = item.totalLifetimeInvestment ?? (totalHandled * costPrice)
            const potentialRevenue = closingQuantity * sellingPrice
            const isLow = item.isLowStock || (closingQuantity <= (item.minLimit || 5))
            return {
                "Item Name": item.name,
                "Unit Cost": Math.round(sellingPrice),
                "Quantity": totalHandled,
                "Total Purchase": totalPurchaseValue,
                "Consumed": consumedCount,
                "Remains": closingQuantity,
                "Potential Rev.": potentialRevenue,
                "Status": isLow ? "Low Stock" : "OK"
            }
        })
        ReportExporter.exportToCSV({ title: "Inventory Investment Report", period: timeRange, headers: ["Item Name", "Unit Cost", "Quantity", "Total Purchase", "Consumed", "Remains", "Potential Rev.", "Status"], data })
    }

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-gray-50">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#8B4513] border-t-transparent"></div>
            </div>
        )
    }

    const slide = SLIDES[activeSlide]
    const SlideIcon = slide.icon

    return (
        <ProtectedRoute requiredRoles={["admin"]}>
            <style>{`
                @keyframes slideInRight { from { opacity: 0; transform: translateX(40px); } to { opacity: 1; transform: translateX(0); } }
                @keyframes slideInLeft  { from { opacity: 0; transform: translateX(-40px); } to { opacity: 1; transform: translateX(0); } }
                .slide-enter-right { animation: slideInRight 0.26s ease forwards; }
                .slide-enter-left  { animation: slideInLeft  0.26s ease forwards; }
            `}</style>

            <div className="min-h-screen bg-gray-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 md:py-6 space-y-4">
                    <BentoNavbar />

                    {/* Top Header */}
                    <div className="bg-white rounded-xl p-4 md:p-5 shadow-sm border border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <h1 className="text-2xl font-black text-gray-900">Business Intelligence</h1>
                            <p className="text-gray-500 text-sm mt-0.5">Consolidated reports · {SLIDES[activeSlide].label}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                            {/* Time Range */}
                            <div className="flex bg-gray-100 p-1 rounded-xl overflow-x-auto hide-scrollbar w-full sm:w-auto">
                                {["today", "week", "month", "year"].map((r) => (
                                    <button
                                        key={r}
                                        onClick={() => setTimeRange(r)}
                                        className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap ${timeRange === r ? "bg-[#8B4513] text-white shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                                    >{r}</button>
                                ))}

                                <Popover>
                                    <PopoverTrigger asChild>
                                        <button
                                            className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap flex items-center gap-2 ${timeRange === 'custom' ? "bg-[#8B4513] text-white shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                                        >
                                            <CalendarIcon size={12} />
                                            {timeRange === 'custom' && selectedDate ? format(selectedDate, "MMM dd, yyyy") : "Specific Date"}
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0 bg-white border-2 border-gray-100 shadow-2xl rounded-2xl z-50" align="end">
                                        <Calendar
                                            mode="single"
                                            selected={selectedDate}
                                            onSelect={(date) => {
                                                setSelectedDate(date)
                                                setTimeRange('custom')
                                            }}
                                            initialFocus
                                            captionLayout="dropdown"
                                            fromYear={2020}
                                            toYear={new Date().getFullYear() + 2}
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <button onClick={() => window.print()} className="bg-white border border-gray-200 text-gray-500 p-2 rounded-xl hover:bg-gray-50 transition-colors shadow-sm">
                                <Printer size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Remove Report Data: select from date to date */}
                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 md:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                        <div className="flex items-center gap-2 text-red-700 shrink-0">
                            <Trash2 size={16} />
                            <div>
                                <p className="text-xs font-black uppercase tracking-wide leading-tight">Remove Report Data</p>
                                <p className="text-[10px] font-medium text-red-600/80 leading-tight">Select the duration to remove</p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 flex-1">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">From</label>
                            <input
                                type="date"
                                value={removeFrom}
                                max={removeTo || undefined}
                                onChange={(e) => setRemoveFrom(e.target.value)}
                                disabled={removing}
                                className="px-2 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400"
                            />
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">To</label>
                            <input
                                type="date"
                                value={removeTo}
                                min={removeFrom || undefined}
                                onChange={(e) => setRemoveTo(e.target.value)}
                                disabled={removing}
                                className="px-2 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400"
                            />
                            {removeFrom && removeTo && (
                                <span className="text-[10px] font-bold text-gray-500 ml-1">
                                    {format(new Date(`${removeFrom}T00:00:00`), "MMM dd, yyyy")} to {format(new Date(`${removeTo}T00:00:00`), "MMM dd, yyyy")}
                                </span>
                            )}
                        </div>

                        <button
                            onClick={handleRemoveReport}
                            disabled={removing}
                            className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase bg-red-600 text-white hover:bg-red-700 transition-colors shadow-sm disabled:opacity-50 shrink-0"
                        >
                            <Trash2 size={14} />
                            {removing ? "Removing..." : "Remove Data"}
                        </button>
                    </div>

                    {/* Main Layout: Side Tabs + Slide Panel */}
                    <div className="flex flex-col md:flex-row gap-4 items-stretch">

                        {/* Vertical Side Tab Bar */}
                        <div className="hidden md:flex flex-col gap-2 w-52 shrink-0">
                            {SLIDES.map((s, idx) => {
                                const Icon = s.icon
                                const isActive = idx === activeSlide
                                return (
                                    <button
                                        key={s.id}
                                        onClick={() => goToSlide(idx)}
                                        className={`flex items-center gap-3 px-4 py-4 rounded-2xl font-bold text-sm text-left transition-all duration-200 group ${isActive
                                            ? `${s.bg} text-white shadow-lg scale-[1.02]`
                                            : "bg-white text-gray-600 hover:bg-gray-50 border border-gray-200 shadow-sm"
                                            }`}
                                    >
                                        <Icon size={18} className={isActive ? "text-white" : "text-gray-400 group-hover:text-gray-600"} />
                                        <span className="leading-tight text-xs font-black uppercase tracking-wide">{s.label}</span>
                                        {isActive && <ChevronRight size={14} className="ml-auto text-white/70" />}
                                    </button>
                                )
                            })}
                        </div>

                        {/* Mobile Horizontal Tab Bar */}
                        <div className="md:hidden flex gap-2 overflow-x-auto pb-4 hide-scrollbar w-full px-1">
                            {SLIDES.map((s, idx) => {
                                const Icon = s.icon
                                const isActive = idx === activeSlide
                                return (
                                    <button
                                        key={s.id}
                                        onClick={() => goToSlide(idx)}
                                        className={`flex items-center gap-2 px-4 py-2 rounded-xl font-black text-xs uppercase whitespace-nowrap transition-all shrink-0 ${isActive
                                            ? `${s.bg} text-white shadow-md`
                                            : "bg-white text-gray-500 border border-gray-200"
                                            }`}
                                    >
                                        <Icon size={14} />
                                        {s.label}
                                    </button>
                                )
                            })}
                        </div>

                        {/* Slide Panel */}
                        <div className="flex-1 min-w-0 overflow-hidden">
                            <div
                                key={activeSlide}
                                className={`${!animating
                                    ? direction === "right" ? "slide-enter-right" : "slide-enter-left"
                                    : "opacity-0"
                                    }`}
                            >
                                {/* ── FINANCIAL SUMMARY ── */}
                                {activeSlide === 0 && (
                                    <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-gray-200 space-y-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 bg-[#8B4513] rounded-full flex items-center justify-center text-white">
                                                    <FileText size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-black text-slate-800">Financial Summary</h2>
                                                    <p className="text-xs text-gray-400 uppercase tracking-widest font-bold">Period · {timeRange}</p>
                                                </div>
                                            </div>
                                            <button onClick={exportFinancialReport} className="flex items-center gap-2 text-[#8B4513] hover:text-[#D2691E] font-bold text-sm transition-colors">
                                                <Download size={16} /> Export
                                            </button>
                                        </div>

                                        {/* Desktop Table */}
                                        <div className="hidden md:block overflow-x-auto border border-gray-100 rounded-2xl">
                                            <table className="w-full text-left">
                                                <thead className="bg-gray-50 text-gray-600 uppercase text-[10px] font-black tracking-widest border-b border-gray-100">
                                                    <tr>
                                                        <th className="p-4">Metric</th>
                                                        <th className="p-4 text-center">Type</th>
                                                        <th className="p-4 text-right">Amount</th>
                                                        <th className="p-4">Description</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50 font-bold">
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-lg text-slate-800">Total Revenue</td>
                                                        <td className="p-4 text-center"><span className="bg-emerald-50 text-emerald-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">INCOME</span></td>
                                                        <td className="p-4 text-right text-lg font-black text-emerald-600">+{totalRevenue.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Total completed orders value for this period</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-md text-slate-600 pl-8 flex items-center gap-2"><div className="w-1.5 h-4 bg-orange-400 rounded-full"></div> Food Revenue</td>
                                                        <td className="p-4 text-center"><span className="bg-orange-50 text-orange-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">BREAKDOWN</span></td>
                                                        <td className="p-4 text-right text-md font-bold text-orange-500">{foodRevenue.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Portion from Food items</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-md text-slate-600 pl-8 flex items-center gap-2"><div className="w-1.5 h-4 bg-blue-400 rounded-full"></div> Drinks Revenue</td>
                                                        <td className="p-4 text-center"><span className="bg-blue-50 text-blue-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">BREAKDOWN</span></td>
                                                        <td className="p-4 text-right text-md font-bold text-blue-500">{drinksRevenue.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Portion from Drinks items</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-lg text-slate-800 flex items-center justify-between">
                                                            Operational Expenses
                                                        </td>
                                                        <td className="p-4 text-center"><span className="bg-red-50 text-red-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">EXPENSE</span></td>
                                                        <td className="p-4 text-right text-lg font-black text-red-600">-{totalOperationalExpenses.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Rent, Utilities, and other running costs</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-lg text-slate-800 flex items-center justify-between">
                                                            Period Investment (Stock)
                                                        </td>
                                                        <td className="p-4 text-center"><span className="bg-red-50 text-red-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">EXPENSE</span></td>
                                                        <td className="p-4 text-right text-lg font-black text-red-600">-{periodInvestment.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Restocks + Historical bulk purchases</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-lg text-slate-800">Period Net Profit</td>
                                                        <td className="p-4 text-center"><span className="bg-blue-50 text-blue-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">PROFIT</span></td>
                                                        <td className={`p-4 text-right text-lg font-black ${periodProfit >= 0 ? "text-blue-600" : "text-red-600"}`}>{periodProfit.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Revenue - Total Expenses (Stock + OpEx)</td>
                                                    </tr>
                                                    <tr className="hover:bg-gray-50/50 transition-colors">
                                                        <td className="p-4 text-lg text-slate-800">Lifetime Investment</td>
                                                        <td className="p-4 text-center"><span className="bg-red-50 text-red-600 py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">GLOBAL</span></td>
                                                        <td className="p-4 text-right text-lg font-black text-red-600">-{lifetimeInvestment.toLocaleString()} ETB</td>
                                                        <td className="p-4 text-gray-400 text-xs font-medium">Total investment from day one</td>
                                                    </tr>
                                                    <tr className="bg-slate-900 text-white">
                                                        <td className="p-6 text-xl font-black">LIFETIME NET WORTH (Profit)</td>
                                                        <td className="p-6 text-center"><span className="bg-white/20 text-white py-1 px-3 rounded-lg text-[9px] font-black uppercase tracking-widest">GLOBAL</span></td>
                                                        <td className={`p-6 text-right text-3xl font-black ${lifetimeNetWorth >= 0 ? "text-emerald-400" : "text-red-400"}`}>{lifetimeNetWorth.toLocaleString()} <span className="text-sm">ETB</span></td>
                                                        <td className="p-6 text-white/50 text-sm font-medium italic">All time balance sheet</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Cards */}
                                        <div className="md:hidden space-y-4">
                                            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest">Income</span>
                                                    <span className="text-[10px] font-bold text-emerald-600/60 uppercase">Total Revenue</span>
                                                </div>
                                                <p className="text-2xl font-black text-emerald-700">+{totalRevenue.toLocaleString()} <span className="text-xs">ETB</span></p>
                                            </div>
                                            <div className="p-4 rounded-2xl bg-red-50 border border-red-100">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[10px] font-black text-red-600 uppercase tracking-widest">Expense</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[10px] font-bold text-red-600/60 uppercase">Operational Expenses</span>
                                                    </div>
                                                </div>
                                                <p className="text-2xl font-black text-red-700">-{totalOperationalExpenses.toLocaleString()} <span className="text-xs">ETB</span></p>
                                            </div>
                                            <div className="p-4 rounded-2xl bg-red-50 border border-red-100">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[10px] font-black text-red-600 uppercase tracking-widest">Expense</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[10px] font-bold text-red-600/60 uppercase">Period Investment (Stock)</span>
                                                    </div>
                                                </div>
                                                <p className="text-2xl font-black text-red-700">-{periodInvestment.toLocaleString()} <span className="text-xs">ETB</span></p>
                                            </div>
                                            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Profit</span>
                                                    <span className="text-[10px] font-bold text-blue-600/60 uppercase">Period Profit</span>
                                                </div>
                                                <p className={`text-2xl font-black ${periodProfit >= 0 ? "text-blue-700" : "text-red-700"}`}>{periodProfit.toLocaleString()} <span className="text-xs">ETB</span></p>
                                            </div>
                                            <div className="p-4 rounded-2xl bg-orange-50 border border-orange-100">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[10px] font-black text-orange-600 uppercase tracking-widest">Global Expense</span>
                                                    <span className="text-[10px] font-bold text-orange-600/60 uppercase">Lifetime Investment</span>
                                                </div>
                                                <p className="text-2xl font-black text-orange-700">-{lifetimeInvestment.toLocaleString()} <span className="text-xs">ETB</span></p>
                                            </div>
                                            <div className="p-6 rounded-2xl bg-slate-900 text-white shadow-xl">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-[10px] font-black text-white/50 uppercase tracking-widest">Lifetime Balance</span>
                                                    <span className="bg-white/20 px-2 py-0.5 rounded text-[9px] font-black uppercase">Net Worth</span>
                                                </div>
                                                <p className={`text-4xl font-black ${lifetimeNetWorth >= 0 ? "text-emerald-400" : "text-red-400"}`}>{lifetimeNetWorth.toLocaleString()} <span className="text-lg">ETB</span></p>
                                                <p className="text-white/40 text-[10px] mt-4 font-medium italic">Cumulative revenue minus all physical investment costs.</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ── ORDER HISTORY ── */}
                                {activeSlide === 1 && (
                                    <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-gray-200 space-y-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 bg-[#D2691E] rounded-full flex items-center justify-center text-white">
                                                    <ShoppingCart size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-black text-slate-800">Order History</h2>
                                                    <p className="text-xs text-gray-400 uppercase tracking-widest font-bold">{filteredOrders.length} Orders · {timeRange}</p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                                <button onClick={() => exportCategoryCSV('Food')} className="flex items-center gap-2 text-emerald-600 hover:text-emerald-800 font-bold text-[10px] sm:text-xs transition-all bg-emerald-50 px-2 sm:px-3 py-1.5 rounded-lg border border-emerald-100 shadow-sm active:scale-95">
                                                    <Download size={12} className="sm:w-3.5 sm:h-3.5" /> Food CSV
                                                </button>
                                                <button onClick={() => exportCategoryCSV('Drinks')} className="flex items-center gap-2 text-blue-600 hover:text-blue-800 font-bold text-[10px] sm:text-xs transition-all bg-blue-50 px-2 sm:px-3 py-1.5 rounded-lg border border-blue-100 shadow-sm active:scale-95">
                                                    <Download size={12} className="sm:w-3.5 sm:h-3.5" /> Drinks CSV
                                                </button>
                                                <button onClick={exportAllToCSV} className="flex items-center gap-2 text-slate-600 hover:text-slate-800 font-bold text-[10px] sm:text-xs transition-all bg-slate-50 px-2 sm:px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm active:scale-95 ml-auto sm:ml-0">
                                                    <Download size={12} className="sm:w-3.5 sm:h-3.5" /> All CSV
                                                </button>
                                            </div>
                                        </div>

                                        {/* Sub Tabs for Order History */}
                                        <div className="flex bg-gray-100 p-1 rounded-xl w-full sm:w-max">
                                            {['All', 'Food', 'Drinks'].map((tab) => (
                                                <button
                                                    key={tab}
                                                    onClick={() => setOrderHistoryTab(tab as any)}
                                                    className={`flex-1 sm:flex-none px-6 py-2 rounded-lg text-xs font-black uppercase transition-all whitespace-nowrap ${orderHistoryTab === tab ? "bg-white text-slate-800 shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                                                >
                                                    {tab} Orders
                                                </button>
                                            ))}
                                        </div>

                                        <div className="hidden lg:block max-h-[560px] overflow-y-auto border border-gray-200 rounded-2xl">
                                            <table className="w-full text-left">
                                                <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-black tracking-widest sticky top-0 z-10">
                                                    <tr>
                                                        <th className="p-4">Item Names</th>
                                                        <th className="p-4 text-center">Table</th>
                                                        <th className="p-4 text-center">Qty</th>
                                                        {orderHistoryTab !== 'Drinks' && <th className="p-4 text-right text-orange-600 font-bold">Food</th>}
                                                        {orderHistoryTab !== 'Food' && <th className="p-4 text-right text-blue-600 font-bold">Drinks</th>}
                                                        <th className="p-4 text-right font-black">Total Payment</th>
                                                        <th className="p-4 text-center">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50 font-bold text-sm">
                                                    {filteredOrders
                                                        .filter(order => {
                                                            if (orderHistoryTab === 'All') return true;
                                                            return order.items.some((i: any) => i.mainCategory === orderHistoryTab);
                                                        })
                                                        .length === 0 ? (
                                                        <tr><td colSpan={orderHistoryTab === 'All' ? 7 : 6} className="p-8 text-center text-gray-400 italic font-medium">No {orderHistoryTab.toLowerCase()} orders found for this period.</td></tr>
                                                    ) : (
                                                        filteredOrders
                                                            .filter(order => {
                                                                if (orderHistoryTab === 'All') return true;
                                                                return order.items.some((i: any) => i.mainCategory === orderHistoryTab);
                                                            })
                                                            .map((order) => {
                                                                // If Tab is Food or Drinks, ONLY show items of that category
                                                                const displayItems = orderHistoryTab === 'All'
                                                                    ? order.items
                                                                    : order.items.filter((i: any) => i.mainCategory === orderHistoryTab)

                                                                const itemNames = displayItems.map((i: any) => i.name).join(", ")
                                                                const totalQty = displayItems.reduce((acc: number, i: any) => acc + (i.quantity || 0), 0)
                                                                const orderFoodRev = displayItems.filter((i: any) => i.mainCategory === 'Food').reduce((s: number, i: any) => s + ((i.price || 0) * (i.quantity || 0)), 0)
                                                                const orderDrinksRev = displayItems.filter((i: any) => i.mainCategory === 'Drinks').reduce((s: number, i: any) => s + ((i.price || 0) * (i.quantity || 0)), 0)
                                                                const rowTotalPayment = orderHistoryTab === 'All' ? order.totalAmount : (orderFoodRev + orderDrinksRev)

                                                                return (
                                                                    <tr key={order._id} className="hover:bg-gray-50 transition-colors">
                                                                        <td className="p-4 text-slate-800 w-1/3 min-w-[250px]">
                                                                            <div className="leading-relaxed whitespace-pre-wrap">{itemNames}</div>
                                                                            <div className="text-[10px] text-gray-400 font-medium mt-1">{new Date(order.createdAt).toLocaleString()}</div>
                                                                        </td>
                                                                        <td className="p-4 text-center text-gray-500 whitespace-nowrap">{order.tableNumber ? `T-${order.tableNumber}` : "Takeaway"}</td>
                                                                        <td className="p-4 text-center text-emerald-600">{totalQty} units</td>
                                                                        {orderHistoryTab !== 'Drinks' && <td className="p-4 text-right text-orange-500 font-bold">{orderFoodRev > 0 ? orderFoodRev.toLocaleString() : "-"}</td>}
                                                                        {orderHistoryTab !== 'Food' && <td className="p-4 text-right text-blue-500 font-bold">{orderDrinksRev > 0 ? orderDrinksRev.toLocaleString() : "-"}</td>}
                                                                        <td className="p-4 text-right">
                                                                            <div className="font-black text-slate-800">{rowTotalPayment.toLocaleString()} Br</div>
                                                                            <div className="text-[9px] text-gray-400 font-black uppercase tracking-tight">{order.paymentMethod || "CASH"}</div>
                                                                        </td>
                                                                        <td className="p-4 text-center uppercase tracking-widest text-[9px]">
                                                                            <span className={`px-2 py-1 rounded-lg font-black ${order.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : order.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>{order.status}</span>
                                                                        </td>
                                                                    </tr>
                                                                )
                                                            })
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Order Cards */}
                                        <div className="lg:hidden space-y-3">
                                            {filteredOrders
                                                .filter(order => {
                                                    if (orderHistoryTab === 'All') return true;
                                                    return order.items.some((i: any) => i.mainCategory === orderHistoryTab);
                                                })
                                                .length === 0 ? (
                                                <div className="p-8 text-center text-gray-400 italic font-medium">No orders found.</div>
                                            ) : (
                                                filteredOrders
                                                    .filter(order => {
                                                        if (orderHistoryTab === 'All') return true;
                                                        return order.items.some((i: any) => i.mainCategory === orderHistoryTab);
                                                    })
                                                    .slice(0, 50).map((order) => {
                                                        const displayItems = orderHistoryTab === 'All'
                                                            ? order.items
                                                            : order.items.filter((i: any) => i.mainCategory === orderHistoryTab)

                                                        const itemNames = displayItems.map((i: any) => i.name).join(", ")
                                                        const orderFoodRev = displayItems.filter((i: any) => i.mainCategory === 'Food').reduce((s: number, i: any) => s + ((i.price || 0) * (i.quantity || 0)), 0)
                                                        const orderDrinksRev = displayItems.filter((i: any) => i.mainCategory === 'Drinks').reduce((s: number, i: any) => s + ((i.price || 0) * (i.quantity || 0)), 0)
                                                        const rowTotalPayment = orderHistoryTab === 'All' ? order.totalAmount : (orderFoodRev + orderDrinksRev)

                                                        return (
                                                            <div key={order._id} className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
                                                                <div className="flex justify-between items-start mb-2">
                                                                    <div className="flex flex-col">
                                                                        <span className="font-black text-slate-800 line-clamp-1">{itemNames}</span>
                                                                        <span className="text-[10px] font-mono text-gray-400">#{order._id.slice(-6)} · {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                    </div>
                                                                    <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${order.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{order.status}</span>
                                                                </div>
                                                                <div className="flex justify-between items-end mt-4">
                                                                    <div className="flex items-center gap-2">
                                                                        {order.batchNumber && <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-[9px] font-black uppercase">Batch #{order.batchNumber}</span>}
                                                                        {order.tableNumber && <span className="bg-white border border-gray-200 px-2 py-1 rounded text-[10px] font-black text-gray-600">{order.tableNumber}</span>}
                                                                        <span className="text-[10px] font-bold text-gray-400">{displayItems.reduce((s: any, i: any) => s + (i.quantity || 0), 0)} ITEMS</span>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <span className="text-lg font-black text-[#8B4513]">{rowTotalPayment.toLocaleString()} <span className="text-[10px] text-gray-400 uppercase">{order.paymentMethod || "CASH"}</span></span>
                                                                        {orderHistoryTab === 'All' && (
                                                                            <div className="flex justify-end gap-1.5 mt-0.5">
                                                                                {orderFoodRev > 0 && <span className="text-[9px] text-orange-600 font-bold uppercase tracking-tighter bg-orange-100/50 px-1.5 py-0.5 rounded">Food: {orderFoodRev.toLocaleString()}</span>}
                                                                                {orderDrinksRev > 0 && <span className="text-[9px] text-blue-600 font-bold uppercase tracking-tighter bg-blue-100/50 px-1.5 py-0.5 rounded">Drinks: {orderDrinksRev.toLocaleString()}</span>}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )
                                                    })
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* ── INVENTORY INVESTMENT ── */}
                                {activeSlide === 2 && (
                                    <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-gray-200 space-y-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 bg-purple-600 rounded-full flex items-center justify-center text-white">
                                                    <Clock size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-black text-slate-800">Inventory Investment Details</h2>
                                                    {stockUsageData && (
                                                        <p className="text-xs text-red-500 font-bold flex items-center gap-1">
                                                            <AlertTriangle size={11} /> {stockUsageData.summary.lowStockItemsCount} Low Stock items
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                            <button onClick={exportInventoryReport} className="flex items-center gap-2 text-purple-600 hover:text-purple-800 font-bold text-sm transition-colors">
                                                <Download size={16} /> Export
                                            </button>
                                        </div>

                                        <div className="flex gap-3">
                                            <input
                                                type="text"
                                                placeholder="Search items..."
                                                value={inventorySearchTerm}
                                                onChange={(e) => setInventorySearchTerm(e.target.value)}
                                                className="flex-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                            />
                                        </div>

                                        <div className="hidden lg:block max-h-[560px] overflow-y-auto border border-gray-200 rounded-2xl">
                                            <table className="w-full text-left">
                                                <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-black tracking-widest sticky top-0 z-10">
                                                    <tr>
                                                        <th className="p-4">Item Name</th>
                                                        <th className="p-4 text-center text-orange-600">Sell Price</th>
                                                        <th className="p-4 text-center">Remains</th>

                                                        <th className="p-4 text-center text-green-600">Total Inv.</th>
                                                        <th className="p-4 text-center text-red-500">Usage</th>
                                                        <th className="p-4 text-right text-blue-600">Potential</th>
                                                        <th className="p-4 text-center">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50 font-bold text-sm">
                                                    {(stockUsageData?.stockAnalysis || stockItems || [])
                                                        .filter((item: any) => (item.openingStock > 0 || item.transferred > 0 || item.closingStock > 0 || item.consumed > 0 || item.quantity > 0) && (item.name.toLowerCase().includes(inventorySearchTerm.toLowerCase()) || item.category.toLowerCase().includes(inventorySearchTerm.toLowerCase())))
                                                        .map((item: any, idx: number) => {
                                                            const costPrice = item.weightedAvgCost ?? item.averagePurchasePrice ?? 0
                                                            const sellingPrice = item.currentUnitCost ?? item.unitCost ?? 0
                                                            const closingQuantity = item.closingStock ?? item.quantity ?? 0
                                                            const consumedCount = item.consumed ?? 0
                                                            const adjustments = item.adjustments ?? 0
                                                            const totalHandled = (item.openingStock ?? 0) + (item.transferred ?? 0) + adjustments
                                                            const remains = closingQuantity
                                                            const totalPurchaseValue = item.transferredValue ?? (totalHandled * costPrice)
                                                            const isLow = item.isLowStock || (remains <= (item.minLimit || 5))
                                                            const potentialRevenue = remains * sellingPrice
                                                            const consumedQuantity = consumedCount
                                                            return (
                                                                <tr key={idx} className={`hover:bg-gray-50 transition-colors ${isLow ? 'bg-red-50/30' : ''}`}>
                                                                    <td className="p-4">
                                                                        <p className="font-black text-slate-800">{item.name}</p>
                                                                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-0.5">{item.category}</p>
                                                                    </td>
                                                                    <td className="p-4 text-center text-orange-600">{Math.round(sellingPrice).toLocaleString()} <span className="text-[10px]">Br</span></td>
                                                                    <td className="p-4 text-center">
                                                                        <p className={`text-sm ${isLow ? 'text-red-600' : 'text-slate-800'}`}>{remains.toFixed(2)} <span className="text-[10px] text-gray-400">{item.unit}</span></p>
                                                                    </td>

                                                                    <td className="p-4 text-center text-green-600">
                                                                        {totalPurchaseValue.toLocaleString()} <span className="text-[10px]">Br</span>
                                                                        <div className="text-[9px] text-gray-400 font-medium">@{Math.round(costPrice)} avg</div>
                                                                        <div className="text-[9px] text-gray-500 font-normal">
                                                                            ({(item.openingStock || 0).toFixed(1)} start + {(item.transferred || 0).toFixed(1)} add)
                                                                        </div>
                                                                    </td>
                                                                    <td className="p-4 text-center text-red-400">
                                                                        <span>{consumedCount.toFixed(2)} <span className="text-[10px] uppercase font-black tracking-tighter">{item.unit}</span></span>
                                                                        {adjustments !== 0 && (
                                                                            <div className="text-[8px] text-orange-400 font-bold uppercase">
                                                                                {adjustments > 0 ? '+' : ''}{adjustments.toFixed(2)} adj
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                    <td className="p-4 text-right text-blue-600">{potentialRevenue.toLocaleString()} <span className="text-[10px]">Br</span></td>
                                                                    <td className="p-4 text-center"><span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${isLow ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>{isLow ? 'LOW' : 'OK'}</span></td>
                                                                </tr>
                                                            )
                                                        })}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Inventory Cards */}
                                        <div className="lg:hidden space-y-4">
                                            {(stockUsageData?.stockAnalysis || stockItems || [])
                                                .filter((item: any) => (item.openingStock > 0 || item.transferred > 0 || item.closingStock > 0 || item.consumed > 0 || item.quantity > 0) && (item.name.toLowerCase().includes(inventorySearchTerm.toLowerCase()) || item.category.toLowerCase().includes(inventorySearchTerm.toLowerCase())))
                                                .map((item: any, idx: number) => {
                                                    const closingQuantity = item.closingStock ?? item.quantity ?? 0
                                                    const consumedCount = item.consumed ?? 0
                                                    const remains = closingQuantity
                                                    const isLow = item.isLowStock || (remains <= (item.minLimit || 5))
                                                    const sellingPrice = item.currentUnitCost ?? item.unitCost ?? 0
                                                    const potentialRevenue = remains * sellingPrice
                                                    return (
                                                        <div key={idx} className={`p-4 rounded-2xl border ${isLow ? 'bg-red-50 border-red-100' : 'bg-gray-50 border-gray-100'}`}>
                                                            <div className="flex justify-between items-start mb-3">
                                                                <div>
                                                                    <p className="font-black text-slate-800 text-lg leading-tight">{item.name}</p>
                                                                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-widest mt-1">{item.category}</p>
                                                                </div>
                                                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${isLow ? 'bg-red-500 text-white shadow-lg shadow-red-200' : 'bg-emerald-500 text-white shadow-lg shadow-emerald-200'}`}>{isLow ? 'Low Stock' : 'Healthy'}</span>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-4 mt-4">
                                                                <div className="bg-white p-3 rounded-xl border border-gray-100">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Stock Remains</p>
                                                                    <p className={`text-xl font-black ${isLow ? 'text-red-600' : 'text-slate-800'}`}>{remains} <span className="text-xs text-gray-400 uppercase">{item.unit}</span></p>
                                                                </div>
                                                                <div className="bg-white p-3 rounded-xl border border-gray-100">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Usage Count</p>
                                                                    <p className="text-xl font-black text-slate-800">
                                                                        <span>{consumedCount.toFixed(2)} <span className="text-xs text-gray-400 uppercase">{item.unit}</span></span>
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-100">
                                                                <div>
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Potential Revenue</p>
                                                                    <p className="text-lg font-black text-blue-600">{potentialRevenue.toLocaleString()} Br</p>
                                                                </div>
                                                                <div className="text-right">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Unit Price</p>
                                                                    <p className="text-lg font-black text-orange-600">{sellingPrice.toLocaleString()} Br</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                        </div>
                                    </div>
                                )}

                                {/* ── STORE INVESTMENT ── */}
                                {activeSlide === 3 && (
                                    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 space-y-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 bg-orange-600 rounded-full flex items-center justify-center text-white">
                                                    <Package size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-black text-slate-800">Store Investment Details</h2>
                                                    <p className="text-xs text-gray-400 uppercase tracking-widest font-bold">Bulk inventory overview</p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="hidden lg:block max-h-[560px] overflow-y-auto border border-gray-200 rounded-2xl">
                                            <table className="w-full text-left">
                                                <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-black tracking-widest sticky top-0 z-10">
                                                    <tr>
                                                        <th className="p-4">Item Name</th>
                                                        <th className="p-4 text-center text-orange-600">Unit Cost</th>
                                                        <th className="p-4 text-center">In Store</th>
                                                        <th className="p-4 text-center text-green-600">Total Inv.</th>
                                                        <th className="p-4 text-center text-red-500">Transferred</th>
                                                        <th className="p-4 text-center">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50 font-bold text-sm">
                                                    {(stockUsageData?.stockAnalysis || stockItems || [])
                                                        .filter((item: any) => (item.storeQuantity || 0) > 0 || (item.purchased || 0) > 0 || (item.totalPurchased || 0) > 0 || (item.storeOpeningStock || 0) > 0)
                                                        .map((item: any, idx: number) => {
                                                            // Use purchaseCost (unit purchase cost) for store valuation, fallback to averagePurchasePrice
                                                            const unitCost = item.purchaseCost || item.averagePurchasePrice || 0
                                                            const remains = item.storeQuantity ?? 0
                                                            const transferredCount = item.transferred ?? 0
                                                            // Store value = quantity in store × purchase cost per unit
                                                            const totalPurchaseValue = item.storeClosingValue ?? (remains * unitCost)
                                                            const isLow = remains === 0 // Only show warning when store is completely empty
                                                            return (
                                                                <tr key={idx} className={`hover:bg-gray-50 transition-colors ${isLow ? 'bg-red-50/30' : ''}`}>
                                                                    <td className="p-4">
                                                                        <p className="font-black text-slate-800">{item.name}</p>
                                                                        <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-0.5">{item.category}</p>
                                                                    </td>
                                                                    <td className="p-4 text-center text-orange-600">{unitCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span className="text-[10px]">Br</span></td>
                                                                    <td className="p-4 text-center"><p className={`text-sm ${isLow ? 'text-red-600' : 'text-slate-800'}`}>{remains} <span className="text-[10px] text-gray-400">{item.unit}</span></p></td>
                                                                    <td className="p-4 text-center text-green-600">{totalPurchaseValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span className="text-[10px]">Br</span></td>
                                                                    <td className="p-4 text-center text-red-400">{transferredCount} <span className="text-[10px] uppercase font-black tracking-tighter">Moved</span></td>
                                                                    <td className="p-4 text-center"><span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${isLow ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>{isLow ? 'LOW' : 'OK'}</span></td>
                                                                </tr>
                                                            )
                                                        })}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Store Cards */}
                                        <div className="lg:hidden space-y-4">
                                            {(stockUsageData?.stockAnalysis || stockItems || [])
                                                .filter((item: any) => (item.storeQuantity || 0) > 0 || (item.purchased || 0) > 0 || (item.totalPurchased || 0) > 0 || (item.storeOpeningStock || 0) > 0)
                                                .map((item: any, idx: number) => {
                                                    // Use purchaseCost (unit purchase cost) for store valuation, fallback to averagePurchasePrice
                                                    const unitCost = item.purchaseCost || item.averagePurchasePrice || 0
                                                    const remains = item.storeQuantity ?? 0
                                                    const transferredCount = item.transferred ?? 0
                                                    // Store value = quantity in store × purchase cost per unit
                                                    const totalPurchaseValue = item.storeClosingValue ?? (remains * unitCost)
                                                    const isLow = remains === 0 // Only show warning when store is completely empty
                                                    return (
                                                        <div key={idx} className={`p-4 rounded-2xl border ${isLow ? 'bg-red-50 border-red-100' : 'bg-gray-50 border-gray-100'}`}>
                                                            <div className="flex justify-between items-start mb-3">
                                                                <div>
                                                                    <p className="font-black text-slate-800 text-lg leading-tight">{item.name}</p>
                                                                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-widest mt-1">{item.category}</p>
                                                                </div>
                                                                <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${isLow ? 'bg-red-500 text-white shadow-lg shadow-red-200' : 'bg-emerald-500 text-white shadow-lg shadow-emerald-200'}`}>{isLow ? 'Low Stock' : 'Healthy'}</span>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-4 mt-4">
                                                                <div className="bg-white p-3 rounded-xl border border-gray-100">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Store Remains</p>
                                                                    <p className={`text-xl font-black ${isLow ? 'text-red-600' : 'text-slate-800'}`}>{remains} <span className="text-xs text-gray-400 uppercase">{item.unit}</span></p>
                                                                </div>
                                                                <div className="bg-white p-3 rounded-xl border border-gray-100">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Moved to Stock</p>
                                                                    <p className="text-xl font-black text-slate-800">{transferredCount} <span className="text-xs text-gray-400 uppercase">Moved</span></p>
                                                                </div>
                                                            </div>
                                                            <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-100">
                                                                <div>
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Total Inv</p>
                                                                    <p className="text-lg font-black text-green-600">{totalPurchaseValue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Br</p>
                                                                </div>
                                                                <div className="text-right">
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Unit Cost</p>
                                                                    <p className="text-lg font-black text-orange-600">{unitCost.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} Br</p>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                        </div>
                                    </div>
                                )}

                                {/* ── MENU ITEM SALES ── */}
                                {activeSlide === 4 && (
                                    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 flex flex-col min-h-0 h-full space-y-6">
                                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 bg-emerald-500 rounded-full flex items-center justify-center text-white">
                                                    <ShoppingCart size={20} />
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-black text-slate-800">Menu Item Sales</h2>
                                                    <div className="flex gap-2">
                                                        <div className="flex bg-gray-100 p-1 rounded-xl mt-1">
                                                            {['Food', 'Drinks'].map((tab) => (
                                                                <button
                                                                    key={tab}
                                                                    onClick={() => setMenuSalesTab(tab as any)}
                                                                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase transition-all ${menuSalesTab === tab ? "bg-[#8B4513] text-white shadow-sm" : "text-gray-500 hover:text-gray-900"}`}
                                                                >
                                                                    {tab}
                                                                </button>
                                                            ))}
                                                        </div>
                                                        <button
                                                            onClick={() => exportMenuSalesCSV(menuSalesTab)}
                                                            className="flex items-center gap-1.5 px-3 py-1 rounded-xl mt-1 bg-emerald-50 text-emerald-600 border border-emerald-100 font-black text-[10px] uppercase hover:bg-emerald-100 transition-all"
                                                        >
                                                            <Download size={12} /> CSV
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="relative w-full sm:w-64">
                                                <input
                                                    type="text"
                                                    placeholder="Search menu items..."
                                                    value={menuSearchTerm}
                                                    onChange={(e) => setMenuSearchTerm(e.target.value)}
                                                    className="pl-4 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all w-full"
                                                />
                                            </div>
                                        </div>

                                        <div className="hidden lg:block overflow-y-auto border border-gray-200 rounded-2xl flex-1 custom-scrollbar max-h-[560px]">
                                            <table className="w-full text-left relative text-sm">
                                                <thead className="bg-gray-50 text-gray-500 uppercase text-[10px] font-black tracking-widest sticky top-0 z-10">
                                                    <tr>
                                                        <th className="p-4">Menu Item</th>
                                                        <th className="p-4 text-center text-emerald-600">Quantity Sold</th>
                                                        <th className="p-4 text-right">Revenue Generated</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50">
                                                    {menuItemSales
                                                        .filter((item) => item.mainCategory === menuSalesTab && item.name.toLowerCase().includes(menuSearchTerm.toLowerCase()))
                                                        .map((item, idx) => (
                                                            <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                                                <td className="p-4">
                                                                    <p className="font-black text-slate-800">{item.name}</p>
                                                                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mt-0.5">{item.category}</p>
                                                                </td>
                                                                <td className="p-4 text-center">
                                                                    <span className="text-lg font-black text-emerald-600">{item.quantity}</span>
                                                                    <span className="text-[10px] text-gray-400 ml-1 uppercase">Sold</span>
                                                                </td>
                                                                <td className="p-4 text-right">
                                                                    <span className="text-md font-bold text-slate-800">{item.revenue.toLocaleString()}</span>
                                                                    <span className="text-[10px] text-gray-400 ml-1">Br</span>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile View */}
                                        <div className="lg:hidden space-y-4 max-h-[600px] overflow-y-auto">
                                            {menuItemSales
                                                .filter((item) => item.mainCategory === menuSalesTab && item.name.toLowerCase().includes(menuSearchTerm.toLowerCase()))
                                                .map((item, idx) => (
                                                    <div key={idx} className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex justify-between items-center">
                                                        <div>
                                                            <p className="font-black text-slate-800 text-lg">{item.name}</p>
                                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-0.5">{item.category}</p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-xl font-black text-emerald-600">{item.quantity} <span className="text-[10px] text-gray-400 uppercase">Sold</span></p>
                                                            <p className="text-sm font-bold text-slate-600">{item.revenue.toLocaleString()} Br</p>
                                                        </div>
                                                    </div>
                                                ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                        </div>
                    </div>
                </div>
            </div>
        </ProtectedRoute>
    )
}
