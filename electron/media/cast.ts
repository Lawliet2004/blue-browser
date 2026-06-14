/**
 * Cast / Media Router service.
 *
 * Discovers Chromecast-compatible devices on the local network via true mDNS
 * (DNS-SD) and provides basic DIAL / Cast app-launching support.
 */

import { EventEmitter } from 'node:events';
import net from 'node:net';
import dgram from 'node:dgram';
import tls from 'node:tls';

export interface CastDevice {
  id: string;
  name: string;
  host: string;
  port: number;
  type: 'chromecast' | 'dial';
  /** e.g. "Chromecast Ultra", "Google Home Mini" */
  model?: string;
  /** Raw TXT records from mDNS */
  txt?: Record<string, string>;
}

export interface CastEvents {
  deviceFound: (device: CastDevice) => void;
  deviceLost: (device: CastDevice) => void;
  error: (err: Error) => void;
}

const SERVICE_TYPES = ['_googlecast._tcp.local', '_dial._tcp.local'];

export class CastService extends EventEmitter {
  private devices = new Map<string, CastDevice>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private isScanning = false;

  on<K extends keyof CastEvents>(event: K, listener: CastEvents[K]): this {
    return super.on(event, listener as (...args: any[]) => void);
  }

  emit<K extends keyof CastEvents>(event: K, ...args: Parameters<CastEvents[K]>): boolean {
    return super.emit(event, ...(args as any[]));
  }

  /** Start periodic mDNS discovery every 10 seconds. */
  start(interval = 10_000): void {
    this.discover();
    this.timer = setInterval(() => this.discover(), interval);
  }

  /** Stop discovery. */
  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Return the current device list. */
  getDevices(): CastDevice[] {
    return [...this.devices.values()];
  }

  /** Run mDNS resolution over UDP Multicast. */
  async discover(): Promise<CastDevice[]> {
    if (this.isScanning) return this.getDevices();
    this.isScanning = true;

    const discovered = new Map<string, CastDevice>();
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

    // Handle incoming multicast responses
    socket.on('message', (msg, rinfo) => {
      try {
        const records = parseDnsPacket(msg);
        if (!records) return;

        // Parse records to extract device info
        // Find PTR records matching our service types
        const ptrs = records.filter(r => r.type === 12); // Type 12 = PTR
        for (const ptr of ptrs) {
          const serviceInstance = readName(msg, ptr.rdataOffset)?.name;
          if (!serviceInstance) continue;

          // Find corresponding SRV and TXT records for this instance
          const srv = records.find(r => r.type === 33 && r.name === serviceInstance); // 33 = SRV
          const txtRecord = records.find(r => r.type === 16 && r.name === serviceInstance); // 16 = TXT

          if (srv) {
            const port = srv.rdata.readUInt16BE(4);
            const target = readName(msg, srv.rdataOffset + 6)?.name || rinfo.address;

            // Parse TXT records
            const txt: Record<string, string> = {};
            if (txtRecord) {
              let txtOffset = 0;
              while (txtOffset < txtRecord.rdata.length) {
                const len = txtRecord.rdata.readUInt8(txtOffset);
                if (len === 0 || txtOffset + 1 + len > txtRecord.rdata.length) break;
                const str = txtRecord.rdata.toString('ascii', txtOffset + 1, txtOffset + 1 + len);
                const eqIdx = str.indexOf('=');
                if (eqIdx > 0) {
                  txt[str.slice(0, eqIdx)] = str.slice(eqIdx + 1);
                } else {
                  txt[str] = '';
                }
                txtOffset += 1 + len;
              }
            }

            const deviceId = serviceInstance;
            const friendlyName = txt.fn || serviceInstance.replace(/\._(googlecast|dial)\._tcp\.local\.?$/i, '');
            const isChromecast = ptr.name.includes('googlecast');

            discovered.set(deviceId, {
              id: deviceId,
              name: friendlyName,
              host: rinfo.address, // Use rinfo.address as the actual reachable local IP
              port,
              type: isChromecast ? 'chromecast' : 'dial',
              model: txt.md || txt.model,
              txt,
            });
          }
        }
      } catch (err) {
        // Suppress parsing errors for malformed random UDP packets
      }
    });

    // Bind and send queries
    await new Promise<void>((resolve) => {
      socket.bind(0, () => {
        try {
          // Join membership on all active IPv4 interfaces
          const os = require('node:os');
          const interfaces = os.networkInterfaces();
          for (const name of Object.keys(interfaces)) {
            for (const netInfo of interfaces[name] || []) {
              if (netInfo.family === 'IPv4' && !netInfo.internal) {
                try {
                  socket.addMembership('224.0.0.251', netInfo.address);
                } catch {
                  // Ignore interfaces that fail
                }
              }
            }
          }
          
          // Send queries for Cast and DIAL
          for (const service of SERVICE_TYPES) {
            const q = buildQueryPacket(service);
            socket.send(q, 0, q.length, 5353, '224.0.0.251');
          }
        } catch {
          // If interface doesn't support multicast, ignore
        }
        resolve();
      });
    });

    // Wait 2.5 seconds to collect responses
    await new Promise(r => setTimeout(r, 2500));
    
    try {
      socket.close();
    } catch {}

    this.isScanning = false;

    // Track device found / lost lifecycle
    const seenIds = new Set<string>();
    for (const [id, device] of discovered) {
      seenIds.add(id);
      if (!this.devices.has(id)) {
        this.devices.set(id, device);
        this.emit('deviceFound', device);
      } else {
        // Update details/IP if changed
        this.devices.set(id, device);
      }
    }

    for (const [id, device] of this.devices) {
      if (!seenIds.has(id)) {
        this.devices.delete(id);
        this.emit('deviceLost', device);
      }
    }

    return this.getDevices();
  }

