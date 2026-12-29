/**
 * 象棋对战服务器 —— 零依赖版（只用 Node.js 内置模块）
 * 启动: node server.js    端口: process.env.PORT || 3000
 * 微信里打开需要用 HTTPS：把 cert.pem / key.pem 放在本目录会自动启用；
 * 或者部署到支持 HTTPS 的平台（Railway / Render / 腾讯云等），平台会提供域名。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOM_TTL = 2 * 60 * 60 * 1000;      // 房间最长保留 2 小时
const OFFLINE_TTL = 30 * 60 * 1000;       // 断线后 30 分钟内可重连

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const file = path.join(__dirname, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(__dirname)) { res.writeHead(403); return res.end('forbidden'); }
    fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(buf);
    });
});

/* ================= WebSocket (RFC6455) ================= */
const clients = new Set(); // { ws, id, name, roomId, alive }

function sendRaw(ws, data) {
    if (ws.readyState !== 1) return;
    const len = Buffer.byteLength(data);
    let header;
    if (len < 126) { header = Buffer.alloc(2); header[1] = len; }
    else if (len < 65536) { header = Buffer.alloc(4); header[1] = 126; header.writeUInt16BE(len, 2); }
    else { header = Buffer.alloc(10); header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
    header[0] = 0x81; // FIN + text
    try { ws.write(Buffer.concat([header, Buffer.from(data)])); } catch (e) {}
}

function emitTo(client, event, data) { sendRaw(client.ws, JSON.stringify({ event, data })); }

function broadcast(roomId, event, data, exceptId) {
    for (const c of clients) {
        if (c.roomId === roomId && c.id !== exceptId) emitTo(c, event, data);
    }
}

function handleMessage(client, msg) {
    let pkt;
    try { pkt = JSON.parse(msg); } catch (e) { return; }
    const { event, data = {} } = pkt;
    client.name = data.name || client.name;

    if (event === 'setName') return;

    if (event === 'rejoinRoom' || event === 'joinRoom' || event === 'createRoom') {
        let roomId = (data.roomId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = getRoom(roomId);
        if (event === 'createRoom') {
            roomId = newRoomId();
            rooms.set(roomId, { id: roomId, players: [{ id: client.id, name: client.name || '匿名', color: 'red', connected: true }], createdAt: Date.now(), updatedAt: Date.now() });
            client.roomId = roomId;
            emitTo(client, 'roomCreated', { roomId });
            emitTo(client, 'roomJoined', { roomId, color: 'red' });
            return;
        }
        if (!room) return emitTo(client, 'joinFailed', { message: '房间不存在，请检查房间号' });
        let me = room.players.find(p => p.id === client.id);
        if (!me) {
            if (room.players.length >= 2) return emitTo(client, 'joinFailed', { message: '房间已满' });
            me = { id: client.id, name: client.name || '匿名', color: 'black', connected: true };
            room.players.push(me);
        }
        me.connected = true;
        if (client.name) me.name = client.name;
        client.roomId = roomId;
        room.updatedAt = Date.now();
        const other = room.players.find(p => p.id !== client.id);
        emitTo(client, 'roomJoined', { roomId, color: me.color });
        if (other) {
            emitTo(client, 'opponentJoined', { name: other.name });
            emitTo(other.id, event === 'rejoinRoom' ? 'opponentOnline' : 'opponentJoined', { name: me.name });
        }
        return;
    }

    const roomId = client.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    room.updatedAt = Date.now();
    // 需要对手的事件
    if (['move', 'chatMessage', 'undoRequest', 'undoResponse', 'newGameRequest', 'newGameAccept', 'gameStateSync'].includes(event)) {
        const payload = Object.assign({}, data);
        if (event === 'chatMessage') payload.name = client.name || '匿名';
        broadcast(roomId, event, payload, client.id);
    }
    if (event === 'leaveRoom') {
        const p = room.players.find(x => x.id === client.id);
        if (p) p.kick = true; // 主动离开：让对手知道
        client.roomId = null;
        broadcast(roomId, 'opponentLeft', {}, client.id);
    }
}

/* ================= 房间管理 ================= */
const rooms = new Map();
function newRoomId() {
    const c = 'ABCDEFGHIJKLMNPQRSTUVWXYZ23456789'; // 去掉易混淆的 O/0/I/1
    let id;
    do { id = Array.from({ length: 4 }, () => c[Math.floor(Math.random() * c.length)]).join(''); } while (rooms.has(id));
    return id;
}
setInterval(() => {
    const now = Date.now();
    for (const [id, r] of rooms) {
        if (now - r.updatedAt > (r.players.some(p => p.connected) ? ROOM_TTL : OFFLINE_TTL)) rooms.delete(id);
    }
}, 5 * 60 * 1000);

/* ================= WebSocket 握手/解析 ================= */
server.on('upgrade', (req, socket, head) => {
    const key = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
    socket.setNoDelay(true);
    const client = { ws: socket, id: crypto.randomBytes(8).toString('hex'), name: '', roomId: null, buf: Buffer.alloc(0) };
    clients.add(client);
    let closed = false;

    function close() {
        if (closed) return; closed = true;
        clients.delete(client);
        const room = rooms.get(client.roomId || '');
        if (room) {
            const p = room.players.find(x => x.id === client.id);
            if (p && !p.kick) { p.connected = false; room.updatedAt = Date.now(); }
            else if (p && p.kick) { room.players = room.players.filter(x => x.id !== client.id); }
            broadcast(room.id, 'opponentOffline', {}, client.id);
        }
        try { socket.end(); } catch (e) {}
    }

    socket.on('data', (chunk) => {
        client.buf = Buffer.concat([client.buf, chunk]);
        while (client.buf.length >= 2) {
            const b0 = client.buf[0], b1 = client.buf[1];
            const opcode = b0 & 0x0f;
            let len = b1 & 0x7f, off = 2;
            if (len === 126) { len = client.buf.readUInt16BE(2); off = 4; }
            else if (len === 127) { len = Number(client.buf.readBigUInt64BE(2)); off = 10; }
            if (client.buf.length < off + len) return;
            const payload = client.buf.slice(off, off + len);
            client.buf = client.buf.slice(off + len);
            if (opcode === 0x8) return close();
            if (opcode === 0x9) { // ping
                const h = Buffer.from([0x8a, len]); try { socket.write(Buffer.concat([h, payload])); } catch (e) {}
                continue;
            }
            if (opcode === 0x2 || opcode === 0x1) handleMessage(client, payload.toString('utf8'));
        }
    });
    socket.on('error', close); socket.on('end', close);
});

/* HTTPS：若存在证书则同时/改为监听 HTTPS（微信推荐/有时强制） */
const keyFile = path.join(__dirname, 'key.pem'), certFile = path.join(__dirname, 'cert.pem');
if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    const https = require('https');
    https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, appHandler()).listen(443, () => console.log('HTTPS 443 已启动'));
}
function appHandler() { return server.listeners('request')[0]; }

server.listen(PORT, '0.0.0.0', () => console.log(`象棋服务器已启动: http://0.0.0.0:${PORT}`));
