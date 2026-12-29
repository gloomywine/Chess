/**
 * 客户端主逻辑
 */
(function() {
    'use strict';

    // ========== 全局状态 ==========
    let socket = null;
    let myName = localStorage.getItem('chess_nickname') || '';
    let myColor = null; // 'red' or 'black'
    let roomId = null;
    let game = new ChineseChess();
    let selectedPos = null;
    let validMovesCache = [];
    let isMyTurn = false;
    let opponentConnected = false;
    let undoRequested = false;

    // ========== Canvas 设置 ==========
    const canvas = document.getElementById('chessBoard');
    const ctx = canvas.getContext('2d');
    const BOARD_COLS = 9, BOARD_ROWS = 10;
    let cellSize = 0, boardOffsetX = 0, boardOffsetY = 0;
    let pieceRadius = 0;

    function resizeCanvas() {
        const container = document.querySelector('.board-container');
        const maxW = container.clientWidth - 8;
        const maxH = container.clientHeight - 8;
        // 棋盘比例 9:10 加上边距
        const ratio = 9 / 10;
        let w, h;
        if (maxW / maxH < ratio) {
            w = maxW;
            h = w / ratio;
        } else {
            h = maxH;
            w = h * ratio;
        }
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        
        const padding = w * 0.06;
        cellSize = (w - padding * 2) / (BOARD_COLS - 1);
        boardOffsetX = padding;
        boardOffsetY = (h - cellSize * (BOARD_ROWS - 1)) / 2;
        pieceRadius = cellSize * 0.42;
        
        drawBoard();
    }

    window.addEventListener('resize', resizeCanvas);

    // ========== 棋盘绘制 ==========
    function drawBoard() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // 棋盘背景
        ctx.fillStyle = '#F5DEB3';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.strokeStyle = '#8B4513';
        ctx.lineWidth = 1;
        
        // 画横线
        for (let r = 0; r < BOARD_ROWS; r++) {
            const y = boardOffsetY + r * cellSize;
            ctx.beginPath();
            ctx.moveTo(boardOffsetX, y);
            ctx.lineTo(boardOffsetX + (BOARD_COLS-1) * cellSize, y);
            ctx.stroke();
        }
        
        // 画竖线
        for (let c = 0; c < BOARD_COLS; c++) {
            const x = boardOffsetX + c * cellSize;
            if (c === 0 || c === BOARD_COLS - 1) {
                ctx.beginPath();
                ctx.moveTo(x, boardOffsetY);
                ctx.lineTo(x, boardOffsetY + (BOARD_ROWS-1) * cellSize);
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.moveTo(x, boardOffsetY);
                ctx.lineTo(x, boardOffsetY + 4 * cellSize);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(x, boardOffsetY + 5 * cellSize);
                ctx.lineTo(x, boardOffsetY + 9 * cellSize);
                ctx.stroke();
            }
        }
        
        // 九宫斜线
        ctx.lineWidth = 1;
        // 上方黑方九宫
        _drawDiagonal(3, 0, 5, 2);
        _drawDiagonal(5, 0, 3, 2);
        // 下方红方九宫
        _drawDiagonal(3, 7, 5, 9);
        _drawDiagonal(5, 7, 3, 9);
        
        // 炮和兵的位置标记
        const markPositions = [
            [1,2], [1,7], [2,1], [2,3], [2,5], [2,6], [2,8],
            [7,1], [7,3], [7,5], [7,6], [7,8], [8,2], [8,7],
            [3,0], [3,2], [3,4], [3,6], [3,8],
            [6,0], [6,2], [6,4], [6,6], [6,8]
        ];
        
        const markLen = cellSize * 0.12;
        ctx.lineWidth = 1.5;
        for (const [c, r] of markPositions) {
            const x = boardOffsetX + c * cellSize;
            const y = boardOffsetY + r * cellSize;
            // 左上角
            if (c < 8) { ctx.beginPath(); ctx.moveTo(x - cellSize*0.3, y - cellSize*0.4); ctx.lineTo(x - cellSize*0.3 + markLen, y - cellSize*0.4); ctx.moveTo(x - cellSize*0.3, y - cellSize*0.4); ctx.lineTo(x - cellSize*0.3, y - cellSize*0.4 + markLen); ctx.stroke(); }
            if (c > 0) { ctx.beginPath(); ctx.moveTo(x + cellSize*0.3 - markLen, y - cellSize*0.4); ctx.lineTo(x + cellSize*0.3, y - cellSize*0.4); ctx.moveTo(x + cellSize*0.3, y - cellSize*0.4); ctx.lineTo(x + cellSize*0.3, y - cellSize*0.4 + markLen); ctx.stroke(); }
            if (c < 8) { ctx.beginPath(); ctx.moveTo(x - cellSize*0.3, y + cellSize*0.4 - markLen); ctx.lineTo(x - cellSize*0.3, y + cellSize*0.4); ctx.moveTo(x - cellSize*0.3, y + cellSize*0.4); ctx.lineTo(x - cellSize*0.3 + markLen, y + cellSize*0.4); ctx.stroke(); }
            if (c > 0) { ctx.beginPath(); ctx.moveTo(x + cellSize*0.3, y + cellSize*0.4); ctx.lineTo(x + cellSize*0.3 - markLen, y + cellSize*0.4); ctx.moveTo(x + cellSize*0.3, y + cellSize*0.4 - markLen); ctx.lineTo(x + cellSize*0.3, y + cellSize*0.4); ctx.stroke(); }
        }
        
        // 楚河汉界
        ctx.fillStyle = '#8B4513';
        ctx.font = `${cellSize * 0.35}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const midY = boardOffsetY + 4.5 * cellSize;
        ctx.fillText('楚 河', boardOffsetX + 2 * cellSize, midY);
        ctx.fillText('汉 界', boardOffsetX + 6 * cellSize, midY);
        
        // 画选中高亮
        if (selectedPos) {
            const sx = boardOffsetX + selectedPos.col * cellSize;
            const sy = boardOffsetY + selectedPos.row * cellSize;
            ctx.strokeStyle = '#FFD700';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(sx - cellSize/2, sy - cellSize/2, cellSize, cellSize);
        }
        
        // 画合法移动提示
        for (const move of validMovesCache) {
            const mx = boardOffsetX + move.col * cellSize;
            const my = boardOffsetY + move.row * cellSize;
            const target = game.board[move.row][move.col];
            if (target) {
                // 可吃子 - 红圈
                ctx.strokeStyle = 'rgba(220,20,60,0.6)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(mx, my, pieceRadius + 2, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                // 可移动 - 小圆点
                ctx.fillStyle = 'rgba(0,200,0,0.4)';
                ctx.beginPath();
                ctx.arc(mx, my, cellSize * 0.12, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        
        // 最后一步高亮
        if (game.lastMove) {
            const fromX = boardOffsetX + game.lastMove.from.col * cellSize;
            const fromY = boardOffsetY + game.lastMove.from.row * cellSize;
            const toX = boardOffsetX + game.lastMove.to.col * cellSize;
            const toY = boardOffsetY + game.lastMove.to.row * cellSize;
            ctx.strokeStyle = 'rgba(255,215,0,0.5)';
            ctx.lineWidth = 2;
            ctx.strokeRect(fromX - cellSize/2, fromY - cellSize/2, cellSize, cellSize);
            ctx.strokeRect(toX - cellSize/2, toY - cellSize/2, cellSize, cellSize);
        }
        
        // 将军提示
        if (game.checkPosition) {
            const kx = boardOffsetX + game.checkPosition.col * cellSize;
            const ky = boardOffsetY + game.checkPosition.row * cellSize;
            ctx.strokeStyle = 'rgba(255,0,0,0.7)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(kx, ky, pieceRadius + 4, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        // 画棋子
        for (let r = 0; r < BOARD_ROWS; r++) {
            for (let c = 0; c < BOARD_COLS; c++) {
                const piece = game.board[r][c];
                if (piece) {
                    drawPiece(c, r, piece);
                }
            }
        }
    }

    function _drawDiagonal(c1, r1, c2, r2) {
        const x1 = boardOffsetX + c1 * cellSize;
        const y1 = boardOffsetY + r1 * cellSize;
        const x2 = boardOffsetX + c2 * cellSize;
        const y2 = boardOffsetY + r2 * cellSize;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }

    function drawPiece(col, row, piece) {
        const x = boardOffsetX + col * cellSize;
        const y = boardOffsetY + row * cellSize;
        const isRed = game.isRed(piece);
        
        // 棋子底色
        const gradient = ctx.createRadialGradient(x - 2, y - 2, pieceRadius * 0.3, x, y, pieceRadius);
        if (isRed) {
            gradient.addColorStop(0, '#FFF8DC');
            gradient.addColorStop(1, '#FFE4C4');
        } else {
            gradient.addColorStop(0, '#F5F5DC');
            gradient.addColorStop(1, '#D2B48C');
        }
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, pieceRadius, 0, Math.PI * 2);
        ctx.fill();
        
        // 棋子边框
        ctx.strokeStyle = isRed ? '#DC143C' : '#333';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // 内圈
        ctx.strokeStyle = isRed ? 'rgba(220,20,60,0.4)' : 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, pieceRadius - 3, 0, Math.PI * 2);
        ctx.stroke();
        
        // 文字
        const name = game.getPieceName(piece);
        ctx.fillStyle = isRed ? '#DC143C' : '#1a1a1a';
        ctx.font = `bold ${pieceRadius * 0.9}px 'KaiTi', 'STKaiti', 'SimSun', serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, x, y + 1);
    }

    // ========== 触摸/点击处理 ==========
    function getBoardPos(e) {
        const rect = canvas.getBoundingClientRect();
        let clientX, clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        
        const col = Math.round((x - boardOffsetX) / cellSize);
        const row = Math.round((y - boardOffsetY) / cellSize);
        
        if (col >= 0 && col < BOARD_COLS && row >= 0 && row < BOARD_ROWS) {
            return {row, col};
        }
        return null;
    }

    function handleTap(e) {
        e.preventDefault();
        if (!isMyTurn || game.gameOver || !opponentConnected) return;
        
        const pos = getBoardPos(e);
        if (!pos) return;
        
        const piece = game.board[pos.row][pos.col];
        
        if (selectedPos) {
            // 尝试移动
            const validMove = validMovesCache.find(m => m.row === pos.row && m.col === pos.col);
            if (validMove) {
                // 执行移动
                const moveData = {
                    from: selectedPos,
                    to: {row: pos.row, col: pos.col}
                };
                
                if (game.move(selectedPos.row, selectedPos.col, pos.row, pos.col)) {
                    // 发送走棋
                    if (socket) {
                        socket.emit('move', {
                            roomId: roomId,
                            move: moveData,
                            gameState: game.serialize()
                        });
                    }
                    isMyTurn = false;
                    updateGameStatus();
                    selectedPos = null;
                    validMovesCache = [];
                    drawBoard();
                    updateCapturedPieces();
                    
                    if (game.gameOver) {
                        showGameOver();
                    }
                    return;
                }
            }
            
            // 点击自己的另一个棋子
            if (piece && ((myColor === 'red' && game.isRed(piece)) || (myColor === 'black' && game.isBlack(piece)))) {
                selectedPos = pos;
                validMovesCache = game.getValidMoves(pos.row, pos.col);
            } else {
                selectedPos = null;
                validMovesCache = [];
            }
        } else {
            // 选中自己的棋子
            if (piece && ((myColor === 'red' && game.isRed(piece)) || (myColor === 'black' && game.isBlack(piece)))) {
                selectedPos = pos;
                validMovesCache = game.getValidMoves(pos.row, pos.col);
            }
        }
        
        drawBoard();
    }

    canvas.addEventListener('click', handleTap);
    canvas.addEventListener('touchstart', handleTap, {passive: false});

    // ========== UI 切换 ==========
    function showScreen(id) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(id).classList.add('active');
    }

    // ========== 登录 ==========
    function initLogin() {
        if (myName) {
            document.getElementById('nicknameInput').value = myName;
        }
        
        document.getElementById('loginBtn').addEventListener('click', () => {
            const name = document.getElementById('nicknameInput').value.trim();
            if (!name) { alert('请输入昵称'); return; }
            myName = name;
            localStorage.setItem('chess_nickname', myName);
            initSocket();
        });
        
        // Tab切换
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                document.getElementById(btn.dataset.tab + 'Tab').classList.add('active');
            });
        });
        
        document.getElementById('createRoomBtn').addEventListener('click', createRoom);
        document.getElementById('joinRoomBtn').addEventListener('click', joinRoom);
        document.getElementById('roomIdInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') joinRoom();
        });
    }

    // ========== WebSocket 连接 ==========
    function initSocket() {
        if (socket) return;
        
        // 连接到同域
        socket = io(window.location.origin);
        
        socket.on('connect', () => {
            console.log('Connected to server');
            socket.emit('setName', {name: myName});
        });
        
        socket.on('roomCreated', (data) => {
            roomId = data.roomId; localStorage.setItem('chess_room', roomId);
            myColor = 'red';
            document.getElementById('roomIdDisplay').textContent = roomId;
            showScreen('waitingScreen');
        });
        
        socket.on('opponentJoined', (data) => {
            opponentConnected = true;
            document.getElementById('opponentName').textContent = data.name || '对手';
            startGame();
        });
        
        socket.on('opponentLeft', () => {
            opponentConnected = false;
            updateOnlineStatus();
            addChatMessage('系统', '对手已离开房间', true);
        });
        
        socket.on('opponentMove', (data) => {
            if (data.move) {
                game.move(data.move.from.row, data.move.from.col, data.move.to.row, data.move.to.col);
                isMyTurn = true;
                updateGameStatus();
                drawBoard();
                updateCapturedPieces();
                
                if (game.gameOver) {
                    showGameOver();
                }
            }
        });
        
        socket.on('gameStateSync', (data) => {
            if (data.gameState) {
                game.deserialize(data.gameState);
                drawBoard();
                updateCapturedPieces();
                updateGameStatus();
            }
        });
        
        socket.on('chatMessage', (data) => {
            addChatMessage(data.name, data.message, false);
        });
        
        socket.on('undoRequest', () => {
            showUndoModal();
        });
        
        socket.on('undoResponse', (data) => {
            if (data.accepted) {
                game.undo();
                game.undo();
                isMyTurn = true;
                updateGameStatus();
                drawBoard();
                updateCapturedPieces();
                addChatMessage('系统', '悔棋成功', true);
            } else {
                addChatMessage('系统', '对手拒绝了悔棋请求', true);
            }
        });
        
        socket.on('newGameRequest', () => {
            if (confirm('对手请求重新开始，是否同意？')) {
                game.reset();
                isMyTurn = myColor === 'red';
                updateGameStatus();
                drawBoard();
                updateCapturedPieces();
                if (socket) socket.emit('newGameAccept', {roomId: roomId});
            }
        });
        
        socket.on('newGameAccepted', () => {
            game.reset();
            isMyTurn = myColor === 'red';
            updateGameStatus();
            drawBoard();
            updateCapturedPieces();
            addChatMessage('系统', '新游戏开始！', true);
        });
        
        socket.on('opponentOnline', () => {
            opponentConnected = true;
            updateOnlineStatus();
        });
        
        socket.on('opponentOffline', () => {
            opponentConnected = false;
            updateOnlineStatus();
        });
        
        socket.on('roomJoined', (data) => { roomId = data.roomId; localStorage.setItem('chess_room', data.roomId); if(data.color==='black') myColor='black'; });
        socket.on('joinFailed', (data) => { localStorage.removeItem('chess_room');
            alert(data.message || '加入失败');
        });
        
        socket.on('disconnect', () => {
            console.log('Disconnected');
        });
    }

    function createRoom() {
        if (!socket) { alert('请先连接服务器'); return; }
        const savedRoom = localStorage.getItem('chess_room');
        if (savedRoom) { roomId = savedRoom; socket.emit('rejoinRoom', {roomId: savedRoom, name: myName}); showWaiting(); }
        else socket.emit('createRoom', {name: myName});
    }

    function joinRoom() {
        const rid = document.getElementById('roomIdInput').value.trim().toUpperCase();
        if (!rid) { alert('请输入房间号'); return; }
        if (!socket) { alert('请先连接服务器'); return; }
        myColor = 'black';
        socket.emit(localStorage.getItem('chess_room') === rid ? 'rejoinRoom' : 'joinRoom', {roomId: rid, name: myName});
    }

    // ========== 开始游戏 ==========
    function startGame() {
        document.getElementById('selfName').textContent = myName + (myColor === 'red' ? '(红)' : '(黑)');
        isMyTurn = myColor === 'red';
        updateOnlineStatus();
        updateGameStatus();
        showScreen('gameScreen');
        resizeCanvas();
        addChatMessage('系统', '游戏开始！' + (myColor === 'red' ? '你是红方，请先走' : '你是黑方，请等待对方走棋'), true);
    }

    function updateOnlineStatus() {
        const statusEl = document.getElementById('opponentStatus');
        if (opponentConnected) {
            statusEl.textContent = '● 在线';
            statusEl.className = 'online-status online';
        } else {
            statusEl.textContent = '● 离线';
            statusEl.className = 'online-status offline';
        }
    }

    function updateGameStatus() {
        const el = document.getElementById('gameStatus');
        if (game.gameOver) {
            el.textContent = game.winner === myColor ? '🎉 你赢了！' : '💀 你输了';
        } else if (game.checkPosition) {
            el.textContent = isMyTurn ? '⚠️ 被将军!' : '对方被将军';
        } else {
            el.textContent = isMyTurn ? '轮到你走' : '等待对方...';
        }
    }

    function updateCapturedPieces() {
        const selfContainer = document.getElementById('capturedBySelf');
        const oppContainer = document.getElementById('capturedByOpponent');
        
        const myCaptured = myColor === 'red' ? game.capturedPieces.red : game.capturedPieces.black;
        const oppCaptured = myColor === 'red' ? game.capturedPieces.black : game.capturedPieces.red;
        
        selfContainer.innerHTML = myCaptured.map(p => 
            `<span class="mini-piece" style="color:${game.isRed(p)?'#DC143C':'#333'}">${game.getPieceName(p)}</span>`
        ).join('');
        
        oppContainer.innerHTML = oppCaptured.map(p => 
            `<span class="mini-piece" style="color:${game.isRed(p)?'#DC143C':'#333'}">${game.getPieceName(p)}</span>`
        ).join('');
    }

    function showGameOver() {
        updateGameStatus();
        const text = game.winner === myColor ? '🎉 恭喜你赢了！' : '💀 很遗憾，你输了';
        document.getElementById('gameOverText').textContent = text;
        document.getElementById('gameOverModal').classList.add('active');
    }

    // ========== 聊天 ==========
    const emojiList = [
        '😀','😃','😄','😁','😆','😅','🤣','😂',
        '🙂','🙃','😉','😊','😇','🥰','😍','🤩',
        '😘','😗','😚','😋','😛','😜','🤪','😝',
        '🤗','🤭','🤫','🤔','🤐','😐','😑','😶',
        '😏','😒','🙄','😬','🤥','😌','😔','😪',
        '🤤','😴','😷','🤒','🤕','🤢','🤮','🥵',
        '🥶','😵','🤯','🤠','🥳','😎','🤓','🧐',
        '👍','👎','👏','🙏','💪','🤝','✌️','🤞',
        '🎉','🎊','🔥','💯','⭐','🌟','✨','⚡',
        '❤️','🧡','💛','💚','💙','💜','🖤','💕',
        '🏀','⚽','🎯','🎮','🎲','🎵','🎶','💬'
    ];

    function initChat() {
        // 表情网格
        const grid = document.getElementById('emojiGrid');
        emojiList.forEach(emoji => {
            const span = document.createElement('span');
            span.className = 'emoji-item';
            span.textContent = emoji;
            span.addEventListener('click', () => {
                sendMessage(emoji);
            });
            grid.appendChild(span);
        });
        
        document.getElementById('sendChatBtn').addEventListener('click', sendChatInput);
        document.getElementById('chatInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendChatInput();
        });
        
        // footer tabs
        document.querySelectorAll('.footer-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.footer-tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.footer-panel').forEach(p => p.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById(tab.dataset.tab + 'Panel').classList.add('active');
            });
        });
    }

    function sendChatInput() {
        const input = document.getElementById('chatInput');
        const text = input.value.trim();
        if (!text) return;
        sendMessage(text);
        input.value = '';
    }

    function sendMessage(text) {
        if (socket && roomId) {
            socket.emit('chatMessage', {roomId: roomId, name: myName, message: text});
        }
        addChatMessage(myName, text, false);
    }

    function addChatMessage(name, text, isSystem) {
        const container = document.getElementById('chatMessages');
        const div = document.createElement('div');
        div.className = 'chat-message' + (isSystem ? ' system' : '');
        
        const now = new Date();
        const time = now.getHours().toString().padStart(2,'0') + ':' + now.getMinutes().toString().padStart(2,'0');
        
        if (isSystem) {
            div.innerHTML = `<span class="msg-text">${text}</span> <span class="msg-time">${time}</span>`;
        } else {
            div.innerHTML = `<span class="msg-name">${escapeHtml(name)}</span> <span class="msg-time">${time}</span><br><span class="msg-text">${escapeHtml(text)}</span>`;
        }
        
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // ========== 操作按钮 ==========
    function initActions() {
        document.getElementById('copyRoomBtn').addEventListener('click', () => {
            const text = `来和我下象棋吧！房间号：${roomId}\n打开链接：${window.location.origin}`;
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => alert('已复制，分享给朋友吧！'));
            } else {
                prompt('复制以下内容发送给朋友：', text);
            }
        });
        
        document.getElementById('cancelWaitBtn').addEventListener('click', () => {
            showScreen('loginScreen');
        });
        
        document.getElementById('newGameBtn').addEventListener('click', () => {
            if (socket && roomId) {
                socket.emit('newGameRequest', {roomId: roomId});
                addChatMessage('系统', '已发送重新开始请求', true);
            }
        });
        
        document.getElementById('undoBtn').addEventListener('click', () => {
            if (socket && roomId && game.moveHistory.length >= 2) {
                socket.emit('undoRequest', {roomId: roomId});
                addChatMessage('系统', '已发送悔棋请求', true);
            } else {
                alert('还不能悔棋');
            }
        });
        
        document.getElementById('shareBtn').addEventListener('click', () => {
            const text = `来和我下象棋吧！\n房间号：${roomId}\n链接：${window.location.origin}`;
            if (navigator.clipboard) {
                navigator.clipboard.writeText(text).then(() => alert('已复制到剪贴板！'));
            } else {
                prompt('复制链接分享给朋友：', text);
            }
        });
        
        document.getElementById('leaveBtn').addEventListener('click', () => {
            if (confirm('确定要离开房间吗？')) {
                if (socket) socket.emit('leaveRoom', {roomId: roomId});
                roomId = null;
                myColor = null;
                game.reset();
                opponentConnected = false;
                showScreen('loginScreen');
            }
        });
        
        document.getElementById('acceptUndoBtn').addEventListener('click', () => {
            document.getElementById('undoModal').classList.remove('active');
            if (socket && roomId) socket.emit('undoResponse', {roomId: roomId, accepted: true});
        });
        
        document.getElementById('rejectUndoBtn').addEventListener('click', () => {
            document.getElementById('undoModal').classList.remove('active');
            if (socket && roomId) socket.emit('undoResponse', {roomId: roomId, accepted: false});
        });
        
        document.getElementById('closeGameOverBtn').addEventListener('click', () => {
            document.getElementById('gameOverModal').classList.remove('active');
        });
    }

    function showUndoModal() {
        document.getElementById('undoModal').classList.add('active');
    }

    // ========== 初始化 ==========
    function init() {
        initLogin();
        initChat();
        initActions();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
