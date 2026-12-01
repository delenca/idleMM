import http from 'http';
import { createHash, randomBytes } from 'crypto';

// Minimal RFC 6455 client used when the running Node does not provide a global
// WebSocket (for example the Node runtime embedded in the game's Electron).
// It supports text/binary frames, fragmentation, ping/pong and close frames,
// which is everything the Chrome DevTools Protocol needs.
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export class MiniWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = 0; // CONNECTING
        this.onopen = null;
        this.onmessage = null;
        this.onerror = null;
        this.onclose = null;
        this._socket = null;
        this._chunks = [];
        this._buffered = 0;
        this._fragmentOpcode = 0;
        this._fragmentParts = [];
        this._closed = false;
        this._connect();
    }

    _connect() {
        const target = new URL(this.url);
        const key = randomBytes(16).toString('base64');
        const req = http.request({
            hostname: target.hostname,
            port: target.port || 80,
            path: target.pathname + target.search,
            timeout: 15000,
            headers: {
                Connection: 'Upgrade',
                Upgrade: 'websocket',
                'Sec-WebSocket-Key': key,
                'Sec-WebSocket-Version': '13',
            },
        });

        req.on('timeout', () => req.destroy(new Error('WebSocket connect timeout')));
        req.on('error', (error) => this._fail(error.message));
        req.on('response', (response) => {
            response.resume();
            this._fail(`WebSocket handshake failed with HTTP ${response.statusCode}`);
        });
        req.on('upgrade', (response, socket, head) => {
            const expected = createHash('sha1').update(key + GUID).digest('base64');
            if (response.headers['sec-websocket-accept'] !== expected) {
                socket.destroy();
                this._fail('WebSocket handshake returned a bad accept key');
                return;
            }

            this._socket = socket;
            this.readyState = 1;
            socket.setNoDelay(true);
            socket.setTimeout(0);
            socket.on('data', (chunk) => this._onData(chunk));
            socket.on('error', (error) => this._fail(error.message));
            socket.on('close', () => this._finish());
            if (head && head.length) {
                this._onData(head);
            }
            if (typeof this.onopen === 'function') {
                this.onopen({});
            }
        });
        req.end();
    }

    send(data) {
        const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
        this._sendFrame(1, payload);
    }

    close() {
        if (this.readyState === 1) {
            const payload = Buffer.allocUnsafe(2);
            payload.writeUInt16BE(1000, 0);
            this._sendFrame(8, payload);
            this.readyState = 2;
        }
        if (this._socket) {
            this._socket.end();
        }
    }

    _fail(message) {
        if (this._closed) {
            return;
        }
        this.readyState = 3;
        if (typeof this.onerror === 'function') {
            this.onerror({ message });
        }
        this._finish();
    }

    _finish() {
        if (this._closed) {
            return;
        }
        this._closed = true;
        this.readyState = 3;
        if (typeof this.onclose === 'function') {
            this.onclose({});
        }
    }

    _peek(count) {
        const first = this._chunks[0];
        if (first && first.length >= count) {
            return first;
        }
        const parts = [];
        let total = 0;
        for (const chunk of this._chunks) {
            parts.push(chunk);
            total += chunk.length;
            if (total >= count) {
                break;
            }
        }
        return Buffer.concat(parts);
    }

    _consume(count) {
        const first = this._chunks[0];
        if (first && first.length >= count) {
            const out = first.slice(0, count);
            if (first.length === count) {
                this._chunks.shift();
            } else {
                this._chunks[0] = first.slice(count);
            }
            this._buffered -= count;
            return out;
        }

        const parts = [];
        let total = 0;
        while (total < count) {
            const chunk = this._chunks.shift();
            parts.push(chunk);
            total += chunk.length;
        }
        const all = Buffer.concat(parts);
        const out = all.slice(0, count);
        if (all.length > count) {
            this._chunks.unshift(all.slice(count));
        }
        this._buffered -= count;
        return out;
    }

    _onData(chunk) {
        this._chunks.push(chunk);
        this._buffered += chunk.length;

        while (this._buffered >= 2) {
            const header = this._peek(2);
            const fin = (header[0] & 0x80) !== 0;
            const opcode = header[0] & 0x0f;
            const masked = (header[1] & 0x80) !== 0;
            let length = header[1] & 0x7f;
            let offset = 2;

            if (length === 126) {
                if (this._buffered < 4) {
                    return;
                }
                length = this._peek(4).readUInt16BE(2);
                offset = 4;
            } else if (length === 127) {
                if (this._buffered < 10) {
                    return;
                }
                const extended = this._peek(10);
                length = extended.readUInt32BE(2) * 4294967296 + extended.readUInt32BE(6);
                offset = 10;
            }

            let mask = null;
            if (masked) {
                if (this._buffered < offset + 4) {
                    return;
                }
                mask = this._peek(offset + 4).slice(offset, offset + 4);
                offset += 4;
            }

            if (this._buffered < offset + length) {
                return;
            }

            const frame = this._consume(offset + length);
            const payload = frame.slice(offset);
            if (mask) {
                for (let i = 0; i < payload.length; i += 1) {
                    payload[i] ^= mask[i & 3];
                }
            }
            this._onFrame(fin, opcode, payload);
        }
    }

    _onFrame(fin, opcode, payload) {
        if (opcode === 0x8) {
            this._finish();
            if (this._socket) {
                this._socket.end();
            }
            return;
        }
        if (opcode === 0x9) {
            this._sendFrame(0xa, payload);
            return;
        }
        if (opcode === 0xa) {
            return;
        }

        if (opcode === 0x1 || opcode === 0x2) {
            if (fin) {
                this._deliver(payload);
            } else {
                this._fragmentOpcode = opcode;
                this._fragmentParts = [payload];
            }
            return;
        }

        if (opcode === 0x0) {
            this._fragmentParts.push(payload);
            if (fin) {
                const joined = Buffer.concat(this._fragmentParts);
                this._fragmentParts = [];
                this._fragmentOpcode = 0;
                this._deliver(joined);
            }
        }
    }

    _deliver(payload) {
        if (typeof this.onmessage === 'function') {
            this.onmessage({ data: payload.toString('utf8') });
        }
    }

    _sendFrame(opcode, payload) {
        if (!this._socket || this.readyState !== 1) {
            throw new Error('WebSocket is not open');
        }

        const length = payload.length;
        let extension = 0;
        if (length >= 126 && length < 65536) {
            extension = 2;
        } else if (length >= 65536) {
            extension = 8;
        }

        const maskOffset = 2 + extension;
        const header = Buffer.allocUnsafe(maskOffset + 4);
        header[0] = 0x80 | opcode;
        if (length < 126) {
            header[1] = 0x80 | length;
        } else if (length < 65536) {
            header[1] = 0x80 | 126;
            header.writeUInt16BE(length, 2);
        } else {
            header[1] = 0x80 | 127;
            header.writeUInt32BE(Math.floor(length / 4294967296), 2);
            header.writeUInt32BE(length >>> 0, 6);
        }

        const mask = randomBytes(4);
        mask.copy(header, maskOffset);

        const masked = Buffer.allocUnsafe(length);
        for (let i = 0; i < length; i += 1) {
            masked[i] = payload[i] ^ mask[i & 3];
        }

        this._socket.write(header);
        this._socket.write(masked);
    }
}