  /**
   * Launch an app on a Chromecast or DIAL-enabled device.
   */
  async launchApp(device: CastDevice, appName: string, payload?: string): Promise<boolean> {
    if (device.type === 'chromecast') {
      return this.chromecastLaunch(device.host, appName, payload);
    }
    return this.dialLaunch(device.host, device.port, appName, payload);
  }

  private chromecastLaunch(host: string, appName: string, payload?: string): Promise<boolean> {
    return new Promise((resolve) => {
      const appMap: Record<string, string> = {
        'YouTube': '23318384',
        'Default Media Receiver': 'CC1AD845',
      };
      const appId = appMap[appName] || appName || 'CC1AD845';

      const socket = tls.connect({
        host,
        port: 8009,
        rejectUnauthorized: false,
      }, () => {
        try {
          const connectMsg = buildCastMessage(
            'sender-0',
            'receiver-0',
            'urn:x-cast:com.google.cast.tp.connection',
            JSON.stringify({ type: 'CONNECT' })
          );
          socket.write(connectMsg);

          const launchMsg = buildCastMessage(
            'sender-0',
            'receiver-0',
            'urn:x-cast:com.google.cast.receiver',
            JSON.stringify({ type: 'LAUNCH', appId, requestId: 1 })
          );
          socket.write(launchMsg);

          setTimeout(() => {
            try {
              socket.end();
            } catch {}
            resolve(true);
          }, 2000);
        } catch {
          try {
            socket.destroy();
          } catch {}
          resolve(false);
        }
      });

      socket.on('error', () => {
        try {
          socket.destroy();
        } catch {}
        resolve(false);
      });

      socket.setTimeout(5000);
      socket.on('timeout', () => {
        try {
          socket.destroy();
        } catch {}
        resolve(false);
      });
    });
  }

  private dialLaunch(host: string, port: number, appName: string, payload?: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const body = payload || '';
      const client = new net.Socket();
      const timeout = 5000;

      client.setTimeout(timeout);

      const request = [
        `POST /apps/${encodeURIComponent(appName)} HTTP/1.1`,
        `Host: ${host}:${port}`,
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        '',
        body,
      ].join('\r\n');

      client.connect(port, host, () => {
        client.write(request);
      });

      let data = '';
      client.on('data', (chunk) => {
        data += chunk.toString();
      });

      client.on('end', () => {
        client.destroy();
        const statusMatch = data.match(/HTTP\/1\.\d\s+(\d+)/);
        const status = statusMatch ? parseInt(statusMatch[1], 10) : 0;
        resolve(status >= 200 && status < 300);
      });

      client.on('timeout', () => {
        client.destroy();
        reject(new Error(`DIAL launch timeout for ${host}:${port}`));
      });

      client.on('error', reject);
    });
  }
}

// ---------------------------------------------------------------------------
// DNS Packet Parsing Helpers
// ---------------------------------------------------------------------------

function buildQueryPacket(serviceType: string): Buffer {
  const header = Buffer.from([
    0x00, 0x00, // Query ID (0 for mDNS)
    0x00, 0x00, // Flags: standard query
    0x00, 0x01, // Questions: 1
    0x00, 0x00, // Answer RRs: 0
    0x00, 0x00, // Authority RRs: 0
    0x00, 0x00, // Additional RRs: 0
  ]);

  const parts = serviceType.split('.');
  const labelBuffers: Buffer[] = [];
  for (const part of parts) {
    const buf = Buffer.alloc(1 + part.length);
    buf.writeUInt8(part.length, 0);
    buf.write(part, 1, 'ascii');
    labelBuffers.push(buf);
  }
  const nameBuffer = Buffer.concat([...labelBuffers, Buffer.from([0x00])]);
  const footer = Buffer.from([
    0x00, 0x0c, // Type: PTR
    0x00, 0x01, // Class: IN
  ]);

  return Buffer.concat([header, nameBuffer, footer]);
}

