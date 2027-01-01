import type { PendingFields } from "../lib/outbox"

export interface FuelLog extends PendingFields {
    id: string
    vehicleId: string
    date: string
    liters: number
    cost: number
    odometer: number
    isFullTank: boolean
    // Liters and cost aren't remembered (both are 0 then). Missing on offline copies saved by older versions.
    detailsUnknown?: boolean
    createdAt: string
}

export interface FuelLogRequest {
    date: string
    odometer: number
    liters: number
    cost: number
    isFullTank: boolean
    detailsUnknown: boolean
}

export interface FuelEconomyPoint {
    fuelLogId: string
    date: string
    kmPerLiter: number
}

export interface FuelEconomy {
    averageKmPerLiter: number | null   // null = not enough full tanks
    points: FuelEconomyPoint[]
}