import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import {
  getDeviceOrder,
  getKioskDeviceConfig,
  getKioskMenu,
  getKioskMenuConfig,
  getKioskSettings,
  createKioskPairingCode as issueKioskPairingCode,
  listKioskDevices,
  listKioskOrders,
  pairKioskDevice,
  revokeKioskDevice,
  updateKioskDevice,
  updateKioskFulfillment,
  updateKioskMenu,
  updateKioskSettings,
  updateProductModifiers,
} from '../services/kiosk.service.js';
import { createKioskSale } from '../services/operations.service.js';
import {
  KioskFulfillmentSchema,
  KioskMenuSchema,
  KioskModifiersSchema,
  KioskOrderSchema,
  KioskPairingCodeSchema,
  KioskPairSchema,
  KioskSettingsSchema,
  KioskDeviceUpdateSchema,
} from '../utils/kiosk.validation.js';
import { UUIDSchema } from '../utils/validation.js';

function staffContext(req: AuthRequest) {
  if (!req.staff) throw new AppError('Not authenticated', 401);
  return req.staff;
}

export const getKioskSettingsCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  res.json({ success: true, data: await getKioskSettings(staff.restaurantId) });
});

export const updateKioskSettingsCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const data = KioskSettingsSchema.parse(req.body);
  res.json({
    success: true,
    data: await updateKioskSettings(staff.restaurantId, staff.staffId, data),
  });
});

export const getKioskMenuConfigCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  res.json({ success: true, data: await getKioskMenuConfig(staff.restaurantId) });
});

export const updateKioskMenuCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const data = KioskMenuSchema.parse(req.body);
  res.json({
    success: true,
    data: await updateKioskMenu(staff.restaurantId, staff.staffId, data),
  });
});

export const updateProductModifiersCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const productId = UUIDSchema.parse(req.params.productId);
  const data = KioskModifiersSchema.parse(req.body);
  res.json({
    success: true,
    data: await updateProductModifiers(staff.restaurantId, staff.staffId, productId, data),
  });
});

export const listKioskDevicesCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  res.json({ success: true, data: await listKioskDevices(staff.restaurantId) });
});

export const createKioskPairingCodeCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const data = KioskPairingCodeSchema.parse(req.body || {});
  const deviceId = req.params.deviceId
    ? UUIDSchema.parse(req.params.deviceId)
    : data.device_id;
  res.status(201).json({
    success: true,
    data: await issueKioskPairingCode(staff.restaurantId, staff.staffId, deviceId),
  });
});

export const updateKioskDeviceCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const deviceId = UUIDSchema.parse(req.params.deviceId);
  const data = KioskDeviceUpdateSchema.parse(req.body);
  res.json({
    success: true,
    data: await updateKioskDevice(staff.restaurantId, staff.staffId, deviceId, data),
  });
});

export const revokeKioskDeviceCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const deviceId = UUIDSchema.parse(req.params.deviceId);
  await revokeKioskDevice(staff.restaurantId, staff.staffId, deviceId);
  res.status(204).end();
});

export const pairKioskDeviceCtrl = asyncHandler(async (req: Request, res: Response) => {
  const data = KioskPairSchema.parse(req.body);
  const result = await pairKioskDevice({
    ...data,
    ip: req.ip || req.socket.remoteAddress || 'unknown',
  });
  res.cookie('kiosk_session', result.credential, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/kiosk/device',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  res.status(201).json({
    success: true,
    data: {
      device: result.device,
      credential_expires_in_seconds: 30 * 24 * 60 * 60,
    },
  });
});

export const unpairKioskDeviceCtrl = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie('kiosk_session', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/kiosk/device',
  });
  res.status(204).end();
});

export const getKioskDeviceConfigCtrl = asyncHandler(async (req: Request, res: Response) => {
  const device = req.kioskDevice;
  if (!device) throw new AppError('Kiosk device authentication required', 401);
  res.json({ success: true, data: await getKioskDeviceConfig(device.id, device.restaurantId) });
});

export const getKioskMenuCtrl = asyncHandler(async (req: Request, res: Response) => {
  const device = req.kioskDevice;
  if (!device) throw new AppError('Kiosk device authentication required', 401);
  res.json({ success: true, data: await getKioskMenu(device.restaurantId) });
});

export const createKioskOrderCtrl = asyncHandler(async (req: Request, res: Response) => {
  const device = req.kioskDevice;
  if (!device) throw new AppError('Kiosk device authentication required', 401);
  const idempotencyKey = UUIDSchema.safeParse(req.get('Idempotency-Key'));
  if (!idempotencyKey.success) throw new AppError('A valid Idempotency-Key header is required', 400);
  const data = KioskOrderSchema.parse(req.body);
  const result = await createKioskSale({
    restaurantId: device.restaurantId,
    deviceId: device.id,
    idempotencyKey: idempotencyKey.data,
    lines: data.lines,
  });
  res.status(result.replayed ? 200 : 201).json({ success: true, data: result.sale });
});

export const getKioskDeviceOrderCtrl = asyncHandler(async (req: Request, res: Response) => {
  const device = req.kioskDevice;
  if (!device) throw new AppError('Kiosk device authentication required', 401);
  const saleId = UUIDSchema.parse(req.params.saleId);
  res.json({
    success: true,
    data: await getDeviceOrder(device.id, device.restaurantId, saleId),
  });
});

export const listKioskOrdersCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  res.json({ success: true, data: await listKioskOrders(staff.restaurantId) });
});

export const updateKioskFulfillmentCtrl = asyncHandler(async (req: AuthRequest, res: Response) => {
  const staff = staffContext(req);
  const saleId = UUIDSchema.parse(req.params.saleId);
  const { status } = KioskFulfillmentSchema.parse(req.body);
  res.json({
    success: true,
    data: await updateKioskFulfillment(staff.restaurantId, staff.staffId, saleId, status),
  });
});
