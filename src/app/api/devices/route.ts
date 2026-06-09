import { NextRequest, NextResponse } from "next/server";
import { doc, getDoc } from "firebase/firestore";

import { db } from "@/lib/firebase/client";

function normalizeDeviceId(value: string | null) {
  return String(value ?? "")
    .trim()
    .replaceAll(":", "")
    .replaceAll("-", "")
    .toUpperCase();
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const deviceId = normalizeDeviceId(searchParams.get("deviceId"));

    if (!deviceId) {
      return NextResponse.json(
        {
          message: "deviceId wajib diisi.",
        },
        { status: 400 },
      );
    }

    const deviceRef = doc(db, "devices", deviceId);
    const deviceSnap = await getDoc(deviceRef);

    if (!deviceSnap.exists()) {
      return NextResponse.json(
        {
          deviceId,
          status: "offline",
          sessionStatus: "idle",
        },
        { status: 404 },
      );
    }

    const device = deviceSnap.data();

    /**
     * Response ini sengaja dibuat minimal untuk ESP32,
     * sesuai kontrak hardware.
     *
     * Jangan bungkus dengan { success, device } dan jangan kirim field teknis
     * seperti deviceName, batteryRaw, wifiStatus, lastSeenEpoch.
     */
    const response: {
      deviceId: string;
      status: string;
      sessionStatus: string;
      currentSessionId?: string | null;
      currentPatientId?: string | null;
      currentPatientName?: string | null;
    } = {
      deviceId: String(device.deviceId ?? deviceId),
      status: String(device.status ?? "available"),
      sessionStatus: String(device.sessionStatus ?? "idle"),
    };

    if (device.currentSessionId !== undefined) {
      response.currentSessionId = device.currentSessionId ?? null;
    }

    if (device.currentPatientId !== undefined) {
      response.currentPatientId = device.currentPatientId ?? null;
    }

    if (device.currentPatientName !== undefined) {
      response.currentPatientName = device.currentPatientName ?? null;
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error("GET /api/devices error:", error);

    return NextResponse.json(
      {
        message: "Internal server error.",
      },
      { status: 500 },
    );
  }
}
