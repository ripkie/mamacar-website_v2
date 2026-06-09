import { NextResponse } from "next/server";
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";

function normalizeDeviceId(value: unknown) {
  return String(value ?? "")
    .trim()
    .replaceAll(":", "")
    .replaceAll("-", "")
    .toUpperCase();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const deviceId = normalizeDeviceId(body.deviceId);
    const patientId = String(body.patientId ?? "").trim();

    if (!deviceId || !patientId) {
      return NextResponse.json(
        {
          success: false,
          message: "deviceId dan patientId wajib diisi.",
        },
        { status: 400 },
      );
    }

    const deviceRef = doc(db, "devices", deviceId);
    const patientRef = doc(db, "patients", patientId);

    const [deviceSnap, patientSnap] = await Promise.all([
      getDoc(deviceRef),
      getDoc(patientRef),
    ]);

    if (!deviceSnap.exists()) {
      return NextResponse.json(
        {
          success: false,
          message: "Device tidak ditemukan.",
        },
        { status: 404 },
      );
    }

    if (!patientSnap.exists()) {
      return NextResponse.json(
        {
          success: false,
          message: "Pasien tidak ditemukan.",
        },
        { status: 404 },
      );
    }

    const device = deviceSnap.data();
    const patient = patientSnap.data();

    if (device.status === "in_use" || device.sessionStatus === "active") {
      return NextResponse.json(
        {
          success: false,
          message: "Device sedang dalam pemeriksaan aktif dan tidak bisa dipindah pasien.",
        },
        { status: 409 },
      );
    }

    const patientName = String(patient.patientName ?? patient.name ?? "-");

    /**
     * Set Aktif tidak membuat session.
     * Set Aktif hanya mengikat pasien ke device secara atomic.
     * Session baru dibuat saat nurse klik Mulai Pemeriksaan.
     */
    const batch = writeBatch(db);

    batch.update(deviceRef, {
      status: "available",
      sessionStatus: "idle",
      currentSessionId: null,
      currentPatientId: patientId,
      currentPatientName: patientName,
      updatedAt: serverTimestamp(),
    });

    batch.update(patientRef, {
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: "Pasien berhasil diset aktif ke device.",
      device: {
        deviceId,
        status: "available",
        sessionStatus: "idle",
        currentSessionId: null,
        currentPatientId: patientId,
        currentPatientName: patientName,
      },
    });
  } catch (error) {
    console.error("POST /api/patients/set-active error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal server error saat set pasien aktif.",
      },
      { status: 500 },
    );
  }
}
