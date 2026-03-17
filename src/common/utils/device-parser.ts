import { UAParser } from 'ua-parser-js';
import { Request } from 'express';

export interface ParsedDevice {
  deviceName: string;
  browserName: string;
  browserVersion: string;
  osName: string;
  osVersion: string;
  deviceType: string;
}

export function parseDevice(userAgent: string): ParsedDevice {
  const parser = new UAParser(userAgent);
  const browser = parser.getBrowser();
  const os = parser.getOS();
  const device = parser.getDevice();

  const browserName = browser.name ?? 'Naməlum brauzer';
  const browserVersion = browser.version ?? '';
  const osName = os.name ?? 'Naməlum OS';
  const osVersion = os.version ?? '';

  let deviceType = 'desktop';
  if (device.type === 'mobile') deviceType = 'mobile';
  else if (device.type === 'tablet') deviceType = 'tablet';

  const shortVersion = browserVersion.split('.')[0];
  const deviceName = `${browserName}${shortVersion ? ' ' + shortVersion : ''} · ${osName}`;

  return { deviceName, browserName, browserVersion, osName, osVersion, deviceType };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers['x-forwarded-for'];
  if (forwarded) {
    const ips = typeof forwarded === 'string' ? forwarded : forwarded[0];
    return ips.split(',')[0].trim();
  }
  return (request.socket?.remoteAddress ?? request.ip ?? '—').replace('::ffff:', '');
}