interface DnsRecord {
  name: string;
  type: number;
  klass: number;
  ttl: number;
  rdata: Buffer;
  rdataOffset: number;
}

function parseDnsPacket(buf: Buffer): DnsRecord[] | null {
  if (buf.length < 12) return null;
  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  const nsCount = buf.readUInt16BE(8);
  const arCount = buf.readUInt16BE(10);

  let offset = 12;

  // Skip questions
  for (let i = 0; i < qdCount; i++) {
    offset = skipName(buf, offset);
    offset += 4; // Type and Class
  }

  const records: DnsRecord[] = [];
  const totalRecords = anCount + nsCount + arCount;
  for (let i = 0; i < totalRecords; i++) {
    if (offset >= buf.length) break;
    const nameResult = readName(buf, offset);
    if (!nameResult) break;
    offset = nameResult.nextOffset;

    if (offset + 10 > buf.length) break;
    const type = buf.readUInt16BE(offset);
    const klass = buf.readUInt16BE(offset + 2);
    const ttl = buf.readUInt32BE(offset + 4);
    const rdLength = buf.readUInt16BE(offset + 8);
    offset += 10;

    if (offset + rdLength > buf.length) break;
    const rdata = buf.subarray(offset, offset + rdLength);
    records.push({
      name: nameResult.name,
      type,
      klass,
      ttl,
      rdata,
      rdataOffset: offset,
    });
    offset += rdLength;
  }
  return records;
}

function readName(buf: Buffer, offset: number): { name: string; nextOffset: number } | null {
  const labels: string[] = [];
  let curr = offset;
  let jumped = false;
  let nextOffset = -1;
  let iterations = 0;

  while (iterations++ < 100) {
    if (curr >= buf.length) return null;
    const len = buf.readUInt8(curr);
    if (len === 0) {
      curr++;
      break;
    }

    if ((len & 0xc0) === 0xc0) {
      if (curr + 1 >= buf.length) return null;
      const pointer = ((len & 0x3f) << 8) | buf.readUInt8(curr + 1);
      if (!jumped) {
        nextOffset = curr + 2;
        jumped = true;
      }
      curr = pointer;
    } else {
      if (curr + 1 + len > buf.length) return null;
      labels.push(buf.toString('ascii', curr + 1, curr + 1 + len));
      curr += 1 + len;
    }
  }

  if (!jumped) nextOffset = curr;
  return { name: labels.join('.'), nextOffset };
}

function skipName(buf: Buffer, offset: number): number {
  let curr = offset;
  while (curr < buf.length) {
    const len = buf.readUInt8(curr);
    if (len === 0) return curr + 1;
    if ((len & 0xc0) === 0xc0) return curr + 2;
    curr += 1 + len;
  }
  return curr;
}

// ---------------------------------------------------------------------------
// Protobuf Serialization Helpers for Cast v2
// ---------------------------------------------------------------------------

function encodeVarint(val: number): Buffer {
  const bytes: number[] = [];
  let temp = val;
  while (temp >= 0x80) {
    bytes.push((temp & 0x7f) | 0x80);
    temp = temp >>> 7;
  }
  bytes.push(temp & 0x7f);
  return Buffer.from(bytes);
}

function encodeStringField(fieldNumber: number, val: string): Buffer {
  const key = (fieldNumber << 3) | 2;
  const keyBuf = encodeVarint(key);
  const strBuf = Buffer.from(val, 'utf8');
  const lenBuf = encodeVarint(strBuf.length);
  return Buffer.concat([keyBuf, lenBuf, strBuf]);
}

function encodeVarintField(fieldNumber: number, val: number): Buffer {
  const key = (fieldNumber << 3) | 0;
  const keyBuf = encodeVarint(key);
  const valBuf = encodeVarint(val);
  return Buffer.concat([keyBuf, valBuf]);
}

function buildCastMessage(sourceId: string, destId: string, namespace: string, payload: string): Buffer {
  const f1 = encodeVarintField(1, 0); // protocol_version: CASTV2_1_0 (0)
  const f2 = encodeStringField(2, sourceId);
  const f3 = encodeStringField(3, destId);
  const f4 = encodeStringField(4, namespace);
  const f5 = encodeVarintField(5, 0); // payload_type: STRING (0)
  const f6 = encodeStringField(6, payload);

  const payloadBuf = Buffer.concat([f1, f2, f3, f4, f5, f6]);
  const lenPrefix = Buffer.alloc(4);
  lenPrefix.writeUInt32BE(payloadBuf.length, 0);

  return Buffer.concat([lenPrefix, payloadBuf]);
}

// Singleton
export const castService = new CastService();
