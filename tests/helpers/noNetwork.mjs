// Offline-only test process. No SDK credentials are inherited by the runner.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import tls from "node:tls";
import http2 from "node:http2";
import dgram from "node:dgram";
import { syncBuiltinESMExports } from "node:module";
const blocked = () => { throw new Error("Network access is forbidden in isolated photo tests"); };
globalThis.fetch = blocked;
globalThis.WebSocket = class { constructor() { blocked(); } };
http.request = http.get = https.request = https.get = blocked;
net.connect = net.createConnection = net.Socket.prototype.connect = tls.connect = http2.connect = dgram.createSocket = blocked;
syncBuiltinESMExports();